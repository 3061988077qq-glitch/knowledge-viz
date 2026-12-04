(function () {
  'use strict';
  var K = window.KViz, U = K.util, h = U.h, s = U.s, fmt = U.fmt;
  var fail = U.fail, paren = U.paren, clamp = U.clamp, ease = U.ease;
  // =====================================================================
  // 组件：conv2d —— 二维卷积逐步演示
  // =====================================================================
  var KERNELS = {
    '竖边缘': [[1, 0, -1], [1, 0, -1], [1, 0, -1]],
    '横边缘': [[1, 1, 1], [0, 0, 0], [-1, -1, -1]],
    '模糊': [[1 / 9, 1 / 9, 1 / 9], [1 / 9, 1 / 9, 1 / 9], [1 / 9, 1 / 9, 1 / 9]],
    '锐化': [[0, -1, 0], [-1, 5, -1], [0, -1, 0]],
    '原样': [[0, 0, 0], [0, 1, 0], [0, 0, 0]]
  };
  K.kernels = KERNELS;
  K.components.conv2d = function (stage, p) {
    function isGrid(g) { return Array.isArray(g) && g.length > 0 && g.every(function (r) { return Array.isArray(r) && r.length === g[0].length && r.every(function (x) { return typeof x === 'number' && isFinite(x); }); }); }
    var input = p.input || [[0, 0, 0, 0, 0, 0, 0], [0, 9, 9, 9, 9, 9, 0], [0, 0, 0, 0, 9, 0, 0], [0, 0, 0, 9, 0, 0, 0], [0, 0, 9, 0, 0, 0, 0], [0, 0, 9, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0, 0]];
    if (!isGrid(input)) fail('input 必须是每行一样长的二维数字数组');
    function kernelOf(k) {
      if (typeof k === 'string') { if (!KERNELS[k]) fail('没有叫 "' + k + '" 的内置卷积核，可用：' + Object.keys(KERNELS).join('、')); return KERNELS[k]; }
      if (!isGrid(k) || k.length !== k[0].length) fail('kernel 必须是正方形二维数字数组，或内置名字：' + Object.keys(KERNELS).join('、'));
      return k;
    }
    var st = { kernel: kernelOf(p.kernel || '竖边缘'), kname: typeof p.kernel === 'string' ? p.kernel : (p.kernel ? '自定义' : '竖边缘'), stride: p.stride || 1, padding: p.padding || 0, step: 0 };
    var presets = p.kernelChoices || Object.keys(KERNELS);
    var CS = 36, timer = null, out, oh, ow, padded;

    function compute() {
      var n = input.length, m = input[0].length, k = st.kernel.length, P = st.padding, S = st.stride;
      padded = [];
      for (var i = 0; i < n + 2 * P; i++) { padded.push([]); for (var j = 0; j < m + 2 * P; j++) padded[i].push((i >= P && i < n + P && j >= P && j < m + P) ? input[i - P][j - P] : null); }
      oh = Math.floor((n + 2 * P - k) / S) + 1; ow = Math.floor((m + 2 * P - k) / S) + 1;
      if (oh < 1 || ow < 1) fail('卷积核比（填充后的）输入还大，算不出输出');
      out = [];
      for (var r = 0; r < oh; r++) { out.push([]); for (var c = 0; c < ow; c++) { var sum = 0; for (var a = 0; a < k; a++) for (var b = 0; b < k; b++) sum += (padded[r * S + a][c * S + b] || 0) * st.kernel[a][b]; out[r].push(sum); } }
      st.step = clamp(st.step, 0, oh * ow - 1);
    }

    var inBox = h('figure'), kBox = h('figure'), oBox = h('figure');
    var row = h('div', { class: 'kv-conv-row' }, [inBox, h('span', { class: 'kv-op', text: '⊛' }), kBox, h('span', { class: 'kv-op', text: '=' }), oBox]);
    var calc = h('div', { class: 'kv-calc' });
    var prev = h('button', { class: 'kv-btn', text: '◀ 上一步' }), next = h('button', { class: 'kv-btn', text: '下一步 ▶' });
    var play = h('button', { class: 'kv-btn', text: '▶ 自动播放' }), all = h('button', { class: 'kv-btn', text: '一次算完' });
    var strideSel = h('select', { class: 'kv-btn', 'aria-label': '步长' }, [1, 2, 3].map(function (v) { return h('option', { value: v, text: '步长 ' + v }); }));
    var padSel = h('select', { class: 'kv-btn', 'aria-label': '填充' }, [0, 1, 2].map(function (v) { return h('option', { value: v, text: '填充 ' + v + ' 圈' }); }));
    var kBtns = presets.map(function (name) { return h('button', { class: 'kv-btn', text: name, onclick: function () { setState({ kernel: name, step: 0 }); } }); });
    var sizeLine = h('p', { class: 'kv-note' });
    prev.onclick = function () { pause(); setState({ step: st.step - 1 }); };
    next.onclick = function () { pause(); setState({ step: st.step + 1 }); };
    all.onclick = function () { pause(); setState({ step: oh * ow - 1 }); };
    play.onclick = function () {
      if (timer) return pause();
      if (st.step >= oh * ow - 1) setState({ step: 0 });
      play.textContent = '❚❚ 暂停'; play.classList.add('on');
      timer = setInterval(function () { if (st.step >= oh * ow - 1) return pause(); setState({ step: st.step + 1 }); }, p.speed || 650);
    };
    function pause() { clearInterval(timer); timer = null; play.textContent = '▶ 自动播放'; play.classList.remove('on'); }
    strideSel.onchange = function () { setState({ stride: +strideSel.value, step: 0 }); };
    padSel.onchange = function () { setState({ padding: +padSel.value, step: 0 }); };

    stage.appendChild(row);
    stage.appendChild(calc);
    stage.appendChild(h('div', { class: 'kv-ctrls' }, [
      h('div', {}, [h('h3', { text: '一步一步看' }), h('div', { class: 'kv-btns' }, [prev, next, play, all])]),
      h('div', {}, [h('h3', { text: '换个卷积核' }), h('div', { class: 'kv-btns' }, kBtns)]),
      p.controls === false ? null : h('div', {}, [h('h3', { text: '步长和填充' }), h('div', { class: 'kv-btns' }, [strideSel, padSel]), sizeLine])
    ]));

    function grid(svgW, svgH) { return s('svg', { viewBox: '0 0 ' + svgW + ' ' + svgH, width: svgW, height: svgH, style: 'max-width:100%;height:auto' }); }
    function num(v) { return Math.abs(v - Math.round(v)) < 1e-9 ? fmt(v, 0) : fmt(v, 1); }

    function draw() {
      var k = st.kernel.length, S = st.stride, r0 = Math.floor(st.step / ow), c0 = st.step % ow;
      var maxIn = Math.max.apply(null, input.map(function (r) { return Math.max.apply(null, r.map(Math.abs)); })) || 1;
      // 输入
      var N = padded.length, Mw = padded[0].length, g = grid(Mw * CS + 2, N * CS + 2);
      padded.forEach(function (r, i) {
        r.forEach(function (v, j) {
          var pad = v === null, x = j * CS + 1, y = i * CS + 1;
          g.appendChild(s('rect', { x: x, y: y, width: CS, height: CS, fill: pad ? 'none' : 'var(--kv-text)', 'fill-opacity': pad ? 0 : .06 + .5 * Math.abs(v) / maxIn, stroke: 'var(--kv-line)', 'stroke-dasharray': pad ? '3 3' : null }));
          g.appendChild(s('text', { x: x + CS / 2, y: y + CS / 2 + 5, 'text-anchor': 'middle', 'font-size': 13, fill: pad ? 'var(--kv-muted)' : 'var(--kv-text)', 'font-family': 'var(--kv-mono)', text: pad ? '0' : num(v) }));
        });
      });
      g.appendChild(s('rect', { x: c0 * S * CS + 1, y: r0 * S * CS + 1, width: k * CS, height: k * CS, fill: 'var(--kv-focus)', 'fill-opacity': .14, stroke: 'var(--kv-focus)', 'stroke-width': 3, rx: 3 }));
      inBox.innerHTML = ''; inBox.appendChild(g); inBox.appendChild(h('figcaption', { text: '输入 ' + input.length + '×' + input[0].length + (st.padding ? '（虚线是填充的 0）' : '') }));
      // 卷积核
      var kg = grid(k * CS + 2, k * CS + 2), kmax = Math.max.apply(null, st.kernel.map(function (r) { return Math.max.apply(null, r.map(Math.abs)); })) || 1;
      st.kernel.forEach(function (r, i) {
        r.forEach(function (v, j) {
          kg.appendChild(s('rect', { x: j * CS + 1, y: i * CS + 1, width: CS, height: CS, fill: v >= 0 ? 'var(--kv-i)' : 'var(--kv-j)', 'fill-opacity': .1 + .45 * Math.abs(v) / kmax, stroke: 'var(--kv-focus)', 'stroke-width': 1.5 }));
          kg.appendChild(s('text', { x: j * CS + 1 + CS / 2, y: i * CS + 1 + CS / 2 + 5, 'text-anchor': 'middle', 'font-size': Math.abs(v - Math.round(v)) > 1e-9 ? 10.5 : 13, fill: 'var(--kv-text)', 'font-family': 'var(--kv-mono)', text: Math.abs(v - 1 / 9) < 1e-9 ? '1/9' : num(v) }));
        });
      });
      kBox.innerHTML = ''; kBox.appendChild(kg); kBox.appendChild(h('figcaption', { text: '卷积核「' + st.kname + '」' }));
      // 输出
      var omax = Math.max.apply(null, out.map(function (r) { return Math.max.apply(null, r.map(Math.abs)); })) || 1;
      var og = grid(ow * CS + 2, oh * CS + 2);
      out.forEach(function (r, i) {
        r.forEach(function (v, j) {
          var idx = i * ow + j, done = idx <= st.step, cur = idx === st.step, x = j * CS + 1, y = i * CS + 1;
          var cell = s('rect', { x: x, y: y, width: CS, height: CS, fill: done ? (v >= 0 ? 'var(--kv-i)' : 'var(--kv-j)') : 'none', 'fill-opacity': done ? .08 + .55 * Math.abs(v) / omax : 0, stroke: cur ? 'var(--kv-focus)' : 'var(--kv-line)', 'stroke-width': cur ? 3 : 1, 'stroke-dasharray': done ? null : '3 3', style: 'cursor:pointer' });
          cell.addEventListener('click', function () { pause(); setState({ step: idx }); });
          og.appendChild(cell);
          if (done) og.appendChild(s('text', { x: x + CS / 2, y: y + CS / 2 + 5, 'text-anchor': 'middle', 'font-size': 12.5, fill: 'var(--kv-text)', 'font-family': 'var(--kv-mono)', 'pointer-events': 'none', text: num(v) }));
        });
      });
      oBox.innerHTML = ''; oBox.appendChild(og); oBox.appendChild(h('figcaption', { text: '输出 ' + oh + '×' + ow + '（点格子跳过去）' }));
      // 算式
      var terms = [];
      for (var a = 0; a < k; a++) for (var b = 0; b < k; b++) {
        var iv = padded[r0 * S + a][c0 * S + b] || 0, kv = st.kernel[a][b];
        terms.push(num(iv) + '×' + (Math.abs(kv - 1 / 9) < 1e-9 ? '1/9' : (kv < 0 ? '(' + num(kv) + ')' : num(kv))));
      }
      calc.innerHTML = '';
      calc.appendChild(h('div', { text: '第 ' + (st.step + 1) + ' / ' + oh * ow + ' 步：橙框盖住的 ' + k * k + ' 个数，和卷积核对应位置相乘再相加' }));
      calc.appendChild(h('div', { class: 't', html: terms.join(' + ') + ' = <span class="eq">' + num(out[r0][c0]) + '</span>' }));
      var n = input.length;
      sizeLine.textContent = '输出边长 = ⌊(n + 2p − k) / s⌋ + 1 = ⌊(' + n + ' + ' + 2 * st.padding + ' − ' + k + ') / ' + S + '⌋ + 1 = ' + oh;
      prev.disabled = st.step <= 0; next.disabled = st.step >= oh * ow - 1;
      kBtns.forEach(function (b) { b.classList.toggle('on', b.textContent === st.kname); });
      strideSel.value = st.stride; padSel.value = st.padding;
    }
    function setState(o) {
      if (o.kernel != null) { st.kernel = kernelOf(o.kernel); st.kname = typeof o.kernel === 'string' ? o.kernel : '自定义'; }
      if (o.stride != null) st.stride = o.stride;
      if (o.padding != null) st.padding = o.padding;
      if (o.step != null) st.step = o.step;
      compute(); draw();
    }
    setState({});
    return { apply: function (set) { pause(); setState(Object.assign({ step: 0 }, set)); } };
  };
})();
