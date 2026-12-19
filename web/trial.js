'use strict';
// A sample run has its own workers. Opening this from the editor never
// replaces the user's design. A nested run reuses only the checked report.
const startTrial = (() => {
  const dialog = $('trial'),
    canvas = $('trialCanvas'),
    choices = $('trialChoices');
  const put = (id, text) => ($(id).textContent = text);
  let job, source, report, round, shape, cells, score, before, count, selected, reveal, hit, nested;
  function stop() {
    job?.terminate();
    job = null;
  }
  function close() {
    stop();
    dialog.close();
  }
  $('closeTrial').onclick = close;
  dialog.onclose = () => {
    if (dialog.open) return;
    stop();
    report = shape = score = cells = source = hit = null;
  };
  const coord = (i) => '(' + (i % source.nx) + ', ' + Math.floor(i / source.nx) + ')';
  function progress(title, description) {
    $('trialWait').hidden = false;
    $('trialBody').hidden = true;
    put('trialWaitTitle', title);
    put('trialProgress', description);
  }
  // Worker identity also guards rapid retries, cancellation and Escape.
  function run(payload, accept, onError) {
    stop();
    const fail = (reason) => {
      stop();
      if (onError) onError(reason);
      else progress('计算已停止', reason);
    };
    try {
      const worker = (job = new Worker(workerURL));
      worker.onerror = () => {
        if (job === worker) fail('求解线程中断，请关闭后重试。');
      };
      worker.onmessage = ({ data }) => {
        if (job !== worker || !dialog.open) return;
        try {
          if (data.type === 'error') throw Error(message(data.message));
          if (data.type === 'ready') return;
          if (data.type === 'frame') {
            const f = data.frame;
            if (!data.done) {
              put('trialProgress', '第 ' + f.iteration + ' 帧　·　加权柔顺度 ' + f.compliance.toFixed(3));
              return;
            }
            if (!f.converged) throw Error('迭代尚未收敛。');
            stop();
            accept(f);
          } else {
            if (data.type !== payload.type) throw Error('求解结果与任务不一致。');
            stop();
            accept(JSON.parse(new TextDecoder('utf-16le').decode(data.codes)));
          }
        } catch (e) {
          fail(e.message);
        }
      };
      worker.postMessage(payload);
    } catch (e) {
      fail(e.message);
    }
  }
  function open(original, r, at = 0) {
    stop();
    source = original;
    nested = !!r;
    report = r;
    hit = null;
    put(
      'trialSource',
      source.nx +
        ' × ' +
        source.ny +
        '　·　' +
        source.loads.length +
        ' 个工况　·　预算 ' +
        source.budget +
        '%',
    );
    dialog.showModal();
    if (nested) return prepare(at);
    progress('正在优化双工况悬臂梁', '从均匀密度开始计算');
    const model = problem(source),
      { nx, ny } = source;
    run({ type: 'start', model }, (f) => {
      progress('正在检验实体', '移除空单元，逐档检查预算与平衡');
      const task = { nx, ny, model, density: f.density, iteration: f.iteration };
      run({ ...task, type: 'study' }, (s) => {
        if (
          s.recommended < 0 ||
          s.source_iteration !== f.iteration ||
          Math.abs(s.source_compliance / f.compliance - 1) > 1e-8
        )
          throw Error('没有与当前解一致的合格实体。');
        const cut = s.cuts[s.recommended];
        progress('正在计算候选位置', '按最不利载荷逐步加固，每步重解');
        run({ ...task, type: 'reinforce', threshold: cut.threshold, limit: 32 }, (out) => {
          if (
            !out.steps.length ||
            out.threshold !== cut.threshold ||
            out.source_iteration !== f.iteration ||
            out.initial.length !== cut.solid.length ||
            out.initial.some((v, i) => v !== cut.solid[i]) ||
            Math.abs(out.start.envelope.compliance / cut.result.envelope.compliance - 1) > 1e-8
          )
            throw Error('没有可以复核的加固步骤。');
          report = out;
          prepare(0);
        });
      });
    });
  }
  $('launchTrial').onclick = $('mobileTrial').onclick = () => open(dualLoadExample());
  function prepare(i) {
    stop();
    round = i;
    score = report.steps[i];
    before = i ? report.steps[i - 1].peak : report.start.envelope.compliance;
    shape = report.initial.slice();
    for (let j = 0; j < i; j++) shape[report.steps[j].cell] = true;
    count = shape.filter(Boolean).length;
    cells = score.gains.map((gain, cell) => (gain < 0 ? -1 : cell)).filter((v) => v >= 0);
    choices.replaceChildren(...cells.map((cell, k) => new Option(k + 1 + '　' + coord(cell), cell)));
    $('trialWait').hidden = true;
    $('trialBody').hidden = false;
    $('trialAgain').disabled = report.steps.length < 2;
    put(
      'trialPhase',
      '第 ' + (round + 1) + ' / ' + report.steps.length + ' 步　·　' + cells.length + ' 个候选格',
    );
    put('trialSize', count + ' → ' + (count + 1) + ' 格');
    put('trialBefore', before.toFixed(4));
    choose(cells[0]);
  }
  function choose(i) {
    if (!cells.includes(i)) return;
    stop();
    selected = i;
    reveal = null;
    choices.value = String(i);
    put('trialAfter', '—');
    put('trialBest', '待揭晓');
    put('trialInfo', '沿算法路径更换起点。每次试放只增加一格，坐标从左上角 (0, 0) 起算。');
    put('trialVerdict', '已选 ' + coord(i));
    put('trialNote', '确认后将独立组装新结构，重新计算最不利载荷与位移。');
    $('trialProof').hidden = true;
    $('trialEval').disabled = false;
    draw();
  }
  function move(delta) {
    choose(cells[(cells.indexOf(selected) + delta + cells.length) % cells.length]);
  }
  choices.onchange = () => choose(Number(choices.value));
  $('trialNext').onclick = () => move(1);
  $('trialPrev').onclick = () => move(-1);
  $('trialAgain').onclick = () => prepare((round + 1) % report.steps.length);
  $('trialPath').onclick = () => {
    close();
    if (nested) $('boostViews').querySelector('[data-id="0"]').click();
    else openReinforcement.fromTrial(report, source);
  };
  function check() {
    if (job || reveal || !report) return;
    const density = shape.slice();
    density[selected] = true;
    $('trialEval').disabled = true;
    put('trialVerdict', '正在重解 ' + coord(selected));
    const { nx, ny } = source;
    run(
      { type: 'trial', model: report.problem, nx, ny, density },
      (solution) => {
        const value = solution.envelope.compliance;
        const predicted = before - score.gains[selected];
        const error = Math.abs(predicted / value - 1);
        const residual = Math.max(solution.mixed_residual, solution.residual);
        if (!(value > 0 && error <= 1e-8 && residual <= 1e-8)) throw Error('未通过预测值与平衡残差检查。');
        const rank = 1 + score.gains.filter((v) => v > score.gains[selected] + before * 1e-10).length;
        reveal = { value, rank };
        put('trialAfter', value.toFixed(4));
        put('trialBest', score.peak.toFixed(4));
        put('trialVerdict', rank === 1 ? '命中本步最优位置' : '本步排名　' + rank + ' / ' + cells.length);
        put(
          'trialNote',
          '你选了 ' +
            coord(selected) +
            '，柔顺度降低 ' +
            Math.max(0, before - value).toPrecision(4) +
            '。算法选了 ' +
            coord(score.cell) +
            '，降低 ' +
            (before - score.peak).toPrecision(4) +
            '。',
        );
        $('trialProof').hidden = false;
        $('trialR').innerHTML = engineering(residual);
        put('trialInfo', '名次按所有候选的预测收益计算。你的选择与算法选择均已单独重解。');
        draw();
      },
      (reason) => {
        $('trialEval').disabled = false;
        put('trialVerdict', '此次重解未通过');
        put('trialNote', reason);
      },
    );
  }
  $('trialEval').onclick = check;
  canvas.onkeydown = (e) => {
    if (!report || !['ArrowLeft', 'ArrowRight', 'Enter', ' '].includes(e.key)) return;
    e.preventDefault();
    if (e.key === 'Enter' || e.key === ' ') check();
    else move(e.key === 'ArrowLeft' ? -1 : 1);
  };
  canvas.onclick = (e) => {
    if (!hit || !report) return;
    const rect = canvas.getBoundingClientRect();
    const u = (e.clientX - rect.left - hit.x) / hit.scale - 0.5;
    const v = (e.clientY - rect.top - hit.y) / hit.scale - 0.5;
    let closest = -1,
      d = 0.72;
    for (const cell of cells) {
      const dist = Math.hypot(u - (cell % source.nx), v - Math.floor(cell / source.nx));
      if (dist < d) {
        closest = cell;
        d = dist;
      }
    }
    if (closest >= 0) choose(closest);
    else if (!reveal) put('trialNote', '请选择蓝色格子，或用下方的左右按钮逐格选择。');
  };
  function draw() {
    if (!report || !dialog.open || $('trialBody').hidden) return;
    const nx = source.nx;
    drawSolidModel(
      canvas,
      source,
      { solid: shape, contacts: [] },
      0,
      0,
      $('trialLegend'),
      ({ g, x, y, scale, circle }) => {
        hit = { x, y, scale };
        function center(i) {
          return [x + ((i % nx) + 0.5) * scale, y + (Math.floor(i / nx) + 0.5) * scale];
        }
        function block(cell, color) {
          const [a, b] = center(cell),
            w = scale * 0.86;
          g.fillStyle = color;
          g.fillRect(a - w / 2, b - w / 2, w, w);
        }
        function mark(i, color) {
          const [a, b] = center(i);
          block(i, color);
          const radius = Math.max(5, scale * 0.92);
          circle(a, b, radius, 'transparent', '#102c36', 4);
          circle(a, b, radius, 'transparent', color, 2);
        }
        for (const i of cells) block(i, '#5290c9');
        mark(selected, '#ffc150');
        if (reveal && selected !== score.cell) mark(score.cell, '#eaacff');
        $('trialLegend').innerHTML =
          '<em></em>可选　<em class="trial-mine"></em>你的选择' +
          (reveal && selected !== score.cell ? '　<em class="trial-top"></em>算法选择' : '');
        put('trialCoords', coord(selected));
      },
    );
  }
  new ResizeObserver(draw).observe(canvas);
  return open;
})();
