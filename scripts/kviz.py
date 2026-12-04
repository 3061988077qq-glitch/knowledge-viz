#!/usr/bin/env python3
"""kviz 小工具（可选，能跑 Python 的 agent 用；不能跑的直接复制 template.html 改配置块即可）

  python3 kviz.py build                      用 src/ 重新生成 template.html
  python3 kviz.py new  输出.html 配置.json    用配置生成一页（配置可用 - 从标准输入读）
  python3 kviz.py update 笔记本文件夹          把文件夹里所有 kviz 页面的零件库升级到当前版本（配置不动）
  python3 kviz.py check 页面.html [...] [--width 1000] [--dark]  无头浏览器打开，报错误并截图（需要 playwright）
"""
import argparse, json, re, sys, pathlib

ROOT = pathlib.Path(__file__).resolve().parent.parent
SRC = ROOT / "src"
TEMPLATE = ROOT / "template.html"
STYLE_RE = re.compile(r"<!-- KVIZ-STYLE-START -->.*?<!-- KVIZ-STYLE-END -->", re.S)
LIB_RE = re.compile(r"<!-- KVIZ-LIB-START -->.*?<!-- KVIZ-LIB-END -->", re.S)
CFG_RE = re.compile(r'(<script type="application/json" id="kviz-config">)(.*?)(</script>)', re.S)


def style_block():
    return "<!-- KVIZ-STYLE-START --><style>\n" + (SRC / "vendor/temml.css").read_text("utf-8") + "\n" + (SRC / "kviz.css").read_text("utf-8") + "</style><!-- KVIZ-STYLE-END -->"


def lib_block():
    files = [SRC / "vendor/temml.min.js", SRC / "vendor/expr-eval.min.js", SRC / "core.js"]
    files += sorted((SRC / "components").glob("*.js"))
    files += [SRC / "start.js"]
    chunks = []
    for path in files:
        code = re.sub(r"</script", lambda m: "<\\/" + m.group(0)[2:], path.read_text("utf-8"), flags=re.I)
        chunks.append(f"/* ==== {path.relative_to(ROOT).as_posix()} ==== */\n{code}\n")
    return "<!-- KVIZ-LIB-START --><script>\n" + "\n".join(chunks) + "</script><!-- KVIZ-LIB-END -->"


def build():
    page = (SRC / "template.src.html").read_text("utf-8")
    page = page.replace("<!-- KVIZ-STYLE -->", style_block()).replace("<!-- KVIZ-LIB -->", lib_block())
    TEMPLATE.write_text(page, "utf-8")
    print(f"已生成 {TEMPLATE}（{len(page.encode('utf-8'))/1024:.1f} KB）")


def new(out, cfg_path):
    cfg = json.load(sys.stdin if cfg_path == "-" else open(cfg_path, encoding="utf-8"))
    page = TEMPLATE.read_text("utf-8")
    body = "\n" + json.dumps(cfg, ensure_ascii=False, indent=2) + "\n"
    page = CFG_RE.sub(lambda m: m.group(1) + body + m.group(3), page, count=1)
    page = re.sub(r"<title>.*?</title>", f"<title>{cfg.get('title', '知识可视化')}</title>", page, count=1)
    pathlib.Path(out).parent.mkdir(parents=True, exist_ok=True)
    pathlib.Path(out).write_text(page, "utf-8")
    print(f"已写入 {out}")


def update(folder):
    n = 0
    for f in pathlib.Path(folder).rglob("*.html"):
        t = f.read_text("utf-8")
        if "KVIZ-LIB-START" not in t:
            continue
        t2 = LIB_RE.sub(lambda m: lib_block(), STYLE_RE.sub(lambda m: style_block(), t))
        if t2 != t:
            f.write_text(t2, "utf-8"); n += 1; print("升级", f)
    print(f"共升级 {n} 页")


def check(pages, width=1000, dark=False):
    try:
        from playwright.sync_api import sync_playwright
    except ImportError:
        print("缺少 Playwright，请安装：pip install playwright && playwright install chromium", file=sys.stderr)
        sys.exit(2)
    bad = 0
    with sync_playwright() as p:
        b = p.chromium.launch()
        for path in pages:
            pg = b.new_page(viewport={"width": width, "height": 800}, device_scale_factor=1, color_scheme="dark" if dark else "light")
            errs = []
            pg.on("pageerror", lambda e: errs.append(str(e)))
            pg.on("console", lambda m: errs.append(m.text) if m.type == "error" else None)
            try:
                pg.goto(pathlib.Path(path).resolve().as_uri())
                pg.wait_for_function("!!window.KViz")
                pg.wait_for_timeout(600)
            except Exception as e:
                errs.append(str(e))
            errs += pg.locator(".kv-error").all_inner_texts()
            shot = str(pathlib.Path(path).with_suffix(".check.png"))
            pg.screenshot(path=shot, full_page=True)
            print(("✗ " if errs else "✓ ") + path, "→", shot)
            for e in errs: print("   ", e)
            bad += bool(errs)
            pg.close()
        b.close()
    sys.exit(1 if bad else 0)


if __name__ == "__main__":
    a = sys.argv[1:]
    if not a: print(__doc__); sys.exit(0)
    if a[0] == "check":
        parser = argparse.ArgumentParser(description="检查 kviz 页面并截图")
        parser.add_argument("pages", nargs="+")
        parser.add_argument("--width", type=int, default=1000)
        parser.add_argument("--dark", action="store_true")
        args = parser.parse_args(a[1:])
        if args.width <= 0: parser.error("--width 必须为正整数")
        check(args.pages, args.width, args.dark)
    {"build": lambda: build(), "new": lambda: new(a[1], a[2]), "update": lambda: update(a[1])}[a[0]]()
