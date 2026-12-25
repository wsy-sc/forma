// Run with Node, Playwright Core, and an isolated headless Chromium process.
const assert = require('node:assert/strict');
const { chromium } = require(process.env.FORMA_PLAYWRIGHT || 'playwright-core');
const fs = require('node:fs/promises'),
  path = require('node:path'),
  { pathToFileURL } = require('node:url');

const file = pathToFileURL(path.resolve(__dirname, '../Forma.html')).href;
const base = process.env.FORMA_BASE_URL || file;
const capture = process.env.FORMA_CAPTURE;
async function run() {
  const browser = await chromium.launch({
    executablePath: process.env.FORMA_BROWSER || undefined,
    headless: true,
    args: ['--disable-background-networking', '--no-first-run'],
  });
  const errors = [];
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
    page.setDefaultTimeout(20000);
    const el = (id) => page.locator('#' + id),
      click = (selector) => page.locator(selector).click();
    const button = (group, id) => click(`#${group} [data-id="${id}"]`);
    const text = (id) => el(id).innerText();
    const settle = async () => {
      await page.waitForFunction(() =>
        ['已收敛', '已停止', '达到步数上限'].includes(document.querySelector('#state')?.textContent),
      );
      assert.equal(await text('state'), '已收敛', await text('notice'));
    };
    const screenshot = async (name) => {
      if (!capture) return;
      await page.mouse.move(1, 1);
      await page.waitForTimeout(150);
      await page.screenshot({
        path: path.resolve(capture, name + '.png'),
        fullPage: !/^(study|trial|boost|refine|remesh|compass)-/.test(name),
      });
    };
    async function download(id) {
      await click('#export');
      const [result] = await Promise.all([page.waitForEvent('download'), click('#' + id)]);
      return fs.readFile(await result.path());
    }
    async function meshTest() {
      const before = await text('current');
      await click('#openMesh');
      await click('#closeMesh');
      await click('#openMesh');
      await click('#meshCases button:last-child');
      assert.ok(await el('meshSave').isDisabled());
      await el('meshBody').waitFor({ state: 'visible' });
      assert.equal(await text('meshBefore'), '30.951');
      assert.equal(await text('meshAfter'), '18.274');
      const [pairDownload] = await Promise.all([page.waitForEvent('download'), click('#meshSave')]);
      if (capture) await pairDownload.saveAs(path.resolve(capture, 'mesh-pair.json'));
      await click('#meshCases button:first-child');
      await el('meshBody').waitFor({ state: 'visible' });
      assert.equal(await text('meshBefore'), '27.622');
      assert.equal(await text('meshAfter'), '16.109');
      assert.match(await text('meshSummary'), /33.32%.*12.28%/);
      await screenshot('mesh-comparison');
      await click('#meshLevels button:first-child');
      assert.equal(await text('meshBefore'), '15.423');
      await click('#meshZoom');
      await click('#meshLevels button:nth-child(2)');
      assert.equal(await text('meshAfter'), '14.346');
      const [download] = await Promise.all([page.waitForEvent('download'), click('#meshSave')]);
      if (capture) await download.saveAs(path.resolve(capture, 'mesh.json'));
      await click('#meshZoom');
      for (const width of [390, 320]) {
        await page.setViewportSize({ width, height: 844 });
        await page.waitForTimeout(120);
        assert.ok(await el('meshLab').evaluate((x) => x.scrollWidth <= x.clientWidth));
        const a = await el('meshA').boundingBox(), b = await el('meshB').boundingBox();
        assert.ok(a.height > 95 && b.y > a.y + a.height);
        await screenshot('mesh-' + width);
      }
      await page.keyboard.press('Escape');
      await click('#mobileMesh');
      await click('#closeMesh');
      await page.setViewportSize({ width: 1440, height: 900 });
      assert.equal(await text('current'), before);
      console.log('PASS panel comparison, cancellation, level switch, compact layout and export');
    }
    async function manualTest() {
      const current = await text('current');
      await click('#launchTrial');
      await click('#closeTrial');
      await click('#launchTrial');
      await el('trialBody').waitFor({ state: 'visible' });
      assert.equal(await page.locator('#trialChoices option').count(), 201);
      assert.equal(await text('trialBest'), '待揭晓');
      await el('trialCanvas').focus();
      await page.keyboard.press('ArrowRight');
      assert.equal(await el('trialChoices').inputValue(), '39');
      await page.keyboard.press('ArrowLeft');
      await page.keyboard.press('Enter');
      await el('trialProof').waitFor({ state: 'visible' });
      assert.equal(await text('trialAfter'), '213.2099');
      assert.match(await text('trialVerdict'), /25 \/ 201/);
      await screenshot('trial-answer');
      await el('trialChoices').selectOption('367');
      await click('#trialEval');
      await el('trialProof').waitFor({ state: 'visible' });
      assert.match(await text('trialVerdict'), /命中/);
      assert.equal(await text('trialBest'), await text('trialAfter'));
      await click('#trialAgain');
      assert.match(await text('trialPhase'), /第 2 \/ 17 步/);
      assert.equal(await text('trialBest'), '待揭晓');
      await click('#trialPath');
      await el('boostBody').waitFor({ state: 'visible' });
      assert.equal(await text('boostAfter'), '203.334');
      await click('#closeBoost');
      assert.equal(await text('current'), current);
      assert.equal(await text('compliance'), '246.28');
      console.log('PASS one-cell challenge, cancellation, keyboard, direct solve and isolated editor');
    }
    async function exploreBoost() {
      await click('#runBoost');
      await el('boostBody').waitFor({ state: 'visible' });
      assert.equal(await text('boostBefore'), '213.483');
      assert.equal(await text('boostAfter'), '203.334');
      assert.equal(await text('boostControl'), '207.102');
      assert.equal(await text('boostTries'), '3,394');
      assert.equal(await text('boostUsed'), '480 / 480 格');
      assert.equal(await text('boostStep'), '17 / 17');
      await screenshot('boost-final');
      await button('boostViews', 1);
      assert.match(await text('boostLegend'), /收益/);
      assert.match(await text('boostFocus'), /7, 6/);
      await screenshot('boost-gains');
      await click('#boostNext');
      assert.equal(await text('boostStep'), '1 / 17');
      await click('#boostTry');
      await el('trialBody').waitFor({ state: 'visible' });
      assert.match(await text('trialPhase'), /第 2 \/ 17/);
      await click('#trialEval');
      await el('trialProof').waitFor({ state: 'visible' });
      await page.keyboard.press('Escape');
      assert.equal(await el('trial').isVisible(), false);
      assert.equal(await text('boostStep'), '1 / 17');
      await button('boostViews', 2);
      assert.match(await text('boostFocus'), /密度优先/);
      await button('boostViews', 3);
      assert.match(await text('boostLegend'), /位移/);
      await screenshot('boost-mixed');
      await click('#boostPlay');
      await page.waitForFunction(
        () =>
          +document.querySelector('#boostRange').value > 0 &&
          +document.querySelector('#boostRange').value < 17,
      );
      await click('#boostPlay');
      await el('boostRange').press('End');
      assert.equal(await text('boostStep'), '17 / 17');
      await click('#boostRemesh');
      await el('rmBody').waitFor({ state: 'visible' });
      assert.match(await text('rmSource'), /第 17 步/);
      assert.equal(await text('rmBase'), '203.334');
      await click('#closeRemesh');
      for (const [id, name] of [
        ['boostJSON', 'reinforce.json'],
        ['boostSVG', 'reinforce.svg'],
      ]) {
        const [dl] = await Promise.all([page.waitForEvent('download'), click('#' + id)]);
        const data = await fs.readFile(await dl.path());
        if (id === 'boostJSON') assert.equal(JSON.parse(data).steps.length, 17);
        else assert.match(data.toString(), /<path.*evenodd/);
        if (capture) await fs.writeFile(path.join(capture, name), data);
      }
      await click('#closeBoost');
      assert.equal(await text('cutLevel'), '0.65');
      console.log('PASS reinforcement path, heatmap, same-material control, manual trial and exports');
    }
    const fetchFile = async (id) => {
      const [dl] = await Promise.all([page.waitForEvent('download'), click('#' + id)]);
      return fs.readFile(await dl.path());
    };
    async function exploreRefine(repair) {
      const name = repair ? 'repair' : 'refine';
      assert.equal(await text('refineAction'), repair ? '修复预算' : '等量优化');
      await click('#runRefine');
      await el('refineBody').waitFor({ state: 'visible' });
      assert.equal(await text('refineFinal'), repair ? '261.477' : '210.887');
      assert.equal(await text('refineUsed'), repair ? '120 / 120 格' : '463 / 480 格');
      assert.match(await text('refineBadge'), repair ? /减去 44 格.*交换 6 次/ : /减去 0 格.*交换 6 次/);
      assert.equal(await page.locator('#swapTrack button').count(), 7);
      await screenshot('refine-' + (repair ? 'repair' : 'equal'));
      await click('#swapTrack button:first-child');
      assert.equal(await text('swapLabel'), '最不利柔顺度 ' + (repair ? '308.916' : '213.483'));
      if (!repair) {
        await click('#refineRemesh');
        await el('rmBody').waitFor({ state: 'visible' });
        assert.equal(await text('rmBase'), '213.483');
        assert.match(await text('rmSource'), /第 0 步/);
        await click('#closeRemesh');
      }
      await button('refineViews', 2);
      if (!repair) assert.match(await text('refineLegend'), /各工况最大/);
      await button('refineViews', 3);
      assert.match(await text('refineLegend'), /位移/);
      if (!repair) assert.match(await text('refineLegend'), /最不利组合/);
      await button('refineViews', 0);
      await click('#swapTrack button:first-child');
      // The exported geometry must still be the final design during replay.
      const raw = await fetchFile('refineJSON'),
        svg = await fetchFile('refineSVG');
      assert.equal(JSON.parse(raw).swaps.length, 6);
      assert.match(svg.toString(), /<path.*evenodd/);
      if (capture) {
        await fs.writeFile(path.join(capture, name + '.json'), raw);
        await fs.writeFile(path.join(capture, name + '.svg'), svg);
      }
      await click('#closeRefine');
      console.log('PASS ' + name + ', fixed volume, exchange playback, exports');
    }
    async function compassReady() {
      await el('compassBody').waitFor({ state: 'visible' });
      await page.waitForFunction(
        () => document.querySelector('#compassBody').getAttribute('aria-busy') === 'false',
      );
      assert.ok(await el('compassWarning').isHidden());
    }

    async function exploreCompass() {
      await click('#runCompass');
      await click('#closeCompass');
      await click('#runCompass');
      await compassReady();
      assert.equal(await text('compassAngle'), '0.0°');
      assert.equal(await text('compassC'), '188.958');
      assert.equal(await page.locator('#compassCell option').count(), 463);
      await el('compassDial').press('ArrowRight');
      await compassReady();
      assert.equal(await text('compassAngle'), '1.0°');
      const dial = await el('compassDial').boundingBox();
      await page.mouse.move(dial.x + dial.width * 0.9, dial.y + dial.height / 2);
      await page.mouse.down();
      await page.mouse.move(dial.x + dial.width / 2, dial.y + dial.height * 0.1, { steps: 8 });
      await page.mouse.up();
      await compassReady();
      assert.ok(Math.abs(parseFloat(await text('compassAngle')) - 90) < 1.1);
      await click('#compassB');
      await compassReady();
      assert.equal(await text('compassC'), '46.648');
      await click('#compassSoft');
      await compassReady();
      assert.equal(await text('compassC'), '213.483');
      await button('compassViews', 1);
      await screenshot('compass-soft');
      await el('compassCell').selectOption('1');
      await click('#compassLocal');
      await compassReady();
      assert.equal(await el('compassCell').inputValue(), '1');
      await button('compassViews', 0);
      await click('#compassPeak');
      await compassReady();
      assert.equal(await text('compassC'), '198.959');
      assert.equal(await text('compassSigma'), '1.9762');
      assert.equal(await text('compassAngle'), '37.0°');
      assert.equal(await el('compassCell').inputValue(), '0');
      await screenshot('compass-peak');
      await button('compassViews', 2);
      await screenshot('compass-envelope');
      const raw = await fetchFile('compassJSON');
      const report = JSON.parse(raw);
      assert.equal(report.critical_cell, 0);
      assert.ok(report.critical_residual < 1e-8);
      if (capture) await fs.writeFile(path.join(capture, 'stress.json'), raw);
      await click('#compassPlay');
      await page.waitForFunction(() => parseFloat(document.querySelector('#compassAngle').textContent) > 39);
      await click('#compassPlay');
      await compassReady();
      await click('#closeCompass');
      assert.equal(await text('cutLevel'), '0.65');
      console.log('PASS continuous stress map, rapid drag, keyboard, cell extrema, sweep and export');
    }

    async function exploreRemesh() {
      await click('#runRemesh');
      await click('#closeRemesh');
      await click('#runRemesh');
      await el('rmBody').waitFor({ state: 'visible' });
      assert.equal(await text('rmBase'), '213.483');
      assert.equal(await text('rmFine'), '222.837');
      assert.equal(await text('rmRound'), '213.391');
      assert.match(await text('rmDirection'), /212.521.*221.910.*9.388/);
      assert.match(await text('rmReadout'), /56, 14/);
      assert.match(await text('rmCheck'), /463.000.*463.000.*212/);
      await screenshot('remesh-map');
      const point = await el('rmCanvas').evaluate(c => {
        const w = c.clientWidth, h = c.clientHeight, scale = Math.min((w - 24) / 60, (h - 24) / 20);
        return { x: w / 2 - 3.5 * scale, y: h / 2 - 2.5 * scale };
      });
      await el('rmCanvas').click({ position: point });
      assert.match(await text('rmReadout'), /26, 7/);
      await click('#rmRank button:first-child');
      await click('#rmRank button:nth-child(2)');
      const focus = await text('rmReadout');
      assert.doesNotMatch(focus, /56, 14/);
      await click('#rmZoom');
      await click('#rmViews button:nth-child(2)');
      const scale = await text('rmScale');
      const before = await el('rmCanvas').evaluate(c => c.toDataURL());
      await click('#rmViews button:last-child');
      assert.equal(await text('rmScale'), scale);
      assert.notEqual(await el('rmCanvas').evaluate(c => c.toDataURL()), before);
      assert.equal(await text('rmReadout'), focus);
      await screenshot('remesh-detail');
      assert.equal(await text('rmPeakFine'), '加密 2.522');
      await click('#rmPeakFine');
      assert.match(await text('rmReadout'), /0, 0.*?贡献/);
      assert.match(await text('rmReadout'), /峰值组合.*0.780/);
      assert.equal(await text('rmPeakRound'), '修圆 2.408');
      await click('#rmPeakRound');
      assert.match(await text('rmReadout'), /峰值组合.*0.783/);
      await click('#rmZoom');
      const raw = await fetchFile('rmSave');
      const r = JSON.parse(raw);
      assert.equal(r.moved, 212);
      assert.deepEqual(r.original, r.solid);
      assert.ok(await el('rmSVG').isEnabled());
      const rmSvg = await fetchFile('rmSVG');
      assert.match(rmSvg.toString(), /<path.*evenodd/);
      if (capture) {
        await fs.writeFile(path.join(capture, 'remesh.json'), raw);
        await fs.writeFile(path.join(capture, 'remesh.svg'), rmSvg);
      }
      await click('#closeRemesh');
      assert.equal(await text('cutLevel'), '0.65');

      // Two diagonal voids in a connected panel. Explicit consent is
      // required for an exchange. A square hole has no paired turns.
      await page.evaluate(() => {
        const fixed = Array.from({ length: 108 }, (_, i) => i % 18 < 2);
        const force = Array(108).fill(0);
        force[53] = 1;
        const p = { nx: 8, ny: 5, budget: 1, radius: 1, fixed, mask: Array(40).fill(0),
          loads: [{ force, weight: 1 }] };
        const cut = Array(40).fill(true);
        cut[10] = cut[19] = false;
        openRemesh(p, cut, 22.609000155462397, '8 × 5');
      });
      await el('rmRepair').waitFor({ state: 'visible' });
      assert.equal(await el('rmBody').isVisible(), false);
      await click('#rmRepair');
      await el('rmBody').waitFor({ state: 'visible' });
      assert.match(await text('rmChange'), /等量换格 1 次/);
      assert.equal(await text('rmRound'), '—');
      assert.ok(await page.locator('#rmViews button:last-child').isDisabled());
      assert.ok(await el('rmSVG').isDisabled());
      const repaired = await fetchFile('rmSave');
      if (capture) await fs.writeFile(path.join(capture, 'remesh-repair.json'), repaired);
      await click('#closeRemesh');
      console.log('PASS nested work map, mapped stresses, explicit junction repair and reports');
    }

    async function study(two = false) {
      const at = await text('current');
      await click('#openStudy');
      await el('studyBody').waitFor({ state: 'visible' });
      assert.equal(await text('verdict'), '通过检验');
      assert.equal(await el('cutSVG').isEnabled(), true);
      const bars = page.locator('#cutBars button');
      assert.ok((await bars.count()) >= 19);
      if (two) {
        assert.equal(await text('cutLevel'), '0.65');
        assert.equal(await text('cutCount'), '463 / 1200 格');
        await screenshot('study');
        await click('#atHalf');
        assert.equal(await text('verdict'), '材料超预算');
        assert.equal(await el('runBoost').isDisabled(), true);
        assert.equal(await el('runCompass').isDisabled(), true);
        assert.equal(await el('cutSVG').isDisabled(), true);
        await click('#atFault');
        assert.equal(await text('verdict'), '未通过检验');
        assert.match(await text('cutReason'), /2 个点接触/);
        assert.equal(await text('cutC'), '—');
        assert.equal(await el('cutSVG').isDisabled(), true);
        await screenshot('fault');
        assert.ok(await el('runRemesh').isDisabled());
        await click('#atBest');
        await exploreRemesh();
        const raw = await fetchFile('cutJSON'),
          svg = await fetchFile('cutSVG');
        const parsed = JSON.parse(raw);
        assert.equal(parsed.cuts[parsed.selected].cells, 463);
        assert.equal(parsed.selected, parsed.recommended);
        assert.match(svg.toString(), /<path.*evenodd/);
        if (capture) {
          await fs.writeFile(path.join(capture, 'study.json'), raw);
          await fs.writeFile(path.join(capture, 'study.svg'), svg);
        }
        await button('cutViews', 1);
        await screenshot('cut-stress');
        await button('cutViews', 2);
        await el('cutCase').selectOption('1');
        assert.ok((await text('cutLegend')).includes('位移'));
        await screenshot('cut-deformed');
        await click('#worst');
        assert.equal(await el('cutCase').inputValue(), '2');
        assert.equal(await text('worstC'), '213.483');
        await screenshot('load-envelope');
        await exploreCompass();
        await exploreBoost();
        await exploreRefine(false);
      }
      await click('#closeStudy');
      assert.equal(await text('current'), at);
    }
    async function verify() {
      await click('#verify');
      await page.waitForFunction(() => document.querySelector('#auditState').textContent !== '正在逐帧复算');
      assert.equal(await text('auditState'), '逐帧复算通过');
      assert.ok((await text('pair')).includes(base === file ? 'JS' : 'Native'));
      console.log('Replay', await text('pair'), await text('compared'), await text('dc'), await text('du'));
      await screenshot('verification');
      await click('#audit button');
    }
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('request', (r) => {
      if (/^https?:/.test(r.url()) && (base === file || !r.url().startsWith(base))) errors.push(r.url());
    });
    const started = performance.now();
    await page.goto(base);
    await page.waitForFunction(() => Number(document.querySelector('#current').textContent) > 0);
    const first = performance.now() - started;
    await settle();
    console.log(
      'Navigation to first checked frame / convergence (ms)',
      Math.round(first),
      Math.round(performance.now() - started),
    );
    assert.equal(await text('backend'), 'MoonBit · Wasm-GC');
    assert.equal(await text('volume'), '40.00%');
    console.log(
      'Default',
      await text('total'),
      await text('compliance'),
      await text('improve'),
      await text('residual'),
    );
    await screenshot('desktop');
    await meshTest();
    await manualTest();
    await study();
    await verify();
    if (base !== file) {
      await el('file').setInputFiles(path.resolve(__dirname, '../examples/two-loads.json'));
      await page.waitForFunction(() => !document.querySelector('#cases').hidden);
      await settle();
      await verify();
      await study(true);
      assert.deepEqual(errors, []);
      return;
    }
    await click('#back');
    await page.waitForFunction(
      () =>
        +document.querySelector('#current').textContent === +document.querySelector('#total').textContent - 1,
    );
    assert.equal(+(await text('current')), +(await text('total')) - 1);
    await click('#next');
    await page.waitForFunction(
      () => document.querySelector('#current').textContent === document.querySelector('#total').textContent,
    );
    assert.equal(await text('current'), await text('total'));
    await click('#play');
    await page.waitForFunction(() => Number(document.querySelector('#current').textContent) < 15);
    await click('#play');
    await page.waitForFunction(() => document.querySelector('#play').title !== '暂停回放');
    const n = await text('current');
    await page.waitForTimeout(160);
    assert.equal(await text('current'), n);
    await click('#run'); // restart, pause a live solve, single-step and resume
    await page.waitForFunction(() => Number(document.querySelector('#total').textContent) >= 3);
    await click('#run');
    await page.waitForTimeout(150);
    assert.equal(await text('run'), '继续优化');
    const paused = +(await text('total'));
    if (+(await text('current')) !== paused) await el('timeline').press('End');
    await click('#next');
    await page.waitForFunction((n) => +document.querySelector('#total').textContent > n, paused);
    assert.equal(+(await text('total')), paused + 1);
    await click('#run');
    await button('meshes', 60);
    await button('presets', 0);
    await el('radius').press('Home');
    for (let i = 0; i < 5; i++) await el('radius').press('ArrowRight');
    await settle();
    assert.equal(await text('compliance'), '285.07');
    assert.equal(await text('total'), '91');
    await screenshot('mbb');
    await button('presets', 2);
    await settle();
    await button('views', 1);
    await screenshot('stress');
    await button('views', 2);
    await click('#grid');
    await screenshot('grid');
    await click('#grid');
    await button('views', 0);
    await button('presets', 1);
    await settle();
    const box = await el('stage').boundingBox();
    const s = Math.min((box.width - 2 * Math.min(92, box.width * 0.085)) / 60, (box.height - 188) / 20);
    const pt = (a, b) => [box.x + box.width / 2 + s * (a - 30), box.y + (box.height - 52) / 2 + s * (b - 10)];
    await page.mouse.move(...pt(60, 10));
    await page.mouse.down();
    await page.mouse.move(...pt(57, 15), { steps: 6 });
    await page.mouse.up();
    await settle();
    await button('tools', 1);
    await page.mouse.click(...pt(30.5, 10.5));
    await settle();
    const hole = JSON.parse(await download('snapshot'));
    assert.equal(hole.problem.loads[0].force[2 * (61 * 15 + 57) + 1], 1);
    assert.equal(hole.problem.mask.filter((x) => x === 1).length, 9);
    assert.equal(hole.frame.density[10 * 60 + 30], 0);
    await button('tools', 2);
    await page.mouse.click(...pt(5.5, 3.5));
    await settle();
    const pinned = JSON.parse(await download('snapshot'));
    assert.equal(pinned.frame.density[3 * 60 + 5], 1);
    await button('tools', 3);
    await page.mouse.click(...pt(5.5, 3.5));
    await settle();
    assert.equal(await text('compliance'), hole.frame.compliance.toFixed(2));
    await click('#extra');
    await settle();
    await screenshot('edited');
    await study(true);
    await verify();
    const sample = await download('snapshot');
    const snapshot = JSON.parse(sample);
    assert.equal(snapshot.frame.other_displacements[0].length, snapshot.problem.fixed.length);
    if (capture) await fs.writeFile(path.join(capture, 'browser-snapshot.json'), sample);
    const json = await download('json'),
      m = JSON.parse(json);
    assert.equal(m.loads.length, 2);
    assert.equal(m.loads[1].weight, 0.5);
    const vector = await download('svg');
    assert.match(vector.toString(), /<svg[\s\S]+<path[\s\S]+<\/svg>/);
    if (capture) await fs.writeFile(path.join(capture, 'sample.svg'), vector);
    assert.ok((await download('png')).subarray(1, 4).toString() === 'PNG');
    assert.equal((await download('csv')).toString().trim().split('\n').length, +(await text('total')) + 1);
    await click('#reset');
    await el('file').setInputFiles({ name: 'example.json', mimeType: 'application/json', buffer: json });
    await page.waitForFunction(() => !document.querySelector('#cases').hidden);
    await settle();
    assert.deepEqual(JSON.parse(await download('json')), m);
    await click('#undo');
    await click('#redo');
    await settle();
    assert.deepEqual(JSON.parse(await download('json')), m);
    await button('tools', 1);
    await el('brush').selectOption('1');
    await page.mouse.move(...pt(20.5, 0.5));
    await page.mouse.down();
    await page.mouse.move(...pt(20.5, 19.5), { steps: 3 });
    await page.mouse.up();
    await el('notice').waitFor({ state: 'visible' });
    assert.equal(await text('compliance'), '—');
    assert.equal(await el('png').isDisabled(), true);
    await button('meshes', 30);
    await el('notice').waitFor({ state: 'visible' });
    assert.ok((await text('notice')).includes('断开'));
    await click('#reset');
    await settle();
    await button('meshes', 30);
    await settle();
    await click('#openStudy');
    await el('studyBody').waitFor({ state: 'visible' });
    assert.equal(await text('verdict'), '材料超预算');
    assert.equal(await el('cutSVG').isDisabled(), true);
    assert.equal(await el('atBest').isDisabled(), true);
    await exploreRefine(true);
    assert.equal(await el('cutSVG').isDisabled(), true);
    await click('#closeStudy');
    await click('#reset');
    await settle();
    await el('timeline').press('Home');
    await page.waitForFunction(() => document.querySelector('#current').textContent === '1');
    await click('#openStudy');
    await el('studyBody').waitFor({ state: 'visible' });
    assert.equal(await el('atBest').isDisabled(), true);
    assert.equal(await el('cutSVG').isDisabled(), true);
    await page.keyboard.press('Escape');
    await click('#twoLoads');
    await settle();
    assert.equal(await text('compliance'), '138.31');
    await click('#expand');
    await page.keyboard.press('Escape');
    await click('#guide');
    await page.keyboard.press('Escape');
    for (const [width, height] of [
      [1280, 720],
      [1024, 768],
      [768, 1024],
      [390, 844],
      [320, 650],
    ]) {
      await page.setViewportSize({ width, height });
      await page.waitForTimeout(130);
      assert.ok(
        await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
        'layout at ' + width,
      );
      await screenshot('view-' + width);
      if (width === 390 || width === 320) {
        await click('#openStudy');
        await el('studyBody').waitFor({ state: 'visible' });
        assert.ok(await el('study').evaluate((el) => el.scrollWidth <= el.clientWidth), 'study at ' + width);
        await click('#worst');
        assert.ok(
          await el('study').evaluate((el) => el.scrollWidth <= el.clientWidth),
          'combined load at ' + width,
        );
        await screenshot('study-' + width);
        await click('#runRemesh');
        await el('rmBody').waitFor({ state: 'visible' });
        assert.ok(await el('remesh').evaluate(e => e.scrollWidth <= e.clientWidth), 'remesh at ' + width);
        await screenshot('remesh-' + width);
        await click('#closeRemesh');
        await click('#runCompass');
        await compassReady();
        await click('#compassPeak');
        await compassReady();
        assert.equal(await text('compassSigma'), '1.9762');
        assert.ok(
          await el('compass').evaluate((el) => el.scrollWidth <= el.clientWidth),
          'compass at ' + width,
        );
        await screenshot('compass-' + width);
        await click('#closeCompass');
        await click('#runBoost');
        await el('boostBody').waitFor({ state: 'visible' });
        assert.ok(await el('boost').evaluate((el) => el.scrollWidth <= el.clientWidth), 'boost at ' + width);
        await screenshot('boost-' + width);
        await click('#boostTry');
        await el('trialBody').waitFor({ state: 'visible' });
        await click('#trialEval');
        await el('trialProof').waitFor({ state: 'visible' });
        assert.ok(await el('trial').evaluate((el) => el.scrollWidth <= el.clientWidth), 'trial at ' + width);
        await screenshot('trial-' + width);
        await click('#closeTrial');
        await click('#closeBoost');
        await click('#runRefine');
        await el('refineBody').waitFor({ state: 'visible' });
        assert.ok(
          await el('refine').evaluate((el) => el.scrollWidth <= el.clientWidth),
          'refine at ' + width,
        );
        await screenshot('refine-' + width);
        await click('#closeRefine');
        await click('#closeStudy');
      }
    }
    assert.deepEqual(errors, []);
    console.log('PASS offline editing, cancellation, timeline, masks, exports, import, mobile widths');
  } finally {
    await browser.close();
  }
}
run().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
