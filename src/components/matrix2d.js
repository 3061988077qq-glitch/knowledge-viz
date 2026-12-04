(function () {
  'use strict';
  var K = window.KViz, U = K.util, h = U.h, s = U.s, fmt = U.fmt;
  var fail = U.fail, paren = U.paren, clamp = U.clamp, ease = U.ease;
  // =====================================================================
  // 组件：matrix2d —— 二维矩阵变换
  // =====================================================================
  K.components.matrix2d = function (stage, p) {
    var R = p.range || 4;
    var show = p.show || ['grid', 'basis', 'area', 'eigen', 'shape'];
    var has = function (k) { return show.indexOf(k) >= 0; };
    var MIN = p.min != null ? p.min : -3, MAX = p.max != null ? p.max : 3;
    function check(m) {
      if (!Array.isArray(m) || m.length !== 2 || !m.every(function (r) { return Array.isArray(r) && r.length === 2 && r.every(function (x) { return typeof x === 'number' && isFinite(x); }); }))
        fail('matrix 必须是 2×2 数字数组，例如 [[1,0],[0,1]]，拿到的是 ' + JSON.stringify(m));
      return [[m[0][0], m[0][1]], [m[1][0], m[1][1]]];
    }
    var M = check(p.matrix || [[1, 0], [0, 1]]);

    // —— 画布 ——
    var PX = 60, W = 2 * R * PX; // 每个单位 60px
    var svg = s('svg', { viewBox: [-W / 2, -W / 2, W, W].join(' '), role: 'img', 'aria-label': '矩阵变换示意' });
    var defs = s('defs');
    ['i', 'j', 'e'].forEach(function (k) {
      var m = s('marker', { id: 'kv-ah-' + k, viewBox: '0 0 10 10', refX: 9, refY: 5, markerUnits: 'userSpaceOnUse', markerWidth: 16, markerHeight: 16, orient: 'auto-start-reverse' });
      m.appendChild(s('path', { d: 'M0,0 L10,5 L0,10 z', fill: 'var(--kv-' + (k === 'e' ? 'eig' : k) + ')' }));
      defs.appendChild(m);
    });
    svg.appendChild(defs);
    var X = function (x) { return x * PX; }, Y = function (y) { return -y * PX; };
    var bg = s('g'), dyn = s('g'), lab = s('g');
    svg.appendChild(bg); svg.appendChild(dyn); svg.appendChild(lab);
    for (var k = -R; k <= R; k++) {
      bg.appendChild(s('line', { x1: X(k), y1: Y(-R), x2: X(k), y2: Y(R), stroke: 'var(--kv-grid)', 'stroke-width': 1, opacity: .35 }));
      bg.appendChild(s('line', { x1: X(-R), y1: Y(k), x2: X(R), y2: Y(k), stroke: 'var(--kv-grid)', 'stroke-width': 1, opacity: .35 }));
    }

    // —— 面板 ——
    var panel = h('div', { class: 'kv-panel' });
    var cells = [], names = [['a', 'b'], ['c', 'd']];
    var mat = h('div', { class: 'kv-matrix' });
    [0, 1].forEach(function (r) {
      [0, 1].forEach(function (c) {
        var val = h('b'), inp = h('input', { type: 'range', min: MIN, max: MAX, step: 0.1, value: M[r][c], 'aria-label': names[r][c] });
        inp.addEventListener('input', function () { stop(); M[r][c] = parseFloat(inp.value); render(M, true); });
        cells.push({ r: r, c: c, val: val, inp: inp });
        mat.appendChild(h('div', { class: 'kv-cell c' + c }, [h('label', {}, [h('span', { text: names[r][c] }), val]), inp]));
      });
    });
    var rLand = h('p', { class: 'kv-read' }), rDet = h('p', { class: 'kv-read' }), rDetNote = h('p', { class: 'kv-note' });
    var rEig = h('p', { class: 'kv-read' }), rEigNote = h('p', { class: 'kv-note' }), formula = h('div', { class: 'kv-formula' });
    var playBtn = h('button', { class: 'kv-btn', text: '▶ 从单位矩阵播放' });
    var resetBtn = h('button', { class: 'kv-btn', text: '重置' });
    var start = check(p.matrix || [[1, 0], [0, 1]]);
    playBtn.onclick = function () { var target = M.map(function (r) { return r.slice(); }); tween([[1, 0], [0, 1]], target); };
    resetBtn.onclick = function () { tween(M, start); };

    panel.appendChild(h('div', { class: 'kv-block' }, [h('h3', { text: '矩阵（拖动滑块）' }), mat]));
    panel.appendChild(h('div', { class: 'kv-block' }, [rLand, formula]));
    panel.appendChild(h('div', { class: 'kv-block' }, [rDet, rDetNote]));
    if (has('eigen')) panel.appendChild(h('div', { class: 'kv-block' }, [rEig, rEigNote]));
    panel.appendChild(h('div', { class: 'kv-btns' }, [playBtn, resetBtn]));
    stage.appendChild(h('div', { class: 'kv-split' }, [h('div', { class: 'kv-canvas' }, [svg]), panel]));

    // —— 计算 ——
    function eig(m) {
      var a = m[0][0], b = m[0][1], c = m[1][0], d = m[1][1], tr = a + d, det = a * d - b * c, disc = tr * tr - 4 * det, eps = 1e-6;
      if (disc < -eps) return { complex: true, re: tr / 2, im: Math.sqrt(-disc) / 2 };
      var sq = Math.sqrt(Math.max(disc, 0)), ls = [(tr + sq) / 2, (tr - sq) / 2], out = [];
      if (Math.abs(b) < eps && Math.abs(c) < eps) {
        if (Math.abs(a - d) < eps) return { all: true, l: a };
        return { list: [{ l: a, v: [1, 0] }, { l: d, v: [0, 1] }] };
      }
      ls.forEach(function (l) {
        var v = Math.abs(b) > eps ? [b, l - a] : [l - d, c], n = Math.hypot(v[0], v[1]);
        out.push({ l: l, v: [v[0] / n, v[1] / n] });
      });
      if (sq < eps) out = [out[0]];
      return { list: out };
    }
    var shapePts = [[0, 0], [0, 1.6], [1, 1.6], [1, 1.3], [0.3, 1.3], [0.3, 0.95], [0.8, 0.95], [0.8, 0.65], [0.3, 0.65], [0.3, 0]]; // 字母 F：看得出有没有翻面
    function ap(m, x, y) { return [m[0][0] * x + m[0][1] * y, m[1][0] * x + m[1][1] * y]; }

    function render(m, fromSlider) {
      while (dyn.firstChild) dyn.removeChild(dyn.firstChild);
      while (lab.firstChild) lab.removeChild(lab.firstChild);
      var L = R * 4;
      if (has('grid')) {
        for (var k = -L; k <= L; k++) {
          var p1 = ap(m, k, -L), p2 = ap(m, k, L), q1 = ap(m, -L, k), q2 = ap(m, L, k), ax = k === 0;
          dyn.appendChild(s('line', { x1: X(p1[0]), y1: Y(p1[1]), x2: X(p2[0]), y2: Y(p2[1]), stroke: ax ? 'var(--kv-text)' : 'var(--kv-j)', 'stroke-width': ax ? 1.6 : 1, opacity: ax ? .7 : .35 }));
          dyn.appendChild(s('line', { x1: X(q1[0]), y1: Y(q1[1]), x2: X(q2[0]), y2: Y(q2[1]), stroke: ax ? 'var(--kv-text)' : 'var(--kv-i)', 'stroke-width': ax ? 1.6 : 1, opacity: ax ? .7 : .35 }));
        }
      }
      var a = m[0][0], b = m[0][1], c = m[1][0], d = m[1][1], det = a * d - b * c;
      if (has('area')) {
        dyn.appendChild(s('polygon', { points: [[0, 0], [a, c], [a + b, c + d], [b, d]].map(function (q) { return X(q[0]) + ',' + Y(q[1]); }).join(' '), fill: det < 0 ? 'var(--kv-j)' : 'var(--kv-focus)', 'fill-opacity': .22, stroke: 'var(--kv-focus)', 'stroke-width': 1.5 }));
      }
      if (has('shape')) {
        dyn.appendChild(s('polygon', { points: shapePts.map(function (q) { var t = ap(m, q[0] - 2.2, q[1] + 0.6); return X(t[0]) + ',' + Y(t[1]); }).join(' '), fill: 'var(--kv-text)', 'fill-opacity': .55 }));
      }
      var E = eig(m);
      if (has('eigen') && E.list) {
        E.list.forEach(function (e) {
          dyn.appendChild(s('line', { x1: X(-e.v[0] * L), y1: Y(-e.v[1] * L), x2: X(e.v[0] * L), y2: Y(e.v[1] * L), stroke: 'var(--kv-eig)', 'stroke-width': 2, 'stroke-dasharray': '6 5', opacity: .9 }));
          var t = e.v[0] * 2.6, u = e.v[1] * 2.6, flip = (Math.abs(t) > R - .4 || Math.abs(u) > R - .4) ? 1.6 / 2.6 : 1;
          lab.appendChild(s('text', { x: X(t * flip) + 6, y: Y(u * flip) - 6, fill: 'var(--kv-eig)', 'font-size': 15, 'font-weight': 600, text: 'λ=' + fmt(e.l) }));
        });
      }
      if (has('basis')) {
        [['i', a, c, 'î'], ['j', b, d, 'ĵ']].forEach(function (v) {
          if (Math.hypot(v[1], v[2]) < 1e-3) return;
          dyn.appendChild(s('line', { x1: 0, y1: 0, x2: X(v[1]), y2: Y(v[2]), stroke: 'var(--kv-' + v[0] + ')', 'stroke-width': 4, 'marker-end': 'url(#kv-ah-' + v[0] + ')' }));
          lab.appendChild(s('text', { x: X(v[1]) + (v[1] >= 0 ? 8 : -22), y: Y(v[2]) + (v[2] >= 0 ? -8 : 20), fill: 'var(--kv-' + v[0] + ')', 'font-size': 20, 'font-weight': 700, text: v[3] }));
        });
      }
      // 读数
      cells.forEach(function (o) { o.val.textContent = fmt(m[o.r][o.c], 1); if (!fromSlider) o.inp.value = m[o.r][o.c]; });
      rLand.innerHTML = '<span class="i">î</span> 落到 <span class="n i">(' + fmt(a, 1) + ', ' + fmt(c, 1) + ')</span>，<span class="j">ĵ</span> 落到 <span class="n j">(' + fmt(b, 1) + ', ' + fmt(d, 1) + ')</span>';
      formula.innerHTML = '[a b; c d]·[x; y] = x·<span style="color:var(--kv-i)">[' + fmt(a, 1) + '; ' + fmt(c, 1) + ']</span> + y·<span style="color:var(--kv-j)">[' + fmt(b, 1) + '; ' + fmt(d, 1) + ']</span>';
      rDet.innerHTML = '行列式 = ad − bc = ' + paren(a, 1) + '×' + paren(d, 1) + ' − ' + paren(b, 1) + '×' + paren(c, 1) + ' = <span class="n">' + fmt(det) + '</span>';
      rDetNote.textContent = Math.abs(det) < 1e-6 ? '等于 0：整个平面被压扁成一条线（或一个点），信息丢了，矩阵不可逆。'
        : det < 0 ? '小于 0：面积变为原来的 ' + fmt(Math.abs(det)) + ' 倍，而且平面翻了个面（看那个 F 变成了镜像）。'
          : '面积变为原来的 ' + fmt(det) + ' 倍（橙色平行四边形就是原来的单位正方形变成的样子）。';
      if (has('eigen')) {
        if (E.complex) { rEig.innerHTML = '特征值：<span class="n e">' + fmt(E.re) + ' ± ' + fmt(E.im) + 'i</span>（复数）'; rEigNote.textContent = '没有实数特征向量：每个方向都被转走了，这个变换里有旋转。'; }
        else if (E.all) { rEig.innerHTML = '特征值：<span class="n e">λ = ' + fmt(E.l) + '</span>（所有方向）'; rEigNote.textContent = '纯缩放：每个向量都只是被拉长 ' + fmt(E.l) + ' 倍，方向全都不变。'; }
        else { rEig.innerHTML = '特征值：' + E.list.map(function (e) { return '<span class="n e">λ = ' + fmt(e.l) + '</span>'; }).join('，'); rEigNote.textContent = '绿色虚线上的向量变换后方向不变，只被拉长 λ 倍（λ 为负就是反向）。'; }
      }
    }

    var anim = null;
    function stop() { if (anim) cancelAnimationFrame(anim); anim = null; }
    function tween(from, to) {
      stop();
      var f = from.map(function (r) { return r.slice(); }), t0 = performance.now(), dur = 900;
      (function step(now) {
        var t = ease(clamp((now - t0) / dur, 0, 1));
        M = [[0, 0], [0, 0]].map(function (r, i) { return r.map(function (_, j) { return f[i][j] + (to[i][j] - f[i][j]) * t; }); });
        render(M);
        if (t < 1) anim = requestAnimationFrame(step); else { M = to.map(function (r) { return r.slice(); }); render(M); anim = null; }
      })(t0);
    }
    render(M);
    return { apply: function (set) { if (set.matrix) tween(M, check(set.matrix)); } };
  };

})();
