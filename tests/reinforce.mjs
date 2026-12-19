// Run after scripts/build.sh. Native starts from the editable problem. The
// two workers start independently from the saved physical field and level.
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { test } from 'node:test';
import { Worker } from 'node:worker_threads';
import * as js from '../web/engine/forma.mjs';

const bytes = readFileSync('web/engine/forma.wasm');
const {
  instance: { exports: wasm },
} = await WebAssembly.instantiate(bytes);
const bin = '_build/native/release/build/cmd/forma/forma.exe';
const p = JSON.parse(readFileSync('examples/two-loads.json'));
const source = JSON.parse(readFileSync('examples/two-loads.study.json'));
const cut = source.cuts[source.recommended];
const { nx, ny } = p;
const request = {
  type: 'reinforce',
  model: p,
  nx,
  ny,
  density: Float64Array.from(source.density),
  threshold: cut.threshold,
  iteration: source.source_iteration,
  limit: 32,
};
const decode = (codes) => new TextDecoder('utf-16le', { fatal: true }).decode(codes);

function cli(mode, input = p) {
  return execFileSync(bin, [mode, JSON.stringify(input)], {
    encoding: 'utf8',
    maxBuffer: 32 * 1024 * 1024,
  });
}

// Exercise the actual message handler and transfer list. Node supplies a
// Web Worker-like host. Use embedded Wasm bytes or the local JS module.
async function dispatch(data, useJS) {
  const worker = new Worker(
    "const {parentPort,workerData} = require('node:worker_threads');" +
      'globalThis.self = globalThis; self.assets = workerData;' +
      'self.postMessage = (out,transfer) => parentPort.postMessage(out,transfer);' +
      "require('./web/worker.js');" +
      "parentPort.on('message',data => self.onmessage({data}));",
    { eval: true, workerData: useJS ? null : { wasm: bytes.toString('base64') } },
  );
  try {
    return await new Promise((resolve, reject) => {
      worker.once('error', reject);
      worker.once('message', resolve);
      worker.once('exit', (code) => reject(Error('worker exited before responding, code ' + code)));
      worker.postMessage({ ...data, useJS });
    });
  } finally {
    await worker.terminate();
  }
}

function close(x, y) {
  assert.ok(Math.abs(x - y) <= 1e-8 * Math.max(1, Math.abs(y)), x + ' differs from ' + y);
}
function compare(a, b) {
  if (typeof b === 'number') return close(a, b);
  if (b === null || typeof b !== 'object') return assert.equal(a, b);
  assert.equal(Array.isArray(a), Array.isArray(b));
  if (Array.isArray(b)) assert.equal(a.length, b.length);
  else assert.deepEqual(Object.keys(a).sort(), Object.keys(b).sort());
  for (const key of Object.keys(b)) compare(a[key], b[key]);
}

function verify(r) {
  assert.deepEqual(r.problem, p);
  assert.equal(r.source_iteration, source.source_iteration);
  assert.equal(r.threshold, cut.threshold);
  assert.equal(r.limit, 32);
  assert.deepEqual(r.initial, cut.solid);
  compare(r.density, source.density);
  compare(r.start, cut.result);
  const solid = r.initial.slice();
  let peak = r.start.envelope.compliance,
    work = r.start.compliance;
  const capacity = Math.floor(nx * ny * p.budget + 1e-9);
  assert.equal(r.steps.length, capacity - cut.cells);
  assert.ok(r.steps.length > 0);
  for (const step of r.steps) {
    const { cell, gains } = step;
    assert.equal(gains.length, nx * ny);
    for (const [i, g] of gains.entries()) {
      if (g === -1) continue;
      assert.ok(Number.isFinite(g) && g >= 0 && !solid[i] && p.mask[i] === 0);
      assert.ok(
        solid[i - nx] || solid[i + nx] || (i % nx && solid[i - 1]) || (i % nx < nx - 1 && solid[i + 1]),
      );
    }
    const max = Math.max(...gains),
      tol = peak * 1e-10;
    assert.equal(
      cell,
      gains.findIndex((g) => g > tol && g >= max - tol),
    );
    assert.ok(cell >= 0);
    close(step.predicted, peak - gains[cell]);
    close(step.peak, step.predicted);
    assert.ok(step.peak < peak && step.compliance <= work * (1 + 1e-8) && step.residual <= 1e-8);
    solid[cell] = true;
    peak = step.peak;
    work = step.compliance;
  }
  assert.equal(solid.filter(Boolean).length, capacity);
  close(r.finish.envelope.compliance, peak);
  close(r.finish.compliance, work);
  assert.equal(r.baseline_cells.length, r.steps.length);
  assert.ok(peak < r.baseline.envelope.compliance);
  return solid;
}

test('Native and both worker targets agree on the complete gain fields, decisions, solves and SVG', async (t) => {
  const report = cli('reinforce'),
    svg = cli('reinforced-svg');
  const reference = JSON.parse(report);
  const solid = verify(reference);
  compare(reference, JSON.parse(readFileSync('examples/reinforce.json')));
  assert.equal(svg.trim(), readFileSync('examples/reinforce.svg', 'utf8').trim());
  assert.match(svg, /^<svg [^>]*viewBox="0 0 60 20">/);
  for (const useJS of [false, true]) {
    const out = await dispatch(request, useJS);
    assert.equal(out.type, 'reinforce', out.message);
    assert.ok(out.codes instanceof Uint16Array);
    const r = JSON.parse(decode(out.codes));
    assert.deepEqual(verify(r), solid);
    assert.deepEqual(
      r.steps.map((s) => s.cell),
      reference.steps.map((s) => s.cell),
    );
    assert.deepEqual(r.baseline_cells, reference.baseline_cells);
    compare(r, reference);
    const trial = await dispatch({ type: 'trial', nx, ny, model: p, density: solid }, useJS);
    assert.equal(trial.type, 'trial', trial.message);
    compare(JSON.parse(decode(trial.codes)), reference.finish);
    for (const wrong of [Array(nx * ny).fill(1), source.density, Array(nx * ny).fill(false)]) {
      const rejected = await dispatch({ type: 'trial', nx, ny, model: p, density: wrong }, useJS);
      assert.equal(rejected.type, 'error');
    }
    const drawing = await dispatch({ type: 'solid', nx, ny, density: solid }, useJS);
    assert.equal(drawing.type, 'solid', drawing.message);
    assert.equal(decode(drawing.codes), svg.trim());
  }
  mkdirSync('_build/check', { recursive: true });
  writeFileSync('_build/check/reinforce.json', report);
  writeFileSync('_build/check/reinforce.svg', svg);
  t.diagnostic(
    JSON.stringify({
      cells: solid.filter(Boolean).length,
      steps: reference.steps.length,
      evaluated: reference.steps.reduce((n, s) => n + s.gains.filter((g) => g >= 0).length, 0),
      peak: reference.finish.envelope.compliance,
      baseline: reference.baseline.envelope.compliance,
    }),
  );
});

test('short-lived reports reject stale, incomplete and ineligible inputs and honor the step limit', () => {
  for (const api of [wasm, js]) {
    const build = (t = cut.threshold, limit = 1) => api.buildReinforcement(source.source_iteration, t, limit);
    function refused(status) {
      assert.equal(status, -1);
      assert.equal(api.outlineUnit(0), -1);
      assert.ok(api.errorUnit(0) >= 0);
    }
    refused(build());
    assert.equal(api.init(nx, ny, p.budget, p.radius), 0);
    p.mask.forEach((m, i) => {
      if (m) assert.equal(api.mask(i, m), 0);
    });
    p.fixed.forEach((f, i) => {
      if (f) assert.equal(api.fix(i), 0);
    });
    for (const load of p.loads) {
      assert.equal(api.addCase(load.weight), 0);
      load.force.forEach((v, i) => {
        if (v) assert.equal(api.force(i, v), 0);
      });
    }
    assert.equal(api.beginOutline(ny, nx), 0);
    refused(build());
    assert.equal(api.beginOutline(nx, ny), 0);
    refused(build());
    source.density.forEach((v, i) => assert.equal(api.setDensity(i, v), 0));
    const n = build();
    assert.ok(n > 0);
    assert.equal(api.errorUnit(0), -1);
    assert.equal(api.outlineUnit(-1), -1);
    assert.equal(api.outlineUnit(n), -1);
    const short = JSON.parse(decode(Uint16Array.from({ length: n }, (_, i) => api.outlineUnit(i))));
    assert.equal(short.limit, 1);
    assert.equal(short.steps.length, 1);
    assert.equal(short.steps[0].cell, 367);
    close(short.finish.envelope.compliance, short.steps[0].peak);
    refused(build(0.5)); // mechanically valid, above budget
    refused(build(0.55)); // within budget, point contact
    refused(build(NaN));
    refused(build(cut.threshold, 0));
    refused(build(cut.threshold, 65));
    refused(api.buildReinforcement(-1, cut.threshold, 1));
    assert.ok(build() > 0);
    assert.equal(api.init(nx, ny, p.budget, p.radius), 0);
    assert.equal(api.outlineUnit(0), -1);
    refused(build());
  }
});

test('worker rejects bad messages without leaking data or truncating oversized integers', async () => {
  for (const overrides of [
    { limit: 2 ** 32 + 1 },
    { iteration: 1.1 },
    { threshold: 0.5 },
    { density: request.density.slice(1) },
  ]) {
    const response = await dispatch({ ...request, ...overrides }, false);
    assert.equal(response.type, 'error');
    assert.ok(response.message);
    assert.equal(response.codes, undefined);
  }
});

test('CLI rejects loose reference trajectories and invalid problem JSON before emitting geometry', () => {
  for (const mode of ['reinforce', 'reinforced-svg', 'refine', 'refined-svg']) {
    for (const arg of ['reference30', 'reference60', '{}']) {
      const bad = spawnSync(bin, [mode, arg], { encoding: 'utf8' });
      assert.equal(bad.status, 2);
      assert.ok(JSON.parse(bad.stdout).error);
    }
  }
});

test('fixed-volume refinement agrees across Native and both workers, including the final SVG', async () => {
  const report = cli('refine'),
    svg = cli('refined-svg');
  const reference = JSON.parse(report);
  assert.deepEqual(reference.initial, cut.solid);
  assert.deepEqual(reference.removed, []);
  compare(reference.feasible, reference.start);
  assert.equal(reference.swaps.length, 6);
  const solid = reference.initial.slice();
  let peak = reference.feasible.envelope.compliance;
  for (const step of reference.swaps) {
    assert.ok(solid[step.out_cell] && !solid[step.in_cell]);
    solid[step.out_cell] = false;
    solid[step.in_cell] = true;
    assert.ok(step.peak < peak * (1 - 1e-8) && step.residual <= 1e-8);
    peak = step.peak;
  }
  close(peak, reference.finish.envelope.compliance);
  assert.equal(solid.filter(Boolean).length, cut.cells);
  for (const useJS of [false, true]) {
    const out = await dispatch({ ...request, type: 'refine', limit: 6 }, useJS);
    assert.equal(out.type, 'refine', out.message);
    compare(JSON.parse(decode(out.codes)), reference);
    const drawing = await dispatch({ type: 'solid', nx, ny, density: solid }, useJS);
    assert.equal(drawing.type, 'solid', drawing.message);
    assert.equal(decode(drawing.codes), svg.trim());
    for (const limit of [-1, 13, 2 ** 32 + 1, 1.1]) {
      const refused = await dispatch({ ...request, type: 'refine', limit }, useJS);
      assert.equal(refused.type, 'error');
      assert.equal(refused.codes, undefined);
    }
  }
  mkdirSync('_build/check', { recursive: true });
  writeFileSync('_build/check/refine.json', report);
  writeFileSync('_build/check/refine.svg', svg);
});

test('the distributed cantilever repairs an over-budget cut identically on three targets', async () => {
  const model = JSON.parse(readFileSync('examples/repair.json'));
  const { nx, ny } = model;
  const ref = JSON.parse(cli('refine', model));
  compare(ref, JSON.parse(readFileSync('examples/repair-result.json')));
  const svg = cli('refined-svg', model).trim();
  assert.equal(svg, readFileSync('examples/repair.svg', 'utf8').trim());
  assert.equal(ref.initial.filter(Boolean).length, 164);
  assert.equal(ref.removed.length, 44);
  assert.equal(ref.swaps.length, 6);
  const solid = ref.initial.slice();
  for (const i of ref.removed) {
    assert.ok(solid[i]);
    solid[i] = false;
  }
  for (const m of ref.swaps) {
    assert.ok(solid[m.out_cell] && !solid[m.in_cell]);
    solid[m.out_cell] = false;
    solid[m.in_cell] = true;
  }
  assert.equal(solid.filter(Boolean).length, 120);
  for (const useJS of [false, true]) {
    const out = await dispatch(
      {
        type: 'refine',
        model,
        nx,
        ny,
        density: Float64Array.from(ref.density),
        threshold: ref.threshold,
        iteration: ref.source_iteration,
        limit: 6,
      },
      useJS,
    );
    assert.equal(out.type, 'refine', out.message);
    compare(JSON.parse(decode(out.codes)), ref);
    const shape = await dispatch({ type: 'solid', nx, ny, density: solid }, useJS);
    assert.equal(shape.type, 'solid', shape.message);
    assert.equal(decode(shape.codes), svg);
  }
});
