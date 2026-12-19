'use strict';
// Keep the two verified basis solutions and their stress tensors in a dedicated
// worker for this cut. Only one probe is in flight, even when dragging rapidly.
const openCompass = (() => {
  const dialog = $('compass'),
    body = $('compassBody'),
    dial = $('compassDial'),
    canvas = $('compassCanvas'),
    put = (id, text) => ($('compass' + id).textContent = text),
    rad = Math.PI / 180,
    wrap = (d) => ((d % 360) + 360) % 360,
    angle = (a, b) => wrap(Math.atan2(b, a) / rad),
    degrees = (d) => (Number(d.toFixed(1)) % 360).toFixed(1) + '°',
    teal = '#007d70',
    copper = '#c26822';
  let job,
    source,
    report,
    probe,
    pending,
    target,
    shown,
    displacementBound,
    selected,
    mode,
    hit,
    timer,
    playing;
  const coord = (i) => '(' + (i % source.nx) + ', ' + Math.floor(i / source.nx) + ')';
  const peakAngle = (i) => angle(report.directions[2 * i], report.directions[2 * i + 1]);
  function play(on) {
    clearTimeout(timer);
    playing = on;
    const button = $('compassPlay');
    button.setAttribute('aria-pressed', on);
    button.innerHTML = on ? icon('pause') + '暂停' : icon('play') + '扫角';
    if (on && pending === null) advance();
  }
  function advance() {
    timer = setTimeout(() => request(target + 2), 42);
  }
  function stop() {
    play(false);
    job?.terminate();
    job = source = report = probe = pending = hit = null;
    body.hidden = true;
  }
  function status(text) {
    stop();
    $('compassWait').hidden = false;
    put('Wait', text);
  }
  $('closeCompass').onclick = () => dialog.close();
  dialog.onclose = () => {
    if (!dialog.open) stop();
  };
  function request(d) {
    if (!job || !report || !dialog.open) return;
    target = wrap(d);
    body.setAttribute('aria-busy', 'true');
    if (pending !== null) return;
    pending = target;
    job.postMessage({ type: 'probe', a: Math.cos(target * rad), b: Math.sin(target * rad) });
  }
  function rotate(d) {
    if (playing) play(false);
    request(d);
  }
  function aim(e) {
    const r = dial.getBoundingClientRect(),
      x = e.clientX - r.x - r.width / 2,
      y = r.y + r.height / 2 - e.clientY;
    if (Math.hypot(x, y) > 4) rotate(angle(x, y));
  }
  dial.onpointerdown = (e) => {
    if (!e.isPrimary || e.button !== 0) return;
    dial.focus({ preventScroll: true });
    dial.setPointerCapture(e.pointerId);
    aim(e);
  };
  dial.onpointermove = (e) => {
    if (dial.hasPointerCapture(e.pointerId)) aim(e);
  };
  dial.onkeydown = (e) => {
    const step = e.shiftKey ? 10 : 1;
    const keys = {
      ArrowLeft: -step,
      ArrowDown: -step,
      ArrowRight: step,
      ArrowUp: step,
      Home: -target,
      End: 359 - target,
    };
    if (!Object.hasOwn(keys, e.key)) return;
    e.preventDefault();
    rotate(target + keys[e.key]);
  };
  $('compassPlay').onclick = () => play(!playing);
  $('compassA').onclick = () => rotate(0);
  $('compassB').onclick = () => rotate(90);
  $('compassSoft').onclick = () => rotate(angle(...report.base.envelope.coefficients));
  $('compassPeak').onclick = () => {
    selectCell(report.critical_cell);
    rotate(peakAngle(selected));
  };
  $('compassLocal').onclick = () => rotate(peakAngle(selected));
  $('compassCell').onchange = (e) => selectCell(Number(e.target.value));
  buttons('compassViews', (id) => {
    mode = id;
    toggleGroup('compassViews', id);
    drawField();
  });
  $('compassJSON').onclick = () => {
    if (report) save(JSON.stringify(report), 'application/json', 'json', 'forma-stress-map', source);
  };
  function selectCell(i) {
    if (!report?.solid[i]) return;
    selected = i;
    $('compassCell').value = String(i);
    render();
  }
  canvas.onclick = (e) => {
    if (!hit) return;
    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.x,
      y = e.clientY - rect.y;
    // In the deformed view use transformed centroids, not the old lattice.
    let nearest = -1,
      best = Math.max(7, hit.scale * 0.78);
    for (let i = 0; i < report.solid.length; i++) {
      if (!report.solid[i]) continue;
      const [a, b] = hit.middle(i),
        gap = Math.hypot(x - a, y - b);
      if (gap < best) {
        best = gap;
        nearest = i;
      }
    }
    if (nearest >= 0) selectCell(nearest);
  };

  function drawField() {
    if (!report || !dialog.open || body.hidden) return;
    const summed = mode === 2,
      deform = mode === 1 && probe,
      label = summed ? '各格峰值 σ' : deform ? '叠加' : '当前 σ',
      field = {
        label,
        scale: report.critical_peak,
        displacementBound,
        coefficients: probe?.coefficients,
        hideLoads: summed || !probe,
      },
      result = {
        stress: summed ? report.max_stress : probe?.stress,
        mixed_displacement: probe?.displacement,
      };
    put('Case', summed ? '各格峰值方向独立' : probe ? '组合载荷　' + degrees(shown) : '组合未通过校验');
    put('Hint', summed ? '各格方向可不同' : '点选实体格');
    drawSolidModel(
      canvas,
      source,
      { solid: report.solid, result, contacts: [] },
      summed ? 1 : !probe ? 0 : deform ? 2 : 1,
      2,
      $('compassLegend'),
      ({ scale, pos, circle }) => {
        function middle(i) {
          const k = i + Math.floor(i / source.nx);
          const corners = [k, k + 1, k + source.nx + 1, k + source.nx + 2].map(pos);
          return [0, 1].map((j) => corners.reduce((s, c) => s + c[j], 0) / 4);
        }
        hit = { scale, middle };
        const [a, b] = middle(selected);
        circle(a, b, Math.max(5, scale * 0.94), 'transparent', '#102c36', 5);
        circle(a, b, Math.max(5, scale * 0.94), 'transparent', '#fff6bd', 2.3);
      },
      field,
    );
  }

  // Only the curves are sampled. The displayed maxima, critical directions
  // and the values at the pointer come from the checked mechanics report.
  function drawDial() {
    if (!report || !dialog.open || body.hidden || !dial.clientWidth) return;
    const size = dial.clientWidth,
      dpr = Math.min(2, devicePixelRatio);
    dial.width = dial.height = Math.round(size * dpr);
    const g = dial.getContext('2d'),
      radius = 97;
    g.scale(dial.width / 248, dial.height / 248);
    g.translate(124, 124);
    g.lineJoin = 'round';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.font = '600 13px "Segoe UI", sans-serif';
    const polar = (t, r) => [Math.cos(t) * r, -Math.sin(t) * r];
    function circle(x, y, r, stroke, fill, width = 1) {
      g.beginPath();
      g.arc(x, y, r, 0, Math.PI * 2);
      if (fill) {
        g.fillStyle = fill;
        g.fill();
      }
      g.lineWidth = width;
      g.strokeStyle = stroke;
      g.stroke();
    }
    function spoke(t, start, end, color, width = 1) {
      g.beginPath();
      g.moveTo(...polar(t, start));
      g.lineTo(...polar(t, end));
      g.lineWidth = width;
      g.strokeStyle = color;
      g.stroke();
    }
    for (let i = 1; i <= 4; i++) circle(0, 0, (i * radius) / 4, i === 4 ? '#a8bcc0' : '#e1ecee');
    for (let i = 0; i < 360; i += 5) {
      const major = i % 30 === 0;
      if (major) spoke(i * rad, 0, radius, '#e1ecee');
      spoke(i * rad, radius - (major ? 6 : 3), radius, major ? '#799297' : '#c7d7dc');
    }
    g.fillStyle = '#3c5c65';
    ['A', 'B', '−A', '−B'].forEach((text, i) => g.fillText(text, ...polar(i * 90 * rad, 113)));
    function curve(value, color, fill) {
      g.beginPath();
      for (let i = 0; i < 360; i += 2) {
        const t = i * rad,
          v = value(Math.cos(t), Math.sin(t));
        g.lineTo(...polar(t, clamp(v, 0, 1) * radius));
      }
      g.closePath();
      g.fillStyle = fill;
      g.fill();
      g.strokeStyle = color;
      g.lineWidth = 2.2;
      g.stroke();
    }
    const w = report.work;
    curve(
      (a, b) => (w[0] * a * a + (w[1] + w[2]) * a * b + w[3] * b * b) / report.base.envelope.compliance,
      teal,
      '#12a49323',
    );
    const [u, v] = report.tensors,
      k = 3 * selected,
      top = report.max_stress[selected];
    if (top > 0)
      curve(
        (a, b) => {
          const x = a * u[k] + b * v[k],
            y = a * u[k + 1] + b * v[k + 1],
            z = a * u[k + 2] + b * v[k + 2];
          return Math.sqrt(x * x - x * y + y * y + 3 * z * z) / top;
        },
        copper,
        '#f8a74f1c',
      );
    const theta = shown * rad,
      ink = '#132f3b';
    spoke(theta, 0, radius, ink, 2.4);
    circle(0, 0, 4.4, 'white', ink, 1.5);
    circle(...polar(theta, radius), 7, ink, 'white', 2);
    circle(...polar(theta, radius), 2.7, ink, ink);
  }
  new ResizeObserver(drawField).observe(canvas);
  new ResizeObserver(drawDial).observe(dial);

  function render() {
    if (!report || !dialog.open) return;
    const [a, b] = probe?.coefficients ?? [Math.cos(shown * rad), Math.sin(shown * rad)];
    const fmt = (n) => (Math.abs(n) < 0.00005 ? 0 : n).toFixed(4);
    put('Angle', degrees(shown));
    dial.setAttribute('aria-valuenow', String(Number(shown.toFixed(2)) % 360));
    dial.setAttribute('aria-valuetext', degrees(shown));
    put('Formula', fmt(a) + ' A  ' + (b < -0.00005 ? '−' : '+') + '  ' + fmt(Math.abs(b)) + ' B');
    put('C', probe ? probe.compliance.toFixed(3) : '—');
    put('Sigma', probe ? Math.max(...probe.stress).toFixed(4) : '—');
    $('compassR').innerHTML = probe ? engineering(probe.residual) : '—';
    $('compassWarning').hidden = !!probe;
    const top = report.max_stress[selected],
      single = report.base.stress[selected];
    $('compassLocal').disabled = !(top > 0);
    const gap =
      single > 0 ? '　比单工况最大值高 ' + Math.max(0, 100 * (top / single - 1)).toFixed(2) + '%' : '';
    put(
      'CellInfo',
      '当前 ' + (probe ? probe.stress[selected].toFixed(4) : '—') + '　峰值 ' + top.toFixed(4) + gap,
    );
    put('PeakAngle', degrees(peakAngle(report.critical_cell)));
    put('SoftAngle', degrees(angle(...report.base.envelope.coefficients)));
    put('Local', top > 0 ? '转至 ' + degrees(peakAngle(selected)) : '零应力');
    drawDial();
    drawField();
  }
  function receive(data, cut) {
    if (!report) {
      if (data.type === 'error') return status(message(data.message));
      const r = JSON.parse(new TextDecoder('utf-16le').decode(data.codes));
      const n = cut.solid.length;
      if (
        data.type !== 'stress-map' ||
        r.solid.length !== n ||
        r.solid.some((value, i) => value !== cut.solid[i]) ||
        r.problem.nx !== source.nx ||
        r.problem.ny !== source.ny ||
        r.max_stress.length !== n ||
        r.directions.length !== n * 2 ||
        !r.solid[r.critical_cell] ||
        r.work.length !== 4 ||
        r.tensors.length !== 2 ||
        r.tensors.some((t) => t.length !== 3 * n) ||
        Math.abs(r.base.envelope.compliance / cut.result.envelope.compliance - 1) > 1e-8
      )
        throw Error('组合报告与受检实体不匹配');
      // A node's two basis vectors give a Frobenius bound on the
      // plotted displacement for any unit direction. Keep the magnification
      // constant across the sweep, including near-cancelling combinations.
      const [a, b] = r.base.displacements;
      displacementBound = 0;
      for (let k = 0; k < a.length; k += 2)
        displacementBound = Math.max(displacementBound, Math.hypot(a[k], a[k + 1], b[k], b[k + 1]));
      report = r;
      const select = $('compassCell');
      select.replaceChildren();
      for (let i = 0; i < n; i++) if (r.solid[i]) select.add(new Option(coord(i), String(i)));
      selected = r.critical_cell;
      select.value = String(selected);
      request(0);
      return;
    }
    const sent = pending;
    pending = null;
    if (sent === null) return;
    if (sent !== target) return request(target);
    shown = sent;
    if (data.type === 'error') {
      play(false);
      probe = null;
      put('Warning', '此方向未通过校验，载荷可能相互抵消。请转动圆盘或切回工况 A。');
    } else {
      const r = JSON.parse(new TextDecoder('utf-16le').decode(data.codes));
      if (
        data.type !== 'probe' ||
        r.stress.length !== report.solid.length ||
        r.displacement.length !== report.problem.fixed.length ||
        r.coefficients.length !== 2 ||
        Math.abs(r.coefficients[0] - Math.cos(sent * rad)) > 1e-9 ||
        Math.abs(r.coefficients[1] - Math.sin(sent * rad)) > 1e-9 ||
        !Number.isFinite(r.residual) ||
        r.residual > 1e-8
      )
        throw Error('组合载荷复验失败');
      probe = r;
    }
    $('compassWait').hidden = true;
    body.hidden = false;
    render();
    body.setAttribute('aria-busy', 'false');
    if (playing) advance();
  }
  return (study, choice, original) => {
    const cut = study.cuts[choice];
    if (!cut?.result || !cut.within_budget || study.problem.loads.length !== 2) return;
    status('正在复算双工况实体与连续应力包络…');
    source = original;
    mode = 0;
    toggleGroup('compassViews', mode);
    const { nx, ny } = source;
    put(
      'Source',
      '第 ' +
        study.source_iteration +
        ' 帧　·　ρ ≥ ' +
        Number(cut.threshold.toPrecision(6)) +
        '　·　' +
        nx +
        ' × ' +
        ny,
    );
    dialog.showModal();
    let w;
    try {
      w = job = new Worker(workerURL);
    } catch {
      return status('无法启动计算线程，请返回重试。');
    }
    w.onerror = () => {
      if (job === w) status('计算线程中断，请返回重试。');
    };
    w.onmessage = ({ data }) => {
      if (job !== w || !dialog.open) return;
      try {
        receive(data, cut);
      } catch (e) {
        status('无法读取组合结果。' + e.message);
      }
    };
    w.postMessage({ type: 'stress-map', model: study.problem, nx, ny, density: cut.solid });
  };
})();
