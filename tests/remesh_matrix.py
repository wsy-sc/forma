"""Recheck all 24 fixed two-load designs after the default budget and swap policy."""
from collections import Counter
import json
from statistics import median

from holdout import MATRIX, problem
from remesh import verify
from sweep import batch


def evaluate(case):
    p = problem(*case)
    path = batch(p, 'refine')
    if 'error' in path:
        assert path['error'] in ('iteration limit reached', 'no verified cut within budget',
                                 'no checked boundary removal found within the search limit',
                                 'refinement requires more than 128 removals')
        return dict(case=case, state='no_source', reason=path['error'])
    solid = path['initial'].copy()
    for i in path['removed']:
        solid[i] = False
    for step in path['swaps']:
        solid[step['out_cell']], solid[step['in_cell']] = False, True
    row = dict(case=case, cells=sum(solid))
    r = batch(dict(problem=p, solid=solid), 'remesh-solid')
    if 'error' in r:
        assert r['error'] == 'pinched boundary at a grid node'
        # Verify any reported pinch against the original four incident cells.
        w = p['nx']
        assert any(solid[i] == solid[i+w+1] != solid[i+1] == solid[i+w]
                   for i in range(len(solid)-w-1) if i % w < w-1)
        r = batch(dict(problem=p, solid=solid), 'remesh-repair')
        if 'error' in r:
            assert r['error'] == 'no legal equal-area junction repair found'
            return dict(row, state='unresolved')
        assert r['exchanges']
    row['swaps'] = len(r['exchanges'])
    assert r['problem'] == p and r['original'] == solid
    assert r['original_peak'] == path['finish']['envelope']['compliance']
    checked = verify(r, extra=True)
    row.update(repair_pct=100*(r['coarse']['envelope']['compliance']/r['original_peak']-1), moved=r['moved'], gap=r['gap']['total'], closure=r['gap']['closure'],
               max_cell_error=checked['maxima']['gap_cell_abs'])
    if not r['moved']:
        return dict(row, state='fixed')
    a, b = (r[name]['envelope']['compliance'] for name in ('fine', 'rounded'))
    q = checked['quarter_work']
    change = 100*(b/a-1)
    extra = 100*(q['rounded']/q['fine']-1)
    peak = checked['quarter_peak']
    return dict(row, state='lower' if extra < -1e-6 else 'higher' if extra > 1e-6 else 'tied',
                half_pct=change, quarter_pct=extra,
                half_peak_pct=100*(max(r['rounded']['center'])/max(r['fine']['center'])-1),
                quarter_peak_pct=float(100*(peak['rounded']/peak['fine']-1)),
                fine_peak_growth_pct=100*(peak['fine']/max(r['fine']['center'])-1),
                rounded_peak_growth_pct=100*(peak['rounded']/max(r['rounded']['center'])-1))


def summarize(rows):
    counts = Counter(r['state'] for r in rows)
    changed = [r for r in rows if 'quarter_pct' in r]
    summary = dict(total=len(rows), counts=counts,
                   half_peak_higher=sum(r['half_peak_pct'] > 1e-6 for r in changed),
                   quarter_peak_higher=sum(r['quarter_peak_pct'] > 1e-6 for r in changed),
                   peak_reversals=sum(r['quarter_peak_pct']*r['half_peak_pct'] < 0 for r in changed),
                   repaired=sum(bool(r.get('swaps')) for r in rows),
                   repairs_with_higher_work=sum(r.get('repair_pct', 0) > 1e-6 for r in rows),
                   exchanges=sum(r.get('swaps', 0) for r in rows),
                   max_repair_pct=max(r.get('repair_pct', 0) for r in rows),
                   max_cell_error=max(r.get('max_cell_error', 0) for r in rows),
                   median_half_pct=median(r['half_pct'] for r in changed) if changed else None,
                   median_quarter_pct=median(r['quarter_pct'] for r in changed) if changed else None)
    return dict(summary=summary, rows=rows)


if __name__ == '__main__':
    print(json.dumps(summarize([evaluate(case) for case in MATRIX]), indent=2, allow_nan=False))
