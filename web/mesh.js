'use strict';
(() => {
  const dialog = $('meshLab'),
    cases = all('#meshCases button'),
    levels = all('#meshLevels button'),
    labels = ['阶梯实体', '平滑重划网'],
    put = (id, text) => ($('mesh' + id).textContent = text),
    select = (items, i) => items.forEach((b, j) => b.setAttribute('aria-pressed', i === j)),
    format = (x) => x.toFixed(3),
    percent = (x) => (x >= 0 ? '+' : '') + (100 * x).toFixed(2) + '%';
  let job, report, level, max;
  function color(value) {
    const ramp = [[70, 156, 235], [50, 222, 196], [255, 224, 119], [255, 96, 68]];
    const u = (3 * value) / max, k = Math.min(2, Math.floor(u)), t = u - k;
    return 'rgb(' + ramp[k].map((a, i) => Math.round(a * (1 - t) + t * ramp[k + 1][i])) + ')';
  }
  function draw(canvas, q, name) {
    const { nx, ny, xy, edges, critical } = q,
      { solid, nx: cols } = report.input,
      factor = nx / cols,
      w = canvas.clientWidth, h = canvas.clientHeight,
      ratio = Math.min(devicePixelRatio, 3),
      ctx = canvas.getContext('2d');
    canvas.width = Math.round(w * ratio);
    canvas.height = Math.round(h * ratio);
    ctx.scale(ratio, ratio);
    const full = !$('meshZoom').checked,
      zoom = full ? Math.min((w - 50) / 2.5, h - 16) : Math.min(w / (cases[1].getAttribute('aria-pressed') === 'true' ? 1.78 : 1.22), h / .72),
      x = (n) => w / 2 + (xy[2 * n] - 1.25) * zoom,
      y = (n) => h / 2 + (xy[2 * n + 1] - .5) * zoom;
    const offsets = [0, 1, nx + 2, nx + 1];
    ctx.beginPath();
    for (let e = 0; e < nx * ny; e++) {
      if (!solid[Math.floor(e / nx / factor) * cols + Math.floor((e % nx) / factor)]) continue;
      const a = e + Math.floor(e / nx);
      ctx.moveTo(x(a), y(a));
      for (const j of offsets.slice(1)) ctx.lineTo(x(a + j), y(a + j));
      ctx.closePath();
    }
    ctx.fillStyle = '#1c4551';
    ctx.fill();
    ctx.strokeStyle = '#56818a';
    ctx.lineWidth = .45;
    ctx.stroke();
    if (full) {
      ctx.lineWidth = 1.6;
      ctx.strokeStyle = '#94bfc6';
      ctx.beginPath();
      ctx.moveTo(x(0), y(0));
      ctx.lineTo(x(0), y(ny * (nx + 1)));
      for (let j = 0; j <= 6; j++) {
        const v = y(0) + j * zoom / 6;
        ctx.moveTo(x(0), v);
        ctx.lineTo(x(0) - 5, v + 4);
        const r = x(nx);
        if (j < 6) {
          ctx.moveTo(r + 3, v);
          ctx.lineTo(r + 3, v + 8);
          ctx.lineTo(r, v + 5);
          ctx.moveTo(r + 3, v + 8);
          ctx.lineTo(r + 6, v + 5);
        }
        ctx.moveTo(r, v);
        ctx.lineTo(r + 13, v);
        ctx.lineTo(r + 9, v - 3);
        ctx.moveTo(r + 13, v);
        ctx.lineTo(r + 9, v + 3);
      }
      ctx.stroke();
    }
    let px, py;
    ctx.lineWidth = full ? 4 : 7;
    ctx.lineCap = 'round';
    // Draw high values last so shorter segments remain visible.
    for (const i of q.rim.map((_, i) => i).sort((a, b) => q.rim[a] - q.rim[b])) {
      const e = Math.floor(edges[i] / 4), s = edges[i] % 4,
        n = e + Math.floor(e / nx), a = n + offsets[s], b = n + offsets[(s + 1) % 4];
      ctx.beginPath();
      ctx.moveTo(x(a), y(a));
      ctx.lineTo(x(b), y(b));
      ctx.strokeStyle = color(q.rim[i]);
      ctx.stroke();
      if (i === critical) {
        px = (xy[2 * a] + xy[2 * b]) / 2;
        py = (xy[2 * a + 1] + xy[2 * b + 1]) / 2;
      }
    }
    ctx.beginPath();
    ctx.arc(w / 2 + (px - 1.25) * zoom, h / 2 + (py - .5) * zoom, 6, 0, Math.PI * 2);
    ctx.lineWidth = 2;
    ctx.strokeStyle = 'white';
    ctx.stroke();
    const [a, b] = q.direction;
    put('Info' + name, '峰值点 (' + format(px) + ', ' + format(py) + ')　' +
      format(a) + ' A ' + (b < 0 ? '− ' : '+ ') + format(Math.abs(b)) + ' B');
  }
  function redraw() {
    if (!report || !dialog.open) return;
    draw($('meshA'), report.stepped[level], 'A');
    draw($('meshB'), report.fitted[level], 'B');
  }
  function render(i) {
    if (!report) return;
    level = i;
    select(levels, i);
    const { stepped, fitted } = report, a = stepped[i], b = fitted[i];
    put('Before', format(a.peak));
    put('After', format(b.peak));
    put('Max', max.toFixed(1));
    const tables = dialog.querySelector('.mesh-tables');
    tables.replaceChildren();
    for (const [k, series] of [stepped, fitted].entries()) {
      const table = document.createElement('table');
      table.innerHTML = '<thead><tr><th>' + labels[k] + '</th><th>最大柔顺度</th><th>孔边峰值</th></tr></thead>';
      const body = table.createTBody();
      for (const [j, q] of series.entries()) {
        const row = body.insertRow();
        if (i === j) row.className = 'active';
        row.insertCell().textContent = q.nx + '×' + q.ny;
        for (const [n, value] of [q.envelope.compliance, q.peak].entries()) {
          const cell = row.insertCell();
          cell.textContent = format(value) + ' ';
          const diff = document.createElement('small');
          diff.textContent = q.change ? percent(q.change[n]) : '基准';
          cell.append(diff);
        }
      }
      tables.append(table);
    }
    const residual = Math.max(...[a, b].flatMap((q) => q.checks.map((c) => c.residual)));
    put('Summary', (i ? '相对上一档，阶梯孔边峰值 ' + percent(a.change[1]) +
      '，平滑孔边峰值 ' + percent(b.change[1]) + '。' : '首档作为各自几何的基准。') +
      '两者材料面积均为 ' + a.area.toFixed(4) + '，最大相对平衡残差 ' + residual.toExponential(2) + '。');
    put('Checks', '本档每个模型复核两组基础载荷及两组极值组合。名义网格边长 1/' + a.ny +
      '，孔边采样点各 ' + a.edges.length + ' 个。平滑网格最小 det J / h² 为 ' + format(b.quality) + '。');
    redraw();
  }
  function clear() {
    job?.terminate();
    job = report = null;
    $('meshSave').disabled = true;
    $('meshBody').hidden = true;
    $('meshWait').hidden = false;
  }
  function run(kind) {
    clear();
    select(cases, kind);
    put('Wait', '正在重划网并检验 6 组模型…');
    const w = (job = new Worker(workerURL));
    const fail = (reason) => {
      if (job !== w) return;
      clear();
      put('Wait', '孔边验算中止。' + reason);
    };
    w.onerror = (e) => fail(e.message);
    w.onmessage = ({ data }) => {
      if (job !== w || !dialog.open) return;
      if (data.type !== 'mesh') return fail(data.message || '报告缺失');
      try {
        report = JSON.parse(new TextDecoder('utf-16le', { fatal: true }).decode(data.codes));
        max = Math.max(...[...report.stepped, ...report.fitted].map((q) => q.peak));
        $('meshWait').hidden = true;
        $('meshBody').hidden = false;
        render(2);
        $('meshSave').disabled = false;
        w.terminate();
        job = null;
      } catch (e) { fail(e.message); }
    };
    w.postMessage({ type: 'mesh', kind });
  }
  $('openMesh').onclick = $('mobileMesh').onclick = () => {
    dialog.showModal();
    dialog.scrollTop = 0;
    run(0);
  };
  $('closeMesh').onclick = () => dialog.close();
  dialog.onclose = () => { if (!dialog.open) clear(); };
  cases.forEach((button, i) => button.onclick = () => run(i));
  levels.forEach((button, i) => button.onclick = () => render(i));
  $('meshSave').onclick = () => {
    if (report) save(JSON.stringify(report), 'application/json', 'json', 'forma-mesh', report.input);
  };
  $('meshZoom').onchange = redraw;
  new ResizeObserver(redraw).observe($('meshA'));
})();
