(function () {
  'use strict';
  var K = window.KViz, U = K.util, H = U.h, S = U.s, F = U.fmt;
  function number(key, v, lo, hi, integer) {
    if (typeof v !== 'number' || !isFinite(v) || v < lo || v > hi || (integer && v !== Math.round(v)))
      U.fail(key + ' 必须是 ' + F(lo, 6) + ' 到 ' + F(hi, 6) + (integer ? ' 的整数' : ' 的有限数') + '，收到 ' + String(v));
    return v;
  }
  function choice(key, v, list) {
    if (list.indexOf(v) < 0) U.fail(key + ' 只允许 ' + list.join(' / ') + '，收到 ' + String(v));
    return v;
  }
  function range(key, v) {
    if (!Array.isArray(v) || v.length !== 2 || !v.every(function (x) { return typeof x === 'number' && isFinite(x); }) || v[0] >= v[1])
      U.fail(key + ' 必须是递增的两个有限数，收到 ' + JSON.stringify(v));
    return v.slice();
  }
  function def(v, fallback) { return v === undefined ? fallback : v; }
  function attrs(cls, c) { return { class: cls, style: '--c: var(--kv-' + c + ')' }; }
  function latex(v, d) { return F(v, d == null ? 4 : d).replace(/−/g, '-'); }
  // 最多 4 位有效数字
  var SUP = { '-': '⁻', 0: '⁰', 1: '¹', 2: '²', 3: '³', 4: '⁴', 5: '⁵', 6: '⁶', 7: '⁷', 8: '⁸', 9: '⁹' };
  function sci(v) { var e = Math.floor(Math.log(Math.abs(v)) / Math.LN10), m = Number((v / Math.pow(10, e)).toPrecision(3)); return { m: m, e: e }; }
  function sig(v) {
    if (!isFinite(v)) return '无定义';
    if (v !== 0 && Math.abs(v) < 1e-4) { var q = sci(v); return F(q.m, 2) + '×10' + String(q.e).split('').map(function (c) { return SUP[c]; }).join(''); }
    return F(Number(v.toPrecision(4)), 12);
  }
  function tsig(v) {
    if (v !== 0 && isFinite(v) && Math.abs(v) < 1e-4) { var q = sci(v); return F(q.m, 2).replace(/−/g, '-') + '\\times 10^{' + q.e + '}'; }
    return sig(v).replace(/−/g, '-');
  }
  function tneg(v) { var t = tsig(v); return v < 0 ? '(' + t + ')' : t; }
  function eq(v) { return Math.abs(Number(v.toPrecision(4)) - v) < 1e-8 * Math.max(1, Math.abs(v)) ? '=' : '\\approx'; }
  function tangent(f, x) { return (f(x + 1e-5) - f(x - 1e-5)) / 2e-5; }
  function secant(f, x, dx) { return (f(x + dx) - f(x)) / dx; }
  function simpson(f, a, b) {
    var n = 2000, dx = (b - a) / n, sum = f(a) + f(b);
    for (var i = 1; i < n; i++) sum += (i % 2 ? 4 : 2) * f(a + dx * i);
    return sum * dx / 3;
  }
  function riemann(f, a, b, n, method) {
    var dx = (b - a) / n, total = 0;
    for (var i = 0; i < n; i++) {
      var l = a + dx * i, r = a + dx * (i + 1);
      total += (method === 'trap' ? (f(l) + f(r)) / 2 : f(method === 'left' ? l : method === 'right' ? r : (l + r) / 2)) * dx;
    }
    return total;
  }
  function coefficients(fn, a, n) {
    var out = [], fact = 1;
    for (var k = 0; k <= n; k++) {
      if (k) fact *= k;
      var c;
      if (fn === 'sin' || fn === 'cos') {
        c = (fn === 'sin' ? Math.sin(a + k * Math.PI / 2) : Math.cos(a + k * Math.PI / 2)) / fact;
        if (Math.abs(c * fact) < 1e-14) c = 0;
      } else if (fn === 'exp') c = Math.exp(a) / fact;
      else if (fn === 'ln1p') c = k ? (k % 2 ? 1 : -1) / k : 0;
      else if (fn === 'geom') c = 1;
      else c = k % 2 ? (k % 4 === 1 ? 1 : -1) / k : 0;
      out.push(c);
    }
    return out;
  }
  function polynomial(c, a, x) {
    var y = 0;
    for (var i = c.length - 1; i >= 0; i--) y = y * (x - a) + c[i];
    return y;
  }
  function trueFunction(fn, x) {
    if (fn === 'sin') return Math.sin(x);
    if (fn === 'cos') return Math.cos(x);
    if (fn === 'exp') return Math.exp(x);
    if (fn === 'ln1p') return x > -1 ? Math.log(1 + x) : NaN;
    if (fn === 'geom') return x === 1 ? NaN : 1 / (1 - x);
    return Math.atan(x);
  }
  K.components.calculus = function (stage, p) {
    var mode = choice('mode', def(p.mode, 'derivative'), ['derivative', 'integral', 'taylor']);
    var xr = range('x', def(p.x, mode === 'taylor' ? [-7, 7] : [-1, 3]));
    var yr = range('y', def(p.y, mode === 'taylor' ? [-3, 3] : [-1, 6]));
    var plot = U.plot({ w: 560, h: 380, xmin: xr[0], xmax: xr[1], ymin: yr[0], ymax: yr[1], xLabel: 'x', yLabel: 'y' });
    plot.layer('handle').setAttribute('clip-path', plot.layer('mark').getAttribute('clip-path'));
    var controls = H('div', { class: 'kv-block' }, [H('h3', { text: '调参数' })]);
    var verdict = H('p', { class: 'kv-verdict' }), formula = H('div', { class: 'kv-formula' });
    var buttons = H('div', { class: 'kv-btns' });
    var legend, readout, below = [], st, sliders = {}, render, validate, keys, playback, tweenLoop;
    function stop() {
      if (playback) playback.pause();
      if (tweenLoop) tweenLoop.pause();
      if (playButton) { playButton.textContent = playText; playButton.classList.remove('on'); }
    }
    function slider(key, label, min, max, step, color, digits) {
      var item = U.slider({ label: label, min: min, max: max, step: step, value: st[key], color: '--kv-' + color, digits: digits }, function (v) {
        stop(); var next = copy(st); next[key] = Math.round(v / step) * step;
        if (key === 'n') next[key] = Math.min(100, next[key]);
        st = validate(next); render();
      });
      item.el.querySelector('input').step = 'any';
      sliders[key] = item; controls.appendChild(item.el); return item;
    }
    function copy(o) { var r = {}; Object.keys(o).forEach(function (k) { r[k] = o[k]; }); return r; }
    function sync() {
      Object.keys(sliders).forEach(function (k) {
        // Playback reaches 128; keep the thumb and its numeric label honest.
        if (k === 'n') sliders[k].el.querySelector('input').max = st.n > 100 ? 128 : 100;
        sliders[k].set(st[k], true);
      });
    }
    function equations(lines) {
      formula.textContent = ''; lines.forEach(function (line) { formula.appendChild(U.tex(line, true)); });
    }
    function clear() { ['curve', 'area', 'mark', 'label'].forEach(function (l) { plot.clear(l); }); }
    function dot(pl, x, y, c, r) {
      if (!isFinite(y)) return;
      var at = attrs('kv-dot fill', c); at.cx = pl.X(x); at.cy = pl.Y(y); at.r = r || 4;
      pl.layer('mark').appendChild(S('circle', at));
    }
    function line(pl, x1, y1, x2, y2, c) {
      var at = attrs('kv-guide', c); at.x1 = pl.X(x1); at.y1 = pl.Y(y1); at.x2 = pl.X(x2); at.y2 = pl.Y(y2);
      pl.layer('mark').appendChild(S('line', at));
    }
    function label(x, y, text, c, anchor) {
      var at = attrs('kv-label', c), width = text.length * 8;
      anchor = anchor || 'middle';
      at.x = U.clamp(x, 48 + (anchor === 'end' ? width : anchor === 'middle' ? width / 2 : 0), 542 - (anchor === 'start' ? width : anchor === 'middle' ? width / 2 : 0)); at.y = U.clamp(y, 27, 367);
      at['text-anchor'] = anchor; at.text = text; plot.layer('label').appendChild(S('text', at));
    }
    function handle(name, move) {
      var g = S('g', attrs('kv-handle', 'focus'));
      g.setAttribute('aria-label', name);
      g.appendChild(S('circle', { class: 'halo', r: 14 })); g.appendChild(S('circle', { class: 'core', r: 6.5 }));
      plot.layer('handle').appendChild(g);
      U.drag(g, plot.svg, function (px) { stop(); move(U.clamp(plot.invX(px), xr[0], xr[1])); });
      return function (x, y) { g.setAttribute('transform', 'translate(' + plot.X(x) + ',' + plot.Y(y) + ')'); };
    }
    var playButton, playText;
    function player(text, step) {
      playText = text;
      playButton = H('button', { class: 'kv-btn', text: text, onclick: function () {
        if (playback && playback.playing()) return stop();
        stop(); var start = performance.now(); var update = step();
        playButton.textContent = '❚❚ 暂停'; playButton.classList.add('on');
        playback = U.loop(function () {
          var done = update((performance.now() - start) / 1000); render();
          if (done) { stop(); return false; }
        }); playback.play();
      } }); buttons.appendChild(playButton);
    }
    function setReadout(rows) { readout = U.readout(rows); }
    function derivative() {
      keys = ['x0', 'h'];
      if (p.showDerivative !== undefined && typeof p.showDerivative !== 'boolean') U.fail('showDerivative 只允许 true / false，收到 ' + String(p.showDerivative));
      var expr = def(p.expr, 'x^2');
      if (typeof expr !== 'string' || !expr.trim()) U.fail('expr 必须是非空表达式字符串，收到 ' + String(expr));
      var compiled = U.compile(expr, ['x']), f = function (x) { return compiled({ x: x }); }, lastSign = 1;
      validate = function (v) {
        number('x0', v.x0, xr[0], xr[1]); number('h', v.h, -2, 2);
        if (v.h === 0) v.h = lastSign * .001;
        if (!isFinite(f(v.x0)) || !isFinite(f(v.x0 + v.h)) || !isFinite(tangent(f, v.x0)))
          U.fail('expr 在 x0、x0+h 及 x0±0.00001 处必须有有限值，收到 x0=' + F(v.x0, 5) + '，h=' + F(v.h, 5));
        lastSign = v.h < 0 ? -1 : 1; return v;
      };
      st = validate({ x0: def(p.x0, 1), h: def(p.h, 1) });
      slider('x0', '切点 x₀', xr[0], xr[1], .01, 'focus'); slider('h', '间隔 h', -2, 2, .01, 'i', 3);
      // Visible motion uses 0.01 steps; .001 remains representable at the limit.
      sliders.h.el.querySelector('input').step = 'any';
      setReadout([{ key: 'sec', label: '割线斜率', color: '--kv-i' }, { key: 'tan', label: '切线斜率', color: '--kv-eig' }, { key: 'diff', label: '两者之差' }]);
      legend = U.legend([{ label: 'f(x)', color: '--kv-ink' }, { label: '割线', color: '--kv-i' }, { label: '切线', color: '--kv-eig' }]);
      var position = handle('沿曲线拖动切点', function (x) { var next = copy(st); next.x0 = x; st = validate(next); render(); });
      var dp;
      if (def(p.showDerivative, true)) {
        var vals = [];
        for (var j = 0; j <= 200; j++) { var v = tangent(f, xr[0] + (xr[1] - xr[0]) * j / 200); if (isFinite(v)) vals.push(v); }
        var min = vals.length ? Math.min.apply(null, vals) : -1, max = vals.length ? Math.max.apply(null, vals) : 1;
        var pad = Math.max(.1, (max - min) * .12);
        dp = U.plot({ w: 560, h: 190, xmin: xr[0], xmax: xr[1], ymin: min - pad, ymax: max + pad, xLabel: 'x', yLabel: 'f′' });
        dp.curve(function (x) { return tangent(f, x); }, attrs('kv-curve', 'eig'));
        below.push(H('div', { class: 'kv-plot' }, [H('h4', { text: '导函数 f′(x)：每一点切线的斜率' }), dp.svg]));
      }
      render = function () {
        clear(); sync();
        var x = st.x0, dx = st.h, y = f(x), qy = f(x + dx), m = secant(f, x, dx), t = tangent(f, x);
        plot.curve(f, attrs('kv-curve', 'ink'));
        plot.curve(function (u) { return y + m * (u - x); }, attrs('kv-curve thin', 'i'));
        plot.curve(function (u) { return y + t * (u - x); }, attrs('kv-curve thin', 'eig'));
        line(plot, x, y, x + dx, y, 'i'); line(plot, x + dx, y, x + dx, qy, 'i');
        dot(plot, x + dx, qy, 'i'); position(x, y);
        if (Math.abs(dx) >= .08) {
          if (Math.abs(plot.X(x + dx) - plot.X(x)) >= 56) label(plot.X(x + dx / 2), plot.Y(y) + (qy >= y ? 20 : -10), 'Δx = ' + sig(dx), 'i');
          var right = plot.X(x + dx) < 395;
          label(plot.X(x + dx) + (right ? 12 : -12), plot.Y((y + qy) / 2) - 8, 'Δy = ' + sig(qy - y), 'i', right ? 'start' : 'end');
        }
        readout.set({ sec: sig(m), tan: sig(t), diff: sig(m - t) });
        verdict.textContent = Math.abs(dx) <= .01 ? 'h 很小了：割线几乎贴住切线，斜率趋近 ' + sig(t) : '把 h 缩小，橙色割线会转向绿色切线';
        equations(['\\begin{aligned}\\frac{f(x_0+h)-f(x_0)}{h} &= \\frac{f(' + tsig(x + dx) + ') - f(' + tsig(x) + ')}{' + tsig(dx) + '} \\\\ &= \\frac{' + tsig(qy) + ' - ' + tneg(y) + '}{' + tsig(dx) + '} ' + eq(m) + ' ' + tsig(m) + '\\end{aligned}',
          "f'(" + tsig(x) + ') ' + eq(t) + ' ' + tsig(t)]);
        if (dp) {
          dp.clear('mark'); dp.clear('label'); dot(dp, x, t, 'eig'); line(dp, x, 0, x, t, 'focus');
          var lr = dp.X(x) < 420, la = attrs('kv-label', 'eig');
          la.x = dp.X(x) + (lr ? 10 : -10); la.y = dp.Y(t) + (t >= 0 ? -8 : 16); la['text-anchor'] = lr ? 'start' : 'end'; la.text = "f′(" + sig(x) + ') = ' + sig(t);
          dp.layer('label').appendChild(S('text', la));
        }
      };
      player('▶ 让 h → 0', function () {
        var initial = st.h, sign = initial < 0 ? -1 : 1;
        return function (elapsed) { var q = Math.min(1, elapsed / 2.5); st.h = q === 1 ? sign * .001 : initial * Math.pow(.001 / Math.abs(initial), q); return q === 1; };
      });
    }
    function integral() {
      keys = ['n', 'a', 'b', 'method'];
      var expr = def(p.expr, 'x^2');
      if (typeof expr !== 'string' || !expr.trim()) U.fail('expr 必须是非空表达式字符串，收到 ' + String(expr));
      var compiled = U.compile(expr, ['x']), f = function (x) { return compiled({ x: x }); };
      var methods = ['left', 'right', 'mid', 'trap'], names = ['左端点', '右端点', '中点', '梯形'];
      validate = function (v) {
        number('n', v.n, 1, 128, true); number('a', v.a, xr[0], xr[1]); number('b', v.b, xr[0], xr[1]); choice('method', v.method, methods);
        if (!isFinite(simpson(f, v.a, v.b)) || !isFinite(riemann(f, v.a, v.b, v.n, v.method)))
          U.fail('expr 在积分区间采样处必须有有限值，收到区间 [' + F(v.a, 4) + ', ' + F(v.b, 4) + ']');
        return v;
      };
      st = validate({ n: def(p.n, 4), a: def(p.a, 0), b: def(p.b, 2), method: def(p.method, 'left') });
      slider('n', '分段数 n', 1, 100, 1, 'i'); slider('a', '起点 a', xr[0], xr[1], .05, 'focus'); slider('b', '终点 b', xr[0], xr[1], .05, 'focus');
      var methodButtons = methods.map(function (method, i) {
        return H('button', { class: 'kv-btn', text: names[i], onclick: function () { stop(); st = validate({ n: st.n, a: st.a, b: st.b, method: method }); render(); } });
      }); controls.appendChild(H('div', { class: 'kv-btns' }, methodButtons));
      setReadout([{ key: 'dx', label: 'Δx' }, { key: 'sum', label: '近似值 Σ', color: '--kv-i' }, { key: 'exact', label: '精确值', color: '--kv-eig' }, { key: 'error', label: '误差' }]);
      legend = U.legend([{ label: 'f(x)', color: '--kv-ink' }, { label: '正面积', color: '--kv-i' }, { label: '负面积', color: '--kv-j' }]);
      var pa = handle('拖动积分起点 a', function (x) { var next = copy(st); next.a = U.clamp(Math.round(x / .05) * .05, xr[0], xr[1]); st = validate(next); render(); });
      var pb = handle('拖动积分终点 b', function (x) { var next = copy(st); next.b = U.clamp(Math.round(x / .05) * .05, xr[0], xr[1]); st = validate(next); render(); });
      function area(l, r, yl, yr) {
        // Split trapezoids at their zero crossing so signed areas keep their colours.
        if (yl * yr < 0) { var z = l + (r - l) * (-yl) / (yr - yl); area(l, z, yl, 0); area(z, r, 0, yr); return; }
        var at = { class: 'kv-area' + (yl + yr < 0 ? ' neg' : ''), d: 'M' + plot.X(l) + ',' + plot.Y(0) + ' L' + plot.X(l) + ',' + plot.Y(yl) + ' L' + plot.X(r) + ',' + plot.Y(yr) + ' L' + plot.X(r) + ',' + plot.Y(0) + ' Z' };
        plot.layer('area').appendChild(S('path', at));
      }
      var cachedA, cachedB, exact, direction;
      render = function () {
        clear(); sync();
        var a = st.a, b = st.b, n = st.n, dx = (b - a) / n;
        if (a !== cachedA || b !== cachedB) {
          exact = simpson(f, a, b); cachedA = a; cachedB = b;
          var lo = Math.min(a, b), hi = Math.max(a, b), inc = true, dec = true, prev = f(lo);
          for (var j = 1; j <= 200; j++) { var cur = f(lo + (hi - lo) * j / 200); if (cur < prev - 1e-10) inc = false; if (cur > prev + 1e-10) dec = false; prev = cur; }
          direction = inc && !dec ? '增' : dec && !inc ? '减' : '';
        }
        for (var i = 0; i < n; i++) {
          var l = a + dx * i, r = a + dx * (i + 1), x = st.method === 'left' ? l : st.method === 'right' ? r : (l + r) / 2;
          if (st.method === 'trap') { area(l, r, f(l), f(r)); dot(plot, l, f(l), 'i', 3); if (i === n - 1) dot(plot, r, f(r), 'i', 3); }
          else { var y = f(x); area(l, r, y, y); dot(plot, x, y, 'i', 3); }
        }
        plot.curve(f, attrs('kv-curve', 'ink')); pa(a, 0); pb(b, 0);
        var together = Math.abs(plot.X(a) - plot.X(b)) < 100;
        label(plot.X(a), plot.Y(0) + 36, 'a = ' + F(a), 'focus'); label(plot.X(b), plot.Y(0) + (together ? 56 : 36), 'b = ' + F(b), 'focus');
        var sum = riemann(f, a, b, n, st.method), error = sum - exact;
        readout.set({ dx: sig(dx), sum: sig(sum), exact: sig(exact), error: sig(error) });
        methodButtons.forEach(function (btn, j) { btn.classList.toggle('on', st.method === methods[j]); });
        var reason = direction && (st.method === 'left' || st.method === 'right') && a !== b && Math.abs(error) > 1e-10 ? '（' + names[methods.indexOf(st.method)] + (error < 0 ? '偏小' : '偏大') + '，因为 f 在这段递' + direction + '）' : '';
        verdict.textContent = (a > b ? 'a > b，积分取负号。' : '') + 'n 越大误差越小：现在误差 ' + sig(error) + reason;
        var sumFormula = st.method === 'trap' ? '\\sum_{i=1}^{' + latex(n, 0) + '}\\frac{f(x_{i-1})+f(x_i)}{2}\\Delta x' : '\\sum_{i=1}^{' + latex(n, 0) + '}f(\\xi_i)\\,\\Delta x';
        equations(['\\begin{aligned}' + sumFormula + ' &' + eq(sum) + ' ' + tsig(sum) + ' \\\\ \\int_{' + tsig(a) + '}^{' + tsig(b) + '}f(x)\\,dx &' + eq(exact) + ' ' + tsig(exact) + '\\end{aligned}']);
      };
      player('▶ n 翻倍', function () {
        st.n = 1; render();
        return function (elapsed) { var step = Math.min(7, Math.floor(elapsed / .7)); st.n = Math.pow(2, step); return step === 7; };
      });
    }
    function taylor() {
      keys = ['order', 'center', 'probe'];
      var fn = choice('fn', def(p.fn, 'sin'), ['sin', 'cos', 'exp', 'ln1p', 'geom', 'atan']);
      var movable = ['sin', 'cos', 'exp'].indexOf(fn) >= 0;
      validate = function (v) {
        number('order', v.order, 0, 20, true); number('center', v.center, -6, 6); number('probe', v.probe, xr[0], xr[1]);
        if (!movable && v.center !== 0) U.fail('fn=' + fn + ' 时 center 只允许 0，收到 ' + F(v.center, 6));
        return v;
      };
      st = validate({ order: def(p.order, 3), center: def(p.center, 0), probe: def(p.probe, 2) });
      slider('order', '阶数 n', 0, 20, 1, 'i'); if (movable) slider('center', '展开中心 a', -6, 6, .1, 'focus');
      slider('probe', '观察位置 x', xr[0], xr[1], .01, 'focus');
      setReadout([{ key: 'f', label: 'f(x)', color: '--kv-ink' }, { key: 'pn', label: 'Pₙ(x)', color: '--kv-i' }, { key: 'error', label: '误差' }]);
      legend = U.legend([{ label: '真实函数', color: '--kv-ink' }, { label: '本阶多项式', color: '--kv-i' }, { label: '上一阶（虚线）', color: '--kv-ink' }]);
      var position = handle('拖动观察位置', function (x) { st.probe = x; render(); });
      function expansion(c) {
        var terms = [], a = st.center, n = st.order;
        for (var k = 0; k < c.length; k++) {
          if (!c[k]) continue;
          if (terms.length === 6) { terms.push('+\\cdots'); break; }
          var abs = Math.abs(c[k]), term, power = k === 1 ? 'x' : 'x^{' + latex(k, 0) + '}';
          if (!k) term = a === 0 ? latex(abs) : latex(Number(abs.toPrecision(3)), 12);
          else if (a === 0 && ['sin', 'cos', 'exp'].indexOf(fn) >= 0) term = k === 1 ? 'x' : '\\frac{' + power + '}{' + latex(k, 0) + '!}';
          else if (a === 0 && (fn === 'ln1p' || fn === 'atan')) term = k === 1 ? 'x' : '\\frac{' + power + '}{' + latex(k, 0) + '}';
          else if (fn === 'geom') term = power;
          else {
            var sig = abs === 0 ? 0 : Math.max(0, 2 - Math.floor(Math.log(abs) / Math.LN10));
            term = latex(abs, Math.min(20, sig)) + '(x' + (a < 0 ? '+' : '-') + latex(Math.abs(a)) + ')' + (k === 1 ? '' : '^{' + latex(k, 0) + '}');
          }
          terms.push((c[k] < 0 ? '-' : terms.length ? '+' : '') + term);
        }
        if (terms.length <= 3) return 'P_{' + latex(n, 0) + '}(x)=' + (terms.join('') || '0');
        var rows = [];
        for (var q = 0; q < terms.length; q += 3) rows.push((q ? '&{}' : '&= ') + terms.slice(q, q + 3).join(''));
        return '\\begin{aligned}P_{' + latex(n, 0) + '}(x) ' + rows.join(' \\\\ ') + '\\end{aligned}';
      }
      render = function () {
        clear(); sync();
        var n = st.order, a = st.center, x = st.probe, c = coefficients(fn, a, n), prev = coefficients(fn, a, Math.max(0, n - 1));
        if (!movable) {
          var l = Math.max(xr[0], -1), r = Math.min(xr[1], 1);
          if (r > l) { var at = attrs('kv-area', 'eig'); at.d = 'M' + plot.X(l) + ',' + plot.Y(yr[0]) + ' L' + plot.X(l) + ',' + plot.Y(yr[1]) + ' L' + plot.X(r) + ',' + plot.Y(yr[1]) + ' L' + plot.X(r) + ',' + plot.Y(yr[0]) + ' Z'; plot.layer('area').appendChild(S('path', at)); }
          label(295, 30, '收敛范围 |x| < ' + F(1, 0), 'eig');
        }
        var f = function (u) { return trueFunction(fn, u); };
        if (fn === 'geom') { if (xr[0] < 1) plot.curve(f, attrs('kv-curve', 'ink'), xr[0], Math.min(xr[1], 1 - 1e-6)); if (xr[1] > 1) plot.curve(f, attrs('kv-curve', 'ink'), Math.max(xr[0], 1 + 1e-6), xr[1]); }
        else plot.curve(f, attrs('kv-curve', 'ink'));
        if (n > 0) plot.curve(function (u) { return polynomial(prev, a, u); }, attrs('kv-ghost', 'ink'));
        plot.curve(function (u) { return polynomial(c, a, u); }, attrs('kv-curve', 'i'));
        var fy = f(x), py = polynomial(c, a, x), error = Math.abs(fy - py);
        line(plot, x, yr[0], x, yr[1], 'focus'); position(x, 0); dot(plot, x, fy, 'ink'); dot(plot, x, py, 'i'); dot(plot, a, 0, 'focus', 3);
        label(plot.X(a), plot.Y(0) + 39, 'a = ' + F(a, 3), 'focus');
        // 误差标在竖线旁、两个点之间
        if (isFinite(error)) {
          var ya = U.clamp(plot.Y(fy), 20, 360), yb = U.clamp(plot.Y(py), 20, 360), mid = (ya + yb) / 2, left = plot.X(x) > 420;
          if (Math.abs(ya - yb) < 22) mid = Math.min(ya, yb) - 14;
          label(plot.X(x) + (left ? -10 : 10), mid + 4, '误差 ' + sig(error), 'i', left ? 'end' : 'start');
        }
        readout.set({ f: sig(fy), pn: sig(py), error: sig(error) });
        verdict.textContent = !isFinite(fy) ? '这里函数没有定义，拖回定义域' : !movable && Math.abs(x) >= 1 ? '在绿色带外：加再多阶也逼近不了' : F(n, 0) + ' 阶时，x = ' + sig(x) + ' 处误差 ' + sig(error);
        equations([expansion(c), 'P_{' + latex(n, 0) + '}(' + tsig(x) + ') ' + eq(py) + ' ' + tsig(py)]);
      };
      player('▶ 一阶一阶加', function () {
        st.order = 0; render();
        return function (elapsed) { st.order = Math.min(15, Math.floor(elapsed / .8)); return st.order === 15; };
      });
    }
    if (mode === 'derivative') derivative(); else if (mode === 'integral') integral(); else taylor();
    var transport = H('div', { class: 'kv-transport' }, [playButton, legend]);
    U.layout(stage, { main: H('div', { class: 'kv-stack' }, [plot.svg, transport].concat(below)), side: [controls, formula, readout.el, verdict] });
    render();
    return { apply: function (set) {
      if (!set || typeof set !== 'object' || Array.isArray(set)) U.fail('set 必须是参数对象，收到 ' + String(set));
      var target = copy(st);
      Object.keys(set).forEach(function (key) { if (keys.indexOf(key) < 0) U.fail(mode + ' 的 set 只允许 ' + keys.join('、') + '，收到 ' + key); target[key] = set[key]; });
      target = validate(target); stop(); var from = copy(st), started = performance.now();
      tweenLoop = U.loop(function () {
        var t = Math.min(1, (performance.now() - started) / 450), q = U.ease(t);
        keys.forEach(function (key) {
          if (typeof target[key] !== 'number') st[key] = target[key];
          else { var v = from[key] + (target[key] - from[key]) * q; st[key] = key === 'n' || key === 'order' ? Math.round(v) : v; }
        });
        if (mode === 'derivative' && Math.abs(st.h) < .001) st.h = (target.h < 0 ? -1 : 1) * .001;
        if (t === 1) st = copy(target);
        render(); return t < 1;
      }); tweenLoop.play();
    } };
  };
})();
