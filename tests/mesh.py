"""Rebuild fitted panels from their masks and solve in physical coordinates."""
import argparse
import json
from pathlib import Path

import numpy as np
from scipy.ndimage import label, map_coordinates
from scipy.sparse import coo_matrix
from scipy.sparse.linalg import splu

if not __debug__:
    raise RuntimeError("Checks require assertions")


def unique(items):
    result = dict(items)
    assert len(items) == len(result)
    return result


def numbers(values):
    a = np.asarray(values)
    assert a.dtype.kind in 'fiu' and np.isfinite(a).all()
    return a


def close(actual, expected, tol=1e-8):
    a, b = numbers(actual), np.asarray(expected)
    assert a.shape == b.shape and np.max(abs(a-b)) <= tol, (a.shape, b.shape, np.max(abs(a-b)))


def fitted(solid):
    """Construct each void component separately. Evaluate splines with SciPy."""
    ny, nx = solid.shape
    y, x = np.indices((2*ny+1, 2*nx+1))
    xy = np.stack((x, y), axis=-1)/2
    boundary = np.zeros(x.shape, bool)
    regions, count = label(~solid)
    assert count and label(solid)[1] == 1
    for component in range(1, count+1):
        rows, cols = np.nonzero(regions == component)
        # Oriented cell boundaries cancel on interior pairs.
        edges = set()
        for j, i in zip(rows, cols):
            v = [(i, j), (i+1, j), (i+1, j+1), (i, j+1)]
            for a, b in zip(v, v[1:]+v[:1]):
                if (b, a) in edges:
                    edges.remove((b, a))
                else:
                    edges.add((a, b))
        links = dict(edges)
        assert len(links) == len(edges)
        loop = [min(links)]
        while links:
            loop.append(links.pop(loop[-1]))
        assert loop[0] == loop[-1]
        raw = np.array(loop[:-1])
        ctrl = .75*raw + .125*(np.roll(raw, 1, 0) + np.roll(raw, -1, 0))
        knots = np.arange(0, len(raw), .5)[None, :]
        curve = np.stack([map_coordinates(column, knots, mode='grid-wrap',
                          order=3, prefilter=False) for column in ctrl.T], axis=-1)
        after = np.roll(curve, -1, 0)
        cross = curve[:, 0]*after[:, 1] - curve[:, 1]*after[:, 0]
        center = cross@(curve+after)/(3*cross.sum())
        original = np.array([cols.mean(), rows.mean()])+.5
        curve = original + (curve-center)*np.sqrt(2*len(rows)/cross.sum())
        pos = np.repeat(raw, 2, 0)
        i, j = (pos+np.roll(pos, -1, 0)).T
        assert not boundary[j, i].any()
        xy[j, i], boundary[j, i] = curve, True
    for j, i in zip(*np.where((x % 2 == 1) & (y % 2 == 0) & ~boundary)):
        xy[j, i] = (xy[j, i-1]+xy[j, i+1])/2
    for j, i in zip(*np.where((y % 2 == 1) & ~boundary)):
        xy[j, i] = (xy[j-1, i]+xy[j+1, i])/2
    return xy/ny


def geometry(xy, s, t):
    # dN/d(s,t) and physical Jacobians, batched over all cells.
    d = np.array([[t-1, 1-t, t, -t], [s-1, -s, s, 1-s]])
    jac = d@xy
    det = np.linalg.det(jac)
    assert np.min(det) > 0
    dx, dy = (np.linalg.inv(jac)@d).transpose(1, 0, 2)
    b = np.zeros((len(xy), 3, 8))
    b[:, 0, ::2] = b[:, 2, 1::2] = dx
    b[:, 1, 1::2] = b[:, 2, ::2] = dy
    return det, b


def check_level(q, mask, coords, prev, errors):
    ny, nx = mask.shape
    assert (q['nx'], q['ny']) == (nx, ny)
    close(q['xy'], coords.ravel(), 2e-12)
    ids = np.arange((ny+1)*(nx+1)).reshape(ny+1, nx+1)
    nodes = ids[:-1, :-1].reshape(-1, 1) + [0, 1, nx+2, nx+1]
    points = coords.reshape(-1, 2)[nodes]
    quality = min(geometry(points, s, t)[0].min() for s in (0, 1) for t in (0, 1))*ny**2
    close(q['quality'], quality, 1e-10)
    assert quality >= .025
    active = mask.ravel()
    dofs = (2*nodes[active, :, None]+[0, 1]).reshape(-1, 8)
    d = np.array([[1., .3, 0], [.3, 1., 0], [0, 0, .35]])/.91
    k = np.zeros((len(dofs), 8, 8))
    area = 0.
    rule = .5 + np.array([-1, 1])/np.sqrt(12.)
    for s in rule:
        for t in rule:
            det, b = geometry(points[active], s, t)
            k += b.transpose(0, 2, 1)@d@b*det[:, None, None]/4
            area += det.sum()/4
    close(q['area'], area, 1e-10)
    close(area, mask.sum()/ny**2, 1e-10)
    size = ids.size*2
    K = coo_matrix((k.ravel(), (dofs.repeat(8, 1).ravel(), np.tile(dofs, (1, 8)).ravel())),
                   shape=(size, size)).tocsc()
    left = (2*ids[:, 0, None]+[0, 1]).ravel()
    free = np.setdiff1d(np.unique(dofs), left)
    f = np.zeros((size, 2))
    for node in (ids[:-1, -1], ids[1:, -1]):
        f[2*node+1, 0] += .5/ny
        f[2*node, 1] += .5/ny
    u = np.zeros_like(f)
    u[free] = splu(K[free][:, free]).solve(f[free])
    actual = numbers(q['displacement']).T
    assert actual.shape == u.shape and np.all(actual[np.setdiff1d(np.arange(size), free)] == 0)
    du = (np.linalg.norm(u-actual, axis=0)/np.linalg.norm(u, axis=0)).max()
    assert du < 1e-8
    work = f.T@u
    env = q['envelope']
    largest = np.linalg.eigvalsh((work+work.T)/2)[-1]
    dc = abs(env['compliance']/largest-1)
    assert dc < 1e-8 and 0 <= env['eigen_residual'] <= 1e-10
    assert env['compliance'] <= env['upper'] <= env['compliance']*(1+1e-9)
    metric = np.array([[1., -.5, 0], [-.5, 1., 0], [0, 0, 3.]])
    b = geometry(points[active], .5, .5)[1]
    tensor = (d@b@u[dofs])[:, :, 0]
    center = np.zeros(nx*ny)
    center[active] = np.sqrt(((tensor@metric)*tensor).sum(axis=1))
    close(q['center'], center, 1e-7)
    # Extract physical interfaces independently of the report edge list.
    around = np.stack([np.roll(mask, shift, axis) for shift, axis in
                       [(1, 0), (-1, 1), (-1, 0), (1, 1)]], axis=-1)
    edges = np.flatnonzero(mask[:, :, None] & ~around)
    close(q['edges'], edges, 0)
    boundary = np.zeros((len(edges), 3, 2))
    for side, (s, t) in enumerate([(.5, 0), (1, .5), (.5, 1), (0, .5)]):
        choose = edges % 4 == side
        cells = edges[choose]//4
        b = geometry(points[cells], s, t)[1]
        values = u.reshape(-1, 2, 2)[nodes[cells]].reshape(-1, 8, 2)
        boundary[choose] = d@b@values
    gram = boundary.transpose(0, 2, 1)@metric@boundary
    rim = np.sqrt(np.linalg.eigvalsh(gram)[:, -1])
    close(q['rim'], rim, 1e-7)
    close(q['peak'], rim.max(), 1e-7)
    critical = q['critical']
    assert type(critical) is int and 0 <= critical < len(edges)
    close(q['peak'], q['rim'][critical], 1e-12)
    a, b = numbers(env['coefficients']), numbers(q['direction'])
    close(a@work@a/largest, 1.)
    close(np.sqrt(b@gram[critical]@b), q['peak'], 1e-7)
    assert len(q['checks']) == 4
    for direction, chk in zip([np.array([1., 0]), np.array([0., 1]), a, b], q['checks']):
        close(direction@direction, 1., 1e-10)
        force, disp = f@direction, actual@direction
        r = K@disp-force
        residual = np.linalg.norm(r[free])/np.linalg.norm(force)
        assert residual < 1e-8 and 0 <= chk['residual'] <= 1e-8
        close(chk['reaction'], r[left])
        close(chk['moment'], .5*direction[1]-nx/ny*direction[0])
        close(chk['compliance']/(force@disp), 1.)
        close(chk['energy']/(disp@(K@disp)), 1.)
        assert abs(chk['energy']/chk['compliance']-1) <= 1e-7
    if prev is None:
        assert q.get('change') is None
    else:
        close(q['change'], [largest/prev[0]-1, rim.max()/prev[1]-1])
    errors[:] = np.maximum(errors, [dc, du, np.max(abs(q['center']-center)),
                                    np.max(abs(q['rim']-rim)), max(c['residual'] for c in q['checks'])])
    return largest, rim.max()


def verify(data):
    p = data['input']
    nx, ny, levels = p['nx'], p['ny'], p['levels']
    assert all(type(v) is int for v in (nx, ny, levels)) and levels in (2, 3)
    assert 3 <= nx <= 240 >> levels and 3 <= ny <= 120 >> levels
    assert nx*ny*4**levels <= 12000 and min(nx, ny)*2**levels <= 72
    mask = np.array(p['solid'])
    assert mask.dtype == bool and mask.shape == (nx*ny,)
    mask = mask.reshape(ny, nx)
    assert mask[[0, -1]].all() and mask[:, [0, -1]].all()
    base = fitted(mask)
    errors = np.zeros(5)
    for name in ('stepped', 'fitted'):
        prev = None
        assert len(data[name]) == levels
        for j, q in enumerate(data[name]):
            scale = 2 << j
            y, x = np.indices((ny*scale+1, nx*scale+1))
            if name == 'stepped':
                coords = np.stack((x, y), axis=-1)/(ny*scale)
            else:
                coords = np.stack([map_coordinates(c, [2*y/scale, 2*x/scale], order=1)
                                   for c in base.transpose(2, 0, 1)], axis=-1)
            prev = check_level(q, mask.repeat(scale, 0).repeat(scale, 1), coords, prev, errors)
    return errors


def mutate(data):
    # Change one field at a time on the first level, including the input.
    q = data['stepped'][0]
    trials = [(data['input']['solid'], 0), (q['xy'], 60), (q['displacement'][0], 13),
              (q['checks'][0], 'residual'), (q['checks'][2], 'energy'),
              (q['checks'][3]['reaction'], 2), (q['checks'][1], 'moment'),
              (q['envelope'], 'compliance'), (q, 'area'), (q, 'quality'),
              (q['direction'], 0), (q['center'], 4), (q['rim'], 0), (q['edges'], 1),
              (q, 'peak'), (data['stepped'][1]['change'], 1), (data['fitted'][0]['xy'], 1)]
    for obj, key in trials:
        original = obj[key]
        obj[key] = not original if type(original) is bool else original+.1
        try:
            verify(data)
        except AssertionError:
            pass
        else:
            raise ValueError(f"Undetected change to {key}")
        finally:
            obj[key] = original
    print(f"Rejected {len(trials)} altered mesh reports")


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('report', type=Path)
    parser.add_argument('--mutate', action='store_true')
    args = parser.parse_args()
    report = json.loads(args.report.read_text(), object_pairs_hook=unique)
    print('Mesh maxima (relative work, relative displacement, absolute center, absolute rim, residual):',
          *verify(report))
    if args.mutate:
        mutate(report)
