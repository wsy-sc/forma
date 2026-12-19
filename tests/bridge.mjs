// Run with node tests/bridge.mjs after scripts/build.sh. No browser or npm dependencies.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { gunzipSync } from 'node:zlib';
import * as js from '../web/engine/forma.mjs';

const bytes = readFileSync(new URL('../web/engine/forma.wasm', import.meta.url));
const { instance } = await WebAssembly.instantiate(bytes);
const engines = { 'Wasm-GC': instance.exports, JS: js };
const fields = [
  'stats',
  'density',
  'stress',
  'work',
  'displacement',
  'reaction',
  'gradient',
  'design',
  'cases',
  'other',
];

function diagnostic(api) {
  let reason = '';
  assert.equal(api.errorUnit(-1), -1);
  for (let i = 0; i < 4096; i++) {
    const unit = api.errorUnit(i);
    if (unit === -1) return reason;
    assert.ok(Number.isInteger(unit) && unit >= 0 && unit <= 65535);
    reason += String.fromCharCode(unit);
  }
  assert.fail('unterminated worker diagnostic');
}

function empty(api) {
  for (let i = 0; i < fields.length; i++) assert.equal(api.read(i, 0), -1);
}

function rejected(api, status, message) {
  assert.equal(status, -1);
  assert.match(diagnostic(api), message);
  empty(api);
}

function close(actual, expected, atol, label) {
  if (!(Math.abs(actual - expected) <= atol)) {
    assert.fail(label + ': expected ' + expected + ' ± ' + atol + ', got ' + actual);
  }
}

function init(api, nx, ny, budget = 0.4, radius = 1.5) {
  assert.equal(api.init(nx, ny, budget, radius), 0);
  assert.equal(diagnostic(api), '');
  empty(api);
}

function halfBeam(api, nx, ny, budget, radius) {
  init(api, nx, ny, budget, radius);
  for (let y = 0; y <= ny; y++) assert.equal(api.fix(2 * y * (nx + 1)), 0);
  assert.equal(api.fix(2 * (nx + 1) * (ny + 1) - 1), 0);
  assert.equal(api.addCase(1), 0);
  assert.equal(api.force(1, 1), 0);
}

function prepare(api, mode) {
  assert.equal(api.prepare(mode), 0, diagnostic(api));
  empty(api);
}

function snapshot(api, nx, ny, cases, iteration) {
  const status = api.step();
  assert.ok(status === 0 || status === 1, diagnostic(api));
  const n = nx * ny,
    dofs = 2 * (nx + 1) * (ny + 1);
  const sizes = [8, n, n, n, dofs, dofs, n, n, cases, (cases - 1) * dofs];
  const f = { done: status === 1 };
  for (const [field, name] of fields.entries()) {
    const size = sizes[field];
    assert.equal(api.read(field, -1), -1);
    assert.equal(api.read(field, size), -1);
    const a = new Float64Array(size);
    for (let i = 0; i < size; i++) {
      a[i] = api.read(field, i);
      if (!Number.isFinite(a[i])) assert.fail(name + '[' + i + '] is nonfinite');
    }
    f[name] = a;
  }
  assert.equal(api.read(fields.length, 0), -1);
  const [step, v, c, energy, residual, change, capacity, minimum] = f.stats;
  assert.equal(step, iteration);
  assert.equal(f.done, change <= 0.01);
  assert.ok(change >= 0 && change <= 0.2 + 1e-12);
  assert.ok(c > 0 && residual >= 0 && residual <= 1e-8);
  assert.ok(minimum >= 0 && minimum <= v + 1e-12 && v <= capacity + 1e-12 && capacity <= 1);
  assert.ok(f.density.every((x) => x >= 0 && x <= 1));
  assert.ok(f.design.every((x) => x >= 0 && x <= 1));
  assert.ok(f.stress.every((x) => x >= 0) && f.work.every((x) => x >= 0));
  assert.ok(f.gradient.every((x) => x <= 0) && f.cases.every((x) => x > 0));
  close(f.density.reduce((a, b) => a + b, 0) / n, v, 1e-12, 'mean physical density');
  close(
    f.work.reduce((a, b) => a + b, 0),
    energy,
    1e-10 * c,
    'total element work',
  );
  close(energy, c, 1e-8 * c, 'energy consistency');
  return f;
}

for (const [name, api] of Object.entries(engines)) {
  test(name + ' rejects malformed edits and invalidates failed or replaced snapshots', () => {
    empty(api);
    rejected(api, api.step(), /session/i);
    rejected(api, api.prepare(0), /input/i);
    rejected(api, api.init(2147483647, 2, 0.4, 1.5), /mesh/i);
    init(api, 6, 2);
    rejected(api, api.mask(-1, 0), /mask/i);
    rejected(api, api.mask(12, 1), /mask/i);
    rejected(api, api.mask(0, 3), /mask/i);
    rejected(api, api.fix(42), /support/i);
    rejected(api, api.force(1, 1), /case/i);
    init(api, 6, 2);
    for (let i = 0; i < 8; i++) assert.equal(api.addCase(1), 0);
    rejected(api, api.addCase(1), /load/i);
    halfBeam(api, 6, 2);
    rejected(api, api.force(42, 0), /force/i);
    for (const [budget, radius, err] of [
      [NaN, 1.5, /budget/i],
      [0.4, Infinity, /radius/i],
    ]) {
      halfBeam(api, 6, 2, budget, radius);
      rejected(api, api.prepare(0), err);
    }
    halfBeam(api, 6, 2);
    assert.equal(api.force(1, NaN), 0);
    rejected(api, api.prepare(0), /force/i);
    halfBeam(api, 6, 2);
    assert.equal(api.force(1, 0), 0);
    assert.equal(api.force(0, 1), 0);
    rejected(api, api.prepare(0), /free/i);
    halfBeam(api, 6, 2);
    assert.equal(api.addCase(-1), 0);
    assert.equal(api.force(13, 1), 0);
    rejected(api, api.prepare(0), /load/i);
    halfBeam(api, 6, 2, 0.01);
    assert.equal(api.mask(1, 2), 0);
    rejected(api, api.prepare(0), /minimum/i);
    init(api, 6, 2);
    assert.equal(api.fix(0), 0);
    assert.equal(api.addCase(1), 0);
    assert.equal(api.force(13, 1), 0);
    for (const i of [3, 9]) assert.equal(api.mask(i, 1), 0);
    rejected(api, api.prepare(0), /disconnected/i);
    // Connected material can still have unconstrained rigid motions.
    init(api, 6, 2);
    assert.equal(api.fix(0), 0);
    assert.equal(api.addCase(1), 0);
    assert.equal(api.force(13, 1), 0);
    const result = api.prepare(0);
    rejected(api, result === 0 ? api.step() : result, /rigid|support/i);
    halfBeam(api, 6, 2);
    prepare(api, 0);
    snapshot(api, 6, 2, 1, 1);
    rejected(api, api.init(0, 0, 0.4, 1.5), /mesh/i);
    rejected(api, api.step(), /session/i);
    halfBeam(api, 6, 2);
    prepare(api, 0);
    snapshot(api, 6, 2, 1, 1);
    init(api, 2, 2);
    rejected(api, api.step(), /session/i);
  });
}

// Compare every scalar getter on both targets before checking the independent
// pre-update DTU measurements. Reference densities are little-endian float32.
for (const [nx, count] of [
  [30, 86],
  [60, 91],
]) {
  test('DTU half MBB ' + nx + ' on both backends, ' + count + ' frames', (t) => {
    const ny = nx / 3,
      n = nx * ny;
    const fixture = (suffix) => readFileSync(new URL('./reference/mbb' + nx + suffix, import.meta.url));
    const rows = (suffix) =>
      fixture(suffix)
        .toString('utf8')
        .trim()
        .split('\n')
        .slice(1)
        .map((line) => line.split(',').map(Number));
    const golden = rows('.csv'),
      gradients = rows('_fd.csv');
    const density = gunzipSync(fixture('.f32.gz'));
    assert.equal(golden.length, count);
    assert.equal(density.length, 4 * n * count);
    assert.equal(gradients.length, 9);
    for (const api of Object.values(engines)) {
      halfBeam(api, nx, ny);
      prepare(api, 1);
    }
    let maxC = 0,
      maxDensity = 0,
      maxGradient = 0,
      maxResidual = 0,
      probes = 0;
    for (let k = 0; k < count; k++) {
      const [i, c, v, change] = golden[k];
      assert.equal(i, k + 1);
      const label = 'frame ' + i;
      const [f, other] = Object.values(engines).map((api) => snapshot(api, nx, ny, 1, i));
      assert.deepEqual(f, other, label + ' cross-target snapshot');
      assert.equal(f.done, i === count, label + ' convergence');
      assert.equal(f.stats[2], f.cases[0]);
      assert.equal(f.displacement[1], f.cases[0]);
      close(f.reaction.at(-1), -1, 1e-8, label + ' vertical reaction');
      close(f.stats[1], v, 1e-7, label + ' volume');
      close(f.stats[2] / c, 1, 1e-6, label + ' relative compliance');
      close(f.stats[5], change, 1e-6, label + ' OC change');
      maxC = Math.max(maxC, Math.abs(f.stats[2] / c - 1));
      maxResidual = Math.max(maxResidual, f.stats[4]);
      for (let j = 0; j < n; j++) {
        const err = Math.abs(f.density[j] - density.readFloatLE(4 * (k * n + j)));
        if (!(err <= 1e-6)) assert.fail(label + ' density[' + j + '] error ' + err);
        maxDensity = Math.max(maxDensity, err);
      }
      for (const [at, cell, , dc] of gradients) {
        if (at !== i) continue;
        probes++;
        close(f.gradient[cell] / dc, 1, 1e-6, label + ' gradient[' + cell + ']');
        maxGradient = Math.max(maxGradient, Math.abs(f.gradient[cell] / dc - 1));
      }
    }
    assert.equal(probes, gradients.length);
    for (const api of Object.values(engines)) rejected(api, api.step(), /converged/i);
    t.diagnostic(JSON.stringify({ maxC, maxDensity, maxGradient, maxResidual }));
  });
}

test('edited cantilever respects the physical budget and combines two independent load cases', (t) => {
  const nx = 18,
    ny = 8,
    budget = 0.42,
    w = nx + 1;
  const hole = [62, 63, 80, 81],
    solid = [71, 89];
  const down = [[2 * (4 * w + nx) + 1, 1]];
  const oblique = [
    [2 * nx, 0.5],
    [2 * nx + 1, -0.25],
  ];
  function begin(api, target, loads) {
    init(api, nx, ny, target);
    for (let y = 0; y <= ny; y++) {
      assert.equal(api.fix(2 * y * w), 0);
      assert.equal(api.fix(2 * y * w + 1), 0);
    }
    for (const j of hole) assert.equal(api.mask(j, 1), 0);
    for (const j of solid) assert.equal(api.mask(j, 2), 0);
    for (const [weight, forces] of loads) {
      assert.equal(api.addCase(weight), 0);
      for (const [i, value] of forces) assert.equal(api.force(i, value), 0);
    }
    prepare(api, 0);
    return snapshot(api, nx, ny, loads.length, 1);
  }

  // Both independent solves start from the same edited physical field.
  const current = Object.values(engines).map((api) => {
    const full = begin(api, 1, [[1, down]]);
    assert.ok(full.stats[6] < 1);
    close(full.stats[1], full.stats[6], 1e-12, 'attainable capacity');
    const a = begin(api, budget, [[1, down]]);
    const b = begin(api, budget, [[1, oblique]]);
    const pair = begin(api, budget, [
      [0.75, down],
      [1.25, oblique],
    ]);
    assert.deepEqual(pair.density, a.density);
    assert.deepEqual(pair.density, b.density);
    assert.deepEqual(pair.displacement, a.displacement);
    assert.deepEqual(pair.reaction, a.reaction);
    assert.deepEqual(pair.other, b.displacement);
    assert.equal(pair.cases[0], a.stats[2]);
    assert.equal(pair.cases[1], b.stats[2]);
    assert.equal(pair.stats[4], Math.max(a.stats[4], b.stats[4]));
    for (let j = 0; j < nx * ny; j++) {
      assert.equal(pair.stress[j], Math.max(a.stress[j], b.stress[j]));
      for (const key of ['work', 'gradient']) {
        const sum = 0.75 * a[key][j] + 1.25 * b[key][j];
        close(pair[key][j], sum, 1e-11 * (1 + Math.abs(sum)), 'weighted ' + key);
      }
    }
    return pair;
  });

  let maxExcess = 0;
  for (let i = 1; i <= 200; i++) {
    const [f, other] =
      i === 1 ? current : Object.values(engines).map((api) => snapshot(api, nx, ny, 2, i));
    assert.deepEqual(f, other, 'strict-mode cross-target snapshot ' + i);
    const [, volume, c, , , , capacity, minimum] = f.stats;
    assert.ok(minimum > solid.length / (nx * ny) && capacity < 1 - hole.length / (nx * ny));
    assert.ok(volume <= budget + 1e-9);
    maxExcess = Math.max(maxExcess, volume - budget);
    close(c, 0.75 * f.cases[0] + 1.25 * f.cases[1], 1e-11 * c, 'weighted compliance');
    for (const j of [...hole, ...solid]) {
      assert.equal(f.density[j], hole.includes(j) ? 0 : 1);
      assert.equal(f.design[j], f.density[j]);
      assert.equal(f.gradient[j], 0);
    }
    if (f.done) {
      assert.ok(i > 1 && c < current[0].stats[2]);
      t.diagnostic(JSON.stringify({ strictFrames: i, maxExcess }));
      return;
    }
  }
  assert.fail('edited two-case beam did not converge in 200 steps');
});
