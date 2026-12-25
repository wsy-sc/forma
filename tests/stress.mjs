// Run the actual browser message protocol on both compiled targets.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { once } from 'node:events';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { test } from 'node:test';
import { Worker } from 'node:worker_threads';

const bytes = readFileSync('web/engine/forma.wasm');
const bin = '_build/native/release/build/cmd/forma/forma.exe';
const problem = JSON.parse(readFileSync('examples/two-loads.json'));
const decoder = new TextDecoder('utf-16le', { fatal: true });
const directory = '_build/check/';
mkdirSync(directory, { recursive: true });

function cli(p, name) {
  const data = execFileSync(bin, ['stress-map', JSON.stringify(p)], { maxBuffer: 16 * 1024 * 1024 });
  writeFileSync(directory + name + '.json', data);
  return JSON.parse(data);
}

function compare(value, expected) {
  if (typeof expected === 'number')
    return assert.ok(
      Number.isFinite(value) && Math.abs(value - expected) <= 1e-8 * Math.max(1, Math.abs(expected)),
    );
  if (!expected || typeof expected !== 'object') return assert.equal(value, expected);
  if (Array.isArray(expected)) {
    assert.ok(Array.isArray(value));
    assert.equal(value.length, expected.length);
    for (let i = 0; i < expected.length; i++) compare(value[i], expected[i]);
  } else {
    assert.deepEqual(Object.keys(value).sort(), Object.keys(expected).sort());
    for (const key of Object.keys(expected)) compare(value[key], expected[key]);
  }
}

async function run(useJS, callback) {
  const worker = new Worker(
    "const {parentPort,workerData}=require('node:worker_threads');" +
      'globalThis.self=globalThis; self.assets=workerData;' +
      'self.postMessage=(out,transfer)=>parentPort.postMessage(out,transfer);' +
      "require('./web/worker.js');" +
      "parentPort.on('message',data=>self.onmessage({data}));",
    { eval: true, workerData: useJS ? null : { wasm: bytes.toString('base64') } },
  );
  try {
    await callback(async (payload, expected = payload.type) => {
      const done = once(worker, 'message');
      worker.postMessage({ ...payload, useJS });
      const [reply] = await done;
      assert.equal(reply.type, expected, reply.message);
      if (expected === 'error') {
        assert.equal(reply.codes, undefined);
        return;
      }
      assert.ok(reply.codes instanceof Uint16Array);
      return JSON.parse(decoder.decode(reply.codes));
    });
  } finally {
    await worker.terminate();
  }
}

function request(model, density) {
  return { type: 'stress-map', nx: model.nx, ny: model.ny, model, density };
}

test('a full circle of audited probes matches across workers and stays inside the continuous envelope', async (t) => {
  const map = cli(problem, 'stress');
  const source = JSON.parse(readFileSync('examples/two-loads.study.json'));
  assert.deepEqual(map.solid, source.cuts[source.recommended].solid);
  compare(map.base, source.cuts[source.recommended].result);
  assert.equal(map.critical_cell, 0);
  assert.ok(map.critical_peak > 1.25 * Math.max(...map.base.stress));
  assert.ok(map.critical_compliance < map.base.envelope.compliance);
  const probe = { type: 'probe', a: 1, b: 0 };
  const responses = [];
  let highest = 0,
    maxResidual = 0;
  for (const useJS of [false, true])
    await run(useJS, async (send) => {
      await send(probe, 'error');
      const initial = request(problem, map.solid);
      compare(await send(initial), map);
      for (const bad of [
        [1, 1],
        [NaN, 0],
        [0, 0],
        [Infinity, 0],
        ['1', 0],
      ]) {
        await send({ ...probe, a: bad[0], b: bad[1] }, 'error');
      }
      for (let i = 0; i < 360; i++) {
        const angle = (i * Math.PI) / 180,
          a = Math.cos(angle),
          b = Math.sin(angle);
        const row = await send({ ...probe, a, b });
        compare(row.coefficients, [a, b]);
        const g = map.work;
        compare(row.compliance, a * a * g[0] + a * b * (g[1] + g[2]) + b * b * g[3]);
        assert.ok(row.residual >= 0 && row.residual <= 1e-8);
        for (let e = 0; e < row.stress.length; e++)
          assert.ok(row.stress[e] >= 0 && row.stress[e] <= map.max_stress[e] + 1e-8);
        highest = Math.max(highest, ...row.stress);
        maxResidual = Math.max(maxResidual, row.residual);
        if (useJS) compare(row, responses[i]);
        else responses.push(row);
      }
      const [a, b] = map.directions;
      const top = await send({ ...probe, a, b });
      compare(top.displacement, map.critical_displacement);
      compare(top.stress[map.critical_cell], map.critical_peak);
      await send({ ...initial, density: source.density }, 'error');
      await send(probe, 'error');
    });
  assert.equal(responses.length, 360);
  assert.ok(highest <= map.critical_peak + 1e-10);
  writeFileSync(directory + 'probes.json', JSON.stringify(responses));
  t.diagnostic(
    JSON.stringify({ directions: responses.length, highest, maxResidual, continuous: map.critical_peak }),
  );
});

test('eight distinct loads exercise the three-component stress reduction', async () => {
  const model = structuredClone(problem);
  for (const load of model.loads) load.weight = 0.4997;
  for (let i = 0; i < 6; i++) {
    const force = Array(model.fixed.length).fill(0);
    force[2 * (57 + 61 * 15) + (i % 2)] = 1;
    force[60 + (i % 2)] = 0.01;
    force[2 * (1 + i) + 1] = 0.06;
    model.loads.push({ force, weight: 1e-4 });
  }
  const report = cli(model, 'stress-eight');
  await remeshCase(model, report.solid, false, 'remesh-eight');
  assert.equal(report.work.length, 64);
  assert.equal(report.directions.length, 8 * model.nx * model.ny);
  assert.ok(report.eigen_residual <= 1e-10);
  for (const useJS of [false, true])
    await run(useJS, async (send) => {
      compare(await send(request(model, report.solid)), report);
      await send({ type: 'probe', a: 1, b: 0 }, 'error');
    });
});

test('fitted panels agree with Native for both Worker targets and reject malformed requests', async () => {
  for (const [kind, panel] of ['single', 'pair'].entries()) {
    const raw = execFileSync(bin, ['mesh', panel], { maxBuffer: 16 * 1024 * 1024 });
    const report = JSON.parse(raw);
    writeFileSync(directory + 'mesh-' + panel + '.json', raw);
    const replay = execFileSync(bin, ['mesh', JSON.stringify(report.input)], { maxBuffer: 16 * 1024 * 1024 });
    assert.ok(raw.equals(replay));
    for (const useJS of [false, true])
      await run(useJS, async (send) => {
        compare(await send({ type: 'mesh', kind }), report);
        for (const bad of [2, -1, 0.1, 2 ** 32]) await send({ type: 'mesh', kind: bad }, 'error');
      });
  }
});

async function remeshCase(model, solid, repair, name) {
  const input = JSON.stringify({ problem: model, solid });
  const options = { maxBuffer: 16 * 1024 * 1024 };
  const raw = execFileSync(bin, [repair ? 'remesh-repair' : 'remesh-solid', input], options);
  const expected = JSON.parse(raw);
  writeFileSync(directory + name + '.json', raw);
  assert.deepEqual(expected.original, solid);
  assert.equal(Boolean(expected.exchanges.length), repair);
  const payload = { ...request(model, solid), type: 'remesh', repair };
  const svgPayload = { ...request(model, solid), type: 'remesh-svg' };
  const expectedSvg =
    !repair && expected.moved > 0
      ? execFileSync(bin, ['remesh-solid-svg', input], options).toString('utf8').trim()
      : null;
  if (expectedSvg) writeFileSync(directory + name + '.svg', expectedSvg + '\n');
  for (const useJS of [false, true]) {
    await run(useJS, async (send) => {
      if (repair) await send({ ...payload, repair: false }, 'error');
      compare(await send(payload), expected);
      await send({ ...payload, repair: 1 }, 'error');
      await send({ ...payload, density: solid.slice(1) }, 'error');
      await send({ ...payload, density: [0.5, ...solid.slice(1)] }, 'error');
      if (expectedSvg) {
        const worker = new Worker(
          "const {parentPort,workerData}=require('node:worker_threads');" +
            'globalThis.self=globalThis; self.assets=workerData;' +
            'self.postMessage=(out,transfer)=>parentPort.postMessage(out,transfer);' +
            "require('./web/worker.js');" +
            "parentPort.on('message',data=>self.onmessage({data}));",
          { eval: true, workerData: useJS ? null : { wasm: bytes.toString('base64') } },
        );
        try {
          const done = once(worker, 'message');
          worker.postMessage({ ...svgPayload, useJS });
          const [reply] = await done;
          assert.equal(reply.type, 'remesh-svg', reply.message);
          assert.equal(decoder.decode(reply.codes), expectedSvg);
        } finally {
          await worker.terminate();
        }
      } else {
        await send(svgPayload, 'error');
      }
      await send({ ...svgPayload, density: solid.slice(1) }, 'error');
      await send({ ...svgPayload, density: [0.5, ...solid.slice(1)] }, 'error');
    });
  }
  return expected;
}

test('nested grids use the selected solid and gate every junction repair', async () => {
  const study = JSON.parse(readFileSync('examples/two-loads.study.json'));
  const cut = study.cuts[study.recommended];
  const checked = await remeshCase(problem, cut.solid, false, 'remesh');
  assert.equal(checked.moved, 212);
  assert.ok(checked.gap.closure < 1e-8);
  assert.ok(Math.abs(checked.gap.total - 9.38814934) < 1e-6);
  compare(checked.coarse, cut.result);
  compare(JSON.parse(execFileSync(bin, ['remesh', JSON.stringify(problem)])), checked);
  assert.equal(
    execFileSync(bin, ['remesh-svg', JSON.stringify(problem)]).toString('utf8').trim(),
    readFileSync(directory + 'remesh.svg', 'utf8').trim(),
  );
  const fixed = Array.from({ length: 108 }, (_, i) => Math.floor(i / 2) % 9 === 0);
  const force = Array(108).fill(0);
  force[53] = 1;
  const model = { nx: 8, ny: 5, fixed, radius: 1, budget: 1, mask: Array(40).fill(0), loads: [{ weight: 1, force }] };
  const solid = Array(40).fill(true);
  solid[10] = solid[19] = false;
  await remeshCase(model, solid, true, 'remesh-repair');
});
