"""
把 lucide 官方字型裁剪成只含本專案用到的 61 個圖示。

【為什麼要裁】
  lucide.ttf 原始 733 KB（1638 個圖示），base64 後約 980 KB。
  小程式主包上限 2 MB，一個圖示字型吃掉一半不可接受。
  裁剪後只留 61 個 glyph，預期 < 20 KB。

【為什麼用 fontTools 而不是 svgtofont / ttf2woff2】
  那些工具是把 SVG 重新輪廓化成字型，但 lucide 的 SVG 是
  fill="none" stroke="currentColor" —— 描邊圖形，
  svgtofont 不會把 stroke 轉成 fill，產出的 glyph 是空白的。
  官方 lucide.ttf 已經是把每個圖示「填色化」後的字型，直接裁剪最可靠，
  而且保證與 lucide-react 0.546.0 視覺一致。

用法：
  uv run --with fonttools --python 3.12 scripts/subset-iconfont.py
"""

import json
import os
import sys

from fontTools import subset
from fontTools.ttLib import TTFont

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
FONT_SRC = os.path.join(ROOT, "node_modules/lucide-static/font/lucide.ttf")
FONT_INFO = os.path.join(ROOT, "node_modules/lucide-static/font/info.json")
GLYPHS_JSON = os.path.join(ROOT, "src/iconfont/glyphs.json")
OUT_TTF = os.path.join(ROOT, "src/iconfont/labelbuddy-icons.ttf")


def main() -> int:
    with open(FONT_INFO, encoding="utf-8") as fh:
        info = json.load(fh)
    with open(GLYPHS_JSON, encoding="utf-8") as fh:
        glyphs = json.load(fh)["glyphs"]

    codepoints = []
    missing = []
    resolved = {}
    for name, meta in glyphs.items():
        lucide_name = meta.get("lucide")
        if not lucide_name:
            missing.append(f"{name} (glyphs.json 缺 lucide 欄位)")
            continue
        entry = info.get(lucide_name)
        if entry is None:
            missing.append(f"{name} -> {lucide_name} (字型無此 glyph)")
            continue
        cp = int(entry["unicode"].replace("&#", "").replace(";", ""))
        codepoints.append(cp)
        resolved[name] = {"lucide": lucide_name, "codepoint": cp, "hex": f"{cp:04x}"}

    if missing:
        print("[subset-iconfont] 以下圖示無法解析：", file=sys.stderr)
        for m in missing:
            print("  - " + m, file=sys.stderr)
        return 1

    print(f"[subset-iconfont] 解析到 {len(codepoints)} 個碼位")

    font = TTFont(FONT_SRC)
    opts = subset.Options()
    opts.layout_features = []
    opts.name_IDs = ["*"]
    opts.notdef_outline = True
    opts.recalc_bounds = True
    opts.drop_tables += ["DSIG"]
    sub = subset.Subsetter(options=opts)
    sub.populate(unicodes=codepoints)
    sub.subset(font)
    font.save(OUT_TTF)
    font.close()

    size = os.path.getsize(OUT_TTF)
    print(f"[subset-iconfont] 已產出 {OUT_TTF}（{size / 1024:.1f} KB）")

    # 把解析後的碼位寫回 glyphs.json，讓 build-iconfont.mjs 用同一份真相
    for name, meta in glyphs.items():
        meta.update(resolved[name])
    with open(GLYPHS_JSON, "w", encoding="utf-8") as fh:
        json.dump({"glyphs": glyphs}, fh, ensure_ascii=False, indent=2)
    print("[subset-iconfont] 已更新 src/iconfont/glyphs.json（含實際碼位）")
    return 0


if __name__ == "__main__":
    sys.exit(main())
