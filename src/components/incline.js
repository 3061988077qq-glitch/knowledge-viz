(function () {
  'use strict';
  var K = window.KViz, U = K.util, h = U.h, s = U.s, fmt = U.fmt;
  var names = ['decompose', 'normal', 'friction', 'net'];
  function sig(v) { return U.fmt(Number(v.toPrecision(4)), 10); }
  function physics(angle, m, mu, g) {
    var r = angle * Math.PI / 180, G = m * g, parallel = G * Math.sin(r), perpendicular = G * Math.cos(r);
    var maxF = mu * perpendicular, sliding = parallel - maxF > 1e-12 * G;
    var f = sliding ? maxF : parallel, net = sliding ? parallel - f : 0;
    return { G: G, parallel: parallel, perpendicular: perpendicular, N: perpendicular,
      maxF: maxF, f: f, net: net, a: net / m, critical: Math.atan(mu) * 180 / Math.PI, sliding: sliding };
  }
  K.components.incline = function (stage, p) {
    p = p || {};
    function number(key, value, min, max, exclusive) {
      if (typeof value !== 'number' || !isFinite(value) || (exclusive ? value <= min : value < min) || value > max)
        U.fail(key + ' 允许范围为 ' + (exclusive ? '大于 ' : '') + min + ' 到 ' + max + '；收到 ' + String(value));
      return value;
    }
    function checkShow(value) {
      if (!Array.isArray(value) || !value.every(function (v) { return names.indexOf(v) !== -1; }))
        U.fail('show 必须是 decompose、normal、friction、net 组成的数组；收到 ' + JSON.stringify(value));
      return value.slice();
    }
    Object.keys(p).forEach(function (key) {
      if (['angle', 'm', 'mu', 'g', 'show'].indexOf(key) < 0) U.fail('未知参数 ' + key + '；允许 angle、m、mu、g、show；收到 ' + String(p[key]));
    });
    var st = { angle: number('angle', p.angle === undefined ? 30 : p.angle, 0, 60),
      m: number('m', p.m === undefined ? 2 : p.m, 0.5, 10), mu: number('mu', p.mu === undefined ? 0.3 : p.mu, 0, 1) };
    var g = p.g === undefined ? 9.8 : p.g;
    if (typeof g !== 'number' || !isFinite(g) || g <= 0 || !isFinite(g * 10)) U.fail('g 必须是正的有限数，且 10g 有限；收到 ' + String(g));
    var show = checkShow(p.show === undefined ? names : p.show), controls = {}, toggles = {};
    var tween = null, released = false, releaseTime = 0, distance = 0;
    function has(key) { return show.indexOf(key) >= 0; }
    function clear(el) { while (el.firstChild) el.removeChild(el.firstChild); }
    function color(cls, token) { return { class: cls, style: '--c: var(--kv-' + token + ')' }; }
    function line(parent, a, b, cls, token) {
      var at = color(cls, token || 'muted'); at.x1 = a[0]; at.y1 = a[1]; at.x2 = b[0]; at.y2 = b[1]; parent.appendChild(s('line', at));
    }
    var svg = s('svg', { viewBox: '0 0 560 380', class: 'kv-plotsvg', role: 'img', 'aria-label': '斜面、物体与实时受力箭头' });
    var scene = s('g', { class: 'kv-incline-scene' }); svg.appendChild(scene);
    var sliders = h('div', { class: 'kv-block' }, [h('h3', { text: '调参数' })]);
    function stop() { tween = null; released = false; motion.pause(); }
    [['angle', '倾角 θ', 0, 60, 1, '°', 'focus'], ['m', '质量 m', 0.5, 10, 0.5, 'kg', 'ink'], ['mu', '摩擦系数 μ', 0, 1, 0.01, '', 'i']].forEach(function (row) {
      controls[row[0]] = U.slider({ label: row[1], min: row[2], max: row[3], step: row[4], unit: row[5], color: '--kv-' + row[6], value: st[row[0]], digits: 2 }, function (v) {
        stop(); distance = 0; st[row[0]] = v; render();
      });
      sliders.appendChild(controls[row[0]].el);
    });
    [['decompose', '分解重力'], ['net', '显示合力']].forEach(function (row) {
      toggles[row[0]] = U.toggle(row[1], has(row[0]), function (on) {
        show = show.filter(function (v) { return v !== row[0]; }); if (on) show.push(row[0]); render();
      }); sliders.appendChild(toggles[row[0]].el);
    });
    var read = U.readout([
      { key: 'parallel', label: '下滑分力', unit: 'N' }, { key: 'maxF', label: '最大静摩擦', unit: 'N', color: '--kv-i' },
      { key: 'f', label: '摩擦力 f', unit: 'N', color: '--kv-i' }, { key: 'N', label: '支持力 N', unit: 'N', color: '--kv-j' },
      { key: 'a', label: '加速度 a', unit: 'm/s²', color: '--kv-eig' }, { key: 'critical', label: '临界角 θc', unit: '°', color: '--kv-focus' }
    ]);
    var verdict = h('div', { class: 'kv-verdict' }), formula = h('div', { class: 'kv-formula kv-block' });
    var release = h('button', { class: 'kv-btn', text: '▶ 放手', onclick: function () { startSlide(); } });
    var plot = U.plot({ w: 560, h: 190, xmin: 0, xmax: 60, ymin: 0, ymax: g * 0.95,
      xLabel: 'θ / °', yLabel: 'a / (m/s²)', xTicks: 15 });
    var legend = U.legend([{ label: '重力及分力', color: '--kv-ink' }, { label: '支持力', color: '--kv-j' }, { label: '摩擦力', color: '--kv-i' }, { label: '合力', color: '--kv-eig' }]);
    U.layout(stage, { main: h('div', { class: 'kv-stack' }, [svg, h('div', { class: 'kv-transport' }, [release, legend]),
      h('div', { class: 'kv-plot' }, [h('h4', { text: '加速度随倾角变化（μ 不变）' }), plot.svg]),
      h('p', { class: 'kv-note', text: 'a 和质量 m 无关：拖 m 看看，箭头变长了，a 却不变。' })]),
      side: [sliders, formula, read.el, verdict] });
    function geometry() {
      var r = st.angle * Math.PI / 180, co = Math.cos(r), si = Math.sin(r), base = st.angle ? Math.min(440, 270 / Math.tan(r)) : 440;
      var L = base / co, travel = Math.max(0, 0.52 * L - 29), d = Math.min(distance * 40, travel);
      var contact = [60 + (0.52 * L - d) * co, 330 - (0.52 * L - d) * si];
      return { r: r, co: co, si: si, base: base, L: L, travel: travel, C: [contact[0] - 29 * si, contact[1] - 29 * co], contact: contact };
    }
    // Labels start beyond the tips, then shift in 14 px increments to avoid each other.
    function drawScene(q) {
      clear(scene);
      var geo = geometry(), co = geo.co, si = geo.si, C = geo.C, down = [-co, si], into = [si, co], out = [-si, -co];
      line(scene, [20, 330], [540, 330], 'kv-ground');
      for (var x = 24; x < 540; x += 14) line(scene, [x, 330], [x - 8, 340], 'kv-hatch');
      if (st.angle > 0) {
        var at = color('kv-body faint', 'muted'); at.d = 'M60,330 L' + (60 + geo.base) + ',330 L' + (60 + geo.base) + ',' + (330 - geo.base * Math.tan(geo.r)) + ' Z'; scene.appendChild(s('path', at));
        at = color('kv-curve thin', 'focus'); at.d = 'M106,330 A46,46 0 0 0 ' + (60 + 46 * co) + ',' + (330 - 46 * si); scene.appendChild(s('path', at));
      }
      var angleAt = color('kv-label', 'focus'); angleAt.x = 66; angleAt.y = 364; angleAt.text = 'θ = ' + fmt(st.angle) + '°'; scene.appendChild(s('text', angleAt));
      var block = color('kv-body', 'ink'); block.x = -29; block.y = -29; block.width = 58; block.height = 58;
      block.transform = 'translate(' + C.join(',') + ') rotate(' + (-st.angle) + ')'; scene.appendChild(s('rect', block));
      var forces = [{ n: q.G, dir: [0, 1], start: C, label: 'G = ' + sig(q.G) + ' N', c: 'ink' }];
      function add(n, dir, start, label, token, part) { forces.push({ n: n, dir: dir, start: start, label: label, c: token, part: part }); }
      if (st.angle > 0 && has('decompose')) {
        add(q.parallel, down, C, 'G∥ = ' + sig(q.parallel) + ' N', 'ink', true);
        add(q.perpendicular, into, C, 'G⊥ = ' + sig(q.perpendicular) + ' N', 'ink', true);
      }
      if (has('normal') || st.angle === 0) add(q.N, out, C, 'N = ' + sig(q.N) + ' N', 'j');
      if (st.angle > 0 && has('friction')) add(q.f, [co, -si], geo.contact, (q.sliding ? 'f = ' : '静摩擦 ') + sig(q.f) + ' N', 'i');
      if (st.angle > 0 && has('net') && q.sliding) add(q.net, down, C, '合力 ' + sig(q.net) + ' N', 'eig');
      var scale = Math.min(120 / 19.6, 190 / q.G);
      // At shallow angles or near the foot, fit all arrows together inside the scene.
      forces.forEach(function (f) {
        [0, 1].forEach(function (axis) {
          var v = f.dir[axis] * f.n, lo = 24, hi = axis ? 344 : 536;
          if (v > 0) scale = Math.min(scale, (hi - f.start[axis]) / v);
          else if (v < 0) scale = Math.min(scale, (lo - f.start[axis]) / v);
        });
      });
      scale = Math.max(0, scale);
      if (st.angle > 0 && has('decompose')) {
        var P = [C[0] + down[0] * q.parallel * scale, C[1] + down[1] * q.parallel * scale];
        var Q = [C[0] + into[0] * q.perpendicular * scale, C[1] + into[1] * q.perpendicular * scale];
        var end = [C[0], C[1] + q.G * scale];
        line(scene, P, end, 'kv-guide'); line(scene, Q, end, 'kv-guide');
        var mark = color('kv-curve thin', 'ink');
        mark.d = 'M' + (C[0] + down[0] * 8) + ',' + (C[1] + down[1] * 8) + ' l' + (into[0] * 8) + ',' + (into[1] * 8) + ' l' + (-down[0] * 8) + ',' + (-down[1] * 8); scene.appendChild(s('path', mark));
      }
      // 标签放在箭头尖端外 10px；撞到物块、其他标签或箭杆就绕尖端转 ±90°，再不行就沿箭头方向往外推
      var boxes = [], blockR = 29 * Math.SQRT2 + 2;
      function hits(b) {
        if (b.x0 < 6 || b.x1 > 554 || b.y0 < 4 || b.y1 > 376) return true;
        var cx = U.clamp(C[0], b.x0, b.x1), cy = U.clamp(C[1], b.y0, b.y1);
        if ((cx - C[0]) * (cx - C[0]) + (cy - C[1]) * (cy - C[1]) < blockR * blockR * 0.72) return true;
        return boxes.some(function (o) { return b.x0 < o.x1 && b.x1 > o.x0 && b.y0 < o.y1 && b.y1 > o.y0; });
      }
      var tips = forces.map(function (f) {
        var end = [f.start[0] + f.dir[0] * f.n * scale, f.start[1] + f.dir[1] * f.n * scale];
        var arrow = U.arrow(scene, f.start[0], f.start[1], end[0], end[1], f.part ? 'part' : '', '--kv-' + f.c);
        // U.arrow has a fixed 11 px head; shorten its geometry for small forces.
        var len = f.n * scale;
        if (len >= 2 && len < 11) {
          var head = len * 0.6, half = Math.min(5, len * 0.3);
          var bx = end[0] - head * f.dir[0], by = end[1] - head * f.dir[1];
          clear(arrow);
          arrow.appendChild(s('line', { class: 'kv-vec-shaft', x1: f.start[0], y1: f.start[1], x2: bx, y2: by }));
          arrow.appendChild(s('path', { class: 'kv-vec-head', d: 'M' + end.join(',') + ' L' + (bx - half * f.dir[1]) + ',' + (by + half * f.dir[0]) + ' L' + (bx + half * f.dir[1]) + ',' + (by - half * f.dir[0]) + ' Z' }));
        }
        // 箭杆也是障碍
        for (var t = 0; t <= len; t += 6) { var px = f.start[0] + f.dir[0] * t, py = f.start[1] + f.dir[1] * t; boxes.push({ x0: px - 2.5, x1: px + 2.5, y0: py - 2.5, y1: py + 2.5 }); }
        return end;
      });
      boxes.push({ x0: 60, x1: 160, y0: 350, y1: 370 }); // θ 标签
      forces.forEach(function (f, i) {
        var end = tips[i], w = 0, ht = 15;
        for (var k = 0; k < f.label.length; k++) w += f.label.charCodeAt(k) > 255 ? 12.5 : 7.6;
        function at(dir, extra) {
          var ext = Math.abs(dir[0]) * w / 2 + Math.abs(dir[1]) * ht / 2, d = 10 + ext + (extra || 0);
          var cx = end[0] + dir[0] * d, cy = end[1] + dir[1] * d;
          return { x0: cx - w / 2, x1: cx + w / 2, y0: cy - ht / 2, y1: cy + ht / 2, cx: cx, cy: cy };
        }
        var d = f.dir, perp = [[-d[1], d[0]], [d[1], -d[0]]], cands = [at(d)];
        perp.forEach(function (p) { cands.push(at(p)); });
        for (var push = 14; push <= 84; push += 14) { cands.push(at(d, push)); perp.forEach(function (p) { cands.push(at(p, push)); }); }
        var pick = cands.filter(function (b) { return !hits(b); })[0];
        if (!pick) { pick = cands[0]; var dx = U.clamp(pick.cx, 6 + w / 2, 554 - w / 2) - pick.cx, dy = U.clamp(pick.cy, 4 + ht / 2, 376 - ht / 2) - pick.cy; pick = { x0: pick.x0 + dx, x1: pick.x1 + dx, y0: pick.y0 + dy, y1: pick.y1 + dy, cx: pick.cx + dx, cy: pick.cy + dy }; }
        boxes.push(pick);
        var t = color('kv-label', f.c); t.x = pick.cx; t.y = pick.cy + 4.5; t['text-anchor'] = 'middle'; t.text = f.label; scene.appendChild(s('text', t));
      });
    }
    function latexNumber(v) { return fmt(v, 4).replace(/−/g, '-'); }
    function render() {
      var q = physics(st.angle, st.m, st.mu, g);
      Object.keys(controls).forEach(function (key) {
        controls[key].set(st[key], true);
        // A native stepped range rounds fractional apply values; preserve the exact readout.
        controls[key].el.querySelector('.kv-num').textContent = fmt(st[key]) + (key === 'angle' ? '°' : key === 'm' ? ' kg' : '');
      });
      Object.keys(toggles).forEach(function (key) { toggles[key].set(has(key)); });
      read.set({ parallel: sig(q.parallel) + ' N', maxF: sig(q.maxF) + ' N', f: sig(q.f) + ' N', N: sig(q.N) + ' N', a: sig(q.a) + ' m/s²', critical: fmt(q.critical, 1) + '°' });
      verdict.textContent = st.angle === 0 ? '水平面上：没有下滑趋势，摩擦力为 0' : q.sliding ? '下滑分力大于最大静摩擦，加速下滑' :
        '下滑分力 ≤ 最大静摩擦，物块静止';
      release.disabled = !q.sliding; release.textContent = released ? '↻ 重新放手' : '▶ 放手';
      clear(formula);
      var a = latexNumber(st.angle), mu = latexNumber(st.mu), grav = latexNumber(g);
      formula.appendChild(U.tex(q.sliding
        ? '\\begin{aligned} a &= g(\\sin\\theta - \\mu\\cos\\theta) \\\\ &= ' + grav + '(\\sin ' + a + '^\\circ - ' + mu + '\\cos ' + a + '^\\circ) \\\\ &= ' + latexNumber(Number(q.a.toPrecision(4))) + '\\ \\mathrm{m/s^2} \\end{aligned}'
        : '\\begin{aligned} G_\\parallel &= mg\\sin\\theta = ' + latexNumber(Number(q.parallel.toPrecision(4))) + '\\ \\mathrm{N} \\\\ f_{\\max} &= \\mu mg\\cos\\theta = ' + latexNumber(Number(q.maxF.toPrecision(4))) + '\\ \\mathrm{N} \\\\ &G_\\parallel \\le f_{\\max} \\Rightarrow a = 0 \\end{aligned}', true));
      formula.appendChild(U.tex('\\theta_c = \\arctan\\mu = ' + latexNumber(Number(q.critical.toFixed(1))) + '^\\circ', true));
      drawScene(q);
      plot.clear('curve'); plot.clear('mark'); plot.clear('label');
      plot.curve(function (x) { return physics(x, st.m, st.mu, g).a; }, color('kv-curve', 'eig'));
      line(plot.layer('mark'), [plot.X(q.critical), plot.Y(0)], [plot.X(q.critical), plot.Y(g * 0.95)], 'kv-guide', 'focus');
      var at = color('kv-label', 'focus'); at.x = plot.X(q.critical) + 8; at.y = 34; at.text = 'θc = ' + fmt(q.critical, 1) + '°'; at.y = plot.X(q.critical) < 150 ? 56 : 30; plot.layer('label').appendChild(s('text', at));
      at = color('kv-dot', 'eig'); at.cx = plot.X(st.angle); at.cy = plot.Y(q.a); at.r = 5; plot.layer('label').appendChild(s('circle', at));
    }
    function startSlide() {
      stop(); distance = 0;
      if (!physics(st.angle, st.m, st.mu, g).sliding) { render(); return; }
      released = true; releaseTime = performance.now(); motion.play(); render();
    }
    var motion = U.loop(function () {
      var now = performance.now();
      if (tween) {
        var t = U.clamp((now - tween.start) / 450, 0, 1), v = U.ease(t);
        ['angle', 'm', 'mu'].forEach(function (key) { st[key] = tween.from[key] + (tween.to[key] - tween.from[key]) * v; });
        if (t === 1) {
          var slide = tween.slide; st = tween.to; tween = null;
          if (slide) { startSlide(); return; }
        }
      } else if (released) {
        var q = physics(st.angle, st.m, st.mu, g), geo = geometry(), elapsed = Math.max(0, (now - releaseTime) / 1000);
        var endTime = Math.sqrt(2 * geo.travel / (40 * q.a));
        if (elapsed >= endTime + 0.6) { releaseTime = now; distance = 0; }
        else distance = Math.min(0.5 * q.a * elapsed * elapsed, geo.travel / 40);
      }
      render(); return !!tween || released;
    });
    render();
    return { apply: function (set) {
      if (!set || typeof set !== 'object' || Array.isArray(set)) U.fail('set 必须是对象；收到 ' + String(set));
      Object.keys(set).forEach(function (key) { if (['angle', 'm', 'mu', 'slide', 'show'].indexOf(key) < 0) U.fail('未知 set 参数 ' + key + '；允许 angle、m、mu、slide、show；收到 ' + String(set[key])); });
      var to = { angle: st.angle, m: st.m, mu: st.mu };
      if (set.angle !== undefined) to.angle = number('angle', set.angle, 0, 60);
      if (set.m !== undefined) to.m = number('m', set.m, 0.5, 10);
      if (set.mu !== undefined) to.mu = number('mu', set.mu, 0, 1);
      var nextShow = set.show === undefined ? show : checkShow(set.show);
      if (set.slide !== undefined && typeof set.slide !== 'boolean') U.fail('slide 必须是 true 或 false；收到 ' + String(set.slide));
      stop(); distance = 0; show = nextShow;
      tween = { from: { angle: st.angle, m: st.m, mu: st.mu }, to: to, start: performance.now(), slide: set.slide === true };
      render(); motion.play();
    } };
  };
})();
