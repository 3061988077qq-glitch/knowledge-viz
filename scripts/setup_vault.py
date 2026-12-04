#!/usr/bin/env python3
"""第一次使用：把一个文件夹设置成「知识可视化笔记本」，装好后在 Obsidian 里直接就能看到交互图。

  python3 setup_vault.py                    在「文稿/知识可视化笔记本」新建一个库
  python3 setup_vault.py <文件夹>            用指定文件夹；如果它在某个已有 Obsidian 库里，就装进那个库

会做的事（都可以重复运行，不会覆盖你已有的笔记）：
  1. 找到 Obsidian 库的根目录（有 .obsidian 的那层）；没有就新建一个库
  2. 下载开源插件 Embed HTML（作者 mnaoumov），让笔记里能直接显示交互页面
  3. 把插件写进启用列表，加一个 CSS 片段让可视化笔记更宽
  4. 拷入示例笔记（数学、微积分、物理、线性代数、深度学习）和首页
只用 Python 标准库，不用装任何东西。
"""
import json, pathlib, shutil, sys, time, urllib.request

PLUGIN_ID = "embed-html"
PLUGIN_REPO = "mnaoumov/obsidian-embed-html"
SKILL_DIR = pathlib.Path(__file__).resolve().parent.parent
SNIPPET = "/* 知识可视化笔记：frontmatter 里写了 cssclasses: [kviz-wide] 的笔记会变宽 */\n.kviz-wide { --file-line-width: 1150px; }\n"


def find_vault(target: pathlib.Path):
    for p in [target, *target.parents]:
        if (p / ".obsidian").is_dir():
            return p
    return None


def load_json(path, default):
    try:
        return json.loads(path.read_text("utf-8"))
    except Exception:
        return default


def save_json(path, data):
    path.write_text(json.dumps(data, ensure_ascii=False, indent=2), "utf-8")


def get(url, timeout=60, tries=4):
    req = urllib.request.Request(url, headers={"User-Agent": "kviz-setup"})
    for i in range(tries):
        try:
            with urllib.request.urlopen(req, timeout=timeout) as r:
                return r.read()
        except Exception:
            if i == tries - 1:
                raise
            print(f"  网络不稳，{2 * (i + 1)} 秒后重试……")
            time.sleep(2 * (i + 1))


def install_plugin(root: pathlib.Path):
    dest = root / ".obsidian" / "plugins" / PLUGIN_ID
    if (dest / "main.js").exists() and (dest / "manifest.json").exists():
        print("✓ 插件 Embed HTML 已经装过了")
        return True
    dest.mkdir(parents=True, exist_ok=True)
    try:
        base = f"https://github.com/{PLUGIN_REPO}/releases/latest/download/"
        for name in ("main.js", "manifest.json", "styles.css"):
            try:
                data = get(base + name, 180)
                if name == "main.js" and len(data) < 10_000:
                    raise RuntimeError("main.js 太小，下载不完整")
                (dest / name).write_bytes(data)
            except Exception:
                if name != "styles.css":
                    raise
        tag = "v" + json.loads((dest / "manifest.json").read_text("utf-8")).get("version", "?")
        need = json.loads((dest / "manifest.json").read_text("utf-8")).get("minAppVersion", "?")
        print(f"✓ 已下载插件 Embed HTML {tag}（需要 Obsidian {need} 或更新）")
        return True
    except Exception as e:
        shutil.rmtree(dest, ignore_errors=True)
        print(f"✗ 插件没下载下来（{e}）。GitHub 在部分网络下不稳定，没关系，换一种装法：")
        print("  Obsidian → 设置 → 第三方插件 → 关闭受限模式 → 社区插件市场“浏览” → 搜索 “Embed HTML” → 安装 → 启用。")
        return False


def main():
    target = pathlib.Path(sys.argv[1]).expanduser().resolve() if len(sys.argv) > 1 else pathlib.Path.home() / "Documents" / "知识可视化笔记本"
    target.mkdir(parents=True, exist_ok=True)
    root = find_vault(target)
    created = root is None
    if created:
        root = target
        (root / ".obsidian").mkdir()
        print(f"✓ 新建 Obsidian 库：{root}")
    else:
        print(f"✓ 找到已有的 Obsidian 库：{root}")
    notes = target if target != root else (root if created else root / "知识可视化")
    notes.mkdir(parents=True, exist_ok=True)
    obs = root / ".obsidian"

    ok = install_plugin(root)
    cp = load_json(obs / "community-plugins.json", [])
    if PLUGIN_ID not in cp:
        cp.append(PLUGIN_ID); save_json(obs / "community-plugins.json", cp)

    (obs / "snippets").mkdir(exist_ok=True)
    (obs / "snippets" / "kviz.css").write_text(SNIPPET, "utf-8")
    ap = load_json(obs / "appearance.json", {})
    if "kviz" not in ap.setdefault("enabledCssSnippets", []):
        ap["enabledCssSnippets"].append("kviz"); save_json(obs / "appearance.json", ap)
    print("✓ 已启用插件配置和 CSS 片段 kviz")

    copied = 0
    for src in (SKILL_DIR / "examples").rglob("*"):
        if src.is_file():
            dst = notes / src.relative_to(SKILL_DIR / "examples")
            if not dst.exists():
                dst.parent.mkdir(parents=True, exist_ok=True); shutil.copy2(src, dst); copied += 1
    print(f"✓ 示例笔记放在：{notes}（新拷入 {copied} 个文件）")

    print("\n—— 还剩一步，要你自己点（Obsidian 的安全开关，AI 不能替你点）——")
    if created:
        print(f"1. 打开 Obsidian → 左下角库名 → 管理库 → 打开本地文件夹作为库 → 选：{root}")
    else:
        print("1. 在 Obsidian 里打开这个库（已经开着的话按 Cmd/Ctrl + R 重新加载）")
    print("2. 设置 → 第三方插件 → 关闭受限模式；在已安装插件里打开 Embed HTML")
    print(f"3. 打开 {(notes / '首页.md').relative_to(root)}，点进「矩阵变换」，拖滑块试试")
    print("如果插件显示“版本不兼容”：设置 → 关于 → 检查更新，把 Obsidian 升到最新。")
    sys.exit(0 if ok else 2)


if __name__ == "__main__":
    main()
