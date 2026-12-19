'use strict';
const $ = (id) => document.getElementById(id),
  all = (q) => [...document.querySelectorAll(q)];
const icons = {
  help: 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M9 9a3 3 0 1 1 4 3c-1 .5-1 1-1 2M12 17h.01',
  upload: 'M4 15v5h16v-5M12 3v12M7 8l5-5 5 5',
  download: 'M4 15v5h16v-5M12 3v12M7 10l5 5 5-5',
  code: 'M7 6 2 12l5 6M17 6l5 6-5 6M14 3l-4 18',
  table: 'M3 4h18v16H3ZM3 10h18M3 15h18M10 10v10',
  image: 'M3 4h18v16H3ZM3 17l6-6 5 5 3-3 4 4M15 8h1',
  down: 'M6 9l6 6 6-6',
  close: 'M5 5l14 14M5 19 19 5',
  plus: 'M5 12h14M12 5v14',
  minus: 'M5 12h14',
  settings:
    'M3 6h4m4 0h10M3 12h11m4 0h3M3 18h5m4 0h9M11 6a2 2 0 1 1-4 0 2 2 0 0 1 4 0M18 12a2 2 0 1 1-4 0 2 2 0 0 1 4 0M12 18a2 2 0 1 1-4 0 2 2 0 0 1 4 0',
  reset: 'M3 4v6h6M3 10a9 9 0 1 1 1 7',
  arrow: 'M12 3v18M5 14l7 7 7-7',
  pointer: 'M4 3l6 17 3-7 7-3ZM15 15l6 6',
  layers: 'M2 7l10-5 10 5-10 5ZM2 12l10 5 10-5M2 17l10 5 10-5',
  stress: 'M2 12h5l3-8 4 16 3-8h5',
  motion: 'M3 20V4M3 20h18M7 15l4-6 5 3 5-9M15 3h6v6',
  undo: 'M9 5 3 11l6 6M3 11h11q7 0 7 8',
  redo: 'M15 5l6 6-6 6M21 11H10q-7 0-7 8',
  grid: 'M3 3h18v18H3ZM9 3v18M15 3v18M3 9h18M3 15h18',
  expand: 'M3 9V3h6M15 3h6v6M3 15v6h6M15 21h6v-6',
  shrink: 'M9 3v6H3M15 3v6h6M3 15h6v6M15 21v-6h6',
  move: 'M12 2v20M2 12h20M9 5l3-3 3 3M9 19l3 3 3-3M5 9l-3 3 3 3M19 9l3 3-3 3',
  hole: 'M9 3l1-.3M14 2.7l1 .3M19 5l1 1M21 10v1M21 15l-1 1M17 19l-1 1M13 21h-2M7 20l-1-1M4 16l-1-1M3 11v-1M4 6l1-1M9 12h6',
  solid: 'M3 7l9-5 9 5v10l-9 5-9-5ZM3 7l9 5 9-5M12 12v10',
  erase: 'M3 15 14 4a2 2 0 0 1 3 0l4 4a2 2 0 0 1 0 3L11 21H8l-5-5ZM7 11l8 7M11 21h10',
  back: 'M6 5v14M18 5 9 12l9 7Z',
  next: 'M18 5v14M6 5l9 7-9 7Z',
  pause: 'M6 5h3v14H6ZM15 5h3v14h-3Z',
  play: 'M6 4l13 8-13 8Z',
  verified: 'M12 2l8 3v7q0 6-8 10-8-4-8-10V5ZM8 12l3 3 5-6',
};
function icon(k) {
  return `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="${icons[k]}" fill="${['play', 'pause'].includes(k) ? 'currentColor' : 'none'}"/></svg>`;
}
all('[data-i]').forEach((el) => el.insertAdjacentHTML('afterbegin', icon(el.dataset.i)));
const canvas = $('stage'),
  stateBox = $('state').parentElement;
let model = initial(),
  active = 0,
  tool = 0,
  view = 0,
  grid = false,
  hover = null,
  drag = null;
let primary = '',
  frames = [],
  index = -1,
  running = false,
  done = false,
  failed = '',
  worker = null,
  timer = 0,
  raf = 0;
let toastTimer = 0,
  field = null,
  undo = [],
  redo = [];
function initial(kind = 1, nx = 90) {
  const ny = nx / 3,
    px = [0, nx, nx / 2][kind],
    py = kind === 1 ? ny / 2 : 0;
  return {
    nx,
    ny,
    kind,
    budget: 40,
    radius: 1.8,
    loads: [{ px, py, dir: 0, mag: 1 }],
    mask: Array(nx * ny).fill(0),
  };
}
function problem(m) {
  const { kind, nx, ny, radius, mask } = m;
  const fixed = Array(2 * (nx + 1) * (ny + 1)).fill(false);
  if (kind === 2) fixed[2 * ny * (nx + 1)] = true;
  else for (let j = 0; j <= ny; j++) fixed[2 * j * (nx + 1)] = true;
  if (kind === 1) for (let j = 0; j <= ny; j++) fixed[2 * j * (nx + 1) + 1] = true;
  else {
    fixed[fixed.length - 1] = true;
    if (kind === 2) fixed[2 * ny * (nx + 1) + 1] = true;
  }
  const loads = m.loads.map(({ px, py, dir, mag }) => {
    const f = Array(fixed.length).fill(0),
      i = 2 * (py * (nx + 1) + px);
    f[i] = forceDir[dir][0] * mag;
    f[i + 1] = forceDir[dir][1] * mag;
    return { weight: 1 / m.loads.length, force: f };
  });
  return { nx, ny, budget: m.budget / 100, radius, mask, fixed, loads };
}
function restore(p) {
  const valid = (b) => {
    if (!b) throw Error('仅支持本工作台导出的项目文件，请确认网格、载荷和支撑设置。');
  };
  valid(p && [30, 60, 90].includes(p.nx) && p.ny === p.nx / 3);
  const { nx, ny, mask, radius } = p,
    budget = Math.round(p.budget * 100);
  valid(
    budget >= 15 &&
      budget <= 80 &&
      budget / 100 === p.budget &&
      radius >= 1 &&
      radius <= 5 &&
      Math.round(10 * radius) / 10 === radius,
  );
  valid(Array.isArray(mask) && mask.length === nx * ny && mask.every((x) => [0, 1, 2].includes(x)));
  const kind = [0, 1, 2].find(
    (k) => JSON.stringify(problem(initial(k, nx)).fixed) === JSON.stringify(p.fixed),
  );
  valid(kind !== undefined && Array.isArray(p.loads) && [1, 2].includes(p.loads.length));
  const loads = p.loads.map((l) => {
    valid(
      l &&
        l.weight === 1 / p.loads.length &&
        Array.isArray(l.force) &&
        l.force.length === p.fixed.length &&
        l.force.filter((x) => x !== 0).length === 1,
    );
    const i = l.force.findIndex((x) => x !== 0),
      val = l.force[i],
      mag = Math.abs(val);
    valid(typeof val === 'number' && mag >= 0.1 && mag <= 9.9 && Math.round(mag * 10) / 10 === mag);
    return {
      px: Math.floor(i / 2) % (nx + 1),
      py: Math.floor(i / 2 / (nx + 1)),
      dir: (i % 2 ? 0 : 1) + (val < 0 ? 2 : 0),
      mag,
    };
  });
  return { nx, ny, kind, budget, radius, mask, loads };
}
function show(msg) {
  clearTimeout(toastTimer);
  $('toast').textContent = msg;
  $('toast').hidden = false;
  toastTimer = setTimeout(() => ($('toast').hidden = true), 3500);
}
function toggleGroup(id, value) {
  all('#' + id + ' button').forEach((b) => b.setAttribute('aria-pressed', +b.dataset.id === value));
}
function progress(el) {
  const progress = el.min === el.max ? 0 : ((+el.value - el.min) / (el.max - el.min)) * 100;
  el.style.setProperty('--progress', progress + '%');
}
function sync() {
  const m = model;
  active = clamp(active, 0, m.loads.length - 1);
  toggleGroup('presets', m.kind);
  toggleGroup('meshes', m.nx);
  for (const name of ['budget', 'radius']) {
    $(name).value = m[name];
    progress($(name));
    $(name + 'Val').textContent = name === 'budget' ? m.budget + '%' : m.radius.toFixed(1);
  }
  $('cases').hidden = m.loads.length === 1;
  $('extra').innerHTML = m.loads.length === 1 ? icon('plus') + '添加工况' : icon('minus') + '移除工况 B';
  $('mesh').textContent = `${m.nx} × ${m.ny} 网格`;
  $('magnitude').value = m.loads[active].mag.toFixed(1);
  $('minus').disabled = m.loads[active].mag <= 0.1;
  $('plus').disabled = m.loads[active].mag >= 9.9;
  toggleGroup('cases', active);
  toggleGroup('direction', m.loads[active].dir);
  toggleGroup('tools', tool);
  toggleGroup('views', view);
  $('brush').hidden = tool === 0;
  $('undo').disabled = !undo.length;
  $('redo').disabled = !redo.length;
  $('unit').textContent = ['ρ', 'σ', '|u|'][view];
  document.querySelector('.legend i').style.background =
    `linear-gradient(90deg,${ramps[view].map((c) => 'rgb(' + c + ')').join(',')})`;
}
function engineering(x) {
  if (!Number.isFinite(x)) return '—';
  const [n, e] = x.toExponential(2).split('e');
  return (
    n +
    ' × 10' +
    String(+e)
      .split('')
      .map((c) => (c === '-' ? '⁻' : '⁰¹²³⁴⁵⁶⁷⁸⁹'[+c]))
      .join('')
  );
}
function trend() {
  if (!frames.length) {
    $('chart').innerHTML = '';
    return;
  }
  const series = frames.map((f) => f.compliance),
    lo = Math.min(...series),
    hi = Math.max(...series);
  const points = series.map((c, i) => [
    (4 + (i * 162) / (series.length - 1 || 1)).toFixed(2),
    (60 - (54 * (c - lo)) / (hi - lo || 1)).toFixed(2),
  ]);
  const [x, y] = points[index];
  $('chart').innerHTML =
    `<defs><linearGradient id="wash" x1="0" x2="0" y1="0" y2="1"><stop stop-color="#0ab494" stop-opacity=".32"/><stop offset="1" stop-color="#0ab494" stop-opacity=".025"/></linearGradient></defs>
    <path d="M${points.join(' L')} L${points.at(-1)[0]} 66 L4 66Z" fill="url(#wash)"/>
    <path d="M${points.join(' L')}" fill="none" stroke="#009780" stroke-width="1.9" stroke-linejoin="round" vector-effect="non-scaling-stroke"/>
    <circle cx="${x}" cy="${y}" r="3.2" fill="#008474"/>`;
}
function plot() {
  const f = frames[index];
  field = drawStage(
    canvas,
    model,
    f || drag?.preview,
    view,
    grid,
    hover,
    tool,
    +$('brush').value,
    active,
    false,
    !!drag?.modified,
  );
  if (!field) return;
  $('peak').textContent = view ? (f ? String(+field.peak.toPrecision(3)) : '—') : '1';
  const tip = $('tip');
  tip.hidden = !hover || !!drag || !f;
  if (!tip.hidden) {
    const { i, j, x, y } = hover;
    tip.textContent = `(${i}, ${j})   ${$('unit').textContent}  ${field.values[j * model.nx + i].toPrecision(4)}`;
    tip.style.left = clamp(x + 13, 4, canvas.clientWidth - tip.offsetWidth - 4) + 'px';
    tip.style.top = Math.max(4, y - 38) + 'px';
  }
}
function update() {
  raf = 0;
  const f = frames[index],
    n = frames.length,
    live = index === n - 1,
    playing = !!timer;
  const state = failed
    ? '已停止'
    : drag
      ? '编辑中'
      : playing || !live
        ? '回放中'
        : running
          ? '优化中'
          : f?.converged
            ? '已收敛'
            : done
              ? '达到步数上限'
              : '已暂停';
  stateBox.dataset.kind = running
    ? 'running'
    : failed || (!running && !playing && !f?.converged)
      ? 'waiting'
      : 'ready';
  if ($('state').textContent !== state) $('state').textContent = state;
  $('notice').hidden = !failed;
  $('notice').textContent = failed;
  $('run').innerHTML = running
    ? icon('pause') + '暂停优化'
    : !done && worker
      ? icon('play') + '继续优化'
      : icon('reset') + '重新优化';
  $('run').disabled = !!drag;
  $('verify').disabled = !done || !!drag || (!nativeAvailable && primary !== 'Wasm-GC');
  $('play').innerHTML = icon(playing || running ? 'pause' : 'play');
  $('play').title = playing ? '暂停回放' : running ? '暂停优化' : !live || done ? '回放' : '继续优化';
  $('play').setAttribute('aria-label', $('play').title);
  $('play').disabled = !n;
  $('back').disabled = index <= 0;
  $('next').disabled = !n || (live && (done || !worker));
  $('current').textContent = index + 1;
  $('total').textContent = n;
  $('timeline').max = Math.max(1, n);
  $('timeline').value = index + 1;
  $('timeline').disabled = n < 2;
  progress($('timeline'));
  $('csv').disabled = $('svg').disabled = $('png').disabled = $('snapshot').disabled = !f;
  const pct = f ? (1 - f.compliance / frames[0].compliance) * 100 : 0;
  $('compliance').textContent = f
    ? f.compliance >= 1e6
      ? f.compliance.toExponential(2)
      : f.compliance.toFixed(2)
    : '—';
  $('improve').textContent = f
    ? `${pct >= 0 ? '↓' : '↑'} ${Math.abs(pct).toFixed(2)}%  较初始`
    : '相对初始值';
  $('improve').classList.toggle('pass', pct > 0);
  $('volume').textContent = f ? (100 * f.volume).toFixed(2) + '%' : '—';
  $('target').textContent =
    `预算 ${model.budget}%` + (f && f.capacity < model.budget / 100 ? ' · 容量受限' : '');
  $('change').textContent = f ? f.change.toFixed(4) : '—';
  $('residual').textContent = f ? engineering(f.residual) : '—';
  $('verified').innerHTML = f ? icon('verified') + '平衡校验通过' : '等待验算';
  $('verified').classList.toggle('pass', !!f);
  trend();
  plot();
}
function paint() {
  if (!raf) raf = requestAnimationFrame(update);
}
function stopPlay() {
  clearInterval(timer);
  timer = 0;
}
function pause() {
  running = false;
  stopPlay();
  worker?.postMessage({ type: 'pause' });
  paint();
}
function resume() {
  stopPlay();
  index = frames.length - 1;
  running = true;
  worker.postMessage({ type: 'resume' });
  paint();
}
function invalidate() {
  worker?.terminate();
  worker = null;
  stopPlay();
  failed = '';
  done = false;
  running = false;
  frames = [];
  index = -1;
  hover = null;
  paint();
}
function message(reason) {
  if (reason.includes('below the minimum')) return '保留区域已超出预算。请增加预算或擦除部分保留区域。';
  if (reason.includes('physical load disconnected')) return '材料路径已中断。请增加预算或减少保留区域。';
  if (reason.includes('disconnected')) return '载荷与支撑之间已断开。请撤销部分挖孔或移动载荷。';
  if (reason.includes('no free component')) return '该方向已被支撑约束。请移动载荷或改换方向。';
  if (/equilibrium|energy|pivot/.test(reason)) return '平衡校验失败。请检查载荷连接、孔洞和材料预算。';
  return '求解已停止。' + reason;
}
const packed = window.FORMA_BUNDLE;
const workerURL = packed
  ? URL.createObjectURL(
      new Blob(['self.assets=', JSON.stringify(packed.assets), ';\n', packed.source], {
        type: 'text/javascript',
      }),
    )
  : 'worker.js';
function start() {
  invalidate();
  sync();
  running = true;
  cancelAnimationFrame(raf);
  update();
  const error = (reason) => {
    invalidate();
    failed = message(reason);
    paint();
  };
  try {
    const w = (worker = new Worker(workerURL));
    w.onmessage = ({ data }) => {
      if (worker !== w) return;
      if (data.type === 'error') {
        error(data.message);
        return;
      }
      if (data.type === 'ready') {
        primary = data.backend;
        $('backend').textContent = 'MoonBit · ' + data.backend;
        return;
      }
      frames.push(data.frame);
      if (running || index < 0 || data.single || (!timer && index === frames.length - 2))
        index = frames.length - 1;
      if (data.done) {
        done = true;
        running = false;
        w.terminate();
        worker = null;
      }
      paint();
    };
    w.onerror = (e) => {
      if (worker === w) error(e.message || '请打开离线版 Forma.html 或使用本地服务。');
    };
    w.postMessage({ type: 'start', model: problem(model) });
  } catch (e) {
    error('无法启动计算线程。请打开离线版 Forma.html 或使用本地服务。');
  }
}
function remember(before) {
  undo.push(before);
  if (undo.length > 60) undo.shift();
  redo.length = 0;
}
function edit(change) {
  const before = structuredClone(model);
  change(model);
  if (JSON.stringify(before) !== JSON.stringify(model)) {
    remember(before);
    start();
  } else sync();
}
function travel(from, to) {
  if (!from.length || drag) return;
  to.push(model);
  model = from.pop();
  active = 0;
  start();
}
$('undo').onclick = () => travel(undo, redo);
$('redo').onclick = () => travel(redo, undo);
$('reset').onclick = () => {
  tool = 0;
  view = 0;
  active = 0;
  edit(() => {
    model = initial();
  });
  paint();
};
$('run').onclick = () => (running ? pause() : worker ? resume() : start());
function seek(i) {
  if (!frames.length) return;
  pause();
  index = clamp(i, 0, frames.length - 1);
  paint();
}
$('timeline').oninput = (e) => seek(+e.target.value - 1);
$('back').onclick = () => seek(index - 1);
$('next').onclick = () => {
  if (index < frames.length - 1) seek(index + 1);
  else if (worker) {
    pause();
    index = frames.length - 1;
    worker.postMessage({ type: 'step' });
  }
};
function replay() {
  if (timer || running) {
    pause();
    return;
  }
  if (!frames.length) return;
  if (index === frames.length - 1 && worker) {
    resume();
    return;
  }
  if (index === frames.length - 1) index = 0;
  timer = setInterval(
    () => {
      if (index < frames.length - 1) index++;
      if (index === frames.length - 1) stopPlay();
      paint();
    },
    74 / +$('speed').value,
  );
  paint();
}
$('play').onclick = replay;
$('speed').onchange = () => {
  if (timer) {
    stopPlay();
    replay();
  }
};
function buttons(group, fn) {
  all('#' + group + ' [data-id]').forEach((el) => (el.onclick = () => fn(+el.dataset.id)));
}
buttons('presets', (kind) =>
  edit((m) => {
    if (kind === m.kind) return;
    m.kind = kind;
    m.loads = initial(kind, m.nx).loads;
    active = 0;
  }),
);
buttons('meshes', (nx) =>
  edit((m) => {
    if (nx === m.nx) return;
    const ratio = nx / m.nx,
      ny = nx / 3;
    // Every overlapping lock survives remeshing. A coarse cell may not
    // silently replace one hard constraint with the other.
    const mask = Array(nx * ny).fill(0);
    for (let j = 0; j < m.ny; j++)
      for (let i = 0; i < m.nx; i++) {
        const kind = m.mask[j * m.nx + i];
        if (!kind) continue;
        for (let y = Math.floor((j * ny) / m.ny); y < Math.ceil(((j + 1) * ny) / m.ny); y++) {
          for (let x = Math.floor((i * nx) / m.nx); x < Math.ceil(((i + 1) * nx) / m.nx); x++) {
            const k = y * nx + x;
            if (mask[k] && mask[k] !== kind) {
              show('新网格内的空洞与保留区域发生冲突，请先调整掩膜。');
              return;
            }
            mask[k] = kind;
          }
        }
      }
    m.mask = mask;
    m.loads.forEach((l) => {
      l.px = Math.round(l.px * ratio);
      l.py = Math.round(l.py * ratio);
    });
    m.nx = nx;
    m.ny = ny;
  }),
);
for (const id of ['budget', 'radius']) {
  $(id).oninput = (e) => {
    progress(e.target);
    $(id + 'Val').textContent = id === 'budget' ? e.target.value + '%' : (+e.target.value).toFixed(1);
  };
  $(id).onchange = (e) => edit((m) => (m[id] = +e.target.value));
}
function magnitude(val) {
  edit((m) => {
    const l = m.loads[active];
    l.mag = clamp(Math.round(val * 10) / 10 || l.mag, 0.1, 9.9);
  });
}
$('magnitude').onchange = (e) => magnitude(+e.target.value);
$('minus').onclick = () => magnitude(model.loads[active].mag - 0.1);
$('plus').onclick = () => magnitude(model.loads[active].mag + 0.1);
$('extra').onclick = () =>
  edit((m) => {
    if (m.loads.length === 2) {
      m.loads.pop();
      active = 0;
    } else {
      active = 1;
      const a = m.loads[0],
        px = a.px === m.nx / 2 ? Math.round(m.nx * 0.75) : m.nx / 2;
      m.loads.push({ px, py: 0, dir: 0, mag: 1 });
      tool = 0;
    }
  });
buttons('cases', (id) => {
  active = id;
  tool = 0;
  sync();
  paint();
});
buttons('direction', (dir) => edit((m) => (m.loads[active].dir = dir)));
buttons('views', (id) => {
  view = id;
  sync();
  paint();
});
function choose(id) {
  tool = id;
  sync();
  paint();
}
buttons('tools', choose);
$('grid').onclick = () => {
  grid = !grid;
  $('grid').setAttribute('aria-pressed', grid);
  paint();
};
$('expand').onclick = () => {
  const focus = document.querySelector('main').classList.toggle('focus');
  $('expand').setAttribute('aria-pressed', focus);
  $('expand').innerHTML = icon(focus ? 'shrink' : 'expand');
  paint();
};
function hit(e) {
  const rect = canvas.getBoundingClientRect(),
    x = e.clientX - rect.left,
    y = e.clientY - rect.top;
  const box = geometry(rect.width, rect.height, model.nx, model.ny);
  const px = (x - box.x) / box.s,
    py = (y - box.y) / box.s;
  const i = clamp(Math.floor(px), 0, model.nx - 1),
    j = clamp(Math.floor(py), 0, model.ny - 1);
  return { x, y, i, j, px, py, box, inside: px >= 0 && px <= model.nx && py >= 0 && py <= model.ny };
}
function arrowAt(p) {
  for (const id of [active, 1 - active]) {
    const load = model.loads[id];
    if (!load) continue;
    const { cx, cy, dx, dy, length, reverse } = arrowGeometry(load, p.box);
    const x = p.x - cx,
      y = p.y - cy,
      along = (x * dx + y * dy) * (reverse ? 1 : -1);
    if (Math.hypot(x, y) <= 10 || (Math.abs(x * dy - y * dx) < 8 && along >= 0 && along <= length))
      return id;
  }
  return -1;
}
function stamp(i, j) {
  const radius = (+$('brush').value - 1) / 2;
  for (let y = Math.max(j - radius, 0); y <= Math.min(j + radius, model.ny - 1); y++)
    for (let x = Math.max(i - radius, 0); x <= Math.min(i + radius, model.nx - 1); x++)
      model.mask[y * model.nx + x] = tool === 3 ? 0 : tool;
}
function applyPoint(p) {
  if (tool === 0) {
    const l = model.loads[active];
    l.px = clamp(Math.round(p.px - drag.ox), 0, model.nx);
    l.py = clamp(Math.round(p.py - drag.oy), 0, model.ny);
  } else {
    const a = drag.last || p,
      n = Math.max(1, Math.abs(a.i - p.i), Math.abs(a.j - p.j));
    for (let k = 1; k <= n; k++)
      stamp(Math.round(a.i + ((p.i - a.i) * k) / n), Math.round(a.j + ((p.j - a.j) * k) / n));
    drag.last = p;
  }
  if (!drag.modified && JSON.stringify(drag.before) !== JSON.stringify(model)) {
    drag.modified = true;
    drag.preview = frames[index];
    invalidate();
  }
  hover = p;
  paint();
}
canvas.onpointerdown = (e) => {
  if (drag || !e.isPrimary || e.button !== 0) return;
  const p = hit(e),
    arrow = tool ? -1 : arrowAt(p);
  if (!p.inside && arrow === -1) return;
  canvas.setPointerCapture(e.pointerId);
  if (arrow !== -1) {
    active = arrow;
    sync();
  }
  const l = model.loads[active];
  drag = {
    id: e.pointerId,
    before: structuredClone(model),
    ox: arrow === -1 ? 0 : p.px - l.px,
    oy: arrow === -1 ? 0 : p.py - l.py,
  };
  applyPoint(p);
};
canvas.onpointermove = (e) => {
  const p = hit(e);
  if (drag) {
    if (e.pointerId === drag.id) applyPoint(p);
    return;
  }
  const arrow = !tool && arrowAt(p) >= 0;
  canvas.style.cursor = arrow ? 'grab' : 'crosshair';
  hover = p.inside && !arrow ? p : null;
  paint();
};
canvas.onpointerleave = () => {
  hover = null;
  paint();
};
function finishDrag(e, commit) {
  if (!drag || drag.id !== e.pointerId) return;
  if (commit) applyPoint(hit(e));
  const { before, modified } = drag;
  drag = null;
  if (!modified) {
    hover = null;
    paint();
    return;
  }
  if (!commit) model = before;
  else if (JSON.stringify(before) !== JSON.stringify(model)) remember(before);
  start();
}
canvas.onpointerup = (e) => finishDrag(e, true);
canvas.onpointercancel = canvas.onlostpointercapture = (e) => finishDrag(e, false);
canvas.onkeydown = (e) => {
  const i = ['ArrowDown', 'ArrowRight', 'ArrowUp', 'ArrowLeft'].indexOf(e.key);
  if (i < 0 || tool) return;
  e.preventDefault();
  edit((m) => {
    const l = m.loads[active];
    l.px = clamp(l.px + forceDir[i][0], 0, m.nx);
    l.py = clamp(l.py + forceDir[i][1], 0, m.ny);
  });
};
function save(data, type, ext, name = 'forma', source = model) {
  const link = document.createElement('a');
  const url = URL.createObjectURL(data instanceof Blob ? data : new Blob([data], { type }));
  link.href = url;
  link.download = `${name}-${source.nx}x${source.ny}.${ext}`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
$('json').onclick = () => save(JSON.stringify(problem(model)), 'application/json', 'json');
$('snapshot').onclick = () => {
  const f = frames[index];
  if (!f) return;
  save(
    JSON.stringify({ problem: problem(model), frame: f }, (_, v) =>
      ArrayBuffer.isView(v) ? Array.from(v) : v,
    ),
    'application/json',
    'json',
    'forma-step-' + f.iteration,
  );
};
$('csv').onclick = () => {
  const keys = [
    'iteration',
    'volume',
    'compliance',
    'energy',
    'residual',
    'change',
    'capacity',
    'minimum',
    'converged',
  ];
  const header = keys.concat(model.loads.map((_, i) => 'compliance_' + (i + 1)));
  save(
    [header, ...frames.map((f) => keys.map((k) => f[k]).concat(...f.cases))]
      .map((row) => row.join(','))
      .join('\r\n') + '\r\n',
    'text/csv',
    'csv',
    'forma-history',
  );
};
$('svg').onclick = () => {
  const f = frames[index];
  if (!f) return;
  const exporter = new Worker(workerURL);
  const { nx, ny } = model;
  exporter.onerror = () => {
    exporter.terminate();
    show('无法加载轮廓导出模块');
  };
  exporter.onmessage = ({ data }) => {
    exporter.terminate();
    if (data.type === 'error') {
      show(data.message);
      return;
    }
    const result = new TextDecoder('utf-16le').decode(data.codes);
    save(result, 'image/svg+xml', 'svg', 'forma-outline-' + f.iteration, { nx, ny });
    if (!result.includes('<path')) show('当前帧没有密度达到 0.5 的区域。');
  };
  exporter.postMessage({ type: 'outline', nx, ny, density: f.density });
};
$('png').onclick = () => {
  const f = frames[index];
  if (!f) return;
  const out = drawStage(canvas, model, f, view, grid, null, tool, 1, active, true);
  out.toBlob((blob) =>
    blob
      ? save(
          blob,
          'image/png',
          'png',
          'forma-' + ['density', 'stress', 'displacement'][view] + '-' + f.iteration,
        )
      : show('图片导出失败'),
  );
};
$('import').onclick = () => $('file').click();
$('file').onchange = async (e) => {
  const file = e.target.files[0];
  if (!file) return;
  e.target.value = '';
  try {
    if (file.size > 120 * 1024) throw Error('文件过大，请选择工作台导出的项目 JSON。');
    const m = restore(JSON.parse(await file.text()));
    edit(() => {
      model = m;
      active = 0;
      tool = 0;
    });
    paint();
    show('项目已载入');
  } catch (e) {
    show(e instanceof SyntaxError ? '无法读取 JSON 文件。' : e.message);
  }
};
function menu(open) {
  $('downloads').hidden = !open;
  $('export').setAttribute('aria-expanded', open);
}
$('export').onclick = () => menu($('downloads').hidden);
document.addEventListener('click', (e) => {
  if (!e.target.closest('#export')) menu(false);
});
$('guide').onclick = () => $('help').showModal();
document.querySelector('#help button').onclick = () => $('help').close();
document.addEventListener('keydown', (e) => {
  if (document.querySelector('dialog[open]') || drag) return;
  if (e.key === 'Escape') {
    if (!$('downloads').hidden) menu(false);
    else if (document.querySelector('main.focus')) $('expand').click();
    else choose(0);
    return;
  }
  if (e.target.matches('input,select')) return;
  const k = e.key.toLowerCase();
  if (e.ctrlKey || e.metaKey) {
    if (k === 'z') {
      e.preventDefault();
      $(e.shiftKey ? 'redo' : 'undo').click();
    }
    return;
  }
  if (e.code === 'Space' && !e.target.matches('button')) {
    e.preventDefault();
    if (!e.repeat) replay();
  }
  if (['v', 'h', 's', 'e'].includes(k)) choose('vhse'.indexOf(k));
});

// Cross-target replay never mutates the trajectory the user is inspecting.
const nativeAvailable = location.protocol === 'http:' && location.hostname === '127.0.0.1' && !packed;
let validation = null;
const auditDialog = $('audit');
document.querySelector('#audit button').onclick = () => auditDialog.close();
auditDialog.onclose = () => {
  validation?.abort();
  validation = null;
};
async function replayNative(input, signal, check) {
  const response = await fetch('/api/solve', {
    method: 'POST',
    signal,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
  if (!response.ok) throw Error('本地 Native 服务不可用。请先完成构建。');
  const reader = response.body.getReader(),
    decoder = new TextDecoder();
  let partial = '';
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    const lines = (partial + decoder.decode(value, { stream: true })).split('\n');
    partial = lines.pop();
    for (const line of lines) if (line) check(JSON.parse(line));
  }
  if (partial.trim()) throw Error('复算数据不完整');
}
function replayJS(input, signal, check) {
  return new Promise((resolve, reject) => {
    const other = new Worker(workerURL);
    signal.addEventListener(
      'abort',
      () => {
        other.terminate();
        reject(Error('已取消'));
      },
      { once: true },
    );
    other.onmessage = ({ data }) => {
      try {
        if (data.type === 'error') throw Error(data.message);
        if (data.type === 'frame') check(data.frame);
        if (data.done) {
          other.terminate();
          resolve();
        }
      } catch (error) {
        other.terminate();
        reject(error);
      }
    };
    other.onerror = () => {
      other.terminate();
      reject(Error('复算线程异常'));
    };
    other.postMessage({ type: 'start', useJS: true, model: input });
  });
}
$('verify').onclick = async () => {
  stopPlay();
  paint();
  const input = problem(model),
    trace = frames;
  const controller = (validation = new AbortController());
  const { signal } = controller;
  const count = trace.length;
  $('pair').textContent =
    `MoonBit   ${primary}  ×  ${nativeAvailable ? 'Native' : 'JS'}　 ·　${model.nx} × ${model.ny}　 ·　${model.loads.length} 个工况`;
  $('auditState').textContent = '正在逐帧复算';
  $('auditState').style.color = '';
  $('meter').max = count;
  $('meter').value = 0;
  $('compared').textContent = '0 / ' + count;
  const max = { dc: 0, dr: 0, du: 0, equilibrium: 0 };
  let cursor = 0;
  for (const key in max) $(key).textContent = '—';
  function check(result) {
    if (signal.aborted) return;
    const f = trace[cursor++];
    if (
      result.error ||
      !f ||
      result.iteration !== f.iteration ||
      result.converged !== f.converged ||
      result.density?.length !== f.density.length ||
      result.displacement?.length !== f.displacement.length ||
      result.other_displacements?.length !== f.other_displacements.length
    )
      throw Error('两端的迭代轨迹不一致');
    max.dc = Math.max(max.dc, Math.abs(result.compliance - f.compliance) / f.compliance);
    max.equilibrium = Math.max(max.equilibrium, Math.abs(result.residual));
    for (let i = 0; i < f.density.length; i++)
      max.dr = Math.max(max.dr, Math.abs(result.density[i] - f.density[i]));
    for (const [j, u] of [f.displacement, ...f.other_displacements].entries()) {
      const v = j === 0 ? result.displacement : result.other_displacements[j - 1];
      if (u.length !== v.length) throw Error('位移场长度不一致');
      let delta = 0,
        norm = 0;
      for (let i = 0; i < u.length; i++) {
        delta += (v[i] - u[i]) ** 2;
        norm += u[i] ** 2;
      }
      max.du = Math.max(max.du, Math.sqrt(delta / norm));
    }
    for (const k in max) $(k).textContent = max[k] === 0 ? '0' : engineering(max[k]);
    $('meter').value = cursor;
    $('compared').textContent = cursor + ' / ' + count;
  }
  auditDialog.showModal();
  try {
    await (nativeAvailable ? replayNative : replayJS)(input, signal, check);
    if (signal.aborted) return;
    if (cursor !== count || !Object.values(max).every((x) => x <= 1e-8))
      throw Error('跨端误差或步数超出容差');
    $('auditState').textContent = '逐帧复算通过';
  } catch (error) {
    if (signal.aborted) return;
    controller.abort();
    $('auditState').style.color = '#b44b28';
    $('auditState').textContent = error.message;
  }
};
new ResizeObserver(paint).observe(canvas);
start();
