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
  checked(api.init(checkedInteger(p.nx), checkedInteger(p.ny), p.budget, p.radius));
  const n = p.nx * p.ny,
    dofs = 2 * (p.nx + 1) * (p.ny + 1);
  if (p.mask.length !== n || p.fixed.length !== dofs) throw Error('掩膜或支撑与网格尺寸不一致');
  for (let i = 0; i < n; i++) {
    if (p.mask[i] !== 0) checked(api.mask(i, checkedInteger(p.mask[i])));
  }
  for (let i = 0; i < dofs; i++) {
    if (typeof p.fixed[i] !== 'boolean') throw Error('无效支撑');
    if (p.fixed[i]) checked(api.fix(i));
  }
  for (const load of p.loads) {
    if (load.force.length !== dofs) throw Error('载荷与网格尺寸不一致');
    checked(api.addCase(load.weight));
    for (let i = 0; i < dofs; i++) {
      const v = load.force[i];
      if (!Number.isFinite(v)) throw Error('无效载荷');
      if (v !== 0) checked(api.force(i, v));
    }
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
// WebAssembly converts JS numbers to i32 before MoonBit can check them.
// Reject wraparound and fractional values at this boundary.
function checkedInteger(value) {
  if (!Number.isInteger(value) || value < 0 || value > 2147483647) throw Error('无效整数参数');
  return value;
}
function buildReport(data) {
  const { type, nx, ny, density } = data;
  if (api.beginOutline(checkedInteger(nx), checkedInteger(ny)) < 0) throw Error('无效网格');
  if (density?.length !== nx * ny) throw Error('密度与网格尺寸不一致');
  for (let i = 0; i < density.length; i++) {
    const v =
      (type === 'remesh' || type === 'remesh-svg' || type === 'solid' || type === 'trial' || type === 'stress-map') && typeof density[i] === 'boolean'
        ? +density[i]
        : density[i];
    if (!Number.isFinite(v) || api.setDensity(i, v) < 0) throw Error('无效密度');
  }
  if (type === 'solid') return checked(api.solidOutline());
  if (type === 'outline') return api.extractOutline(0.5);
  const p = data.model;
  if (p?.nx !== nx || p?.ny !== ny) throw Error('模型与网格尺寸不一致');
  fillProblem(p);
  if (type === 'remesh') {
    if (data.repair !== undefined && typeof data.repair !== 'boolean') throw Error('无效修复选项');
    return checked(api.remeshSolid(data.repair === true ? 1 : 0));
  }
  if (type === 'remesh-svg') return checked(api.remeshSvg());
  if (type === 'trial') return checked(api.solveSolid());
  if (type === 'stress-map') return checked(api.buildStressMap());
  const iteration = checkedInteger(data.iteration);
  if (type === 'study') return checked(api.buildStudy(iteration));
  if (!Number.isFinite(data.threshold)) throw Error('无效阈值');
  if (type === 'refine') {
    return checked(
      api.buildRefinement(
        iteration,
        data.threshold,
        checkedInteger(data.limit === undefined ? 6 : data.limit),
      ),
    );
  }
  const limit = checkedInteger(data.limit === undefined ? 32 : data.limit);
  return checked(api.buildReinforcement(iteration, data.threshold, limit));
}
function sendReport(type, len) {
  const codes = new Uint16Array(len);
  for (let i = 0; i < len; i++) codes[i] = api.outlineUnit(i);
  postMessage({ type, codes }, [codes.buffer]);
}
let compassReady = false;
self.onmessage = async ({ data }) => {
  try {
    if (data.type === 'probe') {
      if (!compassReady || !Number.isFinite(data.a) || !Number.isFinite(data.b))
        throw Error('载荷基底尚未就绪或系数无效');
      return sendReport('probe', checked(api.probeLoads(data.a, data.b)));
    }
    compassReady = false;
    if (data.type === 'mesh') {
      await loadEngine(data.useJS);
      return sendReport('mesh', checked(api.buildMesh(checkedInteger(data.kind))));
    }
    if (['outline', 'study', 'solid', 'remesh', 'remesh-svg', 'reinforce', 'trial', 'refine', 'stress-map'].includes(data.type)) {
      await loadEngine(data.useJS);
      const len = buildReport(data);
      if (len < 0) throw Error('轮廓提取失败');
      compassReady = data.type === 'stress-map';
      return sendReport(data.type, len);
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
