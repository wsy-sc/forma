// The CLI has to optimize again from input. Neither Web target is given the
// CLI results. Check the exact masks, classification and physics, not a hash.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { test } from 'node:test';
import * as js from '../web/engine/forma.mjs';
const {
  instance: { exports: wasm },
} = await WebAssembly.instantiate(readFileSync('web/engine/forma.wasm'));
const bin = '_build/native/release/build/cmd/forma/forma.exe';
const path = '_build/check/';
mkdirSync(path, { recursive: true });
function read(api, n) {
  assert.ok(n > 0);
  const codes = new Uint16Array(n);
  for (let i = 0; i < n; i++) codes[i] = api.outlineUnit(i);
  assert.equal(api.outlineUnit(n), -1);
  return new TextDecoder('utf-16le').decode(codes);
}
function field(api, p, values) {
  assert.equal(api.beginOutline(p.nx, p.ny), 0);
  values.forEach((v, i) => assert.equal(api.setDensity(i, +v), 0));
}
function report(api, p) {
  const { nx, ny, mask, fixed, loads } = p;
  assert.equal(api.init(nx, ny, p.budget, p.radius), 0);
  mask.forEach((v, i) => {
    if (v) assert.equal(api.mask(i, v), 0);
  });
  fixed.forEach((v, i) => {
    if (v) assert.equal(api.fix(i), 0);
  });
  for (const l of loads) {
    assert.equal(api.addCase(l.weight), 0);
    l.force.forEach((v, i) => {
      if (v) assert.equal(api.force(i, v), 0);
    });
  }
  assert.equal(api.prepare(0), 0);
  let i = 1;
  for (; i <= 300; i++) {
    const status = api.step();
    assert.ok(status >= 0);
    if (status === 1) break;
  }
  assert.ok(i <= 300);
  const rho = Array.from({ length: nx * ny }, (_, j) => api.read(1, j));
  const source = api.read(0, 2);
  // Geometry jobs use a detached copy of the problem on a new worker.
  assert.equal(api.init(nx, ny, p.budget, p.radius), 0);
  mask.forEach((v, i) => {
    if (v) assert.equal(api.mask(i, v), 0);
  });
  fixed.forEach((v, i) => {
    if (v) assert.equal(api.fix(i), 0);
  });
  for (const l of loads) {
    assert.equal(api.addCase(l.weight), 0);
    l.force.forEach((v, i) => {
      if (v) assert.equal(api.force(i, v), 0);
    });
  }
  field(api, p, rho);
  const out = JSON.parse(read(api, api.buildStudy(i)));
  assert.ok(Math.abs(out.source_compliance / source - 1) < 1e-10);
  assert.equal(out.source_iteration, i);
  const cut = out.cuts[out.recommended];
  field(api, p, cut.solid);
  return [out, read(api, api.solidOutline())];
}
const p = JSON.parse(readFileSync('examples/two-loads.json'));
const run = (mode) =>
  execFileSync(bin, [mode, JSON.stringify(p)], { maxBuffer: 32 * 1024 * 1024, encoding: 'utf8' }).trim();
test('Native, Wasm-GC and JS agree on exact binary geometry and all load cases', (t) => {
  const reference = JSON.parse(run('study')),
    svg = run('solid-svg');
  writeFileSync(path + 'study.json', JSON.stringify(reference));
  writeFileSync(path + 'study.svg', svg);
  assert.equal(reference.cuts[reference.recommended].cells, 463);
  assert.ok(reference.cuts.some((c) => c.contacts.length > 0));
  assert.ok(reference.cuts.some((c) => !c.within_budget && c.result));
  assert.ok(reference.cuts.some((c) => c.within_budget && c.result));
  let worst = 0;
  for (const api of [wasm, js]) {
    const [r, outline] = report(api, p);
    assert.equal(outline, svg);
    assert.equal(reference.recommended, r.recommended);
    assert.equal(reference.cuts.length, r.cuts.length);
    assert.equal(reference.source_iteration, r.source_iteration);
    for (const [i, c] of r.cuts.entries()) {
      const ref = reference.cuts[i];
      assert.deepEqual(c.solid, ref.solid);
      assert.deepEqual(c.contacts, ref.contacts);
      assert.equal(c.error, ref.error);
      assert.equal(c.within_budget, ref.within_budget);
      assert.ok(Math.abs(c.threshold - ref.threshold) < 1e-8);
      if (!c.result) {
        assert.ok(!ref.result);
        continue;
      }
      assert.ok(c.result.residual <= 1e-8);
      const a = c.result,
        b = ref.result;
      assert.ok(a.mixed_residual <= 1e-8 && a.envelope.eigen_residual <= 1e-10);
      assert.ok(Math.abs(a.envelope.compliance / b.envelope.compliance - 1) < 1e-8);
      for (const [u, v] of [
        [a.envelope.coefficients, b.envelope.coefficients],
        [a.mixed_displacement, b.mixed_displacement],
        [a.cases, b.cases],
        [a.stress, b.stress],
        ...a.displacements.map((x, k) => [x, b.displacements[k]]),
      ]) {
        assert.equal(u.length, v.length);
        let num = 0,
          den = 0;
        for (let j = 0; j < u.length; j++) {
          num += (u[j] - v[j]) ** 2;
          den += v[j] ** 2;
        }
        worst = Math.max(worst, Math.sqrt(num / den));
      }
    }
  }
  assert.ok(worst < 1e-8);
  t.diagnostic(
    JSON.stringify({ frames: reference.source_iteration, levels: reference.cuts.length, worst }),
  );
});
test('geometry buffers reject stale, non-binary and mismatched data', () => {
  for (const api of [wasm, js]) {
    field(api, p, Array(p.nx * p.ny).fill(0.5));
    assert.equal(api.solidOutline(), -1);
    assert.equal(api.outlineUnit(0), -1);
    assert.equal(api.init(6, 3, 0.4, 1.5), 0);
    assert.equal(api.buildStudy(1), -1);
    assert.equal(api.outlineUnit(0), -1);
  }
});
