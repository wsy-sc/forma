'use strict';
function dualLoadExample() {
  const model = initial(1, 60);
  model.radius = 1.5;
  model.loads = [
    { px: 57, py: 15, dir: 0, mag: 1 },
    { px: 30, py: 0, dir: 0, mag: 1 },
  ];
  for (let y = 9; y <= 11; y++) for (let x = 29; x <= 31; x++) model.mask[y * 60 + x] = 1;
  return model;
}

// The modal owns its workers and its own immutable copy of the inspected
// problem. Neither a failed solve nor an export advances the live timeline.
(() => {
  const dialog = $('study'),
    canvas = $('cutCanvas');
  let report,
    source,
    cursor,
    mode = 0,
    background,
    exporter,
    currentCase = 0;
  const grade = (c) => (!c.result ? 'fail' : c.within_budget ? 'pass' : 'over');
  const pct = (x) => (x * 100).toFixed(2) + '%';
  const pretty = (t) => (Math.abs(100 * t - Math.round(100 * t)) < 1e-9 ? t.toFixed(2) : t.toPrecision(6));
  const label = (c) => ({ pass: '通过检验', fail: '未通过检验', over: '材料超预算' })[grade(c)];
  const put = (id, s) => ($(id).textContent = s);
  $('twoLoads').onclick = () => {
    tool = 0;
    view = 0;
    active = 0;
    edit(() => {
      model = dualLoadExample();
    });
    paint();
  };
  function loading(msg) {
    $('studyWait').hidden = false;
    put('studyWait', msg);
    $('studyBody').hidden = true;
  }
  function stop() {
    background?.terminate();
    exporter?.terminate();
    background = exporter = null;
    report = source = null;
  }
  $('closeStudy').onclick = () => dialog.close();
  dialog.onclose = stop;
  $('openStudy').onclick = () => {
    const f = frames[index];
    if (!f || drag) return;
    pause();
    stop();
    const input = problem(model);
    source = structuredClone(model);
    mode = 0;
    currentCase = active;
    put('studySource', `第 ${f.iteration} 帧　·　${input.nx} × ${input.ny}　·　${input.loads.length} 个工况`);
    loading('正在移除空单元，逐个阈值重新求解…');
    dialog.showModal();
    const job = (background = new Worker(workerURL));
    job.onerror = () => {
      if (job === background) loading('求解线程异常，请关闭后重新计算。');
    };
    job.onmessage = ({ data }) => {
      if (job !== background || !dialog.open) return;
      job.terminate();
      background = null;
      if (data.type === 'error') {
        loading(message(data.message));
        return;
      }
      try {
        const r = JSON.parse(new TextDecoder('utf-16le').decode(data.codes));
        if (
          r.source_iteration !== f.iteration ||
          Math.abs(r.source_compliance / f.compliance - 1) > 1e-8 ||
          r.density.length !== f.density.length ||
          r.density.some((v, i) => v !== f.density[i])
        )
          throw Error('当前帧与复算输入不一致');
        report = r;
        $('studyWait').hidden = true;
        $('studyBody').hidden = false;
        initChart();
        let choice = r.recommended;
        if (choice < 0) {
          // Offer repair from the smallest solvable cut. It remains marked
          // over budget, excluded from recommendations and SVG export.
          for (let i = 0; i < r.cuts.length; i++) {
            const c = r.cuts[i];
            if (c.result && (choice < 0 || c.cells < r.cuts[choice].cells)) choice = i;
          }
        }
        select(choice < 0 ? r.cuts.findIndex((c) => c.threshold === 0.5) : choice);
      } catch (e) {
        loading('无法读取实体检验结果。' + e.message);
      }
    };
    job.postMessage({
      type: 'study',
      model: input,
      nx: input.nx,
      ny: input.ny,
      density: f.density,
      iteration: f.iteration,
    });
  };
  function initChart() {
    const chart = $('cutBars'),
      { cuts, recommended, problem: p } = report;
    const size = p.nx * p.ny;
    const scale = 1.06 * Math.max(p.budget, cuts[0].cells / size);
    chart.style.setProperty('--limit', pct(p.budget / scale));
    chart.replaceChildren();
    put('axisStart', pretty(cuts[0].threshold) + '　保留更多');
    put('axisEnd', '保留更少　' + pretty(cuts.at(-1).threshold));
    cuts.forEach((c, i) => {
      const b = document.createElement('button');
      b.title = `ρ ≥ ${pretty(c.threshold)}　·　${pct(c.cells / size)}　·　${label(c)}`;
      b.setAttribute('aria-label', b.title);
      b.dataset.verdict = grade(c);
      b.style.setProperty('--value', pct(c.cells / size / scale));
      b.onclick = () => select(i);
      b.onkeydown = (e) => {
        if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
        e.preventDefault();
        select(clamp(i + (e.key === 'ArrowRight' ? 1 : -1), 0, cuts.length - 1));
        chart.children[cursor].focus();
      };
      chart.append(b);
    });
    const pass = cuts.filter((c) => grade(c) === 'pass').length;
    put('cutSummary', `${pass} / ${cuts.length} 组通过　·　虚线为 ${source.budget}% 预算`);
    const fault = cuts.findIndex((c) => !c.result);
    $('atFault').disabled = fault < 0;
    $('atFault').onclick = () => select(fault);
    $('atBest').disabled = recommended < 0;
    $('atBest').onclick = () => select(recommended);
    $('atHalf').onclick = () => select(cuts.findIndex((c) => c.threshold === 0.5));
  }
  function why(c, delta) {
    if (c.contacts.length)
      return `橙圈标出 ${c.contacts.length} 个点接触。相邻构件只共用角点，未形成共边连接。`;
    if (c.error.includes('empty')) return '没有单元达到这个密度阈值。请调低阈值。';
    if (c.error.includes('inactive')) return '载荷所在节点已被切除，力无法传递到实体。';
    if (c.error.includes('unanchored')) return '存在缺少独立支撑的实体分区，可能发生刚体运动。';
    if (c.error) return '未通过力学检验。' + c.error;
    if (delta > 128) return `超过预算 ${delta} 格。修复上限为 128 格，请提高阈值。`;
    if (delta > 0) return `超过预算 ${delta} 格。可尝试逐格删减，每次都要通过力学检验。`;
    if (cursor === report.recommended) return '在通过预算与平衡检查的候选中，当前方案的加权柔顺度最低。';
    return '当前方案的各个工况均达到平衡，且没有超过材料预算。';
  }
  function select(i) {
    if (!report || !report.cuts[i]) return;
    cursor = i;
    const c = report.cuts[i],
      p = report.problem,
      s = c.result;
    const allowed = Math.floor(p.nx * p.ny * p.budget + 1e-9),
      delta = c.cells - allowed;
    if (!s) mode = 0;
    document.querySelector('.lab-detail').dataset.verdict = grade(c);
    put('verdict', label(c));
    put('cutReason', why(c, delta));
    $('bestTag').hidden = report.recommended !== i;
    put('cutLevel', pretty(c.threshold));
    put('cutVol', pct(c.cells / (p.nx * p.ny)));
    put('cutLimit', `${c.cells} / 预算 ${allowed} 格`);
    put('cutC', s ? s.compliance.toFixed(3) : '—');
    put('cutFrom', `原密度场 ${report.source_compliance.toFixed(3)}`);
    $('cutR').innerHTML = s ? engineering(Math.max(s.residual, s.mixed_residual)) : '—';
    $('worst').hidden = !s || p.loads.length < 2;
    if (s && p.loads.length === 2) {
      const [a, b] = s.envelope.coefficients;
      put('worstC', s.envelope.compliance.toFixed(3));
      put('coeff', `${a.toFixed(4)} A ${b < 0 ? '-' : '+'} ${Math.abs(b).toFixed(4)} B`);
    }
    put('cutCount', `${c.cells} / ${p.nx * p.ny} 格`);
    const room = Math.min(32, Math.max(0, allowed - c.cells));
    $('runCompass').hidden = p.loads.length !== 2;
    $('runCompass').disabled = p.loads.length !== 2 || !s || !c.within_budget;
    $('runRemesh').disabled = !s || !c.within_budget;
    $('runBoost').disabled = !s || !room || !c.within_budget;
    $('runRefine').disabled = !s || delta > 128;
    $('runRefine').classList.toggle('preferred', !room && !!s);
    put('refineAction', delta > 0 && s ? '修复预算' : '等量优化');
    $('runRefine').title = !s
      ? '需先选择可求解的实体'
      : delta > 128
        ? '一次最多删减 128 格'
        : delta > 0
          ? '先移除超额材料，再等量交换单元'
          : '用相同格数进一步降低最不利柔顺度';
    $('boostQuota').textContent = s && room && c.within_budget ? ' · ≤ ' + room + ' 格' : '';
    $('runBoost').title =
      !s || !c.within_budget
        ? '请先选择合格实体'
        : room
          ? '在剩余预算内逐格降低最不利组合柔顺度'
          : '预算已用完，可选材料更少的合格实体';
    $('cutSVG').disabled = !s || !c.within_budget;
    $('cutSVG').title = $('cutSVG').disabled ? '仅可导出通过力学与预算检验的实体' : '导出当前受检实体边界';
    all('#cutViews button').forEach((b, j) => (b.disabled = j > 0 && !s));
    all('#cutBars button').forEach((b, j) => {
      b.setAttribute('aria-pressed', i === j);
      b.tabIndex = i === j ? 0 : -1;
    });
    toggleGroup('cutViews', mode);
    $('cutCase').hidden = mode !== 2 || p.loads.length < 2;
    $('cutCase').value = String(currentCase);
    $('labPin').hidden = !$('cutCase').hidden;
    put('labPin', mode === 2 ? '工况 A' : mode === 1 ? '工况包络' : 'Q4 · 实体');
    draw();
  }
  buttons('cutViews', (id) => {
    mode = id;
    select(cursor);
  });
  $('worst').onclick = () => {
    mode = 2;
    currentCase = 2;
    select(cursor);
  };
  $('cutCase').onchange = (e) => {
    currentCase = Number(e.target.value);
    draw();
  };
  $('runRemesh').onclick = () => {
    if (!report || $('runRemesh').disabled) return;
    const c = report.cuts[cursor];
    openRemesh(report.problem, c.solid, c.result.envelope.compliance,
      '第 ' + report.source_iteration + ' 帧 · 阈值 ' + pretty(c.threshold));
  };
  $('runCompass').onclick = () => {
    if (report && !$('runCompass').disabled) openCompass(report, cursor, source);
  };
  $('runRefine').onclick = () => {
    if (report && !$('runRefine').disabled) openRefinement(report, cursor, source);
  };
  $('runBoost').onclick = () => {
    if (report && !$('runBoost').disabled) openReinforcement(report, cursor, source);
  };
  $('cutJSON').onclick = () => {
    if (report)
      save(
        JSON.stringify({ ...report, selected: cursor }),
        'application/json',
        'json',
        'forma-study-' + report.source_iteration + '-cut-' + cursor,
        source,
      );
  };
  $('cutSVG').onclick = () => {
    const cut = report?.cuts[cursor];
    if (!cut?.result || !cut.within_budget) return;
    const { nx, ny } = source;
    const file = `forma-solid-${report.source_iteration}-cut-${cursor}`;
    exporter?.terminate();
    const w = (exporter = new Worker(workerURL));
    w.onerror = () => {
      if (exporter === w) put('cutReason', '无法启动导出线程。');
    };
    w.onmessage = ({ data }) => {
      if (exporter !== w) return;
      w.terminate();
      exporter = null;
      if (data.type === 'error') {
        put('cutReason', data.message);
        return;
      }
      save(new TextDecoder('utf-16le').decode(data.codes), 'image/svg+xml', 'svg', file, { nx, ny });
    };
    w.postMessage({ type: 'solid', nx, ny, density: cut.solid });
  };
  function draw() {
    if (!report || !dialog.open) return;
    drawSolidModel(canvas, source, report.cuts[cursor], mode, currentCase, $('cutLegend'));
  }
  new ResizeObserver(draw).observe(canvas);
})();

// Both inspectors share the same screen transformation, supports and
// displacement scale. Overlays are in grid coordinates before force arrows.
function drawSolidModel(canvas, source, c, mode, currentCase, legend, overlay, field = {}) {
  const { nx, ny, loads, kind } = source,
    s = c.result;
  const width = canvas.clientWidth,
    height = canvas.clientHeight;
  if (!width || !height) return;
  const compact = width < 530,
    dpr = Math.min(devicePixelRatio, 2);
  canvas.width = Math.round(width * dpr);
  canvas.height = Math.round(height * dpr);
  const g = canvas.getContext('2d');
  g.scale(dpr, dpr);
  const scale = Math.min((width - (compact ? 46 : 100)) / nx, (height - (compact ? 100 : 134)) / ny);
  const x = (width - nx * scale) / 2,
    y = (height - ny * scale) / 2 + (compact ? 6 : 8);
  function line(x1, y1, x2, y2, col, w = 1) {
    g.strokeStyle = col;
    g.lineWidth = w;
    g.beginPath();
    g.moveTo(x1, y1);
    g.lineTo(x2, y2);
    g.stroke();
  }
  function circle(a, b, r, fill, stroke, w = 1) {
    g.beginPath();
    g.arc(a, b, r, 0, Math.PI * 2);
    g.fillStyle = fill;
    g.fill();
    g.strokeStyle = stroke;
    g.lineWidth = w;
    g.stroke();
  }
  g.fillStyle = '#33505b';
  for (let j = 0; j < height; j += 16) for (let i = 0; i < width; i += 16) g.fillRect(i, j, 1, 1);
  g.setLineDash([4, 4]);
  g.strokeStyle = '#65808a';
  g.lineWidth = 0.9;
  g.strokeRect(x, y, nx * scale, ny * scale);
  g.setLineDash([]);
  let multiplier = 0,
    peak = 0,
    u = null;
  if (mode === 1) {
    peak = field.scale ?? Math.max(...s.stress);
    const label = field.label ?? (loads.length > 1 ? '各工况最大 σ' : 'σ');
    legend.innerHTML = `${label}　0 <i></i> ${peak.toPrecision(3)}`;
  } else if (mode === 2) {
    u = currentCase === 2 ? s.mixed_displacement : s.displacements[currentCase];
    for (let i = 0; i < u.length; i += 2) peak = Math.max(peak, Math.hypot(u[i], u[i + 1]));
    multiplier = (ny * 0.13) / (field.displacementBound || peak || 1);
    const label = field.label ?? (currentCase === 2 && loads.length > 1 ? '最不利组合' : '原形叠加');
    legend.textContent = `${label}　·　位移 × ${multiplier.toPrecision(3)}　·　峰值 ${peak.toPrecision(3)}`;
  } else
    legend.textContent = c.contacts.length
      ? `橙圈 · 角点接触 × ${c.contacts.length}`
      : '浅色为实体　·　空格无刚度';
  const colors = [
    [70, 104, 187],
    [27, 161, 228],
    [46, 212, 189],
    [255, 215, 99],
    [255, 99, 68],
  ];
  function heat(v) {
    const t = Math.min(4, (4 * v) / (peak || 1)),
      k = Math.min(3, Math.floor(t));
    return 'rgb(' + colors[k].map((a, i) => Math.round(a + (colors[k + 1][i] - a) * (t - k))).join(',') + ')';
  }
  function pos(i) {
    return [
      x + ((i % (nx + 1)) + (u ? multiplier * u[2 * i] : 0)) * scale,
      y + (Math.floor(i / (nx + 1)) + (u ? multiplier * u[2 * i + 1] : 0)) * scale,
    ];
  }
  if (mode === 2) {
    g.fillStyle = '#5e808d';
    c.solid.forEach((solid, i) => {
      if (solid) g.fillRect(x + (i % nx) * scale, y + Math.floor(i / nx) * scale, scale + 0.3, scale + 0.3);
    });
  }
  const mint = g.createLinearGradient(x, y, x + nx * scale, y + ny * scale);
  mint.addColorStop(0, '#abf2dd');
  mint.addColorStop(0.58, '#55dbbf');
  mint.addColorStop(1, '#24bcaf');
  c.solid.forEach((solid, i) => {
    if (!solid) return;
    const a = i + Math.floor(i / nx);
    g.beginPath();
    g.moveTo(...pos(a));
    for (const node of [a + 1, a + nx + 2, a + nx + 1]) g.lineTo(...pos(node));
    g.closePath();
    g.fillStyle = mode === 1 ? heat(s.stress[i]) : mint;
    g.fill();
    g.strokeStyle = mode === 1 ? g.fillStyle : '#123c4855';
    g.lineWidth = mode === 1 ? 0.75 : 0.52;
    g.stroke();
  });
  overlay?.({ g, scale, x, y, circle, line, pos, width, height });
  const ink = '#c6e2e8',
    base = y + ny * scale;
  if (kind !== 2) {
    line(x - 2, y, x - 2, base, ink, 2);
    for (let j = y; j < base - 4; j += 8) line(x - 2, j, x - 9, j + 7, ink);
  }
  if (kind !== 1) {
    for (const a of kind === 2 ? [x, x + nx * scale] : [x + nx * scale]) {
      g.beginPath();
      g.moveTo(a, base);
      g.lineTo(a - 7, base + 10);
      g.lineTo(a + 7, base + 10);
      g.closePath();
      g.strokeStyle = ink;
      g.stroke();
      if (a > x) line(a - 8, base + 13, a + 8, base + 13, ink);
    }
  }
  loads.forEach((load, id) => {
    if (mode === 2 && currentCase !== 2 && currentCase !== id) return;
    if (field.hideLoads) return;
    const fraction =
      field.coefficients?.[id] ?? (mode === 2 && currentCase === 2 ? s.envelope.coefficients[id] : 1);
    if (Math.abs(fraction) < 1e-10) return;
    const [cx, cy] = pos(load.py * (nx + 1) + load.px);
    const [dx, dy] = forceDir[(load.dir + (fraction < 0 ? 2 : 0)) % 4],
      color = id ? '#edacff' : '#ff915d';
    const len = (compact ? 13 : 18) + (compact ? 10 : 18) * Math.abs(fraction);
    const sign =
      cx - dx * len < 7 || cx - dx * len > width - 7 || cy - dy * len < 49 || cy - dy * len > height - 27
        ? 1
        : -1;
    g.save();
    g.translate(cx, cy);
    g.rotate(Math.atan2(-dx, dy));
    const tip = sign === 1 ? len : -6;
    line(0, sign === 1 ? 0 : -len, 0, tip - 4, color, 2.5);
    g.beginPath();
    g.moveTo(0, tip);
    g.lineTo(-4, tip - 9);
    g.lineTo(4, tip - 9);
    g.closePath();
    g.fillStyle = color;
    g.fill();
    g.restore();
    circle(cx, cy, 4, color, '#fff', 1.2);
    if (!compact && loads.length > 1) {
      g.font = 'bold 12px "Segoe UI",sans-serif';
      g.fillStyle = color;
      g.strokeStyle = '#12313b';
      g.lineWidth = 2.6;
      g.strokeText(id ? 'B' : 'A', cx + 10, cy + sign * dy * len * 0.65);
      g.fillText(id ? 'B' : 'A', cx + 10, cy + sign * dy * len * 0.65);
    }
  });
  for (const node of c.contacts) {
    const [a, b] = pos(node);
    circle(a, b, compact ? 6 : 10, '#ff6c3150', '#ff915d', 2);
    circle(a, b, 2.5, '#ff7b40', '#fff', 1);
  }
}
