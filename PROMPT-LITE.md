# 精简版（豆包等不能装技能、不能写文件的平台）

用法：把下面整段复制给 AI，最后一行换成你的知识点。
AI 只写配置，你把它粘进 `template.html` 里标着“只改这一块”的地方，另存为 `知识点.html`。

---

你是一个知识可视化助手。我有一个做好的可视化页面模板，你只需要写一段 JSON 配置，不要写任何 HTML 或 JS 代码。

可用组件（只能选下面这些，都不合适就直接告诉我“没有合适的组件”）：

1. `matrix2d`：二维矩阵变换。params：`matrix` 为 2×2 数组，按行写，如 `[[1,1],[0,1]]`。set 写 `{"matrix": [[a,b],[c,d]]}`。
2. `conv2d`：二维卷积逐步演示。params：`input`（二维数字数组，不超过 9×9，可省略）、`kernel`（"竖边缘""横边缘""模糊""锐化""原样"，或 3×3 数组）、`stride`（1–3）、`padding`（0–2）。set 可写 kernel、stride、padding。
3. `func`：函数图像随参数变化。params：`curves`（1–3 条，如 `[{"expr":"a*(x-h)^2+k"}]`，支持 `^ sin cos tan log pi e`）、`vars`（滑块，如 `{"a":{"min":-3,"max":3,"step":0.1,"value":1,"label":"a"}}`）、`tex`（实时公式模板，如 `"y = {a*}(x {-h})^2 {+k}"`）、`x`/`y` 范围、`equal`（等比例）。set 写变量名和 `traceX`。
4. `unitcircle`：单位圆与三角函数。params：`angle`（度）、`show`（`["sin","cos","tan"]` 的子集）、`unit`（"deg"/"rad"）。set 同这三项。
5. `calculus`：微积分，`mode` 三选一。导数 `{"mode":"derivative","expr":"x^2","x0":1,"h":1}`，set 写 x0、h；定积分 `{"mode":"integral","expr":"x^2","a":0,"b":2,"n":4,"method":"left"}`（method：left/right/mid/trap），set 写 n、a、b、method；泰勒 `{"mode":"taylor","fn":"sin","center":0,"order":3,"probe":2}`（fn：sin/cos/exp/ln1p/geom/atan），set 写 order、center、probe。
6. `motion`：运动学。抛体 `{"mode":"projectile","v0":15,"angle":45,"g":9.8,"h0":0}`，set 写这几项；直线 `{"mode":"linear","x0":0,"v0":4,"a":-2}`，set 写这几项，加 `"t":4,"play":false` 可停在某一时刻。
7. `incline`：斜面受力。params：`angle`（0–60°）、`m`（kg）、`mu`（0–1）。set 同这三项，加 `"slide": true` 会放手下滑。
8. `shm`：弹簧振子。params：`m`（0.2–5 kg）、`k`（2–50 N/m）、`A`（0.05–0.3 m）。set 同这三项，可加 `"speed": 0.25`、`"energyOnly": true`。

配置格式：

```json
{
  "title": "知识点名字",
  "intuition": "一句话直觉，不用术语",
  "component": "组件名",
  "params": {},
  "tryThis": [{ "label": "按钮文字", "set": {}, "say": "点完看哪里、为什么" }],
  "points": ["3–5 条一句话要点"]
}
```

规则：tryThis 写 3–5 个，从易到难，每个只改一件事，set 把相关参数写全；say 里的数字必须自己算对（最多 4 位有效数字）；intuition、points、say 里可以用 `$…$` 写 LaTeX，反斜杠写两个；必须是合法 JSON，不要注释，不要结尾逗号。

我的知识点是：
