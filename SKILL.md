---
name: knowledge-viz
description: 知识可视化笔记本。第一次用或用户说“设置知识可视化笔记本”时先做设置。把抽象知识（矩阵变换、卷积、函数图像、三角函数、导数积分泰勒、抛体与直线运动、斜面受力、弹簧振子、算法等）做成可以拖动、逐步播放的交互页面，存进 Obsidian 笔记本里随时翻看。用户说“可视化讲解”“做成能动的”“帮我理解 XX”“加进可视化笔记本”时使用。Use when the user wants an interactive visual explanation of a concept saved as a note.
---

# 知识可视化笔记本（kviz）

核心做法：**零件库已经写好、测过；你只负责挑零件、填配置、写讲解。**
不要从零手写可视化代码。零件里的数都是实时算出来的，配置写对，画面就一定对。

`<技能目录>` 指本文件所在的文件夹。

---

## 第零步：第一次使用（用户说“设置笔记本”，或还没有笔记本时）

目标：用户什么都不用懂，设置完就能在 Obsidian 里看到能拖动的示例。
**不需要 Python。** 有 Python 就用脚本省事；没有就按“通用步骤”用你自己的读写文件和命令功能做，**不要为了这一步去装 Python。**

先问一句：**“你有在用的 Obsidian 库吗？有的话告诉我文件夹位置；没有我就在「文稿」里新建一个。”** 用户说不清就用默认：`~/Documents/知识可视化笔记本`（Windows：`%USERPROFILE%\Documents\知识可视化笔记本`）。

### 快捷方式：有 Python 时
运行 `python3 <技能目录>/scripts/setup_vault.py [库或库里的某个文件夹]`（Windows 用 `python`）。它做的事和下面的通用步骤完全一样，可以重复运行。跑完把它最后打印的“还剩一步”转告用户，跳到第 6 步。

### 通用步骤：没有 Python 也能做

**1. 找库根目录。** 从用户给的文件夹开始往上找，第一个含有 `.obsidian` 文件夹的那一层就是库根目录。
- 找到了：笔记放在 `<库根>/知识可视化/`（如果用户给的就是库里的某个子文件夹，就放在那个子文件夹）。
- 一直找不到：用户给的文件夹就是新库，在里面建一个空的 `.obsidian` 文件夹，笔记直接放在它里面。
- ⚠️ 插件和配置**必须**放在库根目录的 `.obsidian` 里。放错一层，Obsidian 不会加载，笔记里只会显示链接。

**2. 复制示例。** 把 `<技能目录>/examples/` 里的全部内容（`首页.md` 和 `线性代数/`、`深度学习/`、`数学/`、`微积分/`、`物理/` 几个文件夹）复制到笔记文件夹。**同名文件已存在就跳过，不要覆盖用户的东西。**

**3. 下载显示插件**（开源插件 Embed HTML，作者 mnaoumov）到 `<库根>/.obsidian/plugins/embed-html/`，三个文件：

macOS / Linux：
```bash
mkdir -p "<库根>/.obsidian/plugins/embed-html" && cd "<库根>/.obsidian/plugins/embed-html" && for f in main.js manifest.json styles.css; do curl -fL --retry 3 --retry-delay 2 -o "$f" "https://github.com/mnaoumov/obsidian-embed-html/releases/latest/download/$f"; done
```
Windows（PowerShell，Win10 及以上自带 curl.exe）：
```powershell
$d = "<库根>\.obsidian\plugins\embed-html"; New-Item -ItemType Directory -Force $d | Out-Null; foreach ($f in "main.js","manifest.json","styles.css") { curl.exe -fL --retry 3 --retry-delay 2 -o "$d\$f" "https://github.com/mnaoumov/obsidian-embed-html/releases/latest/download/$f" }
```
检查：`main.js` 应该有几百 KB。**下载失败或文件只有几十字节**（国内网络常见）：删掉这个文件夹，跳过这一步，在第 6 步改让用户从插件市场装（见下）。

**4. 改两个配置文件**（都在 `<库根>/.obsidian/`，已存在就**合并**，不要整个覆盖）：
- `community-plugins.json`：是一个 JSON 数组。没有这个文件就新建，内容 `["embed-html"]`；有就把 `"embed-html"` 加进数组（已经有就不动）。
- `appearance.json`：是一个 JSON 对象。没有就新建 `{"enabledCssSnippets": ["kviz"]}`；有就在 `enabledCssSnippets` 数组里加上 `"kviz"`，其他字段原样保留。

**5. 加一个 CSS 片段**（让可视化笔记更宽）：新建 `<库根>/.obsidian/snippets/kviz.css`，内容：
```css
/* 知识可视化笔记：frontmatter 里写了 cssclasses: [kviz-wide] 的笔记会变宽 */
.kviz-wide { --file-line-width: 1150px; }
```

**6. 告诉用户还剩一步**（Obsidian 的安全开关，只能本人点，不要试图绕过）：
1. 打开 Obsidian（新建的库：左下角库名 → 管理库 → 打开本地文件夹作为库 → 选库根目录；已经开着的库：按 Cmd/Ctrl + R 重新加载）。
2. 设置 → 第三方插件 → 关闭受限模式 → 在已安装插件里打开 **Embed HTML**。
   （第 3 步没下载成功的：关闭受限模式后点“浏览”，搜索 “Embed HTML” → 安装 → 启用。）
3. 打开 `首页.md`，点进「矩阵变换」，拖滑块试试。

**7. 用户回来说“只看到链接”时**，按顺序排查：开的是不是第 1 步那个库根目录 → 受限模式关了没 → Embed HTML 开关开了没 → 设置 → 外观 → CSS 代码片段里 `kviz` 开了没 → Cmd/Ctrl + R 重新加载 → 插件是否显示“版本不兼容”（设置 → 关于 → 检查更新，升级 Obsidian）。

## 第一步：确认三件事

1. **知识点**：一页只讲一个概念。太大的（比如 Transformer）拆成几页，互相链接。
2. **领域**：线性代数、深度学习、电路……决定放进哪个子文件夹。
3. **笔记本位置**：放在第零步设置好的那个文件夹（里面有 `首页.md`）。找不到就问一句；还没设置过就先做第零步。

## 第二步：挑零件

读 `<技能目录>/components.md`，看哪个组件对得上。

- **有对得上的** → 用它，进第三步。
- **没有** → 先告诉用户“零件库里还没有这个组件”，然后二选一：
  - 用最接近的组件讲其中一部分；
  - 如果你能写代码、用户也同意，按 `components.md` 末尾的「新组件规范」写一个新组件，放进 `src/components/名字.js`，再运行 `python3 scripts/kviz.py build` 重新生成模板。
  - **不要**在单个页面里手写一大段私有可视化代码，这样的页面没法统一升级。

## 第三步：写配置（最重要的一步）

配置是一段 JSON：

```json
{
  "title": "知识点名字",
  "intuition": "一句话直觉，不用术语，让完全没学过的人也有画面感",
  "component": "组件名",
  "params": { "组件参数，见 components.md": "" },
  "tryThis": [
    { "label": "按钮上的字（动词开头）", "set": { "要改的参数": "" }, "say": "点完以后该注意什么、为什么会这样" }
  ],
  "points": ["3–5 条要点，每条一句话"]
}
```

写配置的规矩：

- **intuition**：一句话说清它“在干什么”，不是定义。
  好：“拿一个小窗口在图片上滑过去，每到一处就算一次加权和。” 坏：“卷积是一种线性运算。”
- **tryThis 3–5 个**，按从易到难排列。每个只改变一件事，`say` 要指出画面上该看哪里。
  - `set` 要把相关参数写全，避免受上一个按钮的影响（比如改填充时把步长也写上）。
  - `say` 里的每个数字都必须和页面实际算出来的一致。拿不准就自己算一遍，不要编。
- **公式**：`intuition`、`points`、`say` 里可以用 `$…$` 写 LaTeX，页面会排成真正的数学公式，例如 `"$T = 2\\pi\\sqrt{m/k}$"`。JSON 字符串里反斜杠要写两个（`\\pi`）。`title` 是纯文字。
- **数字**：`say` 里的数字照页面读数写，读数最多 4 位有效数字（比如 2.354、0.03987）。
- 必须是合法 JSON：不要结尾逗号，不要注释，引号用英文 `"`。

## 第四步：生成页面

二选一：

- **能运行 Python**：把配置存成 json，运行
  `python3 <技能目录>/scripts/kviz.py new <笔记本>/<领域>/<知识点>.html 配置.json`
- **不能运行 Python**：复制 `<技能目录>/template.html` 到 `<笔记本>/<领域>/<知识点>.html`，
  只替换 `<script type="application/json" id="kviz-config">` 和 `</script>` 之间的内容，`<title>` 改成知识点名。**零件库那一大段一个字都不要动。**

## 第五步：写配套笔记

在同一个文件夹写 `<知识点>.md`：

```markdown
---
领域: 线性代数
组件: matrix2d
tags: [知识可视化]
cssclasses: [kviz-wide]
---
# 矩阵变换

> （intuition 那句话）

![[矩阵变换.html|100%x900]]

## 要点
- （和配置里的 points 一致）

## 我的笔记
-

## 相关
- [[相关知识点]]
```

`100%x900` 是宽 × 高，按组件参考：`func` 800，`calculus` / `unitcircle` / `matrix2d` 950，`incline` / `shm` / `conv2d` 1000，`motion` 1150。`cssclasses: [kviz-wide]` 让这条笔记变宽，需要库里启用了 `kviz` 这个 CSS 片段（.obsidian/snippets/kviz.css）。然后在笔记本根目录的 `首页.md` 里，把它加到对应领域下面。

## 第六步：自查

- 能运行 Python 且装了 playwright：`python3 <技能目录>/scripts/kviz.py check 页面.html`，会报错误并截图；看一眼截图。
- 不能运行：请用户双击打开 html 看一眼。页面上出现红色错误框，就按框里的提示修配置。
- 对照 `say` 里的数字和页面读数，确认一致。

交付时告诉用户：文件放在哪、在 Obsidian 里打开哪条笔记、建议先点哪个“试试看”。

---

## 升级零件库

改了 `src/` 后：
1. `python3 scripts/kviz.py build`（重新生成模板）
2. `python3 scripts/kviz.py update <笔记本>`（把所有旧页面的零件库换成新版，配置不动）
