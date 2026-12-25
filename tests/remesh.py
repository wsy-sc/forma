"""Reconstruct the cut, both half-step meshes and the Galerkin gap with sparse LU."""
import argparse
import json
import re
from pathlib import Path

import numpy as np
from scipy.ndimage import label
from scipy.sparse import coo_matrix
from scipy.sparse.linalg import splu

from mesh import geometry, close
from stress import Stress, ROOT, fields, number, unique_fields, vector


def expand(values):
    """Bilinear interpolation of a rectangular array, retaining trailing axes."""
    rows, cols = values.shape[:2]
    out = np.empty((2*rows-1, 2*cols-1, *values.shape[2:]))
    out[::2, ::2] = values
    out[1::2, ::2] = .5*(values[1:] + values[:-1])
    out[:, 1::2] = .5*(out[:, 2::2] + out[:, :-1:2])
    return out


def rings(mask):
    # Trace the undirected graph of exposed sides. Either winding works.
    edges = set()
    for y, x in zip(*np.where(mask)):
        a = (x, y)
        b = (x+1, y)
        c = (x+1, y+1)
        d = (x, y+1)
        edges.symmetric_difference_update([(a, b), (b, c), (d, c), (a, d)])
    graph = {}
    for a, b in edges:
        graph.setdefault(a, []).append(b)
        graph.setdefault(b, []).append(a)
    assert all(len(v) == 2 for v in graph.values())
    while graph:
        seed = next(iter(graph))
        ring = [seed]
        nxt = graph.pop(seed)[0]
        while nxt != seed:
            a, b = graph.pop(nxt)
            nxt, last = (b if a == ring[-1] else a), nxt
            ring.append(last)
        yield np.array(ring)


def signed_area(ring):
    return .5*np.linalg.det(np.stack([ring, np.roll(ring, -1, axis=0)], axis=1)).sum()


def smooth(ref, regular, solid, locks):
    fixed = ref.fixed.reshape(ref.ny+1, ref.nx+1, 2)
    force = ref.f.reshape(ref.ny+1, ref.nx+1, -1)
    pin = fixed.any(axis=2) | (force != 0).any(axis=2)
    pin[[0, -1]] = pin[:, [0, -1]] = True
    for y, x in zip(*np.where(locks)):
        pin[y:y+2, x:x+2] = True
    xy = regular.copy()
    count = 0
    loops = list(rings(solid))
    for ring in loops:
        x, y = ring.T
        prev, nxt = np.roll(ring, 1, 0), np.roll(ring, -1, 0)
        normals = prev+nxt-2*ring
        turns = np.sign(np.linalg.det(np.stack([ring-prev, nxt-ring], axis=1)))
        turns[pin[y, x]] = 0
        plus, minus = (turns > 0).sum(), (turns < 0).sum()
        if not plus or not minus:
            continue
        count += plus+minus
        shifts = np.where(turns > 0, 1/plus, np.where(turns < 0, 1/minus, 0))
        xy[2*y, 2*x] += normals*(3/16*min(plus, minus)*shifts[:, None])
        mid = ring+nxt
        polygon = np.stack([xy[2*y, 2*x], xy[mid[:, 1], mid[:, 0]]], axis=1).reshape(-1, 2)
        close(signed_area(polygon), signed_area(ring), 1e-9)
    return xy, int(count), len(loops)


def assemble(ref, solid, xy, factor):
    ny, nx = np.array(solid.shape)*factor
    mask = solid.repeat(factor, 0).repeat(factor, 1).ravel()
    ids = np.arange((nx+1)*(ny+1)).reshape(ny+1, nx+1)
    nodes = ids[:-1, :-1].reshape(-1, 1) + [0, 1, nx+2, nx+1]
    points = xy.reshape(-1, 2)[nodes]
    quality = min(geometry(points, s, t)[0].min() for s in (0, 1) for t in (0, 1))*factor**2
    assert quality >= .025
    points = points[mask]
    dofs = (2*nodes[mask, :, None]+[0, 1]).reshape(-1, 8)
    d = np.array([[1., .3, 0], [.3, 1., 0], [0, 0, .35]])/.91
    ke = np.zeros((len(points), 8, 8))
    area = 0.
    rule = .5 + np.array([-1, 1])/np.sqrt(12.)
    for s in rule:
        for t in rule:
            det, b = geometry(points, s, t)
            ke += b.transpose(0, 2, 1)@d@b*det[:, None, None]/4
            area += det.sum()/4
    close(area, solid.sum(), 1e-8)
    size = ids.size*2
    k = coo_matrix((ke.ravel(), (dofs.repeat(8, 1).ravel(), np.tile(dofs, (1, 8)).ravel())),
                   shape=(size, size)).tocsc()
    fixed = np.zeros((ny+1, nx+1, 2), bool)
    fixed[::factor, ::factor] = ref.fixed.reshape(ref.ny+1, ref.nx+1, 2)
    for line in (fixed[0], fixed[-1], fixed[:, 0], fixed[:, -1]):
        for j in range(1, factor):
            line[j::factor] = line[:-factor:factor] & line[factor::factor]
    f = np.zeros((ny+1, nx+1, 2, ref.f.shape[1]))
    f[::factor, ::factor] = ref.f.reshape(ref.ny+1, ref.nx+1, 2, -1)
    f = f.reshape(size, -1)
    free = np.zeros(size, bool)
    free[dofs] = True
    free &= ~fixed.ravel()
    u = np.zeros_like(f)
    u[free] = splu(k[free][:, free]).solve(f[free])
    assert (np.linalg.norm((k@u-f)[free], axis=0)/np.linalg.norm(f[free], axis=0)).max() <= 1e-8
    work = f.T@u
    b = geometry(points, .5, .5)[1]
    return dict(quality=quality, area=area, dofs=dofs, mask=mask, free=free, forces=f, u=u,
                work=(work+work.T)/2, k=k, ke=ke, tensor=d@b@u[dofs])


def check_grid(ref, grid, xy, q, key):
    fields(q, "xy area quality displacements envelope center critical direction residual work_error balance")
    close(vector(q, 'xy', xy.size), xy.ravel(), 1e-12)
    close(q['area'], grid['area'], 1e-8)
    close(q['quality'], grid['quality'], 1e-10)
    f, u, free = grid['forces'], grid['u'], grid['free']
    m = f.shape[1]
    assert type(q['displacements']) is list and len(q['displacements']) == m
    actual = np.column_stack([vector({'u': row}, 'u', len(f)) for row in q['displacements']])
    assert actual.shape == u.shape and not actual[~free].any()
    ref.gate(key+'_u_rel', (np.linalg.norm(actual-u, axis=0)/np.linalg.norm(u, axis=0)).max())
    env = q['envelope']
    fields(env, "compliance coefficients upper eigen_residual")
    c = np.linalg.eigvalsh(grid['work'])[-1]
    ref.gate(key+'_work_rel', abs(number(env, 'compliance')/c-1))
    assert env['compliance'] <= number(env, 'upper') <= env['compliance']*(1+1e-9)
    assert 0 <= number(env, 'eigen_residual') <= 1e-10
    a = vector(env, 'coefficients', m)
    b = vector(q, 'direction', m)
    close(a@a, 1., 1e-10)
    close(b@b, 1., 1e-10)
    close(a@grid['work']@a/c, 1.)
    # Recompute the eigenpair on the exported displacement basis as
    # well as on the sparse reference. This detects a bad direction
    # even when two principal works are nearly equal.
    matrix = f.T@actual
    matrix = (matrix+matrix.T)/2
    ref.gate(key+'_eigenpair_rel', np.linalg.norm(matrix@a-env['compliance']*a)/c, 1e-9)
    ref.gate(key+'_upper_deficit', max(0., 1-env['upper']/np.linalg.eigvalsh(matrix)[-1]), 1e-12)
    stresses = np.zeros(len(grid['mask']))
    stresses[grid['mask']] = np.linalg.svd(ROOT@grid['tensor'], compute_uv=False)[:, 0]
    center = vector(q, 'center', len(stresses))
    assert (center >= 0).all() and not center[~grid['mask']].any()
    ref.gate(key+'_center_abs', np.max(abs(center-stresses)), 1e-7)
    i = q['critical']
    assert type(i) is int and i == center.argmax()
    close(np.linalg.norm(ROOT@grid['tensor'][grid['mask'][:i].sum()]@b), stresses.max(), 1e-7)
    for metric, lim in [('residual', 1e-8), ('balance', 1e-8), ('work_error', 1e-7)]:
        assert 0 <= number(q, metric) <= lim
    for direction in [*np.eye(m), a, b]:
        force = f@direction
        v = actual@direction
        internal = grid['k']@v
        r = internal-force
        ref.gate(key+'_residual', np.linalg.norm(r[free])/np.linalg.norm(force[free]))
        ref.gate(key+'_work_gap', abs((v@internal)/(v@force)-1), 1e-7)
        r[free] = 0
        fx, fy = (r+force).reshape(-1, 2).T
        x, y = xy.reshape(-1, 2).T
        ref.gate(key+'_balance', max(abs(fx.sum()), abs(fy.sum()),
                 abs(x@fy-y@fx)/max(ref.nx, ref.ny))/abs(force).sum())


class CutReference(Stress):
    def __init__(self, report):
        self.init_solid(report, report['coarse'])


def junctions(mask):
    a = mask.astype(int)
    return set(zip(*np.where(abs(a[1:, 1:]+a[:-1, :-1]-a[1:, :-1]-a[:-1, 1:]) == 2)))


def replay(report, ref):
    nx, ny = ref.nx, ref.ny
    state = vector(report, 'original', nx*ny, lambda v: type(v) is bool, bool).copy()
    locks = report['problem']['mask']
    assert all(not lock or v == (lock == 2) for v, lock in zip(state, locks))
    assert state.sum() == ref.solid.sum() and ref.invalid(state) is None
    y, x = np.indices((ny+1, nx+1))
    xy = np.stack([x, y], axis=2)
    def check(expected):
        g = assemble(ref, state.reshape(ny, nx), xy, 1)
        close(expected/np.linalg.eigvalsh(g['work'])[-1], 1.)
        return ref.weights@g['work'].diagonal()
    initial = number(report, 'original_peak')
    if report['exchanges']:
        check(initial)
    else:
        close(initial/report['coarse']['envelope']['compliance'], 1., 1e-12)
    before = junctions(state.reshape(ny, nx))
    assert len(before) <= 16
    last = initial
    assert type(report['exchanges']) is list
    for move in report['exchanges']:
        fields(move, "in_cell out_cell peak compliance residual")
        i, j = move['in_cell'], move['out_cell']
        assert all(type(e) is int and 0 <= e < len(state) and locks[e] == 0 for e in (i, j))
        assert not state[i] and state[j]
        state[i], state[j] = True, False
        window = np.pad(state.reshape(ny, nx), 1)[j//nx:j//nx+3, j%nx:j%nx+3]
        parts = label(window)[0]
        adjacent = parts[[0, 1, 1, 2], [1, 0, 2, 1]]
        assert len(set(adjacent)-{0}) == 1
        assert move['peak'] <= min(last*1.02, initial*1.05)
        last = move['peak']
        after = junctions(state.reshape(ny, nx))
        assert after < before and ref.invalid(state) is None
        assert any(i in (a, a+1, a+nx, a+nx+1) for a in (y*nx+x for y, x in before-after))
        before = after
        close(check(number(move, 'peak'))/number(move, 'compliance'), 1.)
        assert 0 <= number(move, 'residual') <= 1e-8
    assert not before and np.array_equal(state, ref.solid)


def verify(report, extra=False):
    report = {'rounded': None, **report}
    fields(report, "problem original original_peak exchanges solid coarse fine rounded moved gap")
    ref = CutReference(report)
    nx, ny = ref.nx, ref.ny
    assert 2*nx <= 240 and 2*ny <= 120 and 4*nx*ny <= 12000 and min(nx, ny) <= 36
    replay(report, ref)
    solid = ref.solid.reshape(ny, nx)
    y, x = np.indices((2*ny+1, 2*nx+1))
    regular = np.stack([x, y], axis=2)/2
    rounded, count, loops = smooth(ref, regular, solid, np.array(report['problem']['mask']).reshape(ny, nx))
    assert type(report['moved']) is int and count == report['moved']
    assert (report['rounded'] is None) == (count == 0)
    fine = assemble(ref, solid, regular, 2)
    check_grid(ref, fine, regular, report['fine'], 'fine')
    if count:
        check_grid(ref, assemble(ref, solid, rounded, 2), rounded, report['rounded'], 'rounded')
    gap = report['gap']
    fields(gap, "direction coarse_work fine_work contribution total closure residual")
    a = vector(gap, 'direction', ref.f.shape[1])
    close(a@a, 1., 1e-10)
    matrix = ref.f.T@ref.u
    delta = fine['work']-(matrix+matrix.T)/2
    largest = np.linalg.eigvalsh(delta)[-1]
    u, v = ref.u@a, fine['u']@a
    coarse_work, fine_work = a@matrix@a, a@fine['work']@a
    close(number(gap, 'coarse_work')/coarse_work, 1.)
    close(number(gap, 'fine_work')/fine_work, 1.)
    assert 0 <= number(gap, 'residual') <= 1e-8 and 0 <= number(gap, 'closure') <= 1e-8
    assert number(gap, 'total') >= 0
    # Check equilibrium again for the gap direction, which is generally
    # different from either of the two principal work directions.
    f = fine['forces']@a
    r = fine['k']@(np.asarray(report['fine']['displacements']).T@a)-f
    ref.gate('gap_fine_residual', np.linalg.norm(r[fine['free']])/np.linalg.norm(f[fine['free']]))
    f = ref.f[ref.free]@a
    ref.gate('gap_coarse_residual', np.linalg.norm(ref.k@(ref.exported[ref.free]@a)-f)/np.linalg.norm(f))
    ref.gate('gap_spectrum_rel', abs(largest-number(gap, 'total'))/fine_work)
    ref.gate('gap_mode_rel', abs(largest-a@delta@a)/fine_work)
    diff = (v-expand(u.reshape(ny+1, nx+1, 2)).ravel())[fine['dofs']]
    local = np.zeros(4*nx*ny)
    local[fine['mask']] = np.einsum('ei,eij,ej->e', diff, fine['ke'], diff)
    parent = local.reshape(ny, 2, nx, 2).sum(axis=(1, 3)).ravel()
    exported = vector(gap, 'contribution', nx*ny)
    assert (exported >= 0).all() and not exported[~ref.solid].any()
    ref.gate('gap_cell_abs', np.max(abs(exported-parent)), 1e-7)
    ref.gate('gap_sum_rel', abs(exported.sum()-gap['total'])/fine_work, 1e-10)
    closure = abs(gap['total']-gap['fine_work']+gap['coarse_work'])/gap['fine_work']
    close(gap['closure'], closure, 1e-12)
    out = dict(loops=loops, moved=count, gap=largest, maxima=ref.maxima)
    if extra:
        # Extra sparse verification only. Freeze the exact polygon, including
        # displaced corner sites, before subdividing each child a second time.
        out['quarter_work'], out['quarter_peak'] = {}, {}
        for name, xy in [('fine', regular), ('rounded', rounded)]:
            if name == 'rounded' and not count:
                continue
            grid = assemble(ref, solid, expand(xy), 4)
            out['quarter_work'][name] = np.linalg.eigvalsh(grid['work'])[-1]
            out['quarter_peak'][name] = np.linalg.svd(ROOT@grid['tensor'], compute_uv=False)[:, 0].max()
            del grid
    return out


def mutate(report):
    gap, q = report['gap'], report['fine']
    trials = [(report, 'original_peak'), (report['original'], 0), (report, 'moved'), (q, 'area'), (q, 'quality'), (q['xy'], 1), (q['displacements'][0], 1),
              (q['envelope'], 'compliance'), (q['direction'], 0), (q['center'], 0), (q, 'balance'),
              (q, 'work_error'), (gap, 'residual'), (gap, 'coarse_work'), (gap, 'fine_work'),
              (gap, 'total'), (gap, 'closure'), (gap['direction'], 0), (gap['contribution'], 0)]
    if report.get('rounded'):
        v = report['rounded']
        trials += [(v['xy'], 2), (v['center'], 1), (v['displacements'][0], 2), (v, 'residual')]
    if report['exchanges']:
        move = report['exchanges'][0]
        trials += [(move, 'out_cell'), (move, 'in_cell'), (move, 'peak')]
    for obj, key in trials:
        value = obj[key]
        obj[key] = value+1
        try:
            verify(report)
        except (ValueError, AssertionError):
            pass
        else:
            raise ValueError(f"undetected change to {key}")
        finally:
            obj[key] = value
    # Exercise zero-valued entries that a permissive numeric conversion
    # might otherwise accept as booleans or non-finite coordinates.
    for obj, key, invalid in [(q['xy'], 0, False), (q['xy'], 0, float('nan')),
                              (q['displacements'][0], 0, False), (report, 'exchanges', {})]:
        old = obj[key]
        obj[key] = invalid
        try:
            verify(report)
        except (ValueError, AssertionError):
            pass
        else:
            raise ValueError(f"undetected invalid field {key}")
        finally:
            obj[key] = old
    print(f"Rejected {len(trials)+4} altered solid remesh reports")




def simplify_ring(pts, tol=1e-12):
    out = []
    for p in pts:
        if not out or np.linalg.norm(p - out[-1]) > tol:
            out.append(p)
    if len(out) > 1 and np.linalg.norm(out[-1] - out[0]) <= tol:
        out.pop()
    kept = []
    n = len(out)
    for i in range(n):
        a, b, c = out[(i - 1) % n], out[i], out[(i + 1) % n]
        if abs((b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0])) > tol:
            kept.append(b)
    return np.array(kept)


def parse_svg_rings(svg_text, nx, ny):
    text = svg_text.strip()
    prefix = f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {nx} {ny}"><path fill="#073c45" fill-rule="evenodd" d="'
    suffix = '"/></svg>'
    assert text.startswith(prefix) and text.endswith(suffix), "unexpected rounded SVG wrapper"
    d = text[len(prefix):-len(suffix)]
    subpaths = re.findall(r"M[^MZ]+Z", d)
    assert "".join(subpaths) == d and subpaths, "malformed SVG path data"
    parsed = []
    for sp in subpaths:
        tokens = re.findall(r"[ML]|-?(?:\d+\.?\d*|\.\d+)", sp[:-1])
        pts = []
        i = 0
        while i < len(tokens):
            assert tokens[i] in ("M", "L")
            pts.append([float(tokens[i + 1]), float(tokens[i + 2])])
            i += 3
        assert len(pts) >= 3
        parsed.append(np.array(pts))
    return parsed


def ring_matches(a, b, tol=1e-6):
    if len(a) != len(b):
        return False
    n = len(a)
    for candidate in (b, b[::-1]):
        for shift in range(n):
            if np.max(np.abs(a - np.roll(candidate, shift, axis=0))) <= tol:
                return True
    return False


def check_svg(svg_text, nx, ny, solid, rounded_xy):
    parsed = parse_svg_rings(svg_text, nx, ny)
    expected = []
    for ring in rings(solid):
        nxt = np.roll(ring, -1, 0)
        mid = ring + nxt
        poly = np.stack([rounded_xy[2 * ring[:, 1], 2 * ring[:, 0]], rounded_xy[mid[:, 1], mid[:, 0]]], axis=1).reshape(-1, 2)
        expected.append(simplify_ring(poly))
    assert len(parsed) == len(expected), f"ring count mismatch: {len(parsed)} vs {len(expected)}"
    used = [False] * len(expected)
    for actual in parsed:
        hit = False
        for i, ref in enumerate(expected):
            if not used[i] and ring_matches(actual, ref, 1e-6):
                used[i] = True
                hit = True
                break
        assert hit, "SVG ring does not match independent rounded polygon"
    area = sum(signed_area(r) for r in parsed)
    close(area, float(solid.sum()), 1e-5)
    return dict(rings=len(parsed), area=float(area))


def mutate_svg(svg_text, nx, ny, solid, rounded_xy):
    text = svg_text.strip()
    trials = []
    m = re.search(r"(-?\d+\.\d+)", text)
    assert m is not None
    trials.append(text[:m.start()] + str(float(m.group(1)) + 0.05) + text[m.end():])
    trials.append(text.replace(' fill-rule="evenodd"', '', 1))
    m2 = re.search(r"M[^MZ]+Z", text)
    assert m2 is not None and text.count("M") >= 2
    trials.append(text[:m2.start()] + text[m2.end():])
    for bad in trials:
        try:
            check_svg(bad, nx, ny, solid, rounded_xy)
        except (ValueError, AssertionError):
            pass
        else:
            raise ValueError("undetected change to rounded SVG")
    print(f"Rejected {len(trials)} altered rounded SVG files")


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('report', type=Path)
    parser.add_argument('--svg', type=Path)
    parser.add_argument('--extra', action='store_true')
    parser.add_argument('--mutate', action='store_true')
    args = parser.parse_args()
    data = json.loads(args.report.read_text(), object_pairs_hook=unique_fields)
    result = verify(data, args.extra)
    if args.svg:
        nx, ny = data['problem']['nx'], data['problem']['ny']
        solid = np.array(data['solid'], bool).reshape(ny, nx)
        rounded_xy = np.array(data['rounded']['xy'], float).reshape(2 * ny + 1, 2 * nx + 1, 2)
        svg_text = args.svg.read_text(encoding='utf-8')
        result['svg'] = check_svg(svg_text, nx, ny, solid, rounded_xy)
        if args.mutate:
            mutate_svg(svg_text, nx, ny, solid, rounded_xy)
    print(json.dumps(result, allow_nan=False))
    if args.mutate:
        mutate(data)
