'use strict';
// A nested dialog keeps the parent cut, timeline and problem untouched.
// There is no model evaluation here. Scores, accepted states and the
// separate density-priority solution are produced by the worker.
const openReinforcement = (() => {
  const modal = $('boost'),
    canvas = $('boostCanvas');
  let source, report, job, exporter, clock, mode, index, initialCount, hit, picked;
  const put = (id, text) => ($(id).textContent = text);
  const coord = (i) => '(' + (i % source.nx) + ', ' + Math.floor(i / source.nx) + ')';
  const peak = (i) => (i ? report.steps[i - 1].peak : report.start.envelope.compliance);
  const maskAt = (n) => {
    const mask = report.initial.slice();
    for (const step of report.steps.slice(0, n)) mask[step.cell] = true;
    return mask;
  };
  const finalMask = () => maskAt(report.steps.length);
  function halt() {
    clearInterval(clock);
    clock = null;
    $('boostPlay').innerHTML = icon('play');
    $('boostPlay').setAttribute('aria-label', '播放加固路径');
  }
  function dispose() {
    halt();
    job?.terminate();
    exporter?.terminate();
    job = exporter = source = report = hit = null;
  }
  $('closeBoost').onclick = () => modal.close();
  modal.onclose = () => {
    if (!modal.open) dispose();
  };
  function status(message) {
    $('boostWait').hidden = false;
    put('boostWait', message);
    $('boostBody').hidden = true;
  }
  function showResult(r, original, parent) {
    source = original;
    report = r;
    initialCount = r.initial.filter(Boolean).length;
    $('boostWait').hidden = true;
    $('boostBody').hidden = false;
    $('closeBoost').innerHTML = icon('undo') + parent;
    $('boostTry').disabled = !r.steps.length;
    summary();
    select(0, report.steps.length);
  }
  function open(study, choice, original) {
    dispose();
    source = original;
    const cut = study.cuts[choice];
    const { nx, ny } = source;
    put(
      'boostSource',
      '第 ' +
        study.source_iteration +
        ' 帧　·　ρ ≥ ' +
        Number(cut.threshold.toPrecision(6)) +
        '　·　' +
        nx +
        ' × ' +
        ny,
    );
    $('closeBoost').innerHTML = icon('undo') + '返回检验';
    status('正在逐格比较候选位置，并重新求解选中的结构…');
    modal.showModal();
    const worker = (job = new Worker(workerURL));
    worker.onerror = () => {
      if (worker === job) status('加固线程中断，请返回重试。');
    };
    worker.onmessage = ({ data }) => {
      if (worker !== job || !modal.open) return;
      worker.terminate();
      job = null;
      if (data.type === 'error') return status('无法完成加固。' + message(data.message));
      try {
        const r = JSON.parse(new TextDecoder('utf-16le').decode(data.codes));
        if (
          data.type !== 'reinforce' ||
          r.source_iteration !== study.source_iteration ||
          r.threshold !== cut.threshold ||
          r.initial.length !== cut.solid.length ||
          r.initial.some((v, i) => v !== cut.solid[i]) ||
          r.density.length !== study.density.length ||
          r.density.some((v, i) => v !== study.density[i]) ||
          Math.abs(r.start.envelope.compliance / cut.result.envelope.compliance - 1) > 1e-8
        )
          throw Error('加固起点与当前实体不一致');
        showResult(r, original, '返回检验');
      } catch (e) {
        status('无法读取加固结果。' + e.message);
      }
    };
    worker.postMessage({
      type: 'reinforce',
      nx,
      ny,
      model: study.problem,
      iteration: study.source_iteration,
      density: study.density,
      threshold: cut.threshold,
      limit: 32,
    });
  }
  function summary() {
    const { steps, start, finish, baseline, problem } = report;
    const before = start.envelope.compliance,
      after = finish.envelope.compliance;
    const count = initialCount + steps.length;
    const base = baseline?.envelope.compliance;
    const evaluations = steps.reduce((n, s) => n + s.gains.filter((x) => x >= 0).length, 0);
    put('boostDrop', ((1 - after / before) * 100).toFixed(2) + '%');
    put('boostUsed', count + ' / ' + Math.floor(problem.budget * report.initial.length + 1e-9) + ' 格');
    put('boostBefore', before.toFixed(3));
    put('boostAfter', after.toFixed(3));
    $('boostBar').style.width = (100 * after) / before + '%';
    $('boostControlRow').hidden = !baseline;
    if (baseline) {
      put('boostControl', base.toFixed(3));
      $('controlBar').style.width = Math.min(100, (100 * base) / before) + '%';
    }
    const gap = baseline ? (after / base - 1) * 100 : 0;
    put(
      'boostDiff',
      !baseline
        ? '密度优先未能添加相同格数，无同量对照。'
        : '同为 ' +
            count +
            ' 格，' +
            (Math.abs(gap) < 0.005
              ? '两种方案差异小于 0.005%。'
              : '比密度优先' + (gap < 0 ? '低 ' : '高 ') + Math.abs(gap).toFixed(2) + '%。'),
    );
    put('boostTries', evaluations.toLocaleString('en-US'));
    $('boostGap').innerHTML = steps.length
      ? engineering(Math.max(...steps.map((s) => Math.abs(s.predicted / s.peak - 1))))
      : '—';
    $('boostR').innerHTML = engineering(
      Math.max(start.residual, start.mixed_residual, ...steps.map((s) => s.residual)),
    );
    all('#boostViews button').forEach((b, i) => {
      b.disabled = (i === 1 && !steps.length) || (i === 2 && !baseline);
    });
  }
  function select(view, i) {
    if (!report) return;
    mode = view;
    const n = report.steps.length;
    index = clamp(i, 0, n);
    if (mode > 1) index = n;
    if (mode === 1 && index === n) index = 0;
    picked = -1;
    toggleGroup('boostViews', mode);
    put('boostStep', index + ' / ' + n);
    $('boostRange').max = String(n);
    $('boostRange').value = String(index);
    progress($('boostRange'));
    $('boostRange').disabled = $('boostPlay').disabled = !n;
    $('boostNext').disabled = index >= n;
    $('boostBack').disabled = !index;
    put('boostNow', peak(index).toFixed(3));
    put('boostTurn', (mode > 1 ? '加固路径　·　' : '') + '已添加 ' + index + ' 格');
    drawChart();
    draw();
  }
  function drawChart() {
    const n = report.steps.length,
      high = peak(0),
      low = peak(n);
    const point = (i) => [
      8 + (664 * i) / Math.max(1, n),
      8 + (high === low ? 0 : (59 * (high - peak(i))) / (high - low)),
    ];
    const points = Array.from({ length: n + 1 }, (_, i) => point(i));
    const [x, y] = point(index);
    $('boostChart').innerHTML = `<defs>
      <linearGradient id="traceWash" x1="0" y1="0" x2="0" y2="1">
        <stop stop-color="#00aa90" stop-opacity=".2"/><stop offset="1" stop-color="#00aa90" stop-opacity=".02"/>
      </linearGradient></defs>
      <path d="M8 8H672M8 38H672M8 67H672" stroke="#dae5e7" stroke-dasharray="3 4"/>
      <polyline points="${points.join(' ')}" fill="none" stroke="#b9cdcd" stroke-width="2"/>
      <polygon points="8,74 ${points.slice(0, index + 1).join(' ')} ${x},74" fill="url(#traceWash)"/>
      <polyline points="${points.slice(0, index + 1).join(' ')}" fill="none" stroke="#008b79" stroke-width="2.5"/>
      ${points.map(([u, v], j) => `<circle cx="${u}" cy="${v}" r="3" fill="${j <= index ? '#008b79' : '#bdcece'}"/>`).join('')}
      <path d="M${x} ${y}V74" stroke="#008b79" stroke-dasharray="3 3"/>
      <circle cx="${x}" cy="${y}" r="5.5" fill="#fff" stroke="#007e70" stroke-width="3"/>`;
  }
  function focus() {
    if (!report) return;
    const { steps, finish } = report;
    const n = steps.length;
    let title, info;
    if (mode === 1) {
      const s = steps[index];
      const h = picked >= 0 && s.gains[picked] >= 0 ? picked : s.cell;
      title = (h === s.cell ? '本步选中 ' : '候选位置 ') + coord(h);
      info =
        '预计降低 ' +
        s.gains[h].toPrecision(4) +
        '，' +
        (h === s.cell
          ? '指向其他候选格可比较收益。'
          : '本步最高 ' + Math.max(...s.gains).toPrecision(4) + '。');
    } else if (mode === 2) {
      title = '等量对照 · 密度优先';
      info = '原密度越高越先添加，同密度按行优先。仅比较最终用料相同的两个方案。';
    } else if (mode === 3) {
      title = '最终方案 · 最不利载荷';
      const [a, b] = finish.envelope.coefficients;
      info =
        (b === undefined
          ? '单工况 A'
          : a.toFixed(4) + ' A ' + (b < 0 ? '− ' : '+ ') + Math.abs(b).toFixed(4) + ' B') +
        '，柔顺度 ' +
        finish.envelope.compliance.toFixed(3) +
        '。';
    } else if (!n) {
      title = '保留原始实体';
      info = '没有可用且收益超过数值阈值的共边位置。';
    } else if (!index) {
      title = '起点 · ' + initialCount + ' 格';
      info =
        '第一步比较 ' + steps[0].gains.filter((v) => v >= 0).length + ' 个位置。切换到收益热图可逐格查看。';
    } else {
      const s = steps[index - 1];
      title = '第 ' + index + ' 步　+ ' + coord(s.cell);
      info =
        '本步降低 ' +
        (peak(index - 1) - s.peak).toPrecision(4) +
        '。重解后加权柔顺度 ' +
        s.compliance.toFixed(3) +
        '。';
    }
    put('boostFocus', title);
    put('boostExplanation', info);
  }
  function draw() {
    if (!report || !modal.open || $('boostBody').hidden) return;
    const { initial, steps, finish } = report;
    const path = mode === 2 ? report.baseline_cells : steps.slice(0, index).map((s) => s.cell);
    const solid = initial.slice();
    for (const cell of path) solid[cell] = true;
    const stage = { solid, result: finish, contacts: [] };
    const next = steps[index],
      n = steps.length;
    hit = null;
    put('boostCount', initialCount + path.length + ' 格');
    drawSolidModel(
      canvas,
      source,
      stage,
      mode === 3 ? 2 : 0,
      2,
      $('boostLegend'),
      ({ g, x, y, scale, circle }) => {
        if (mode === 3) return;
        const nx = source.nx;
        hit = { x, y, scale };
        function block(cell, color) {
          const left = x + (cell % nx) * scale,
            top = y + Math.floor(cell / nx) * scale;
          g.fillStyle = color;
          g.fillRect(left + 0.15, top + 0.15, scale - 0.3, scale - 0.3);
        }
        for (const cell of path) block(cell, mode === 2 ? '#bfa3ff' : '#ffc356');
        let marker = mode === 0 && index ? path.at(-1) : -1;
        if (mode === 1 && next) {
          const max = Math.max(...next.gains);
          next.gains.forEach((gain, i) => {
            if (gain < 0) return;
            const t = Math.sqrt(gain / max);
            const end = t < 0.55 ? [255, 196, 75] : [255, 81, 47];
            const start = t < 0.55 ? [42, 70, 97] : [255, 196, 75];
            const f = t < 0.55 ? t / 0.55 : (t - 0.55) / 0.45;
            block(i, 'rgb(' + start.map((v, k) => Math.round(v + (end[k] - v) * f)).join(',') + ')');
          });
          marker = picked >= 0 && next.gains[picked] >= 0 ? picked : next.cell;
          $('boostLegend').innerHTML = '第 ' + (index + 1) + ' 步　收益 0 <i></i> ' + max.toPrecision(3);
        } else {
          $('boostLegend').innerHTML =
            '<em></em>原始实体　<em class="' +
            (mode === 2 ? 'violet' : 'gold') +
            '"></em>' +
            (mode === 2 ? '密度优先' : '新增加固') +
            '　+' +
            path.length;
        }
        if (marker >= 0) {
          const a = x + ((marker % nx) + 0.5) * scale,
            b = y + (Math.floor(marker / nx) + 0.5) * scale;
          const r = Math.max(6, scale * 0.95);
          circle(a, b, r, 'transparent', '#122a37', 3.5);
          circle(a, b, r, 'transparent', '#fff', 1.8);
        }
      },
    );
    focus();
  }
  canvas.onpointermove = canvas.onpointerdown = (e) => {
    if (mode !== 1 || !hit || !report) return;
    const box = canvas.getBoundingClientRect();
    const col = Math.floor((e.clientX - box.left - hit.x) / hit.scale);
    const row = Math.floor((e.clientY - box.top - hit.y) / hit.scale);
    const cell = col < 0 || col >= source.nx || row < 0 || row >= source.ny ? -1 : row * source.nx + col;
    if (cell !== picked) {
      picked = cell;
      draw();
    }
  };
  canvas.onpointerleave = (e) => {
    if (mode === 1 && e.pointerType !== 'touch') {
      picked = -1;
      draw();
    }
  };
  function seek(i) {
    halt();
    select(mode === 1 && i < report.steps.length ? 1 : 0, i);
  }
  buttons('boostViews', (i) => {
    halt();
    select(i, index);
  });
  $('boostRange').oninput = (e) => seek(Number(e.target.value));
  $('boostBack').onclick = () => seek(index - 1);
  $('boostNext').onclick = () => seek(index + 1);
  $('boostChart').onclick = (e) => {
    const box = $('boostChart').getBoundingClientRect();
    seek(Math.round(((((e.clientX - box.left) * 680) / box.width - 8) * report.steps.length) / 664));
  };
  $('boostPlay').onclick = () => {
    if (clock) return halt();
    const n = report.steps.length;
    if (!n) return;
    if (index >= n || mode > 1) select(0, 0);
    $('boostPlay').innerHTML = icon('pause');
    $('boostPlay').setAttribute('aria-label', '暂停加固路径');
    clock = setInterval(() => {
      if (!report || index >= n || !modal.open) return halt();
      select(mode === 1 && index + 1 < n ? 1 : 0, index + 1);
      if (index >= n) halt();
    }, 420);
  };
  $('boostRemesh').onclick = () => {
    halt();
    if (report) openRemesh(report.problem, maskAt(index), peak(index), '逐格加固 · 第 ' + index + ' 步');
  };
  $('boostJSON').onclick = () => {
    if (report)
      save(
        JSON.stringify(report),
        'application/json',
        'json',
        'forma-reinforce-' + report.source_iteration,
        source,
      );
  };
  $('boostSVG').onclick = () => {
    if (!report) return;
    exporter?.terminate();
    const w = (exporter = new Worker(workerURL));
    w.onerror = () => {
      if (w === exporter) put('boostExplanation', '导出线程中断。');
    };
    w.onmessage = ({ data }) => {
      if (w !== exporter || !modal.open) return;
      w.terminate();
      exporter = null;
      if (data.type === 'error') return put('boostExplanation', data.message);
      save(
        new TextDecoder('utf-16le').decode(data.codes),
        'image/svg+xml',
        'svg',
        'forma-reinforced-' + report.source_iteration,
        source,
      );
    };
    w.postMessage({ type: 'solid', nx: source.nx, ny: source.ny, density: finalMask() });
  };
  $('boostTry').onclick = () => {
    halt();
    if (report?.steps.length) startTrial(source, report, index >= report.steps.length ? 0 : index);
  };
  open.fromTrial = (r, original) => {
    dispose();
    put(
      'boostSource',
      '第 ' +
        r.source_iteration +
        ' 帧　·　ρ ≥ ' +
        Number(r.threshold.toPrecision(6)) +
        '　·　' +
        original.nx +
        ' × ' +
        original.ny,
    );
    modal.showModal();
    showResult(r, original, '返回工作台');
  };
  new ResizeObserver(draw).observe(canvas);
  return open;
})();
