'use strict';
// Removed-only states can exceed the budget. The first selectable state
// follows the complete repair. Geometry exports always use the last one.
const openRefinement = (() => {
  const modal = $('refine'),
    canvas = $('refineCanvas'),
    put = (id, t) => ($(id).textContent = t);
  let source, result, job, exporter, mode, at, total;
  function dispose() {
    job?.terminate();
    exporter?.terminate();
    job = exporter = result = source = null;
  }
  modal.onclose = () => {
    if (!modal.open) dispose();
  };
  $('closeRefine').onclick = () => modal.close();
  function status(t) {
    $('refineBody').hidden = true;
    $('refineWait').hidden = false;
    put('refineWait', t);
  }
  function maskAt(n) {
    const s = result.initial.slice();
    for (const i of result.removed) s[i] = false;
    for (const m of result.swaps.slice(0, n)) {
      s[m.out_cell] = false;
      s[m.in_cell] = true;
    }
    return s;
  }
  const peak = (n) => (n ? result.swaps[n - 1].peak : result.feasible.envelope.compliance);
  function showResults() {
    const { start, feasible, finish, swaps, removed, initial, problem: p } = result;
    const budget = Math.floor(initial.length * p.budget + 1e-9);
    const count = initial.filter(Boolean).length;
    total = count - removed.length;
    const finalMask = maskAt(swaps.length);
    if (
      total !== Math.min(count, budget) ||
      finalMask.filter(Boolean).length !== total ||
      finalMask.some((on, i) => (p.mask[i] === 1 && on) || (p.mask[i] === 2 && !on))
    )
      throw Error('材料或掩膜不一致');
    put('refineUsed', total + ' / ' + budget + ' 格');
    put(
      'refineDrop',
      ((1 - finish.envelope.compliance / feasible.envelope.compliance) * 100).toFixed(2) + '%',
    );
    put('refineFrom', '起点 ' + count + ' 格');
    put('refineTo', '合格 ' + total + ' 格');
    put('refineOriginal', start.envelope.compliance.toFixed(3));
    put('refineFeasible', feasible.envelope.compliance.toFixed(3));
    put('refineFinal', finish.envelope.compliance.toFixed(3));
    $('refineR').innerHTML = engineering(Math.max(finish.residual, finish.mixed_residual));
    put('refineBadge', '减去 ' + removed.length + ' 格　·　交换 ' + swaps.length + ' 次');
    $('swapTrack').replaceChildren();
    for (let i = 0; i <= swaps.length; i++) {
      const b = document.createElement('button');
      b.setAttribute('aria-label', i ? '第 ' + i + ' 次交换' : '首个合格实体');
      b.textContent = i ? '第 ' + i + ' 步' : '合格';
      b.title = '最不利柔顺度 ' + peak(i).toFixed(4);
      b.onclick = () => select(0, i);
      $('swapTrack').append(b);
    }
    $('refineWait').hidden = true;
    $('refineBody').hidden = false;
    select(0, swaps.length);
  }
  function select(view, n) {
    if (!result) return;
    mode = view;
    at = view === 0 ? n : result.swaps.length;
    toggleGroup('refineViews', mode);
    all('#swapTrack button').forEach((b, i) => b.setAttribute('aria-pressed', i === at));
    const m = result.swaps[at - 1],
      xy = (i) => '(' + (i % source.nx) + ', ' + Math.floor(i / source.nx) + ')';
    put('swapLabel', '最不利柔顺度 ' + peak(at).toFixed(3));
    put('refineFocus', at ? '第 ' + at + ' 步　' + xy(m.out_cell) + ' → ' + xy(m.in_cell) : '首个预算内实体');
    put(
      'refineNote',
      at
        ? '移出一格，补入一格。本步柔顺度降低 ' +
            (peak(at - 1) - peak(at)).toPrecision(4) +
            '，总量保持 ' +
            total +
            ' 格。'
        : '先移除 ' +
            result.removed.length +
            ' 格，使实体满足预算。' +
            (result.swaps.length ? '点击下方步骤查看变化。' : '本次局部搜索未发现合格交换。'),
    );
    draw();
  }
  buttons('refineViews', (id) => select(id, at));
  function draw() {
    if (!result || !modal.open || $('refineBody').hidden) return;
    const solid = maskAt(at);
    put('refineCount', total + ' 格');
    drawSolidModel(
      canvas,
      source,
      { solid, contacts: [], result: result.finish },
      mode > 1 ? mode - 1 : 0,
      2,
      $('refineLegend'),
      ({ g, x, y, scale, circle }) => {
        if (mode !== 0) return;
        // Show net changes relative to the seed, not the total number of
        // edits. A later exchange can occupy a previously removed square.
        let added = 0,
          removed = 0;
        for (let i = 0; i < solid.length; i++) {
          if (solid[i] === result.initial[i]) continue;
          const left = x + (i % source.nx) * scale,
            top = y + Math.floor(i / source.nx) * scale;
          if (solid[i]) added++;
          else removed++;
          g.fillStyle = solid[i] ? '#ffc356' : '#e5705860';
          g.fillRect(left + 0.2, top + 0.2, scale - 0.4, scale - 0.4);
          if (!solid[i]) {
            g.beginPath();
            g.moveTo(left + 1, top + scale - 1);
            g.lineTo(left + scale - 1, top + 1);
            g.strokeStyle = '#ef9076';
            g.lineWidth = 1.1;
            g.stroke();
          }
        }
        const m = result.swaps[at - 1];
        if (m)
          for (const [i, color] of [
            [m.out_cell, '#ff876a'],
            [m.in_cell, '#ffce60'],
          ]) {
            const a = x + ((i % source.nx) + 0.5) * scale,
              b = y + (Math.floor(i / source.nx) + 0.5) * scale,
              radius = Math.max(scale * 0.87, 5);
            circle(a, b, radius, 'transparent', '#122c36', 4);
            circle(a, b, radius, 'transparent', color, 2.1);
          }
        $('refineLegend').innerHTML = '相对起点　<em></em>移除 ' + removed + '　<em></em>补入 ' + added;
      },
    );
  }
  new ResizeObserver(draw).observe(canvas);
  $('refineRemesh').onclick = () => {
    if (result) openRemesh(result.problem, maskAt(at), peak(at), '等量优化 · 第 ' + at + ' 步');
  };
  $('refineJSON').onclick = () => {
    if (result)
      save(
        JSON.stringify(result),
        'application/json',
        'json',
        'forma-refine-' + result.source_iteration,
        source,
      );
  };
  $('refineSVG').onclick = () => {
    if (!result) return;
    exporter?.terminate();
    const w = (exporter = new Worker(workerURL));
    w.onerror = () => {
      if (exporter === w) put('refineNote', '导出线程中断。');
    };
    w.onmessage = ({ data }) => {
      if (w !== exporter || !modal.open) return;
      w.terminate();
      exporter = null;
      if (data.type === 'error') return put('refineNote', data.message);
      save(
        new TextDecoder('utf-16le').decode(data.codes),
        'image/svg+xml',
        'svg',
        'forma-refined-' + result.source_iteration,
        source,
      );
    };
    w.postMessage({ type: 'solid', nx: source.nx, ny: source.ny, density: maskAt(result.swaps.length) });
  };
  return function (study, choice, original) {
    dispose();
    const c = study.cuts[choice];
    source = original;
    $('refineTitle').innerHTML = icon('move') + (c.within_budget ? '等量优化' : '预算修复与等量优化');
    put(
      'refineSource',
      '第 ' +
        study.source_iteration +
        ' 帧　·　ρ ≥ ' +
        Number(c.threshold.toPrecision(6)) +
        '　·　' +
        source.nx +
        ' × ' +
        source.ny,
    );
    status(c.within_budget ? '正在比较等量交换方案…' : '正在逐格减材并重解，达到预算后尝试等量交换…');
    modal.showModal();
    const w = (job = new Worker(workerURL));
    w.onerror = () => {
      if (w === job) status('计算线程中断，请返回重试。');
    };
    w.onmessage = ({ data }) => {
      if (w !== job || !modal.open) return;
      w.terminate();
      job = null;
      if (data.type === 'error')
        return status(
          data.message.includes('boundary removal')
            ? '本次搜索未找到满足预算的删减路径。请返回选择另一档阈值。'
            : message(data.message),
        );
      try {
        const r = JSON.parse(new TextDecoder('utf-16le').decode(data.codes));
        if (
          data.type !== 'refine' ||
          r.source_iteration !== study.source_iteration ||
          r.threshold !== c.threshold ||
          r.initial.length !== c.solid.length ||
          r.initial.some((x, i) => x !== c.solid[i]) ||
          r.density.length !== study.density.length ||
          r.density.some((v, i) => v !== study.density[i]) ||
          Math.abs(r.start.envelope.compliance / c.result.envelope.compliance - 1) > 1e-8
        )
          throw Error('当前帧与优化起点不符');
        result = r;
        showResults();
      } catch (e) {
        status('无法读取优化结果。' + e.message);
      }
    };
    w.postMessage({
      type: 'refine',
      nx: source.nx,
      ny: source.ny,
      model: study.problem,
      iteration: study.source_iteration,
      density: study.density,
      threshold: c.threshold,
      limit: 6,
    });
  };
})();
