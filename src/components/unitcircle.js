(function () {
  'use strict';
  var K = window.KViz, U = K.util, h = U.h, s = U.s, fmt = U.fmt;
  function mod(a, b) { return ((a % b) + b) % b; }
  function normal(a) { return mod(a, 360); }
  function values(a) {
    var r = normal(a) * Math.PI / 180, sn = Math.sin(r), cs = Math.cos(r);
    if (Math.abs(sn) < 1e-12) sn = 0;
    if (Math.abs(cs) < 1e-12) cs = 0;
    return { sin: sn, cos: cs, tan: cs === 0 ? null : sn / cs };
  }
  function verdict(a) {
    a = normal(a);
    if (a % 90 === 0) return a % 180 === 0 ? '在 x 轴上' : '在 y 轴上';
    return ['第一象限：sin 为正，cos 为正，tan 为正', '第二象限：sin 为正，cos 为负，tan 为负',
      '第三象限：sin 为负，cos 为负，tan 为正', '第四象限：sin 为负，cos 为正，tan 为负'][Math.floor(a / 90)];
  }
  function gcd(a, b) { return b ? gcd(b, a % b) : a; }
  function radian(a) {
    var n = Math.round(a / 15), d = 12, g = gcd(n, d); n /= g; d /= g;
    if (!n) return '0';
    return (n === 1 ? '' : fmt(n, 0)) + 'π' + (d === 1 ? '' : '/' + fmt(d, 0));
  }
  function radianTex(a) {
    var n = Math.round(normal(a) / 15), d = 12, g = gcd(n, d); n /= g; d /= g;
    if (!n) return '0';
    var num = (n === 1 ? '' : n) + '\\pi';
    return d === 1 ? num : '\\frac{' + num + '}{' + d + '}';
  }
  // Exact strings use ASCII minus for MathML/LaTeX.
  function exact(a) {
    a = normal(a);
    if (a % 30 !== 0 && a % 45 !== 0) return null;
    var ref = a % 180; if (ref > 90) ref = 180 - ref;
    var tab = { 0: ['0', '1', '0'], 30: ['\\frac{1}{2}', '\\frac{\\sqrt{3}}{2}', '\\frac{\\sqrt{3}}{3}'],
      45: ['\\frac{\\sqrt{2}}{2}', '\\frac{\\sqrt{2}}{2}', '1'], 60: ['\\frac{\\sqrt{3}}{2}', '\\frac{1}{2}', '\\sqrt{3}'], 90: ['1', '0', null] };
    var v = values(a), row = tab[ref];
    return row.map(function (x, i) { return x === null ? null : (v[['sin', 'cos', 'tan'][i]] < 0 ? '-' : '') + x; });
  }
  K.components.unitcircle = function (stage, p) {
    p = p || {};
    function bad(k, rule, v) { U.fail(k + ' ' + rule + '；收到 ' + JSON.stringify(v)); }
    function check(key, v) {
      if (key === 'angle' && (typeof v !== 'number' || !isFinite(v))) bad(key, '必须是有限实数（度）', v);
      if (key === 'show' && (!Array.isArray(v) || !v.every(function (x) { return ['sin', 'cos', 'tan'].indexOf(x) >= 0; }))) bad(key, '只能是 sin、cos、tan 的数组', v);
      if (key === 'unit' && v !== 'deg' && v !== 'rad') bad(key, '只允许 deg 或 rad', v);
      if (key === 'snap' && typeof v !== 'boolean') bad(key, '只允许 true 或 false', v);
      if (key === 'wave' && (!Array.isArray(v) || v.length !== 2 || !v.every(function (x) { return typeof x === 'number' && isFinite(x); }) || v[0] < -360 || v[1] > 720 || v[0] >= v[1])) bad(key, '必须为递增的 [起点,终点]，范围在 −360 到 720 度内', v);
    }
    Object.keys(p).forEach(function (k) { if (['angle', 'show', 'unit', 'wave', 'snap'].indexOf(k) < 0) bad(k, '不是可用参数', p[k]); check(k, p[k]); });
    var angle = p.angle == null ? 30 : p.angle, show = p.show ? p.show.slice() : ['sin', 'cos'];
    var unit = p.unit || 'deg', wave = p.wave || [0, 360], snap = p.snap == null ? true : p.snap;
    var circle = U.plot({ w: 380, h: 380, xmin: -1.35, xmax: 1.35, ymin: -1.35, ymax: 1.35, equal: true,
      pad: { l: 30, r: 30, t: 30, b: 30 }, xTicks: 1, yTicks: 1 });
    var wavePlot = U.plot({ w: 620, h: 380, xmin: wave[0] * Math.PI / 180, xmax: wave[1] * Math.PI / 180,
      ymin: -1.35, ymax: 1.35, pad: { l: 44, r: 20, t: 30, b: 30 }, xTicks: 'pi', yTicks: 1, xLabel: 'θ / rad' });
    circle.svg.setAttribute('aria-label', '拖动单位圆上的点改变角度');
    wavePlot.svg.setAttribute('aria-label', '与单位圆同步的三角函数图像');
    var legend = h('div');
    stage.appendChild(h('div', { class: 'kv-split kv-uc' }, [h('div', { class: 'kv-canvas' }, [circle.svg]), h('div', { class: 'kv-canvas' }, [wavePlot.svg, legend])]));
    var theta = h('p', { class: 'kv-num' }), result = U.readout([
      { key: 'sin', label: 'sin θ', color: '--kv-j' }, { key: 'cos', label: 'cos θ', color: '--kv-i' }, { key: 'tan', label: 'tan θ', color: '--kv-c3' }
    ]), verdictEl = h('p', { class: 'kv-verdict' });
    var specialFormula = h('div', { class: 'kv-formula' }), special = h('div', { class: 'kv-block kv-special' }, [h('h3', { text: '特殊角' }), specialFormula]);
    var slider = U.slider({ label: 'θ（度）', min: 0, max: 360, step: 1, value: normal(angle), unit: '°', color: '--kv-focus' }, function (v) { stop(); angle = v; draw(); });
    var play = h('button', { class: 'kv-btn', text: '▶ 转起来' }), deg = h('button', { class: 'kv-btn', text: '角度' }), rad = h('button', { class: 'kv-btn', text: '弧度' });
    deg.onclick = function () { unit = 'deg'; draw(); }; rad.onclick = function () { unit = 'rad'; draw(); };
    var toggles = {};
    ['sin', 'cos', 'tan'].forEach(function (name) { toggles[name] = U.toggle(name + ' θ', show.indexOf(name) >= 0, function (on) {
      show = show.filter(function (x) { return x !== name; }); if (on) show.push(name); draw();
    }); });
    stage.appendChild(h('div', { class: 'kv-ctrls' }, [
      h('div', { class: 'kv-block' }, [h('h3', { text: '角度' }), slider.el, h('div', { class: 'kv-btns' }, [play, deg, rad]), h('div', {}, ['sin', 'cos', 'tan'].map(function (n) { return toggles[n].el; }))]),
      h('div', { class: 'kv-block' }, [h('h3', { text: '读数' }), theta, result.el, verdictEl]), special
    ]));
    var tween = null;
    var motion = U.loop(function () {
      var now = performance.now();
      if (tween) {
        var t = U.clamp((now - tween.start) / 600, 0, 1);
        angle = t === 1 ? tween.to : tween.from * (1 - U.ease(t)) + tween.to * U.ease(t);
        draw();
        if (t === 1) { tween = null; return false; }
      } else { angle = playStartAngle + (now - playStartTime) * 0.06; draw(); }
    });
    var playStartAngle = angle, playStartTime = 0;
    function stop() { motion.pause(); tween = null; play.textContent = '▶ 转起来'; play.classList.remove('on'); }
    play.onclick = function () {
      if (motion.playing() && !tween) { stop(); return; }
      stop(); playStartAngle = angle; playStartTime = performance.now(); play.textContent = '❚❚ 暂停'; play.classList.add('on'); motion.play();
    };
    function attrs(cls, color) { return { class: cls, style: '--c: var(--kv-' + color + ')' }; }
    function line(plot, x1, y1, x2, y2, cls, color) {
      var a = attrs(cls, color); a.x1 = plot.X(x1); a.y1 = plot.Y(y1); a.x2 = plot.X(x2); a.y2 = plot.Y(y2);
      plot.layer('mark').appendChild(s('line', a));
    }
    function label(plot, x, y, text, color, anchor) {
      var a = attrs('kv-label', color); a.x = x; a.y = y; a.text = text; a['text-anchor'] = anchor || 'middle';
      plot.layer('label').appendChild(s('text', a));
    }
    function latexNum(n) { return fmt(n).replace(/−/g, '-'); }
    function draw() {
      var a = normal(angle), v = values(a), r = a * Math.PI / 180, cursor = wave[0] + mod(angle - wave[0], wave[1] - wave[0]), x = cursor * Math.PI / 180;
      ['curve', 'mark', 'label'].forEach(function (k) { circle.clear(k); wavePlot.clear(k); });
      var ca = attrs('kv-curve thin', 'muted'); ca.cx = circle.X(0); ca.cy = circle.Y(0); ca.r = circle.X(1) - circle.X(0); circle.layer('curve').appendChild(s('circle', ca));
      line(circle, 0, 0, v.cos, v.sin, 'kv-curve', 'ink');
      var arc = [], count = Math.max(2, Math.ceil(a / 5));
      for (var i = 0; i <= count; i++) { var ar = r * i / count; arc.push((i ? 'L' : 'M') + circle.X(.22 * Math.cos(ar)) + ',' + circle.Y(.22 * Math.sin(ar))); }
      var aa = attrs('kv-curve thin', 'focus'); aa.d = arc.join(' '); circle.layer('curve').appendChild(s('path', aa));
      label(circle, circle.X(.33 * Math.cos(r / 2)), circle.Y(.33 * Math.sin(r / 2)), 'θ', 'focus');
      var big = 0.05; // 腿太短（接近 0）时不标名字
      if (show.indexOf('cos') >= 0) {
        line(circle, 0, 0, v.cos, 0, 'kv-curve', 'i');
        // 标在横边中点、三角形的另一侧
        if (Math.abs(v.cos) > big) label(circle, circle.X(v.cos / 2), circle.Y(0) + (v.sin >= 0 ? 18 : -9), 'cos θ', 'i');
      }
      if (show.indexOf('sin') >= 0) {
        line(circle, v.cos, 0, v.cos, v.sin, 'kv-curve', 'j');
        // 竖边背离 y 轴的一侧：半径永远在竖边和 y 轴之间，不会压线
        var right = v.cos >= 0;
        if (Math.abs(v.sin) > big) label(circle, circle.X(v.cos) + (right ? 8 : -8), circle.Y(v.sin / 2) + 4, 'sin θ', 'j', right ? 'start' : 'end');
      }
      if (show.indexOf('tan') >= 0) {
        line(circle, 1, -1.35, 1, 1.35, 'kv-guide', 'c3');
        if (v.tan !== null) {
          var ty = U.clamp(v.tan, -3, 3), scale = Math.max(1, Math.abs(ty) / 1.35);
          line(circle, 0, 0, 1 / scale, ty / scale, 'kv-guide', 'c3'); line(circle, 1, 0, 1, ty, 'kv-curve', 'c3');
          if (Math.abs(v.tan) > big) {
            // 标在切线段末端右侧；sin 也在右侧时错开到末端
            var tip = U.clamp(ty, -1.25, 1.25), sinRight = show.indexOf('sin') >= 0 && v.cos >= 0 && Math.abs(v.sin) > big;
            var tyPx = circle.Y(sinRight ? tip : ty / 2) + 4, sinPx = circle.Y(v.sin / 2) + 4;
            if (sinRight && Math.abs(tyPx - sinPx) < 16) tyPx = sinPx + (tyPx <= sinPx ? -16 : 16);
            label(circle, circle.X(1) + 8, tyPx, 'tan θ' + (Math.abs(v.tan) > 1.35 ? (v.tan > 0 ? ' ↑' : ' ↓') : ''), 'c3', 'start');
          }
        }
      }
      handle.setAttribute('transform', 'translate(' + circle.X(v.cos) + ',' + circle.Y(v.sin) + ')');
      line(wavePlot, cursor * Math.PI / 180, -1.35, x, 1.35, 'kv-guide', 'focus');
      var dots = [], flip = (cursor - wave[0]) / (wave[1] - wave[0]) > 0.8;
      ['sin', 'cos', 'tan'].forEach(function (name, index) {
        if (show.indexOf(name) < 0) return;
        var color = ['j', 'i', 'c3'][index];
        var fn = function (t) { if (name === 'tan' && (Math.abs(Math.cos(t)) < 1e-8 || Math.abs(Math.tan(t)) > 3)) return NaN; return Math[name](t); };
        wavePlot.curve(fn, attrs('kv-curve thin', color));
        wavePlot.curve(fn, attrs('kv-curve', color), wave[0] * Math.PI / 180, x);
        var val = values(cursor)[name];
        if (val !== null && Math.abs(val) <= 1.35) dots.push({ name: name, color: color, val: val, py: wavePlot.Y(val) });
      });
      // 重合的点合并成一个点、一个标签（如 45°：sin = cos = 0.71）
      var groups = [];
      dots.sort(function (a, b) { return a.py - b.py; }).forEach(function (d) {
        var g = groups.filter(function (g) { return Math.abs(g.py - d.py) < 10; })[0];
        if (g) g.items.push(d); else groups.push({ py: d.py, items: [d] });
      });
      var px = wavePlot.X(x), dx = flip ? -9 : 9, anchor = flip ? 'end' : 'start', lastY = -1e9;
      groups.forEach(function (g, gi) {
        var d0 = g.items[0], dot = attrs('kv-dot', d0.color); dot.cx = px; dot.cy = g.py; dot.r = 4; wavePlot.layer('mark').appendChild(s('circle', dot));
        // 最上面的标签放点上方，其余放点下方；与上一个标签保持至少 16px
        var ly = gi === 0 && groups.length > 1 ? g.py - 9 : (gi === 0 ? (d0.name === 'cos' ? g.py + 18 : g.py - 9) : g.py + 18);
        if (ly - lastY < 16) ly = lastY + 16;
        lastY = ly;
        var text = g.items.map(function (d) { return d.name; }).sort(function (a, b) { return ['sin', 'cos', 'tan'].indexOf(a) - ['sin', 'cos', 'tan'].indexOf(b); }).join(' = ') + ' = ' + fmt(d0.val);
        label(wavePlot, px + dx, ly, text, g.items.length > 1 ? 'focus' : d0.color, anchor);
      });
      var near15 = Math.abs(a / 15 - Math.round(a / 15)) < 1e-9;
      theta.textContent = fmt(a) + '° ' + (near15 ? '= ' + radian(a) : '≈ ' + fmt(r)) + ' rad';
      var radTex = radianTex(a);
      theta.textContent = unit === 'deg' ? fmt(a) + '°' + (near15 ? ' = ' + radian(a) : ' ≈ ' + fmt(r)) + ' rad' : (near15 ? radian(a) : fmt(r)) + ' rad = ' + fmt(a) + '°';
      result.set({ sin: v.sin, cos: v.cos, tan: v.tan === null ? '不存在' : fmt(v.tan) }); verdictEl.textContent = verdict(a);
      var ex = exact(a); specialFormula.textContent = '';
      if (ex) {
        var at = unit === 'deg' || !near15 ? latexNum(a) + '^\\circ' : radTex;
        specialFormula.appendChild(U.tex('\\begin{aligned}' + ['sin', 'cos', 'tan'].map(function (name, j) { return '\\' + name + ' ' + at + ' &' + (ex[j] === null ? '\\;\\text{不存在}' : '= ' + ex[j]); }).join(' \\\\ ') + '\\end{aligned}', true));
      } else specialFormula.appendChild(h('p', { class: 'kv-note', text: '非特殊角' }));
      slider.set(a, true); deg.classList.toggle('on', unit === 'deg'); rad.classList.toggle('on', unit === 'rad');
      deg.setAttribute('aria-pressed', unit === 'deg'); rad.setAttribute('aria-pressed', unit === 'rad');
      legend.textContent = ''; legend.appendChild(U.legend(['sin', 'cos', 'tan'].filter(function (n) { return show.indexOf(n) >= 0; }).map(function (n) { return { label: n + ' θ', color: '--kv-' + { sin: 'j', cos: 'i', tan: 'c3' }[n] }; })));
      ['sin', 'cos', 'tan'].forEach(function (n) { toggles[n].set(show.indexOf(n) >= 0); });
    }
    var handle = s('g', attrs('kv-handle', 'focus'));
    handle.appendChild(s('circle', { class: 'halo', r: 14 })); handle.appendChild(s('circle', { class: 'core', r: 6.5 })); circle.layer('handle').appendChild(handle);
    U.drag(circle.svg, circle.svg, function (px, py) {
      stop(); var dx = circle.invX(px), dy = circle.invY(py); if (Math.abs(dx) + Math.abs(dy) < 1e-12) return;
      var a = normal(Math.atan2(dy, dx) * 180 / Math.PI), nearest = Math.round(a / 15) * 15;
      if (snap && Math.abs(a - nearest) <= 2) a = normal(nearest);
      angle += mod(a - normal(angle) + 180, 360) - 180; draw();
    });
    draw();
    return { apply: function (set) {
      if (!set || typeof set !== 'object' || Array.isArray(set)) bad('set', '必须是包含 angle、show、unit 的对象', set);
      Object.keys(set).forEach(function (k) { if (['angle', 'show', 'unit'].indexOf(k) < 0) bad(k, '不是可用的 set 参数（只允许 angle、show、unit）', set[k]); check(k, set[k]); });
      stop(); if (set.show !== undefined) show = set.show.slice(); if (set.unit !== undefined) unit = set.unit;
      if (set.angle !== undefined) { tween = { from: angle, to: set.angle, start: performance.now() }; motion.play(); } draw();
    } };
  };
})();
