'use strict';
// Three independently maximized works. Only the two-grid energy
// decomposition uses one shared load vector throughout.
const openRemesh = (() => {
  const modal = $('remesh'), canvas = $('rmCanvas'), views = all('#rmViews button');
  const put = (id, t) => ($(id).textContent = t);
  const fmt = x => x.toFixed(3);
  const delta = (x, y) => (x > y ? '+' : '') + (100 * (x / y - 1)).toFixed(2) + '%';
  const loc = i => '(' + (i % report.problem.nx) + ', ' + Math.floor(i / report.problem.nx) + ')';
  const share = x => resolved ? (100 * x / report.gap.total).toFixed(2) + '%' : '—';
  let job, exporter, input, report, view, selected, zoom, resolved, stressMax, cellMax, hit;

  function stop() {
    job?.terminate();
    exporter?.terminate();
    job = exporter = input = report = hit = null;
    $('rmSVG').disabled = true;
  }
  modal.onclose = () => {
    if (!modal.open) stop();
  };
  $('closeRemesh').onclick = () => modal.close();
  $('rmSave').onclick = () => {
    if (report) save(JSON.stringify(report), 'application/json', 'json', 'forma-remesh', report.problem);
  };
  $('rmSVG').onclick = () => {
    if (!report?.rounded) return;
    exporter?.terminate();
    const w = (exporter = new Worker(workerURL));
    w.onerror = () => {
      if (w === exporter) put('rmCheck', '导出线程中断。');
    };
    w.onmessage = ({ data }) => {
      if (w !== exporter || !modal.open) return;
      w.terminate();
      exporter = null;
      if (data.type === 'error') return put('rmCheck', '无法导出修圆 SVG。' + data.message);
      save(
        new TextDecoder('utf-16le', { fatal: true }).decode(data.codes),
        'image/svg+xml',
        'svg',
        'forma-remesh',
        report.problem,
      );
    };
    w.postMessage({
      type: 'remesh-svg',
      nx: report.problem.nx,
      ny: report.problem.ny,
      model: report.problem,
      density: report.solid,
    });
  };
  function status(text, repair = false) {
    $('rmBody').hidden = true;
    $('rmStatus').hidden = false;
    $('rmRepair').hidden = !repair;
    put('rmWait', text);
  }
  function solve(repair) {
    status('正在加密当前实体、重建边界并复核载荷组合…');
    const { model, density, peak } = input;
    const w = (job = new Worker(workerURL));
    w.onerror = () => {
      if (job === w) status('计算线程中断，请关闭后重试。');
    };
    w.onmessage = ({ data }) => {
      if (w !== job || !modal.open) return;
      w.terminate();
      job = null;
      if (data.type === 'error') {
        if (!repair && data.message === 'pinched boundary at a grid node')
          return status('边界在角点相接，无法直接修圆。可在副本上等量换格，局部形状和孔数可能改变。原网格最不利柔顺度增幅限单步 2%、累计 5%。', true);
        const errors = {
          'no legal equal-area junction repair found': '在限制内未找到合格换格方案。',
          'more than 16 pinched junctions': '角点相接超过 16 处，超出换格范围。',
          'doubled solid exceeds grid limits': '加密后超过网格上限。',
        };
        return status('未完成复验。' + (errors[data.message] || data.message));
      }
      try {
        const r = JSON.parse(new TextDecoder('utf-16le', { fatal: true }).decode(data.codes));
        if (data.type !== 'remesh' || r.problem.nx !== model.nx || r.problem.ny !== model.ny ||
            r.original.length !== density.length || r.original.some((x, i) => x !== density[i]) ||
            !(Math.abs(r.original_peak / peak - 1) <= 1e-8) ||
            !!r.exchanges.length !== repair || !!r.rounded !== !!r.moved)
          throw Error('复算与所选方案不一致');
        report = r;
        show();
      } catch (e) {
        report = null;
        status('无法核对复验结果。' + e.message);
      }
    };
    w.postMessage({ type: 'remesh', nx: model.nx, ny: model.ny, model, density, repair });
  }
  $('rmRepair').onclick = () => solve(true);

  function show() {
    const { problem: p, gap, coarse, fine, rounded, moved, exchanges, original_peak } = report;
    const c = coarse.envelope.compliance, f = fine.envelope.compliance;
    const changed = exchanges.length > 0;
    $('rmChange').hidden = !changed;
    if (changed) put('rmChange', '副本已等量换格 ' + exchanges.length + ' 次，原网格柔顺度 ' +
      fmt(original_peak) + ' → ' + fmt(c) + '（' + delta(c, original_peak) + '）。下方统一对比换格后实体。');
    put('rmBaseLabel', (changed ? '换格后 ' : '原实体 ') + p.nx + ' × ' + p.ny);
    put('rmFineLabel', '仅加密 ' + (2 * p.nx) + ' × ' + (2 * p.ny));
    put('rmBase', fmt(c));
    put('rmFine', fmt(f));
    put('rmIncrease', '较原网格 ' + delta(f, c));
    put('rmRound', rounded ? fmt(rounded.envelope.compliance) : '—');
    put('rmDelta', rounded ? '较加密后 ' + delta(rounded.envelope.compliance, f) : '无可配对转角');
    views[2].disabled = !rounded;
    $('rmSVG').disabled = !rounded;
    put('rmPeakFine', '加密 ' + fmt(fine.center[fine.critical]));
    $('rmPeakRound').hidden = !rounded;
    if (rounded) put('rmPeakRound', '修圆 ' + fmt(rounded.center[rounded.critical]));
    stressMax = Math.max(fine.center[fine.critical], rounded ? rounded.center[rounded.critical] : 0);
    resolved = gap.total > 1e-12 * f;
    const order = report.solid.map((_, i) => i).filter(i => report.solid[i])
      .sort((i, j) => gap.contribution[j] - gap.contribution[i]);
    const top = resolved ? order.slice(0, 5) : [];
    cellMax = gap.contribution[order[0]];
    selected = resolved ? order[0] : parent(fine.critical);
    zoom = false;
    view = resolved ? 0 : 1;
    views[0].disabled = !resolved;
    put('rmShare', resolved ? '前 ' + top.length + ' 格占差值的 ' +
      share(top.reduce((s, i) => s + gap.contribution[i], 0)) + ' · 点选定位' : '差值接近舍入误差，暂停排名。');
    $('rmRank').replaceChildren();
    for (const i of top) {
      const b = document.createElement('button');
      b.innerHTML = '<span></span><i></i><b></b>';
      b.firstChild.textContent = loc(i);
      b.lastChild.textContent = share(gap.contribution[i]);
      b.children[1].style.setProperty('--part', 100 * gap.contribution[i] / cellMax + '%');
      b.dataset.cell = i;
      b.onclick = () => { selected = i; draw(); };
      $('rmRank').append(b);
    }
    put('rmDirection', '同一组合 [' + gap.direction.map(x => x.toFixed(4)).join(', ') + '] 下，柔顺度 ' +
      fmt(gap.coarse_work) + ' → ' + fmt(gap.fine_work) + '，逐格贡献合计 ' + fmt(gap.total) + '。');
    put('rmCheck', '面积 ' + fmt(fine.area) + (rounded ? ' → ' + fmt(rounded.area) + ' · 移动 ' + moved + ' 个转角' : '') +
      ' · 差值闭合误差 ' + gap.closure.toExponential(1) + ' · 组合平衡残差 ' + gap.residual.toExponential(1));
    $('rmStatus').hidden = true;
    $('rmBody').hidden = false;
    modal.scrollTop = 0;
    draw();
  }
  function parent(i) {
    const n = report.problem.nx;
    return Math.floor(i / (4 * n)) * n + Math.floor((i % (2 * n)) / 2);
  }
  function draw() {
    if (!report || !modal.open || !canvas.clientWidth) return;
    const { problem: { nx, ny }, fine, rounded, gap, solid } = report;
    const field = view === 2 ? rounded : fine;
    const max = view ? stressMax : cellMax;
    views.forEach((b, i) => b.setAttribute('aria-pressed', i === view));
    all('#rmRank button').forEach(b => b.setAttribute('aria-pressed', +b.dataset.cell === selected));
    $('rmZoom').setAttribute('aria-pressed', zoom);
    $('rmZoom').innerHTML = icon(zoom ? 'shrink' : 'expand') + (zoom ? '查看全局' : '局部放大');
    put('rmLegend', view ? '中心应力包络 · 共用色标' : '单格贡献 · 平方根色标');
    put('rmScale', max.toPrecision(4));
    const peak = view > 0 && parent(field.critical) === selected;
    $('rmPeakFine').setAttribute('aria-pressed', peak && view === 1);
    $('rmPeakRound').setAttribute('aria-pressed', peak && view === 2);
    const x = selected % nx, y = Math.floor(selected / nx);
    const start = 4 * nx * y + 2 * x;
    const local = g => Math.max(...[0, 1, 2 * nx, 2 * nx + 1].map(i => g.center[start + i]));
    put('rmReadout', loc(selected) + '　贡献 ' + share(gap.contribution[selected]) +
      '\n格内应力峰值 ' + fmt(local(fine)) + (rounded ? ' → ' + fmt(local(rounded)) : '') +
      (peak ? '\n峰值组合 [' + field.direction.map(fmt).join(', ') + ']' : ''));
    const d = Math.min(devicePixelRatio || 1, 3), w = canvas.clientWidth, h = canvas.clientHeight;
    canvas.width = Math.round(w * d);
    canvas.height = Math.round(h * d);
    const ctx = canvas.getContext('2d');
    ctx.scale(d, d);
    const fit = Math.min((w - 24) / nx, (h - 24) / ny);
    const scale = zoom ? Math.max(2 * fit, Math.min(w / 7, h / 4)) : fit;
    const ox = w / 2 - (zoom ? x + 0.5 : nx / 2) * scale;
    const oy = h / 2 - (zoom ? y + 0.5 : ny / 2) * scale;
    let critical;
    const paths = [];
    const pal = palettes[1], pitch = 2 * nx + 1;
    for (let i = 0; i < field.center.length; i++) {
      const j = parent(i);
      if (!solid[j]) continue;
      const node = i + Math.floor(i / (2 * nx));
      const path = new Path2D();
      for (const a of [node, node + 1, node + pitch + 1, node + pitch]) {
        const u = ox + field.xy[2 * a] * scale, v = oy + field.xy[2 * a + 1] * scale;
        if (a === node) path.moveTo(u, v);
        else path.lineTo(u, v);
      }
      path.closePath();
      const t = view ? field.center[i] / max : Math.sqrt(Math.max(0, gap.contribution[j]) / max);
      const k = 4 * clamp(Math.round(255 * (t || 0)), 0, 255);
      ctx.fillStyle = 'rgb(' + pal[k] + ',' + pal[k + 1] + ',' + pal[k + 2] + ')';
      ctx.fill(path);
      ctx.strokeStyle = zoom ? '#0b273e80' : ctx.fillStyle;
      ctx.lineWidth = zoom ? 0.8 : 0.55;
      ctx.stroke(path);
      if (peak && i === field.critical) critical = path;
      paths.push([j, path]);
    }
    // Hit-test the actual mapped quadrilaterals, including points across a parent edge.
    hit = (u, v) => paths.find(([, path]) => ctx.isPointInPath(path, u * d, v * d))?.[0];
    const marker = critical || new Path2D();
    if (!critical) marker.arc(ox + (x + 0.5) * scale, oy + (y + 0.5) * scale, Math.max(8, scale * 0.74), 0, Math.PI * 2);
    ctx.strokeStyle = '#0b2639';
    ctx.lineWidth = 4;
    ctx.stroke(marker);
    ctx.strokeStyle = 'white';
    ctx.lineWidth = 2;
    ctx.stroke(marker);
  }
  views.forEach((b, i) => b.onclick = () => { view = i; draw(); });
  function locate(index) {
    view = index;
    selected = parent((index === 1 ? report.fine : report.rounded).critical);
    zoom = true;
    draw();
  }
  $('rmPeakFine').onclick = () => locate(1);
  $('rmPeakRound').onclick = () => locate(2);
  $('rmZoom').onclick = () => { zoom = !zoom; draw(); };
  canvas.onclick = (e) => {
    const i = hit?.(e.offsetX, e.offsetY);
    if (i !== undefined) { selected = i; draw(); }
  };
  new ResizeObserver(draw).observe(canvas);
  return (model, density, peak, title) => {
    stop();
    input = { model, density, peak };
    put('rmSource', title);
    modal.showModal();
    solve(false);
  };
})();
