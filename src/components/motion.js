(function () {
  'use strict';
  var K = window.KViz, U = K.util, h = U.h, s = U.s, fmt = U.fmt;

  // SI 单位；把数学与绘图分开，便于用同一套函数做数值自测。
  function projectile(q) {
    var rad = q.angle * Math.PI / 180;
    var vx = q.angle === 90 ? 0 : q.v0 * Math.cos(rad);
    var vy0 = q.v0 * Math.sin(rad);
    var T = (vy0 + Math.sqrt(vy0 * vy0 + 2 * q.g * q.h0)) / q.g;
    return { vx: vx, vy0: vy0, T: T, tH: vy0 / q.g,
      H: q.h0 + vy0 * vy0 / (2 * q.g), R: vx * T };
  }
  function projectileAt(q, t, m) {
    m = m || projectile(q);
    var vy = m.vy0 - q.g * t;
    return { x: m.vx * t, y: Math.max(0, q.h0 + m.vy0 * t - q.g * t * t / 2),
      vx: m.vx, vy: vy, v: Math.sqrt(m.vx * m.vx + vy * vy) };
  }
  function linearAt(q, t) {
    return { x: q.x0 + q.v0 * t + q.a * t * t / 2, v: q.v0 + q.a * t };
  }
  function linearExtent(q, T) {
    var values = [q.x0, linearAt(q, T).x], turn = q.a ? -q.v0 / q.a : -1;
    if (turn > 0 && turn < T) values.push(linearAt(q, turn).x);
    return { min: Math.min.apply(null, values), max: Math.max.apply(null, values) };
  }
  function distance(q, t) {
    var end = linearAt(q, t).x, turn = q.a ? -q.v0 / q.a : -1;
    if (turn > 0 && turn < t) {
      var peak = linearAt(q, turn).x;
      return Math.abs(peak - q.x0) + Math.abs(end - peak);
    }
    return Math.abs(end - q.x0);
  }

  K.components.motion = function (stage, p) {
    p = p || {};
    var mode = p.mode == null ? 'projectile' : p.mode, isP = mode === 'projectile';
    if (mode !== 'projectile' && mode !== 'linear') U.fail('mode 只允许 projectile 或 linear，收到 ' + JSON.stringify(mode));
    var keys = isP ? ['v0', 'angle', 'g', 'h0'] : ['x0', 'v0', 'a'];
    var defs = isP ? {
      v0: [1, 30, 0.5, 15, '初速度 v₀', 'm/s', '--kv-eig'],
      angle: [0, 90, 1, 45, '仰角 θ', '°', '--kv-focus'],
      g: [1, 20, 0.1, 9.8, '重力加速度 g', 'm/s²', '--kv-ink'],
      h0: [0, 20, 0.5, 0, '初始高度 h₀', 'm', '--kv-j']
    } : {
      x0: [-10, 10, 0.5, 0, '初始位置 x₀', 'm', '--kv-i'],
      v0: [-10, 10, 0.5, 4, '初速度 v₀', 'm/s', '--kv-eig'],
      a: [-5, 5, 0.1, -2, '加速度 a', 'm/s²', '--kv-c3']
    };
    function number(key, value, min, max) {
      if (typeof value !== 'number' || !isFinite(value) || value < min || value > max) {
        U.fail(key + ' 允许 ' + fmt(min, 6) + '～' + fmt(max, 6) + ' 的有限数字，收到 ' + JSON.stringify(value));
      }
      return value;
    }
    function option(key, fallback, min, max) {
      return number(key, p[key] === undefined ? fallback : p[key], min, max);
    }
    var allowed = ['mode', 'speed'].concat(keys, isP ? ['xMax', 'yMax'] : ['tMax', 'tape']);
    Object.keys(p).forEach(function (key) {
      if (allowed.indexOf(key) < 0) U.fail('params.' + key + ' 不支持；' + mode + ' 允许 ' + allowed.join('、') + '，收到 ' + JSON.stringify(p[key]));
    });
    var q = {}, sliders = {}, ghosts = [], slideKey = null;
    keys.forEach(function (key) {
      var d = defs[key]; q[key] = option(key, d[3], d[0], d[1]);
    });
    var speed = option('speed', 1, 0.1, 10);
    var tMax = isP ? 0 : option('tMax', 6, 0.1, 60);
    var tape = isP ? 0 : option('tape', 0.5, 0.05, 60);
    var t = 0, model = isP ? projectile(q) : null, T = isP ? model.T : tMax;
    var tween = null, main, chartA, chartB, extent, lo, hi, span;
    function niceBound(value) { return U.nice(Math.max(1, value), 1); }
    var DW = 560 - 44 - 14;
    if (isP) {
      // 等比例坐标：x 从 −1 到 nice(1.25R)，y 由同一比例和画面高度决定；放不下最高点就加宽 x
      var dh0 = 300 - 12 - 30, R0 = Math.max(model.R, 1);
      var step0 = U.nice(1.25 * R0, 5), xMax = option('xMax', Math.ceil(1.25 * R0 / step0) * step0, 0.1, 100000);
      var ySpan = (xMax + 1) * dh0 / DW, need = Math.max(model.H, q.h0) / 0.85;
      if (p.yMax !== undefined) need = option('yMax', need, 0.1, 100000);
      if (need > 0.95 * ySpan) { ySpan = need / 0.95; xMax = ySpan * DW / dh0 - 1; }
      main = U.plot({ w: 560, h: 300, xmin: -1, xmax: xMax, ymin: -0.05 * ySpan, ymax: 0.95 * ySpan,
        equal: true, xLabel: 'x / m', yLabel: 'y / m' });
    } else {
      extent = linearExtent(q, T); span = Math.max(2, extent.max - extent.min);
      lo = extent.min - 0.1 * span; hi = extent.max + 0.1 * span;
      if (extent.max - extent.min < 2) { lo -= 1; hi += 1; }
      main = U.plot({ w: 560, h: 170, xmin: lo, xmax: hi, ymin: -1, ymax: 1, grid: false, pad: { l: 28, r: 28, t: 10, b: 48 } });
      main.clear('grid');
    }
    main.svg.setAttribute('role', 'img');
    main.svg.setAttribute('aria-label', isP ? '抛体轨迹与速度分解' : '匀变速运动轨道与打点');
    function timePlot(yLabel) {
      return U.plot({ w: 560, h: 190, xmin: 0, xmax: Math.max(0.1, T), ymin: -1, ymax: 1, xLabel: 't / s', yLabel: yLabel });
    }
    chartA = timePlot(isP ? 'v / (m/s)' : 'x / m');
    chartB = timePlot(isP ? 'y / m' : 'v / (m/s)');
    function svgNode(plot, layer, tag, cls, color, attrs) {
      attrs = attrs || {}; attrs.class = cls;
      if (color) attrs.style = '--c: var(' + color + ')';
      var node = s(tag, attrs); plot.layer(layer).appendChild(node); return node;
    }
    function line(plot, layer, x1, y1, x2, y2, cls, color) {
      return svgNode(plot, layer, 'line', cls, color, { x1: x1, y1: y1, x2: x2, y2: y2 });
    }
    function dot(plot, x, y, color, r) {
      return svgNode(plot, 'mark', 'circle', 'kv-dot', color, { cx: plot.X(x), cy: plot.Y(y), r: r || 4 });
    }
    // 标签留在 SVG 内；曲线越界时保留真实坐标，并在主图下方明确提示。
    function label(plot, x, y, text, color, anchor) {
      return svgNode(plot, 'label', 'text', 'kv-label', color,
        { x: x, y: y, 'text-anchor': anchor || 'start', text: text });
    }
    function path(plot, state, m, end) {
      var parts = [], count = Math.max(1, Math.ceil(160 * end / Math.max(m.T, 0.01)));
      for (var i = 0; i <= count; i++) {
        var pos = projectileAt(state, end * i / count, m);
        parts.push((i ? 'L' : 'M') + plot.X(pos.x) + ',' + plot.Y(pos.y));
      }
      return parts.join(' ');
    }
    var GY = 120; // 直线轨道的地面（px）
    function ground(ypx, x0, x1) {
      line(main, 'grid', x0, ypx, x1, ypx, 'kv-ground');
      for (var px = x0 + 6; px <= x1; px += 14) line(main, 'grid', px, ypx, px - 5, ypx + 7, 'kv-hatch');
    }
    if (isP) ground(main.Y(0), 44, 546);
    else {
      ground(GY, 20, 540);
      var step = U.nice(hi - lo, 6);
      for (var pos = Math.ceil(lo / step) * step; pos <= hi + 1e-9; pos += step) {
        svgNode(main, 'grid', 'text', 'kv-tick', null, { x: main.X(pos), y: GY + 24, 'text-anchor': 'middle', text: fmt(pos) });
      }
      svgNode(main, 'grid', 'text', 'kv-axlabel', null, { x: 540, y: 162, 'text-anchor': 'end', text: 'x / m' });
    }
    var controls = h('div', { class: 'kv-block' }, [h('h3', { text: '调参数' })]);
    keys.forEach(function (key) {
      var d = defs[key];
      var slider = U.slider({ label: d[4], min: d[0], max: d[1], step: d[2], value: q[key], unit: d[5], color: d[6] }, function (v) {
        stop();
        // 一次滑动手势只存一次旧轨迹，不把中间每一帧挤进历史。
        if (slideKey !== key) { remember(); slideKey = key; }
        q[key] = v; refresh(true);
      });
      slider.el.addEventListener('change', function () { slideKey = null; });
      controls.appendChild(slider.el); sliders[key] = slider;
    });
    var rows = [
      { key: 'x', label: '位置 x', unit: 'm', color: '--kv-i' }
    ].concat(isP ? [
      { key: 'y', label: '高度 y', unit: 'm', color: '--kv-j' },
      { key: 'vx', label: '水平速度 vx', unit: 'm/s', color: '--kv-i' },
      { key: 'vy', label: '竖直速度 vy', unit: 'm/s', color: '--kv-j' },
      { key: 'v', label: '速率 |v|', unit: 'm/s', color: '--kv-eig' }
    ] : [
      { key: 'v', label: '速度 v', unit: 'm/s', color: '--kv-eig' },
      { key: 'dx', label: '位移 Δx', unit: 'm', color: '--kv-i' },
      { key: 'distance', label: '路程', unit: 'm' }
    ]);
    var readout = U.readout(rows), verdict = h('p', { class: 'kv-verdict' });
    var formula = h('div', { class: 'kv-formula' });
    var playButton = h('button', { class: 'kv-btn', text: '▶ 播放', type: 'button' });
    var seek = h('input', { type: 'range', min: 0, max: T, step: 0.01, value: 0, 'aria-label': '时间 t' });
    var timeText = h('span', { class: 'kv-num' });
    var transport = h('div', { class: 'kv-transport' }, [playButton, seek, timeText]);
    var reset = h('button', { class: 'kv-btn', type: 'button', text: '回到起点', onclick: function () { stop(); t = 0; refresh(false); } });
    var extra = [reset];
    if (isP) extra.push(h('button', { class: 'kv-btn', type: 'button', text: '清除旧轨迹', onclick: function () { ghosts = []; refresh(true); } }));
    var note = h('p', { class: 'kv-note' });
    var legend = U.legend(isP ? [
      { label: '轨迹', color: '--kv-ink' }, { label: '速度 v', color: '--kv-eig' },
      { label: 'vx', color: '--kv-i' }, { label: 'vy', color: '--kv-j' }
    ] : [
      { label: '速度 v', color: '--kv-eig' }, { label: '加速度 a', color: '--kv-c3' }, { label: '打点', color: '--kv-muted' }
    ]);
    function chartBox(title, plot) { return h('div', { class: 'kv-plot' }, [h('h4', { text: title }), plot.svg]); }
    U.layout(stage, { main: h('div', { class: 'kv-stack' }, [main.svg, transport,
        h('div', { class: 'kv-transport' }, extra.concat([legend])), note,
        chartBox(isP ? '速度分量随时间 v–t' : '位移–时间 x–t', chartA),
        chartBox(isP ? '高度随时间 y–t' : '速度–时间 v–t', chartB)]),
      side: [controls, formula, readout.el, verdict] });

    var playback = U.loop(function () {
      // U.loop 的 dt 会截断长帧；用真实经过时间保持 real time × speed。
      t = Math.min(T, playTime + (performance.now() - playStart) / 1000 * speed);
      refresh(false);
      if (t >= T) { pause(); return false; }
    });
    var playStart = 0, playTime = 0;
    function pause() {
      playback.pause(); playButton.textContent = '▶ 播放'; playButton.classList.remove('on');
    }
    function stop() { pause(); tween = null; }
    function play() {
      if (T <= 0) { pause(); return; }
      if (t >= T) t = 0;
      playStart = performance.now(); playTime = t;
      playback.play(); playButton.textContent = '❚❚ 暂停'; playButton.classList.add('on'); refresh(false);
    }
    playButton.addEventListener('click', function () {
      if (playback.playing()) pause(); else { tween = null; play(); }
    });
    seek.addEventListener('input', function () { stop(); t = U.clamp(+seek.value, 0, T); refresh(false); });
    function remember() {
      if (!isP) return;
      var copy = {}; keys.forEach(function (key) { copy[key] = q[key]; });
      ghosts.push(copy); if (ghosts.length > 2) ghosts.shift();
    }
    // 两张同步图的当前时刻都可拖；handle 不随刷新销毁，保证 pointer capture 连贯。
    function timeHandle(plot, getY) {
      var g = svgNode(plot, 'handle', 'g', 'kv-handle', '--kv-focus');
      g.appendChild(s('circle', { class: 'halo', r: 14 }));
      g.appendChild(s('circle', { class: 'core', r: 6.5 }));
      U.drag(g, plot.svg, function (x) { stop(); t = U.clamp(plot.invX(x), 0, T); refresh(false); });
      return function () { g.setAttribute('transform', 'translate(' + plot.X(t) + ',' + plot.Y(getY()) + ')'); };
    }
    var updateHandleA = timeHandle(chartA, function () { return isP ? projectileAt(q, t, model).vy : linearAt(q, t).x; });
    var updateHandleB = timeHandle(chartB, function () { return isP ? projectileAt(q, t, model).y : linearAt(q, t).v; });
    var travelled;
    function fit(plot, min, max) {
      var gap = Math.max(1, max - min) * 0.18;
      plot.setRange({ xmin: 0, xmax: Math.max(0.1, T), ymin: min - gap, ymax: max + gap });
    }
    function rebuild() {
      main.clear('curve'); chartA.clear('curve'); chartB.clear('curve');
      if (isP) {
        ghosts.forEach(function (old) {
          var m = projectile(old);
          svgNode(main, 'curve', 'path', 'kv-ghost', '--kv-muted', { d: path(main, old, m, m.T) });
        });
        svgNode(main, 'curve', 'path', 'kv-trail', '--kv-ink', { d: path(main, q, model, T) });
        travelled = svgNode(main, 'curve', 'path', 'kv-curve thin', '--kv-ink');
        fit(chartA, Math.min(0, model.vy0 - q.g * T), Math.max(model.vx, model.vy0, 0));
        fit(chartB, 0, model.H);
        chartA.curve(function () { return model.vx; }, { class: 'kv-curve thin', style: '--c: var(--kv-i)' }, 0, T);
        chartA.curve(function (time) { return model.vy0 - q.g * time; }, { class: 'kv-curve thin', style: '--c: var(--kv-j)' }, 0, T);
        chartB.curve(function (time) { return projectileAt(q, time, model).y; }, { style: '--c: var(--kv-ink)' }, 0, T);
      } else {
        extent = linearExtent(q, T);
        fit(chartA, extent.min, extent.max);
        fit(chartB, Math.min(0, q.v0, q.v0 + q.a * T), Math.max(0, q.v0, q.v0 + q.a * T));
        chartA.curve(function (time) { return linearAt(q, time).x; }, { style: '--c: var(--kv-ink)' }, 0, T);
        chartB.curve(function (time) { return linearAt(q, time).v; }, { style: '--c: var(--kv-eig)' }, 0, T);
      }
    }
    function guide(plot) {
      line(plot, 'mark', plot.X(t), 12, plot.X(t), 160, 'kv-guide', '--kv-focus');
    }
    function num(x) { return fmt(x, 2).replace(/−/g, '-'); }
    function factor(x) { return x < 0 ? '(' + num(x) + ')' : num(x); }
    function equation(latex) { formula.appendChild(h('div', { class: 'kv-formula' }, [U.tex(latex, true)])); }
    function formulas(pos) {
      formula.textContent = '';
      if (isP) {
        var yHead = (q.h0 ? 'h_0 + ' : '') + 'v_0\\sin\\theta\\cdot t - \\tfrac12 g t^2';
        var yNum = (q.h0 ? num(q.h0) + ' + ' : '') + num(q.v0) + '\\sin ' + num(q.angle) + '^\\circ\\times ' + num(t) + ' - \\tfrac12\\times ' + num(q.g) + '\\times ' + num(t) + '^2';
        formula.appendChild(U.tex('\\begin{aligned} x &= v_0\\cos\\theta\\cdot t \\\\ &= ' + num(q.v0) + '\\cos ' + num(q.angle) + '^\\circ\\times ' + num(t) + ' = ' + num(pos.x) + '\\ \\mathrm{m} \\\\ y &= ' + yHead + ' \\\\ &= ' + yNum + ' \\\\ &= ' + num(pos.y) + '\\ \\mathrm{m} \\end{aligned}', true));
      } else {
        formula.appendChild(U.tex('\\begin{aligned} v &= v_0 + at = ' + num(q.v0) + ' + ' + factor(q.a) + '\\times ' + num(t) + ' = ' + num(pos.v) + '\\ \\mathrm{m/s} \\\\ x &= x_0 + v_0 t + \\tfrac12 a t^2 \\\\ &= ' + num(q.x0) + ' + ' + factor(q.v0) + '\\times ' + num(t) + ' + \\tfrac12\\times ' + factor(q.a) + '\\times ' + num(t) + '^2 \\\\ &= ' + num(pos.x) + '\\ \\mathrm{m} \\end{aligned}', true));
      }
    }
    function projectileScene(pos) {
      if (q.h0 > 0) svgNode(main, 'mark', 'rect', 'kv-body', '--kv-muted',
        { x: main.X(-0.6), y: main.Y(q.h0), width: main.X(0) - main.X(-0.6), height: main.Y(0) - main.Y(q.h0) });
      travelled.setAttribute('d', path(main, q, model, t));
      var arc = [], rad = q.angle * Math.PI / 180;
      for (var i = 0; i <= 24; i++) {
        var a = rad * i / 24;
        arc.push((i ? 'L' : 'M') + main.X(1.2 * Math.cos(a)) + ',' + main.Y(q.h0 + 1.2 * Math.sin(a)));
      }
      svgNode(main, 'mark', 'path', 'kv-curve thin', '--kv-focus', { d: arc.join(' ') });
      if (q.angle > 0) label(main, main.X(1.5 * Math.cos(rad / 2)) + 2, main.Y(q.h0 + 1.5 * Math.sin(rad / 2)) + 4, 'θ', '--kv-focus');
      var apexX = model.vx * model.tH, apexPX = main.X(apexX), apexPY = main.Y(model.H), landingPX = main.X(model.R);
      if (model.tH > 0 && apexPX >= 44 && apexPX <= 546 && apexPY >= 12 && apexPY <= 270) {
        dot(main, apexX, model.H, '--kv-eig');
        var htext = '最高点 ' + fmt(model.H) + ' m', hw = 7.6 * 4 + 7.6 * htext.length;
        label(main, U.clamp(apexPX, 50 + hw / 2, 540 - hw / 2), Math.max(24, apexPY - 26), htext, '--kv-eig', 'middle');
      }
      if (landingPX >= 44 && landingPX <= 546) {
        dot(main, model.R, 0, '--kv-eig');
        var rtext = '射程 ' + fmt(model.R) + ' m', right = landingPX > 400;
        label(main, landingPX + (right ? -10 : 10), main.Y(0) - 10, rtext, '--kv-eig', right ? 'end' : 'start');
      }
      var bx = main.X(pos.x), by = main.Y(pos.y), scale = 0.18 * DW / q.v0;
      svgNode(main, 'mark', 'circle', 'kv-body solid', '--kv-ink', { cx: bx, cy: by, r: 7 });
      U.arrow(main.layer('mark'), bx, by, bx + pos.vx * scale, by, 'part', '--kv-i');
      U.arrow(main.layer('mark'), bx, by, bx, by - pos.vy * scale, 'part', '--kv-j');
      U.arrow(main.layer('mark'), bx, by, bx + pos.vx * scale, by - pos.vy * scale, '', '--kv-eig');
      if (bx >= 44 && bx <= 546 && by >= 12 && by <= 270) {
        // 标签在各自箭头尖端外侧
        var ex = bx + pos.vx * scale, ey = by - pos.vy * scale;
        var dyn = [];
        if (Math.abs(pos.vx * scale) > 6 && Math.abs(pos.vy * scale) > 14) dyn.push(label(main, ex + 6, by + 4, 'vx', '--kv-i'));
        if (Math.abs(pos.vy * scale) > 6) dyn.push(label(main, bx - 8, ey + (pos.vy > 0 ? 4 : 10), 'vy', '--kv-j', 'end'));
        dyn.push(label(main, ex + 8, ey + (pos.vy > 0 ? -6 : 14), 'v', '--kv-eig'));
        // 飞行中的箭头标签碰到固定标签（最高点、射程、刻度）时先让路
        if (main.svg.isConnected) {
          var fixed = [].slice.call(main.svg.querySelectorAll('text')).filter(function (n) { return dyn.indexOf(n) < 0; }).map(function (n) { return n.getBBox(); });
          dyn.forEach(function (n) {
            var b = n.getBBox();
            if (fixed.some(function (o) { return b.x < o.x + o.width && b.x + b.width > o.x && b.y < o.y + o.height && b.y + b.height > o.y; })) n.setAttribute('visibility', 'hidden');
          });
        }
      }
      verdict.textContent = '飞行 ' + fmt(T) + ' s，最高 ' + fmt(model.H) + ' m' + (q.h0 === 0 ? '；射程 R = v₀² sin2θ / g = ' + fmt(model.R) + ' m' : '，落在 ' + fmt(model.R) + ' m 处');
      var outside = landingPX > 546 || apexPY < 12 || main.Y(q.h0) < 12;
      note.textContent = outside ? '轨迹超出画面，看右侧读数' : '';
      note.style.display = outside ? '' : 'none';
      guide(chartA); guide(chartB);
      dot(chartA, t, model.vx, '--kv-i'); dot(chartA, t, pos.vy, '--kv-j'); dot(chartB, t, pos.y, '--kv-ink');
      readout.set({ x: pos.x, y: pos.y, vx: pos.vx, vy: pos.vy, v: pos.v });
    }
    function linearScene(pos) {
      var bx = main.X(pos.x);
      for (var k = 0; k <= Math.floor(t / tape + 1e-9); k++) {
        svgNode(main, 'mark', 'circle', 'kv-dot fill', '--kv-muted', { cx: main.X(linearAt(q, k * tape).x), cy: GY - 4, r: 3 });
      }
      svgNode(main, 'mark', 'rect', 'kv-body solid', '--kv-ink', { x: bx - 17, y: GY - 22, width: 34, height: 22, rx: 4 });
      var vmax = Math.max(Math.abs(q.v0), Math.abs(q.v0 + q.a * T), 1);
      var vy = 82, ay = 46, dv = pos.v / vmax * 504 * 0.22, da = q.a / 5 * 504 * 0.22;
      // 箭头从物块中心出发；靠近边缘时整体平移，长度与方向保持真实比例
      var vs = U.clamp(bx, 28 + Math.max(0, -dv), 532 - Math.max(0, dv));
      var as = U.clamp(bx, 28 + Math.max(0, -da), 532 - Math.max(0, da));
      U.arrow(main.layer('mark'), vs, vy, vs + dv, vy, 'thick', '--kv-eig');
      U.arrow(main.layer('mark'), as, ay, as + da, ay, 'thick', '--kv-c3');
      if (bx >= 20 && bx <= 540) {
        label(main, U.clamp(vs + dv / 2, 70, 490), vy - 12, 'v = ' + fmt(pos.v) + ' m/s', '--kv-eig', 'middle');
        label(main, U.clamp(as + da / 2, 70, 490), ay - 12, 'a = ' + fmt(q.a) + ' m/s²', '--kv-c3', 'middle');
      }
      var turn = q.a ? -q.v0 / q.a : -1;
      if (turn > 0 && turn < T) verdict.textContent = 't = ' + fmt(turn) + ' s 时速度为 0，之后反向运动';
      else if (!q.v0 && !q.a) verdict.textContent = '速度一直为 0，物体静止';
      else {
        var sign = q.v0 || q.a;
        verdict.textContent = sign > 0 ? '速度一直非负（一直向前）' : '速度一直非正（一直向后）';
        if (q.v0 && q.v0 + q.a * T && turn !== T) verdict.textContent = sign > 0 ? '速度一直为正（一直向前）' : '速度一直为负（一直向后）';
        if (Math.abs(q.v0 + q.a * T) < 1e-9) verdict.textContent = 't = ' + fmt(T) + ' s 时恰好停止，区间内未反向';
      }
      var out = linearExtent(q, T); out = out.min < lo || out.max > hi;
      note.textContent = out ? '物体跑出画面，看右侧读数' : '灰点：每隔 ' + fmt(tape) + ' s 打一个点';
      guide(chartA); guide(chartB); dot(chartA, t, pos.x, '--kv-ink'); dot(chartB, t, pos.v, '--kv-eig');
      var t1 = Math.max(0, t - 0.6), t2 = Math.min(T, t + 0.6);
      line(chartA, 'mark', chartA.X(t1), chartA.Y(pos.x + pos.v * (t1 - t)), chartA.X(t2), chartA.Y(pos.x + pos.v * (t2 - t)), 'kv-curve thin', '--kv-eig');
      label(chartA, 540, 26, '斜率 = v = ' + fmt(pos.v) + ' m/s', '--kv-eig', 'end');
      var cuts = [0]; if (turn > 0 && turn < t) cuts.push(turn); cuts.push(t);
      for (var i = 0; i < cuts.length - 1; i++) {
        var a = cuts[i], b = cuts[i + 1]; if (b <= a) continue;
        var va = linearAt(q, a).v, vb = linearAt(q, b).v, positive = linearAt(q, (a + b) / 2).v >= 0;
        svgNode(chartB, 'area', 'path', positive ? 'kv-area' : 'kv-area neg', positive ? '--kv-i' : '--kv-j',
          { d: 'M' + chartB.X(a) + ',' + chartB.Y(0) + ' L' + chartB.X(a) + ',' + chartB.Y(va) + ' L' + chartB.X(b) + ',' + chartB.Y(vb) + ' L' + chartB.X(b) + ',' + chartB.Y(0) + ' Z' });
      }
      label(chartB, 540, 26, '面积 = 位移 = ' + fmt(pos.x - q.x0) + ' m', '--kv-i', 'end');
      readout.set({ x: pos.x, v: pos.v, dx: pos.x - q.x0, distance: distance(q, t) });
    }
    function refresh(changed) {
      if (changed) {
        model = isP ? projectile(q) : null; T = isP ? model.T : tMax;
        t = U.clamp(t, 0, T); rebuild();
      }
      main.clear('mark'); main.clear('label');
      chartA.clear('mark'); chartA.clear('label'); chartB.clear('mark'); chartB.clear('label'); chartB.clear('area');
      var pos = isP ? projectileAt(q, t, model) : linearAt(q, t);
      if (isP) projectileScene(pos); else linearScene(pos);
      updateHandleA(); updateHandleB(); formulas(pos);
      seek.max = String(T); seek.value = String(t); seek.disabled = T <= 0;
      timeText.textContent = 't = ' + fmt(t) + ' s';
    }
    // Tween 用 U.loop 驱动；进度取时间戳，不依赖帧数。取消时清掉同一个任务即可。
    var transition = U.loop(function () {
      if (!tween) return false;
      var job = tween, progress = U.clamp((performance.now() - job.start) / 450, 0, 1), e = U.ease(progress);
      keys.forEach(function (key) { q[key] = job.from[key] + (job.to[key] - job.from[key]) * e; });
      keys.forEach(function (key) { sliders[key].set(q[key], true); });
      refresh(true);
      if (progress < 1) return;
      keys.forEach(function (key) { q[key] = job.to[key]; sliders[key].set(q[key], true); });
      tween = null; refresh(true);
      if (job.seek !== undefined) t = job.seek;
      else if (job.auto) t = 0;
      refresh(false);
      if (job.auto || job.play === true) play();
      return false;
    });
    refresh(true);
    return { apply: function (set) {
      if (!set || typeof set !== 'object' || Array.isArray(set)) U.fail('set 必须是对象，允许 ' + keys.concat(['t', 'play']).join('、') + '，收到 ' + JSON.stringify(set));
      var to = {}, changed = false;
      keys.forEach(function (key) { to[key] = q[key]; });
      Object.keys(set).forEach(function (key) {
        if (keys.indexOf(key) >= 0) {
          to[key] = number(key, set[key], defs[key][0], defs[key][1]);
          if (to[key] !== q[key]) changed = true;
        } else if (key === 'play') {
          if (typeof set.play !== 'boolean') U.fail('play 只允许 true 或 false，收到 ' + JSON.stringify(set.play));
        } else if (key !== 't') U.fail('set.' + key + ' 不支持；允许 ' + keys.concat(['t', 'play']).join('、') + '，收到 ' + JSON.stringify(set[key]));
      });
      var targetT = isP ? projectile(to).T : tMax;
      if (Object.prototype.hasOwnProperty.call(set, 't')) number('t', set.t, 0, targetT);
      stop(); transition.pause(); slideKey = null;
      if (changed) {
        remember();
        var from = {}; keys.forEach(function (key) { from[key] = q[key]; });
        tween = { from: from, to: to, start: performance.now(), seek: set.t, play: set.play,
          auto: set.t === undefined && set.play !== false };
        transition.play();
      } else {
        keys.forEach(function (key) { sliders[key].set(q[key], true); });
        if (set.t !== undefined) t = set.t;
        refresh(false); if (set.play === true) play();
      }
    } };
  };
})();
