(function () {
  'use strict';
  var K = window.KViz, U = K.util, h = U.h, s = U.s, fmt = U.fmt;
  function motion(m, k, A, phase) {
    var w = Math.sqrt(k / m), x = A * Math.cos(phase), v = -A * w * Math.sin(phase);
    return { w: w, T: 2 * Math.PI / w, x: x, v: v, a: -w * w * x,
      F: -k * x, Ek: .5 * m * v * v, Ep: .5 * k * x * x, E: .5 * k * A * A };
  }
  K.components.shm = function (stage, p) {
    var ranges = { m: [.2, 5, .1], k: [2, 50, 1], A: [.05, .3, .01] };
    function check(key, value) {
      var r = ranges[key];
      if (r && (typeof value !== 'number' || !isFinite(value) || value < r[0] || value > r[1]))
        U.fail(key + ' 必须是 ' + fmt(r[0]) + '–' + fmt(r[1]) + ' 的有限数字，收到 ' + String(value));
      if (key === 'speed' && value !== 1 && value !== .25) U.fail('speed 只能是 1 或 0.25，收到 ' + String(value));
      if (key === 'play' && typeof value !== 'boolean') U.fail('play 必须是 true 或 false，收到 ' + String(value));
    }
    Object.keys(p).forEach(function (key) {
      if (['m', 'k', 'A', 'speed', 'show'].indexOf(key) < 0) U.fail('未知参数 ' + key + '；允许 m、k、A、speed、show');
    });
    var st = { m: p.m === undefined ? 1 : p.m, k: p.k === undefined ? 16 : p.k, A: p.A === undefined ? .2 : p.A };
    Object.keys(st).forEach(function (key) { check(key, st[key]); });
    var speed = p.speed === undefined ? 1 : p.speed; check('speed', speed);
    var show = p.show === undefined ? ['velocity', 'force', 'energy'] : p.show;
    if (!Array.isArray(show) || show.some(function (key) { return ['velocity', 'force', 'energy'].indexOf(key) < 0; }))
      U.fail('show 必须是 velocity、force、energy 组成的数组，收到 ' + JSON.stringify(show));
    function has(key) { return show.indexOf(key) >= 0; }
    var end = 3 * motion(st.m, st.k, st.A, 0).T;
    var time = 0, phase = 0, playing = true, tween = null, lastChanged = '', energyOnly = false, history = [];
    var scale = 220 / .3, sliders = {}, vRange = Math.ceil(.3 * Math.sqrt(50 / .2) / U.nice(.3 * Math.sqrt(50 / .2))) * U.nice(.3 * Math.sqrt(50 / .2));
    function clear(node) { while (node.firstChild) node.removeChild(node.firstChild); }
    function label(parent, x, y, text, color, anchor) {
      var node = s('text', { class: 'kv-label', x: x, y: y, 'text-anchor': anchor || 'middle', text: text });
      if (color) node.setAttribute('style', '--c: var(' + color + ')');
      parent.appendChild(node); return node;
    }
    var scene = s('svg', { class: 'kv-plotsvg', viewBox: '0 48 560 214', role: 'img', 'aria-label': '无阻尼弹簧振子，水平向右为正' });
    var fixed = s('g'), dynamic = s('g'); scene.appendChild(fixed); scene.appendChild(dynamic);
    fixed.appendChild(s('line', { class: 'kv-ground', x1: 40, y1: 60, x2: 40, y2: 200 }));
    fixed.appendChild(s('line', { class: 'kv-ground', x1: 40, y1: 200, x2: 540, y2: 200 }));
    var i;
    for (i = 60; i < 200; i += 12) fixed.appendChild(s('line', { class: 'kv-hatch', x1: 28, y1: i + 10, x2: 40, y2: i }));
    for (i = 40; i < 530; i += 12) fixed.appendChild(s('line', { class: 'kv-hatch', x1: i, y1: 210, x2: i + 10, y2: 200 }));
    fixed.appendChild(s('line', { class: 'kv-guide', x1: 290, y1: 70, x2: 290, y2: 214 }));
    label(fixed, 290, 252, 'O');
    var controls = h('div', { class: 'kv-block' }, [h('h3', { text: '调参数' })]);
    [['m', '质量 m', 'kg', '--kv-i'], ['k', '劲度 k', 'N/m', '--kv-j'], ['A', '振幅 A', 'm', '--kv-focus']].forEach(function (row) {
      var key = row[0], r = ranges[key];
      sliders[key] = U.slider({ label: row[1], unit: row[2], color: row[3], min: r[0], max: r[1], step: r[2], value: st[key] }, function (value) {
        tween = null; st[key] = value; lastChanged = key; // These parameter sliders intentionally keep playback running.
        record(); render();
      });
      controls.appendChild(sliders[key].el);
    });
    var ro = U.readout([
      { key: 'T', label: '周期 T', unit: 's', color: '--kv-focus' }, { key: 'w', label: '角频率 ω', unit: 'rad/s' },
      { key: 'x', label: '位移 x', color: '--kv-i' }, { key: 'v', label: '速度 v', color: '--kv-eig' },
      { key: 'a', label: '加速度 a', color: '--kv-c3' }
    ]);
    var verdict = h('p', { class: 'kv-verdict' }), formulas = h('div');
    var bars = h('div', { class: 'kv-bars' }), energyRows = {};
    [['Ek', '动能 Ek', '--kv-eig'], ['Ep', '势能 Ep', '--kv-j'], ['E', '总能 E', '--kv-ink']].forEach(function (row) {
      // SVG width is geometry, leaving all styling in the shared .fill rule.
      var fill = s('svg', { class: 'fill', width: '100%', 'aria-hidden': 'true' });
      var number = h('span', { class: 'kv-num' });
      bars.appendChild(h('div', { class: 'kv-bar', style: '--c: var(' + row[2] + ')' }, [
        h('span', { text: row[1] }), h('div', { class: 'track' }, [fill]), number
      ]));
      energyRows[row[0]] = { fill: fill, number: number };
    });
    var xplot = U.plot({ w: 560, h: 190, xmin: 0, xmax: end, ymin: -.32, ymax: .32, xLabel: 't / s', yLabel: 'x / m' });
    var vplot = U.plot({ w: 560, h: 190, xmin: 0, xmax: end, ymin: -vRange, ymax: vRange, xLabel: 't / s', yLabel: 'v / (m/s)' });
    var xBox = h('div', { class: 'kv-plot' }, [h('h4', { text: '位移–时间 x–t' }), xplot.svg]);
    var vBox = h('div', { class: 'kv-plot' }, [h('h4', { text: '速度–时间 v–t' }), vplot.svg]);
    var plots = h('div', { class: 'kv-stack' }, [xBox]);
    var vToggle = U.toggle('叠加 v–t', false, function () { syncVisibility(); render(); });
    var onlyToggle = U.toggle('只看能量', false, function (on) { energyOnly = on; syncVisibility(); render(); });
    var resetBtn = h('button', { class: 'kv-btn', text: '重新释放', onclick: function () {
      tween = null; time = 0; phase = 0; history = []; lastChanged = ''; record(); render();
    } });
    var speedButtons = [1, .25].map(function (value) {
      return h('button', { class: 'kv-btn', text: value === 1 ? fmt(1) + '×' : '¼×', onclick: function () { speed = value; render(); } });
    });
    var playBtn = h('button', { class: 'kv-btn', onclick: function () { playing = !playing; render(); } });
    var scrub = h('input', { type: 'range', min: 0, max: end, step: .001, value: 0, 'aria-label': '时间 t，拖动暂停并按当前参数重新计算' });
    var timeNum = h('span', { class: 'kv-num' });
    scrub.addEventListener('input', function () {
      playing = false; tween = null; time = +scrub.value; phase = Math.sqrt(st.k / st.m) * time;
      history = []; var n = Math.ceil(time / .01);
      for (var j = 0; j <= n; j++) { var t = n ? time * j / n : 0, q = motion(st.m, st.k, st.A, Math.sqrt(st.k / st.m) * t); history.push({ t: t, x: q.x, v: q.v }); }
      lastChanged = ''; render();
    });
    var sceneBox = h('div', { class: 'kv-stack' }, [scene,
      h('div', { class: 'kv-transport' }, [playBtn, scrub, timeNum]),
      h('div', { class: 'kv-transport' }, [resetBtn].concat(speedButtons, [U.legend([{ label: '位移', color: '--kv-i' }, { label: '速度', color: '--kv-eig' }, { label: '回复力', color: '--kv-c3' }]), vToggle.el])),
      plots]);
    U.layout(stage, { main: sceneBox,
      side: [controls, formulas, ro.el, verdict, has('energy') ? h('div', { class: 'kv-block' }, [h('h3', { text: '能量' }), bars, onlyToggle.el]) : null] });
    function syncVisibility() {
      onlyToggle.set(energyOnly);
      if (energyOnly && xBox.parentNode) plots.removeChild(xBox);
      if (!energyOnly && !xBox.parentNode) plots.appendChild(xBox);
      if (vBox.parentNode) plots.removeChild(vBox);
      if (!energyOnly && vToggle.get()) plots.appendChild(vBox);
    }
    function record() {
      var q = motion(st.m, st.k, st.A, phase);
      if (history.length && history[history.length - 1].t === time) history.pop();
      history.push({ t: time, x: q.x, v: q.v });
    }
    function drawPlot(plot, key, q, color) {
      plot.clear('curve'); plot.clear('mark'); plot.clear('label');
      var offset = phase - q.w * time;
      plot.curve(function (t) { return motion(st.m, st.k, st.A, q.w * t + offset)[key]; }, { class: 'kv-ghost', style: '--c: var(' + color + ')' });
      plot.layer('curve').appendChild(s('path', { class: 'kv-curve', style: '--c: var(' + color + ')', d: history.map(function (point, index) { return (index ? 'L' : 'M') + plot.X(point.t) + ',' + plot.Y(point[key]); }).join(' ') }));
      plot.layer('mark').appendChild(s('circle', { class: 'kv-dot', style: '--c: var(--kv-focus)', cx: plot.X(time), cy: plot.Y(q[key]), r: 4 }));
      plot.layer('mark').appendChild(s('line', { class: 'kv-guide', style: '--c: var(--kv-focus)', x1: plot.X(time), x2: plot.X(time), y1: plot.Y(key === 'x' ? -.32 : -vRange), y2: plot.Y(key === 'x' ? .32 : vRange) }));
      if (key === 'x') {
        // At the most extreme initial periods T can exceed the fixed display window.
        var right = Math.min(end, q.T), yy = plot.Y(-.27);
        plot.layer('label').appendChild(s('path', { class: 'kv-guide', style: '--c: var(--kv-focus)', d: 'M' + plot.X(0) + ',' + (yy - 5) + 'v5H' + plot.X(right) + 'v-5' }));
        label(plot.layer('label'), plot.X(right) + 8, yy + 4, 'T = ' + fmt(q.T) + ' s', '--kv-focus', 'start');
      }
    }
    function latexNumber(value, digits) { return fmt(value, digits).replace(/−/g, '-'); }
    function render() {
      var q = motion(st.m, st.k, st.A, phase), cx = 290 + q.x * scale, face = cx - 28;
      clear(dynamic);
      var lead = Math.min(14, (face - 40) / 4), a = 40 + lead, b = face - lead, d = 'M40,172L' + a + ',172';
      for (var j = 0; j < 24; j++) d += 'L' + (a + (b - a) * (j + .5) / 24) + ',' + (172 + (j % 2 ? -11 : 11));
      d += 'L' + b + ',172L' + face + ',172';
      dynamic.appendChild(s('path', { class: 'kv-spring', d: d }));
      dynamic.appendChild(s('rect', { class: 'kv-body', style: '--c: var(--kv-ink)', x: face, y: 144, width: 56, height: 56 }));
      [-1, 1].forEach(function (sign) {
        var px = 290 + sign * st.A * scale;
        dynamic.appendChild(s('line', { class: 'kv-guide', x1: px, x2: px, y1: 207, y2: 219 }));
        label(dynamic, px + sign * 4, 252, (sign < 0 ? '−A' : '+A'), '--kv-focus', sign < 0 ? 'end' : 'start');
      });
      // x：从 O 到物块中心的括线，画在地面下
      if (Math.abs(cx - 290) > 3) {
        dynamic.appendChild(s('path', { class: 'kv-guide', style: '--c: var(--kv-i)', d: 'M290,216v6H' + cx + 'v-6' }));
        if (Math.abs(cx - 290) > 16) label(dynamic, (290 + cx) / 2, 236, 'x', '--kv-i');
      }
      function tipLabel(y, len, text, color) {
        var tip = cx + len, w = text.length * 7.6, right = len >= 0, lx = right ? tip + 8 : tip - 8;
        if (Math.abs(len) < 4) { lx = cx + 10; right = true; }
        if (right && lx + w > 554) { lx = 554 - w; }
        if (!right && lx - w < 6) { lx = 6 + w; }
        label(dynamic, lx, y + 4, text, color, right ? 'start' : 'end');
      }
      // 速度箭头在物块上方 y=112，回复力箭头贴着物块顶 y=132，都从物块中心出发
      if (has('velocity') && !energyOnly) {
        var vl = 120 * q.v / (st.A * q.w);
        U.arrow(dynamic, cx, 112, cx + vl, 112, '', '--kv-eig');
        tipLabel(112, vl, 'v = ' + fmt(q.v) + ' m/s', '--kv-eig');
      }
      if (has('force') && !energyOnly) {
        var fl = 120 * q.F / (st.k * st.A);
        U.arrow(dynamic, cx, 132, cx + fl, 132, '', '--kv-c3');
        tipLabel(132, fl, 'F = ' + fmt(q.F) + ' N', '--kv-c3');
      }
      ro.set({ T: q.T, w: q.w, x: fmt(q.x, 3) + ' m', v: fmt(q.v) + ' m/s', a: fmt(q.a) + ' m/s²' });
      verdict.textContent = lastChanged === 'A' ? '周期只由 m 和 k 决定，和振幅 A 无关' : Math.abs(q.x) > .98 * st.A ? '在最大位移附近，速度接近 ' + fmt(0) : q.x * q.v < 0 ? '正在回到平衡位置，速度变大' : '正在离开平衡位置，速度变小';
      Object.keys(energyRows).forEach(function (key) {
        energyRows[key].fill.setAttribute('width', U.clamp(q[key] / q.E * 100, 0, 100) + '%');
        energyRows[key].number.textContent = fmt(q[key], 3) + ' J';
      });
      clear(formulas);
      formulas.appendChild(h('div', { class: 'kv-formula' }, [U.tex('\\begin{aligned} T &= 2\\pi\\sqrt{\\frac{m}{k}} = 2\\pi\\sqrt{\\frac{' + latexNumber(st.m, 3) + '}{' + latexNumber(st.k, 3) + '}} = ' + latexNumber(q.T) + '\\ \\mathrm{s} \\\\ x &= A\\cos\\varphi = ' + latexNumber(st.A, 3) + '\\cos ' + latexNumber(phase) + ' = ' + latexNumber(q.x, 3) + '\\ \\mathrm{m} \\end{aligned}', true)]));
      Object.keys(sliders).forEach(function (key) { sliders[key].set(st[key], true); });
      playBtn.textContent = playing ? '暂停' : '播放'; playBtn.classList.toggle('on', playing);
      speedButtons.forEach(function (btn, index) { btn.classList.toggle('on', speed === (index ? .25 : 1)); });
      scrub.value = time; timeNum.textContent = fmt(time, 2) + ' s';
      if (!energyOnly) { drawPlot(xplot, 'x', q, '--kv-ink'); if (vToggle.get()) drawPlot(vplot, 'v', q, '--kv-eig'); }
    }
    var loop = U.loop(function () {
      var now = performance.now(), dt = Math.max(0, (now - lastNow) / 1000); lastNow = now;
      var oldW = Math.sqrt(st.k / st.m);
      if (tween) {
        var progress = U.clamp((now - tween.start) / 450, 0, 1), eased = U.ease(progress);
        Object.keys(st).forEach(function (key) { st[key] = tween.from[key] + (tween.to[key] - tween.from[key]) * eased; });
        if (progress === 1) tween = null;
      }
      if (playing) {
        var advance = dt * speed; phase += advance * (oldW + Math.sqrt(st.k / st.m)) / 2;
        if (time + advance >= end) { time = (time + advance) % end; history = []; } else time += advance;
        // Bound phase without losing the current oscillation; t is just a fixed-window display clock.
        phase %= 2 * Math.PI; record();
      }
      if (!playing && (tween || wasTween)) record();
      if (playing || tween || wasTween) render();
      wasTween = !!tween;
    });
    var lastNow = performance.now(), wasTween = false;
    record(); render(); loop.play();
    return { apply: function (set) {
      if (!set || typeof set !== 'object' || Array.isArray(set)) U.fail('set 必须是对象，允许 m、k、A、play、speed');
      Object.keys(set).forEach(function (key) {
        if (['m', 'k', 'A', 'play', 'speed', 'energyOnly'].indexOf(key) < 0) U.fail('未知 set 参数 ' + key + '；允许 m、k、A、play、speed、energyOnly');
        if (key === 'energyOnly' && typeof set[key] !== 'boolean') U.fail('energyOnly 必须是 true 或 false');
        check(key, set[key]);
      });
      var target = {}, changed = false;
      Object.keys(st).forEach(function (key) { target[key] = set[key] === undefined ? st[key] : set[key]; if (target[key] !== st[key]) { changed = true; lastChanged = key; } });
      if (changed) tween = { start: performance.now(), from: { m: st.m, k: st.k, A: st.A }, to: target };
      if (set.play !== undefined) playing = set.play;
      if (set.speed !== undefined) speed = set.speed;
      if (set.energyOnly !== undefined) { energyOnly = set.energyOnly; syncVisibility(); }
      lastNow = performance.now(); render();
    } };
  };
})();
