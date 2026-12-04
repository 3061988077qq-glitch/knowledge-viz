/* kviz v0.2 — 知识可视化零件库
 * 页面只需要一个 <script type="application/json" id="kviz-config"> 配置块，
 * 这里的代码读配置、搭页面外壳、调用对应组件。所有数值都是实时计算的。 */
(function () {
  'use strict';
  var K = window.KViz = { version: '0.2.0', components: {} };
  var SVGNS = 'http://www.w3.org/2000/svg';

  // ---------- 小工具 ----------
  function h(tag, attrs, kids) {
    var e = document.createElement(tag);
    for (var k in (attrs || {})) {
      if (k === 'text') e.textContent = attrs[k];
      else if (k === 'html') e.innerHTML = attrs[k];
      else if (k.slice(0, 2) === 'on') e.addEventListener(k.slice(2), attrs[k]);
      else e.setAttribute(k, attrs[k]);
    }
    (kids || []).forEach(function (c) { if (c != null) e.appendChild(typeof c === 'string' ? document.createTextNode(c) : c); });
    return e;
  }
  function s(tag, attrs) {
    var e = document.createElementNS(SVGNS, tag);
    for (var k in (attrs || {})) { if (k === 'text') e.textContent = attrs[k]; else e.setAttribute(k, attrs[k]); }
    return e;
  }
  function fmt(x, d) {
    if (d == null) d = 2;
    var p = Math.pow(10, d), r = Math.round(x * p) / p;
    if (Object.is(r, -0)) r = 0;
    return String(r).replace('-', '−');
  }
  function paren(x, d) { var t = fmt(x, d); return x < 0 ? '(' + t + ')' : t; }
  function withUnit(text, unit) { return unit ? text + (/^[°%′]$/.test(unit) ? '' : ' ') + unit : text; }
  function clamp(x, a, b) { return Math.max(a, Math.min(b, x)); }
  function ease(t) { return t < .5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2; }
  function fail(msg) { throw new Error(msg); }
  K.util = { h: h, s: s, fmt: fmt, withUnit: withUnit, paren: paren, clamp: clamp, ease: ease, fail: fail };

  function showError(root, msg) {
    root.appendChild(h('div', { class: 'kv-error', text: '⚠ 可视化出错了（给做这页的 AI 看）：\n' + msg }));
  }

  // ---------- 页面外壳 ----------
  function boot() {
    var root = document.getElementById('kviz-root');
    if (!root) { root = h('main', { id: 'kviz-root' }); document.body.appendChild(root); }
    var embedded = false;
    try { embedded = window.self !== window.top; } catch (e) { embedded = true; }
    if (embedded) document.documentElement.classList.add('kv-embedded');

    var cfgEl = document.getElementById('kviz-config'), cfg;
    if (!cfgEl) return showError(root, '找不到 id="kviz-config" 的配置块。');
    try { cfg = JSON.parse(cfgEl.textContent); }
    catch (e) { return showError(root, '配置块不是合法的 JSON：' + e.message + '\n常见原因：多了结尾逗号、用了中文引号、注释。'); }

    if (cfg.title) document.title = cfg.title;
    root.appendChild(h('header', { class: 'kv-head' }, [
      h('h1', { text: cfg.title || '未命名知识点' }),
      cfg.intuition ? h('p', { class: 'kv-intuition' }, [K.util.rich(cfg.intuition)]) : null
    ]));

    var stage = h('section', { class: 'kv-stage' });
    root.appendChild(stage);
    var comp = K.components[cfg.component];
    if (!comp) return showError(root, '没有叫 "' + cfg.component + '" 的组件。可用组件：' + Object.keys(K.components).join('、'));
    var api;
    try { api = comp(stage, cfg.params || {}) || {}; }
    catch (e) { return showError(root, '组件 ' + cfg.component + ' 的参数有问题：' + e.message); }

    if (cfg.tryThis && cfg.tryThis.length) {
      var say = h('p', { class: 'kv-say' });
      var btns = cfg.tryThis.map(function (t) {
        return h('button', {
          class: 'kv-btn', text: t.label, onclick: function () {
            try { if (t.set && api.apply) api.apply(t.set); } catch (e) { showError(root, '「试试看」里的 set 有问题：' + e.message); }
            say.textContent = '';
            say.appendChild(K.util.rich(t.say || ''));
            say.classList.toggle('show', !!t.say);
          }
        });
      });
      root.appendChild(h('section', { class: 'kv-section' }, [h('h3', { text: '试试看' }), h('div', { class: 'kv-try' }, btns), say]));
    }
    if (cfg.points && cfg.points.length) {
      root.appendChild(h('section', { class: 'kv-section' }, [
        h('h3', { text: '要点' }),
        h('ul', { class: 'kv-points' }, cfg.points.map(function (p) { return h('li', {}, [K.util.rich(p)]); }))
      ]));
    }
    root.appendChild(h('footer', { class: 'kv-foot', text: 'kviz ' + K.version + ' · ' + cfg.component }));
  }
  window.addEventListener('error', function (ev) {
    var root = document.getElementById('kviz-root') || document.body;
    showError(root, String(ev.message));
  });
  K.start = boot;


  // ---------- Shared utilities (CSS owns presentation) ----------
  var U = K.util, plotId = 0;
  U.tex = function (latex, display) {
    var el = h('span', { class: 'kv-tex' + (display ? ' kv-tex-block' : '') });
    try { window.temml.render(latex, el, { displayMode: !!display, throwOnError: true }); }
    catch (err) {
      el.className = 'kv-tex kv-tex-err';
      el.textContent = latex;
      el.title = err.message;
    }
    return el;
  };
  U.rich = function (str) {
    str = String(str);
    var out = document.createDocumentFragment(), text = '', math = '', inside = false;
    for (var i = 0; i < str.length; i++) {
      var ch = str.charAt(i);
      if (ch === '\\' && str.charAt(i + 1) === '$') {
        if (inside) math += '$'; else text += '$';
        i++;
      } else if (ch === '$') {
        if (inside) { out.appendChild(U.tex(math)); math = ''; }
        else { if (text) out.appendChild(document.createTextNode(text)); text = ''; }
        inside = !inside;
      } else if (inside) math += ch;
      else text += ch;
    }
    if (inside) text += '$' + math;
    if (text) out.appendChild(document.createTextNode(text));
    return out;
  };
  U.compile = function (expr, allowedVars) {
    allowedVars = allowedVars || [];
    var parsed;
    try {
      var parser = new window.exprEval.Parser({ operators: { assignment: false, fndef: false, array: false }, allowMemberAccess: false });
      parser.unaryOps.ln = parser.unaryOps.log = Math.log;
      parser.unaryOps.lg = parser.unaryOps.log10 = function (x) { return Math.log(x) / Math.LN10; };
      parser.consts.pi = Math.PI; parser.consts.e = Math.E;
      parsed = parser.parse(expr);
      var unknown = parsed.variables().filter(function (v) { return allowedVars.indexOf(v) === -1; });
      if (unknown.length) throw new Error('未知变量：' + unknown.join(', '));
    } catch (err) {
      U.fail('表达式 "' + expr + '" 有问题：' + err.message + '；可以用的变量：' + allowedVars.join(', '));
    }
    return function (scope) {
      // Only declared numeric variables enter the evaluator; functions stay library-owned.
      var values = Object.create(null);
      allowedVars.forEach(function (key) { values[key] = scope && typeof scope[key] === 'number' ? scope[key] : NaN; });
      try { var value = parsed.evaluate(values); return typeof value === 'number' && isFinite(value) ? value : NaN; }
      catch (err) { return NaN; }
    };
  };
  U.nice = function (span, targetCount) {
    var raw = Math.abs(span) / (targetCount > 0 ? targetCount : 5);
    if (!isFinite(raw) || raw <= 0) return 1;
    var power = Math.pow(10, Math.floor(Math.log(raw) / Math.LN10)), unit = raw / power;
    return (unit <= 1 ? 1 : unit <= 2 ? 2 : unit <= 5 ? 5 : 10) * power;
  };
  U.plot = function (opts) {
    opts = opts || {};
    var w = opts.w == null ? 560 : opts.w, ht = opts.h == null ? 360 : opts.h;
    var p = opts.pad || {}, pad = { l: p.l == null ? 44 : p.l, r: p.r == null ? 14 : p.r,
      t: p.t == null ? 12 : p.t, b: p.b == null ? 30 : p.b };
    var dw = w - pad.l - pad.r, dh = ht - pad.t - pad.b;
    var range = { xmin: opts.xmin, xmax: opts.xmax, ymin: opts.ymin, ymax: opts.ymax };
    var svg = s('svg', { viewBox: '0 0 ' + w + ' ' + ht, class: 'kv-plotsvg', width: '100%', preserveAspectRatio: 'xMidYMid meet' });
    var id = 'kv-plot-clip-' + (++plotId), defs = s('defs', { class: 'kv-plot-defs' });
    var clip = s('clipPath', { id: id, class: 'kv-plot-clip' });
    clip.appendChild(s('rect', { class: 'kv-plot-cliprect', x: pad.l, y: pad.t, width: dw, height: dh }));
    defs.appendChild(clip); svg.appendChild(defs);
    var layers = {};
    ['grid', 'area', 'curve', 'mark', 'label', 'handle'].forEach(function (name) {
      var attrs = { class: 'kv-l-' + name };
      if (['area', 'curve', 'mark'].indexOf(name) !== -1) attrs['clip-path'] = 'url(#' + id + ')';
      layers[name] = s('g', attrs); svg.appendChild(layers[name]);
    });
    function X(x) { return pad.l + (x - range.xmin) / (range.xmax - range.xmin) * dw; }
    function Y(y) { return pad.t + (range.ymax - y) / (range.ymax - range.ymin) * dh; }
    function invX(px) { return range.xmin + (px - pad.l) / dw * (range.xmax - range.xmin); }
    function invY(py) { return range.ymax - (py - pad.t) / dh * (range.ymax - range.ymin); }
    function clear(name) { var el = layers[name]; while (el.firstChild) el.removeChild(el.firstChild); return el; }
    function tickText(v, step, pi) {
      if (pi) {
        var n = Math.round(v / (Math.PI / 2)), abs = Math.abs(n);
        if (!n) return '0';
        return (n < 0 ? '−' : '') + (abs % 2 ? (abs === 1 ? '' : abs) + 'π/2' : (abs === 2 ? '' : abs / 2) + 'π');
      }
      return fmt(v, Math.max(0, Math.min(14, -Math.floor(Math.log(step) / Math.LN10) + 1)));
    }
    function ticks(min, max, step, fn) {
      if (!(step > 0) || !isFinite(step)) U.fail('刻度间隔必须是有限正数');
      var first = Math.ceil(min / step - 1e-10), last = Math.floor(max / step + 1e-10);
      if (last - first > 10000) U.fail('刻度过密，请增大间隔');
      for (var n = first; n <= last; n++) fn(n * step);
    }
    function line(x1, y1, x2, y2, cls) {
      layers.grid.appendChild(s('line', { class: cls, x1: x1, y1: y1, x2: x2, y2: y2 }));
    }
    function redraw() {
      var r = range;
      if (!(dw > 0 && dh > 0 && isFinite(r.xmin) && isFinite(r.xmax) && isFinite(r.ymin) && isFinite(r.ymax) && r.xmax > r.xmin && r.ymax > r.ymin)) U.fail('绘图范围必须有限，且最大值大于最小值');
      if (opts.equal) {
        var xs = (r.xmax - r.xmin) / dw, ys = (r.ymax - r.ymin) / dh, mid;
        if (xs > ys) { mid = (r.ymin + r.ymax) / 2; r.ymin = mid - xs * dh / 2; r.ymax = mid + xs * dh / 2; }
        else { mid = (r.xmin + r.xmax) / 2; r.xmin = mid - ys * dw / 2; r.xmax = mid + ys * dw / 2; }
      }
      clear('grid');
      var ax = r.ymin <= 0 && r.ymax >= 0 ? Y(0) : pad.t + dh;
      var ay = r.xmin <= 0 && r.xmax >= 0 ? X(0) : pad.l;
      var xp = opts.xTicks === 'pi', xs = xp ? Math.PI / 2 : typeof opts.xTicks === 'number' ? opts.xTicks : U.nice(r.xmax - r.xmin, dw / 70);
      var ys = typeof opts.yTicks === 'number' ? opts.yTicks : U.nice(r.ymax - r.ymin, dh / 50);
      ticks(r.xmin, r.xmax, xs, function (v) {
        if (opts.grid !== false) line(X(v), pad.t, X(v), pad.t + dh, 'kv-gridline');
        if (Math.abs(v) < xs * 1e-9 && ay !== pad.l && ax !== pad.t + dh) return; // 原点只标一个 0（在 y 轴那边）
        layers.grid.appendChild(s('text', { class: 'kv-tick', x: X(v), y: ax + 20, 'text-anchor': 'middle', text: tickText(v, xs, xp) }));
      });
      ticks(r.ymin, r.ymax, ys, function (v) {
        if (opts.grid !== false) line(pad.l, Y(v), pad.l + dw, Y(v), 'kv-gridline');
        layers.grid.appendChild(s('text', { class: 'kv-tick', x: ay - 8, y: Y(v) + 4, 'text-anchor': 'end', text: tickText(v, ys, false) }));
      });
      line(pad.l, ax, pad.l + dw, ax, 'kv-axis'); line(ay, pad.t, ay, pad.t + dh, 'kv-axis');
      if (opts.xLabel) layers.grid.appendChild(s('text', { class: 'kv-axlabel', x: pad.l + dw, y: ax - 8, 'text-anchor': 'end', text: opts.xLabel }));
      if (opts.yLabel) layers.grid.appendChild(s('text', { class: 'kv-axlabel', x: ay + 8, y: pad.t + 12, text: opts.yLabel }));
    }
    function curve(fn, attrs, x0, x1) {
      var lo = x0 == null ? range.xmin : x0, hi = x1 == null ? range.xmax : x1;
      var count = Math.max(1, Math.ceil(Math.abs(X(hi) - X(lo)) / 2)), d = [], prev, active = false;
      for (var i = 0; i <= count; i++) {
        var x = lo + (hi - lo) * i / count, y = fn(x);
        if (typeof y !== 'number' || !isFinite(y)) { active = false; continue; }
        var jump = active && Math.abs(y - prev) > 2 * (range.ymax - range.ymin);
        d.push((active && !jump ? 'L' : 'M') + X(x) + ',' + Y(y));
        active = true; prev = y;
      }
      var path = s('path', { class: 'kv-curve', d: d.join(' ') });
      for (var key in (attrs || {})) path.setAttribute(key, attrs[key]);
      layers.curve.appendChild(path); return path;
    }
    redraw();
    return { svg: svg, X: X, Y: Y, invX: invX, invY: invY, layer: function (name) { return layers[name]; }, clear: clear, curve: curve,
      setRange: function (r) { ['xmin', 'xmax', 'ymin', 'ymax'].forEach(function (key) { if (r[key] != null) range[key] = r[key]; }); redraw(); } };
  };
  function colorAttrs(cls, color) {
    var attrs = { class: cls };
    if (color) attrs.style = '--c: var(' + color + ')';
    return attrs;
  }
  U.arrow = function (parent, x1, y1, x2, y2, cls, colorVar) {
    var g = s('g', colorAttrs('kv-vec' + (cls ? ' ' + cls : ''), colorVar)); parent.appendChild(g);
    var dx = x2 - x1, dy = y2 - y1, len = Math.sqrt(dx * dx + dy * dy);
    if (len < 2) return g;
    var ux = dx / len, uy = dy / len, bx = x2 - 11 * ux, by = y2 - 11 * uy;
    g.appendChild(s('line', { class: 'kv-vec-shaft', x1: x1, y1: y1, x2: bx, y2: by }));
    g.appendChild(s('path', { class: 'kv-vec-head', d: 'M' + x2 + ',' + y2 + ' L' + (bx - 5 * uy) + ',' + (by + 5 * ux) + ' L' + (bx + 5 * uy) + ',' + (by - 5 * ux) + ' Z' }));
    return g;
  };
  U.slider = function (o, onInput) {
    var val = h('b', { class: 'kv-num' }), label = h('span', { class: 'kv-slider-label' }, [o.tex != null ? U.tex(o.tex) : String(o.label || '')]);
    var input = h('input', { type: 'range', min: o.min, max: o.max, step: o.step, value: o.value, 'aria-label': o.label || o.tex || '' });
    var el = h('div', colorAttrs('kv-slider', o.color), [h('div', { class: 'kv-slider-head' }, [label, val]), input]);
    var step = String(o.step), parts = step.toLowerCase().split('e');
    var digits = o.digits == null ? Math.max(0, (parts[0].split('.')[1] || '').length - Number(parts[1] || 0)) : o.digits;
    function update(silent) { var v = +input.value; val.textContent = o.format ? o.format(v) : withUnit(fmt(v, digits), o.unit); if (!silent && onInput) onInput(v); }
    input.addEventListener('input', function () { update(false); }); update(true);
    return { el: el, get: function () { return +input.value; }, set: function (v, silent) { input.value = v; update(silent); } };
  };
  U.readout = function (rows) {
    var el = h('dl', { class: 'kv-readout' }), cells = Object.create(null);
    rows.forEach(function (row) {
      var dd = h('dd', { class: 'kv-num' }); cells[row.key] = { el: dd, unit: row.unit };
      el.appendChild(h('div', colorAttrs('kv-ro', row.color), [h('dt', {}, [row.tex != null ? U.tex(row.tex) : String(row.label || '')]), dd]));
    });
    return { el: el, set: function (values) {
      Object.keys(values).forEach(function (key) {
        var cell = cells[key], v = values[key]; if (!cell) return;
        cell.el.textContent = typeof v === 'number' ? withUnit(fmt(v, 2), cell.unit) : String(v);
      });
    } };
  };
  U.drag = function (target, svg, onMove, onEnd) {
    var pointer = null;
    if (!document.getElementById('kv-drag-style')) {
      document.head.appendChild(h('style', { id: 'kv-drag-style', text: '.kv-drag-target { touch-action: none; }' }));
    }
    target.classList.add('kv-drag-target');
    function point(ev) { var p = svg.createSVGPoint(); p.x = ev.clientX; p.y = ev.clientY; return p.matrixTransform(svg.getScreenCTM().inverse()); }
    function move(ev) { var p = point(ev); onMove(p.x, p.y, ev); }
    target.addEventListener('pointerdown', function (ev) {
      if (pointer !== null || ev.button !== 0) return;
      pointer = ev.pointerId; target.setPointerCapture(pointer); svg.classList.add('kv-dragging'); ev.preventDefault(); move(ev);
    });
    target.addEventListener('pointermove', function (ev) { if (ev.pointerId === pointer) move(ev); });
    function end(ev) {
      if (ev.pointerId !== pointer) return;
      var id = pointer; pointer = null; svg.classList.remove('kv-dragging');
      if (target.hasPointerCapture(id)) target.releasePointerCapture(id);
      if (onEnd) { var p = point(ev); onEnd(p.x, p.y, ev); }
    }
    target.addEventListener('pointerup', end); target.addEventListener('pointercancel', end); target.addEventListener('lostpointercapture', end);
  };
  U.loop = function (onFrame) {
    var active = false, frame = null, last = null;
    function pause() { active = false; if (frame !== null) cancelAnimationFrame(frame); frame = null; last = null; }
    function tick(now) {
      if (!active) return;
      frame = null; var dt = last === null ? 0 : Math.min(0.05, Math.max(0, (now - last) / 1000)); last = now;
      if (onFrame(dt) === false) pause();
      if (active && frame === null) frame = requestAnimationFrame(tick);
    }
    function play() { if (!active) { active = true; last = null; frame = requestAnimationFrame(tick); } }
    return { play: play, pause: pause, toggle: function () { if (active) pause(); else play(); }, playing: function () { return active; } };
  };
  U.toggle = function (label, checked, onChange) {
    var input = h('input', { type: 'checkbox' }); input.checked = !!checked;
    input.addEventListener('change', function () { if (onChange) onChange(input.checked); });
    return { el: h('label', { class: 'kv-toggle' }, [input, String(label)]), get: function () { return input.checked; }, set: function (v) { input.checked = !!v; } };
  };
  U.legend = function (items) {
    return h('div', { class: 'kv-legend' }, items.map(function (item) { return h('span', colorAttrs('kv-key', item.color), [h('i'), String(item.label || '')]); }));
  };
  U.layout = function (stage, parts) {
    function nodes(value) { return value == null ? [] : Array.isArray(value) ? value : [value]; }
    var split = h('div', { class: 'kv-split' }, [h('div', { class: 'kv-canvas' }, nodes(parts.main)), h('div', { class: 'kv-panel' }, nodes(parts.side))]);
    stage.appendChild(split); nodes(parts.below).forEach(function (node) { stage.appendChild(node); }); return split;
  };
})();
