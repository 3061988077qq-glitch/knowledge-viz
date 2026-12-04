(function () {
  'use strict';
  var K = window.KViz, U = K.util, h = U.h, s = U.s;
  function finite(v) { return typeof v === 'number' && isFinite(v); }
  function golden(f, lo, hi) {
    var q = (Math.sqrt(5) - 1) / 2, a = hi - q * (hi - lo), b = lo + q * (hi - lo), fa = f(a), fb = f(b), i;
    for (i = 0; i < 80; i++) {
      if (fa < fb) { hi = b; b = a; fb = fa; a = hi - q * (hi - lo); fa = f(a); }
      else { lo = a; a = b; fa = fb; b = lo + q * (hi - lo); fb = f(b); }
    }
    return (lo + hi) / 2;
  }
  function roots(f, lo, hi, span) {
    var xs = [], ys = [], out = [], i, a, b, fa, m, fm, n = 800;
    function add(x) {
      if (finite(f(x)) && Math.abs(f(x)) < 1e-7 && !out.some(function (v) { return Math.abs(v - x) < Math.max(1e-8, (hi - lo) * 1e-7); })) out.push(x);
    }
    for (i = 0; i <= n; i++) { xs.push(lo + (hi - lo) * i / n); ys.push(f(xs[i])); }
    if (ys.every(function (v) { return v === 0; })) return null;
    for (i = 0; i <= n; i++) {
      if (ys[i] === 0) add(xs[i]);
      if (i && finite(ys[i - 1]) && finite(ys[i]) && ys[i - 1] * ys[i] < 0 && !(Math.abs(ys[i - 1]) > span && Math.abs(ys[i]) > span)) {
        a = xs[i - 1]; b = xs[i]; fa = ys[i - 1];
        while (b - a > 1e-10) {
          m = (a + b) / 2; if (m === a || m === b) break;
          fm = f(m); if (!finite(fm)) break;
          if (fm === 0) { a = b = m; break; }
          if (fa * fm < 0) b = m; else { a = m; fa = fm; }
        }
        add((a + b) / 2);
      }
      if (i && i < n && finite(ys[i - 1]) && finite(ys[i]) && finite(ys[i + 1]) && Math.abs(ys[i]) < Math.abs(ys[i - 1]) && Math.abs(ys[i]) <= Math.abs(ys[i + 1])) {
        add(golden(function (x) { return Math.abs(f(x)); }, xs[i - 1], xs[i + 1]));
      }
    }
    return out.sort(function (a, b) { return a - b; });
  }
  function extrema(f, lo, hi) {
    var out = [], n = 800, step = (hi - lo) / n, i, x, d, prev, px;
    function derivative(t) { return (f(t + 1e-5) - f(t - 1e-5)) / 2e-5; }
    // Half-step derivative samples bracket extrema even when one is on a grid point.
    for (i = 0; i < n; i++) {
      x = lo + (i + 0.5) * step; d = derivative(x);
      if (finite(prev) && finite(d) && prev * d < 0) {
        var minimum = prev < 0, sign = minimum ? 1 : -1;
        var t = golden(function (v) { return sign * f(v); }, px, x), y = f(t);
        var eps = Math.min(step / 4, t - lo, hi - t), left = f(t - eps), right = f(t + eps);
        if (finite(y) && finite(left) && finite(right) && (minimum ? y < left && y < right : y > left && y > right) && Math.abs(derivative(t)) < 1e-3 * Math.max(1, Math.abs(y))) {
          out.push({ x: t, y: y, min: minimum });
        }
      }
      prev = d; px = x;
    }
    return out.slice(0, 4);
  }
  K.components.func = function (stage, p) {
    p = p || {};
    function bad(key, range, value) { U.fail(key + ' 允许' + range + '，收到：' + JSON.stringify(value)); }
    function object(v) { return v && typeof v === 'object' && !Array.isArray(v); }
    function range(v, key) {
      if (!Array.isArray(v) || v.length !== 2 || !v.every(finite) || !(v[1] > v[0]) || !finite(v[1] - v[0])) bad(key, '两个有限数字，且上限大于下限', v);
      return v.slice();
    }
    var xr = range(p.x == null ? [-6, 6] : p.x, 'x'), yr;
    var vars = p.vars == null ? {} : p.vars;
    if (!object(vars) || Object.keys(vars).length > 4) bad('vars', '含 0–4 个变量的对象', vars);
    var names = Object.keys(vars), values = Object.create(null), initial = Object.create(null), digits = {}, sliders = Object.create(null);
    names.forEach(function (name) {
      if (!/^[a-zA-Z]\w*$/.test(name) || ['x', 'e', 'pi', 'traceX'].indexOf(name) !== -1) bad('vars.' + name, '字母开头的变量名（保留 x/e/pi/traceX）', name);
      var v = vars[name];
      if (!object(v) || !finite(v.min) || !finite(v.max) || !(v.min < v.max) || !finite(v.max - v.min) || !finite(v.step) || v.step <= 0 || v.step > v.max - v.min || !finite(v.value) || v.value < v.min || v.value > v.max) bad('vars.' + name, '{min < max, 0 < step ≤ max−min, min ≤ value ≤ max}，均为有限数字', v);
      if (v.label != null && typeof v.label !== 'string') bad('vars.' + name + '.label', '字符串', v.label);
      var parts = String(v.step).toLowerCase().split('e');
      digits[name] = Math.min(14, Math.max(0, (parts[0].split('.')[1] || '').length - Number(parts[1] || 0)));
      initial[name] = values[name] = v.value;
    });
    var curves = p.curves == null ? [{ expr: p.expr }] : p.curves;
    if (!Array.isArray(curves) || curves.length < 1 || curves.length > 3) bad('curves', '1–3 条曲线的数组', curves);
    var colors = ['ink', 'i', 'c3'];
    curves = curves.map(function (c, i) {
      if (!object(c) || typeof c.expr !== 'string' || !c.expr.trim()) bad('curves[' + i + '].expr', '非空表达式字符串', c);
      if (c.color != null && ['ink', 'i', 'j', 'eig', 'c3'].indexOf(c.color) < 0) bad('curves[' + i + '].color', 'ink/i/j/eig/c3', c.color);
      if (c.label != null && typeof c.label !== 'string') bad('curves[' + i + '].label', '字符串', c.label);
      return { expr: c.expr, label: c.label || 'y = ' + c.expr, color: c.color || colors[i], fn: U.compile(c.expr, ['x'].concat(names)) };
    });
    function fn(c, state) { return function (x) { var scope = Object.create(null); names.forEach(function (k) { scope[k] = state[k]; }); scope.x = x; return c.fn(scope); }; }
    if (p.y != null) yr = range(p.y, 'y');
    else {
      var samples = [];
      curves.forEach(function (c) { var f = fn(c, initial); for (var i = 0; i <= 800; i++) { var v = f(xr[0] + i / 800 * (xr[1] - xr[0])); if (finite(v)) samples.push(v); } });
      samples.sort(function (a, b) { return a - b; });
      var low = samples.length ? samples[Math.floor((samples.length - 1) * 0.05)] : -1;
      var high = samples.length ? samples[Math.floor((samples.length - 1) * 0.95)] : 1;
      var pad = Math.max(high - low, Math.abs(low) * 0.1, 1) * 0.15, tick = U.nice(high - low + pad * 2, 6);
      yr = range([Math.floor((low - pad) / tick) * tick, Math.ceil((high + pad) / tick) * tick], '自动 y');
    }
    var show = p.show == null ? ['roots', 'intercept', 'extrema', 'ghost', 'trace'] : p.show;
    if (!Array.isArray(show) || !show.every(function (v) { return ['roots', 'intercept', 'extrema', 'ghost', 'trace'].indexOf(v) >= 0; })) bad('show', 'roots/intercept/extrema/ghost/trace 的数组', show);
    function has(k) { return show.indexOf(k) >= 0; }
    if (p.xTicks != null && p.xTicks !== 'auto' && p.xTicks !== 'pi' && !(finite(p.xTicks) && p.xTicks > 0 && (xr[1] - xr[0]) / p.xTicks <= 10000)) bad('xTicks', 'auto、pi 或不会产生超过 10000 个刻度的有限正数', p.xTicks);
    if (p.tex != null && typeof p.tex !== 'string') bad('tex', '字符串模板', p.tex);
    var template = p.tex;
    var trace = p.traceX == null ? (xr[0] + xr[1]) / 2 : p.traceX;
    function validTrace(x) { if (!finite(x) || x < xr[0] || x > xr[1]) bad('traceX', '[' + xr.join(', ') + '] 内的有限数字', x); }
    validTrace(trace);
    function nearest(x) {
      var f = fn(curves[0], values); if (finite(f(x))) return x;
      var best = null, dist = Infinity;
      for (var i = 0; i <= 800; i++) { var t = xr[0] + i / 800 * (xr[1] - xr[0]); if (finite(f(t)) && Math.abs(t - x) < dist) { best = t; dist = Math.abs(t - x); } }
      return best;
    }
    var near = nearest(trace); if (near !== null) trace = near;
    var originalTrace = trace;
    if (p.equal != null && typeof p.equal !== 'boolean') bad('equal', 'true 或 false', p.equal);
    if (p.mirror != null && typeof p.mirror !== 'boolean') bad('mirror', 'true 或 false', p.mirror);
    curves.forEach(function (c, i) {
      var t = p.curves && p.curves[i] && p.curves[i].tex;
      if (t != null && typeof t !== 'string') bad('curves[' + i + '].tex', '字符串模板', t);
      c.tex = t == null ? (i === 0 ? template : null) : t;
      if (c.tex != null) c.tex.replace(/\{([+-]?)([a-zA-Z]\w*)(\*?)\}/g, function (m, sign, k) { if (names.indexOf(k) < 0) bad('tex 占位符', '已声明的 vars 变量', k); return m; });
    });
    var plot = U.plot({ w: 560, h: 380, xmin: xr[0], xmax: xr[1], ymin: yr[0], ymax: yr[1], xTicks: p.xTicks, xLabel: 'x', yLabel: 'y', equal: !!p.equal });
    var controls = h('div', { class: 'kv-block' }, [h('h3', { text: '调参数' })]);
    var formula = h('div', { class: 'kv-formula kv-block' }), verdict = h('p', { class: 'kv-verdict' });
    var rows = [];
    if (has('roots')) rows.push({ key: 'root0', label: '零点', color: '--kv-i' });
    if (has('intercept')) rows.push({ key: 'int0', label: '与 y 轴交点', color: '--kv-j' });
    if (has('extrema')) rows.push({ key: 'ext', label: '极值', color: '--kv-eig' });
    if (has('trace')) rows.push({ key: 'trace', label: '拖动点', color: '--kv-focus' });
    var read = U.readout(rows);
    // Long root/extremum lists must wrap in the narrow side panel.
    Array.prototype.forEach.call(read.el.querySelectorAll('dd'), function (node) { node.setAttribute('class', 'kv-note'); });
    var timer = null;
    names.forEach(function (k, i) {
      var v = vars[k]; sliders[k] = U.slider({ label: v.label || k, min: v.min, max: v.max, step: v.step, value: values[k], digits: digits[k], color: '--kv-' + ['i', 'j', 'eig', 'c3'][i] }, function (n) { if (timer) timer.pause(); values[k] = n; draw(); });
      controls.appendChild(sliders[k].el);
    });
    if (!names.length) controls.appendChild(h('p', { class: 'kv-note', text: '此页没有可调参数' }));
    var handle = s('g', { class: 'kv-handle', style: '--c: var(--kv-focus)', role: 'img', 'aria-label': '沿函数拖动的点' });
    handle.appendChild(s('circle', { class: 'halo', r: 14 })); handle.appendChild(s('circle', { class: 'core', r: 6.5 }));
    if (has('trace')) { plot.layer('handle').appendChild(handle); U.drag(handle, plot.svg, function (px) { if (timer) timer.pause(); var x = U.clamp(plot.invX(px), plot.invX(44), plot.invX(546)); if (finite(fn(curves[0], values)(x))) { trace = x; draw(); } }); }
    function ascii(v, d) { return U.fmt(v, d).replace(/−/g, '-'); }
    // {a} 数值；{+a} 带符号的项（为 0 时整项省略）；{a*} 系数（±1 省略数字，为 0 时连同后面的 x、x^2 一起省略）
    function fillTex(tpl) {
      var out = tpl.replace(/\{([+-]?)([a-zA-Z]\w*)(\*?)\}(\s*[a-z](?:\^(?:\{[^}]*\}|\d))?(?![a-zA-Z]))?/g, function (_, sign, k, coeff, tail) {
        tail = tail || '';
        var v = values[k]; if (sign === '-') v = -v;
        var abs = Math.abs(v), num = ascii(abs, digits[k]);
        if (Number(num) === 0 && (sign || coeff)) return coeff ? '' : tail;
        if (coeff && Number(num) === 1) num = '';
        if (sign) return (v < 0 ? '- ' : '+ ') + num + tail;
        return (v < 0 ? '-' : '') + num + tail;
      });
      out = out.replace(/\(\s*([a-z])\s*\)/g, '$1').replace(/\s+/g, ' ').replace(/=\s*\+\s*/g, '= ').replace(/=\s*-\s+/g, '= -').replace(/^\s*\+\s*/, '').replace(/=\s*$/, '= 0').trim();
      return out;
    }
    K.components.func._fillTex = fillTex;
    function coord(x, y) { return '(' + U.fmt(x) + ', ' + U.fmt(y) + ')'; }
    function inside(x, y) { return finite(y) && x >= plot.invX(44) && x <= plot.invX(546) && y >= plot.invY(350) && y <= plot.invY(12); }
    function textW(t) { var w = 0; for (var i = 0; i < t.length; i++) w += t.charCodeAt(i) > 255 ? 13 : 7.2; return w; }
    function draw() {
      plot.clear('curve'); plot.clear('mark'); plot.clear('label');
      var boxes = [], output = {}, f = fn(curves[0], values), changed = names.some(function (k) { return Math.abs(values[k] - initial[k]) > 1e-10; });
      Array.prototype.forEach.call(plot.layer('grid').querySelectorAll('text'), function (node) {
        var x = parseFloat(node.getAttribute('x')), y = parseFloat(node.getAttribute('y')), w = textW(node.textContent), a = node.getAttribute('text-anchor');
        var x0 = a === 'end' ? x - w : a === 'middle' ? x - w / 2 : x;
        boxes.push({ x0: x0, x1: x0 + w, y0: y - 11, y1: y + 3 });
      });
      function hit(b) { return boxes.some(function (o) { return b.x0 < o.x1 && b.x1 > o.x0 && b.y0 < o.y1 && b.y1 > o.y0; }); }
      function boxAt(px, py, w, anchor) { var x0 = anchor === 'end' ? px - w : anchor === 'middle' ? px - w / 2 : px; return { x0: x0, x1: x0 + w, y0: py - 11, y1: py + 3 }; }
      function put(px, py, text, color, cands, hideOnHit) {
        var w = textW(text), pick = null;
        for (var i = 0; i < cands.length && !pick; i++) {
          var c = cands[i], x = px + c[0], y = py + c[1], b = boxAt(x, y, w, c[2]);
          if (b.x0 >= 46 && b.x1 <= 554 && b.y0 >= 4 && b.y1 <= 376 && !hit(b)) pick = { x: x, y: y, a: c[2], b: b };
        }
        if (!pick) {
          if (hideOnHit) return;
          var c0 = cands[0], x = U.clamp(px + c0[0], 46, 554 - (c0[2] === 'start' ? w : 0)), y = U.clamp(py + c0[1], 16, 372);
          pick = { x: x, y: y, a: c0[2], b: boxAt(x, y, w, c0[2]) };
        }
        boxes.push(pick.b);
        plot.layer('label').appendChild(s('text', { class: 'kv-label', style: '--c: var(--kv-' + color + ')', x: pick.x, y: pick.y, 'text-anchor': pick.a, text: text }));
      }
      var AROUND = [[8, -9, 'start'], [-8, -9, 'end'], [8, 19, 'start'], [-8, 19, 'end'], [0, -14, 'middle'], [0, 24, 'middle'], [12, 5, 'start'], [-12, 5, 'end']];
      var marks = [];
      function mark(x, y, color, text, prio) {
        if (!inside(x, y)) return;
        var px = plot.X(x), py = plot.Y(y);
        // 重合的点只画一个、只标一次（优先级高的说明留下）
        var same = marks.filter(function (m) { return Math.abs(m.px - px) < 10 && Math.abs(m.py - py) < 10; })[0];
        if (same) { if (prio < same.prio) { same.color = color; same.text = text; same.prio = prio; } return; }
        marks.push({ px: px, py: py, color: color, text: text, prio: prio });
      }
      curves.forEach(function (c, i) {
        if (has('ghost') && changed) plot.curve(fn(c, initial), { class: 'kv-ghost', style: '--c: var(--kv-' + c.color + ')' });
        plot.curve(fn(c, values), { class: 'kv-curve', style: '--c: var(--kv-' + c.color + ')' });
        if (has('intercept') && i === 0) { var y = fn(c, values)(0); output.int0 = finite(y) ? coord(0, y) : '无'; if (finite(y)) mark(0, y, 'j', coord(0, y), 1); }
        if (has('roots') && i === 0) {
          var rr = roots(fn(c, values), xr[0], xr[1], yr[1] - yr[0]);
          output.root0 = rr === null ? '区间内处处为零' : rr.length ? rr.slice(0, 6).map(function (v) { return U.fmt(v); }).join(', ') + (rr.length > 6 ? '；共 ' + U.fmt(rr.length, 0) + ' 个' : '') : '无';
          if (rr) rr.forEach(function (x) { mark(x, 0, 'i', 'x = ' + U.fmt(x), 2); });
        }
      });
      if (has('extrema')) {
        var ee = extrema(f, xr[0], xr[1]);
        output.ext = ee.length ? ee.map(function (v) { return (v.min ? '极小 ' : '极大 ') + U.fmt(v.y) + '（x = ' + U.fmt(v.x) + '）'; }).join('；') : '无';
        ee.forEach(function (v) { mark(v.x, v.y, 'eig', (v.min ? '极小 ' : '极大 ') + coord(v.x, v.y), 0); });
      }
      var ty = f(trace);
      if (!finite(ty)) { near = nearest(trace); if (near !== null) { trace = near; ty = f(trace); } }
      var showTrace = has('trace') && inside(trace, ty);
      // 曲线本身也是障碍：标签不压线
      curves.forEach(function (c) {
        var g = fn(c, values);
        var prev = null;
        for (var px = 44; px <= 546; px += 3) {
          var y = g(plot.invX(px)), py = finite(y) ? U.clamp(plot.Y(y), -10, 390) : null;
          if (py !== null) { var a = prev === null || Math.abs(prev - py) > 400 ? py : prev; boxes.push({ x0: px - 3, x1: px + 1, y0: Math.min(a, py) - 2, y1: Math.max(a, py) + 2 }); }
          prev = py;
        }
      });
      marks.forEach(function (m) {
        plot.layer('mark').appendChild(s('circle', { class: 'kv-dot', style: '--c: var(--kv-' + m.color + ')', cx: m.px, cy: m.py, r: 4 }));
        boxes.push({ x0: m.px - 5, x1: m.px + 5, y0: m.py - 5, y1: m.py + 5 });
      });
      if (showTrace) boxes.push({ x0: plot.X(trace) - 9, x1: plot.X(trace) + 9, y0: plot.Y(ty) - 9, y1: plot.Y(ty) + 9 });
      marks.slice().sort(function (a, b) { return a.prio - b.prio; }).forEach(function (m) { put(m.px, m.py, m.text, m.color, AROUND); });
      if (has('trace')) {
        output.trace = finite(ty) ? coord(trace, ty) : '定义域内无有效点';
        handle.setAttribute('visibility', showTrace ? 'visible' : 'hidden');
        if (showTrace) {
          handle.setAttribute('transform', 'translate(' + plot.X(trace) + ',' + plot.Y(ty) + ')');
          var gx = U.clamp(plot.X(0), 44, 546), gy = U.clamp(plot.Y(0), 12, 350);
          plot.layer('mark').appendChild(s('path', { class: 'kv-guide', style: '--c: var(--kv-focus)', d: 'M' + gx + ',' + plot.Y(ty) + 'H' + plot.X(trace) + 'V' + gy }));
          if (p.mirror && inside(ty, trace)) {
            // 关于 y = x 的对称点：横纵坐标对调
            var mx = plot.X(ty), my = plot.Y(trace), mc = (curves[1] || curves[0]).color;
            plot.layer('mark').appendChild(s('line', { class: 'kv-guide', style: '--c: var(--kv-focus)', x1: plot.X(trace), y1: plot.Y(ty), x2: mx, y2: my }));
            plot.layer('mark').appendChild(s('circle', { class: 'kv-dot fill', style: '--c: var(--kv-' + mc + ')', cx: mx, cy: my, r: 5 }));
            boxes.push({ x0: mx - 6, x1: mx + 6, y0: my - 6, y1: my + 6 });
            put(mx, my, coord(ty, trace), mc, AROUND, true);
          }
          var onMark = marks.some(function (m) { return Math.abs(m.px - plot.X(trace)) < 10 && Math.abs(m.py - plot.Y(ty)) < 10; });
          if (!onMark) put(plot.X(trace), plot.Y(ty), coord(trace, ty), 'focus', [[10, -12, 'start'], [-10, -12, 'end'], [10, 22, 'start'], [-10, 22, 'end']], true);
        }
      }
      read.set(output);
      verdict.textContent = finite(ty) ? 'f(' + U.fmt(trace) + ') = ' + U.fmt(ty) + (inside(trace, ty) ? (has('trace') ? '，拖动琥珀色点试试' : '') : '，超出画面范围') : '当前参数下没有有效函数值';
      formula.textContent = '';
      var lines = curves.filter(function (c) { return c.tex != null; }).map(function (c) { return fillTex(c.tex); });
      formula.style.display = lines.length ? '' : 'none';
      if (lines.length) formula.appendChild(U.tex(lines.length === 1 ? lines[0] : '\\begin{aligned}' + lines.map(function (l) { return l.replace('=', '&='); }).join(' \\\\ ') + '\\end{aligned}', true));
    }
    var reset = h('button', { class: 'kv-btn', text: '重置', onclick: function () { var set = { traceX: originalTrace }; names.forEach(function (k) { set[k] = initial[k]; }); apply(set); } });
    U.layout(stage, { main: [plot.svg, curves.length > 1 ? U.legend(curves.map(function (c) { return { label: c.label, color: '--kv-' + c.color }; })) : null], side: [controls, formula, read.el, verdict, h('div', { class: 'kv-btns' }, [reset])] });
    function apply(set) {
      if (!object(set)) bad('set', '参数对象', set);
      Object.keys(set).forEach(function (k) {
        if (k === 'traceX') validTrace(set[k]);
        else if (names.indexOf(k) < 0) bad('set.' + k, '变量名或 traceX', set[k]);
        else if (!finite(set[k]) || set[k] < vars[k].min || set[k] > vars[k].max) bad('set.' + k, '[' + vars[k].min + ', ' + vars[k].max + '] 内的有限数字', set[k]);
      });
      if (timer) timer.pause();
      var start = Object.create(null), target = Object.create(null), begin = null, oldTrace = trace;
      names.forEach(function (k) { start[k] = values[k]; target[k] = Object.prototype.hasOwnProperty.call(set, k) ? set[k] : values[k]; });
      timer = U.loop(function () {
        var now = performance.now(); if (begin === null) begin = now;
        var t = Math.min(1, (now - begin) / 450), e = U.ease(t);
        names.forEach(function (k) { values[k] = t === 1 ? target[k] : start[k] + (target[k] - start[k]) * e; sliders[k].set(values[k], true); });
        if (Object.prototype.hasOwnProperty.call(set, 'traceX')) { var x = oldTrace + (set.traceX - oldTrace) * e; if (finite(fn(curves[0], values)(x))) trace = x; }
        draw(); return t < 1;
      });
      timer.play();
    }
    draw();
    return { apply: apply };
  };
})();
