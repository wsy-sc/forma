/* One worker owns one MoonBit session. The host can cancel a costly
   factorization immediately by terminating this worker on the next edit. */
let api,
  model,
  paused = false,
  done = false,
  pending = false;
async function loadEngine(useJS) {
  const packed = self.assets;
  if (!useJS)
    try {
      const bytes = packed
        ? Uint8Array.from(atob(packed.wasm), (c) => c.charCodeAt(0))
        : await (await fetch('engine/forma.wasm')).arrayBuffer();
      api = (await WebAssembly.instantiate(bytes)).instance.exports;
      return 'Wasm-GC';
    } catch (error) {
      // Only loading/compilation errors trigger fallback, never solver failures.
    }
  {
    const src = packed
      ? URL.createObjectURL(new Blob([packed.js], { type: 'text/javascript' }))
      : './engine/forma.mjs';
    try {
      api = await import(src);
    } finally {
      if (packed) URL.revokeObjectURL(src);
    }
    return 'JS';
  }
}
function checked(result) {
  if (result >= 0) return result;
  let msg = '';
  for (let i = 0, c; i < 1024 && (c = api.errorUnit(i)) >= 0; i++) msg += String.fromCharCode(c);
  throw Error(msg || 'MoonBit error');
}
function fillProblem(p) {
  checked(api.init(p.nx, p.ny, p.budget, p.radius));
  p.mask.forEach((kind, i) => {
    if (kind) checked(api.mask(i, kind));
  });
  p.fixed.forEach((active, i) => {
    if (active) checked(api.fix(i));
  });
  for (const load of p.loads) {
    checked(api.addCase(load.weight));
    load.force.forEach((v, i) => {
      if (v) checked(api.force(i, v));
    });
  }
}
function vector(id, n, offset = 0) {
  const v = new Float64Array(n);
  for (let i = 0; i < n; i++) v[i] = api.read(id, i + offset);
  return v;
}
function sendFrame(single = false) {
  const converged = checked(api.step()) === 1;
  const [iteration, volume, compliance, energy, residual, change, capacity, minimum] = vector(0, 8);
  const n = model.nx * model.ny;
  const density = vector(1, n),
    stress = vector(2, n),
    displacement = vector(4, model.fixed.length);
  const cases = vector(8, model.loads.length);
  const other_displacements = model.loads
    .slice(1)
    .map((_, i) => vector(9, model.fixed.length, model.fixed.length * i));
  done = converged || iteration >= 300;
  postMessage(
    {
      type: 'frame',
      single,
      frame: {
        iteration,
        volume,
        compliance,
        energy,
        residual,
        change,
        capacity,
        minimum,
        converged,
        density,
        stress,
        displacement,
        other_displacements,
        cases,
      },
      done,
    },
    [
      density.buffer,
      stress.buffer,
      displacement.buffer,
      cases.buffer,
      ...other_displacements.map((v) => v.buffer),
    ],
  );
}
function fail(error) {
  done = true;
  postMessage({ type: 'error', message: error.message });
}
function schedule() {
  if (done || pending || paused || !model) return;
  pending = true;
  setTimeout(() => {
    pending = false;
    if (paused || done) return;
    try {
      sendFrame();
      schedule();
    } catch (error) {
      fail(error);
    }
  }, 0);
}
self.onmessage = async ({ data }) => {
  try {
    if (['outline', 'study', 'solid'].includes(data.type)) {
      await loadEngine(false);
      if (api.beginOutline(data.nx, data.ny) < 0) throw Error('无效网格');
      data.density.forEach((v, i) => {
        if (api.setDensity(i, v) < 0) throw Error('无效密度');
      });
      if (data.type === 'study') fillProblem(data.model);
      const len =
        data.type === 'study'
          ? checked(api.buildStudy(data.iteration))
          : data.type === 'solid'
            ? checked(api.solidOutline())
            : api.extractOutline(0.5);
      if (len < 0) throw Error('轮廓提取失败');
      const codes = new Uint16Array(len);
      for (let i = 0; i < len; i++) codes[i] = api.outlineUnit(i);
      postMessage({ type: data.type, codes }, [codes.buffer]);
      return;
    }
    if (data.type === 'start') {
      const backend = await loadEngine(data.useJS);
      postMessage({ type: 'ready', backend });
      fillProblem(data.model);
      checked(api.prepare(0));
      model = data.model;
    } else if (data.type === 'step') {
      paused = true;
      if (!done && model) sendFrame(true);
    } else {
      paused = data.type === 'pause';
    }
    schedule();
  } catch (error) {
    fail(error);
  }
};
