#!/usr/bin/env python3
"""
候选词抽取原型 v0.1
修正 v0.0 的三个致命 bug：
  B1 复合词正则把句末句号吃进去了（framework. → 当复合词）
  B2 句首大写一律丢进噪音桶，把 Flask / Rust / Installation 这些真名词扔了
  B3 完全没利用 URL、文件名、仓库元数据（小写技术词 cargo/npm/vue 全靠这个）
"""
import re
import sys
import os
import json

FENCE = re.compile(r"```.*?```", re.S)
INLINE = re.compile(r"`([^`\n]+)`")
URL = re.compile(r"https?://[^\s)>\]]+")
MDLINK = re.compile(r"\[([^\]]*)\]\([^)]*\)")
# 修正：点号后必须跟字母，才算是复合词的一部分
TOKEN = re.compile(r"[A-Za-z][A-Za-z0-9_+-]*(?:\.[A-Za-z][A-Za-z0-9_+-]*)*")
FILENAME = re.compile(r"\b[A-Za-z][A-Za-z0-9_-]*\.(?:md|json|toml|ya?ml|txt|sh|py|rs|js|ts)\b")

LOWER_TECH = [
    "npm", "pip", "cargo", "cookie", "node", "docker", "yarn", "deno", "bun",
    "webpack", "vite", "git", "curl", "nginx", "redis", "postgres", "postgresql",
    "json", "yaml", "markdown", "api", "cli", "sdk", "wsgi", "asgi", "jinja",
    "werkzeug", "flask", "python", "typescript", "javascript", "rust", "vue",
    "react", "html", "css", "sql", "http", "jsx", "tsx", "ssr", "orm", "cdn",
    "jwt", "oauth", "repo", "fork", "merge", "rebase", "commit", "branch",
]

STOP = set("""
the a an this that these those it its we our you your they their he she his her
and or but if then else when while for with without from to of in on at by as
is are was were be been being has have had do does did can could may might should
would will shall must not no nor only just also very so such more most some any all
each every other another same different new old good bad big small fast slow
here there where what which who whom whose why how
use using used run runs running make makes made see also note read
install installs installation usage example examples require requires required
please via etc
""".split())

MARKERS = re.compile(r"^(#{1,6}|[-*+]|\d+\.|>|\|)")


def clean(text: str) -> str:
    text = FENCE.sub("\n", text)
    text = MDLINK.sub(r"\1", text)
    return text


def extract(text: str):
    body = clean(text)
    lines = body.splitlines()

    inline = sorted({m.strip() for m in INLINE.findall(body) if m.strip()})
    inline_set = set(inline)

    res = {
        "inline": inline,      # ① 行内代码：几乎必然保留
        "high": set(),         # ② 句中大写/驼峰/缩写/复合：高置信
        "mid": set(),          # ③ 行首或标题里的词：需裁决
        "file": set(),         # ④ 文件名
        "url": set(),          # ⑤ URL 路径里的词
    }

    for line in lines:
        stripped = line.strip()
        if not stripped:
            continue
        is_heading = bool(re.match(r"^#{1,6}\s", stripped))
        is_list = bool(MARKERS.match(stripped))

        first = True
        for m in TOKEN.finditer(line):
            tok = m.group(0)
            if len(tok) < 2 or tok in inline_set:
                first = False
                continue

            low = tok.lower()
            if low in STOP:
                first = False
                continue

            prefix = line[:m.start()]
            at_line_head = prefix.strip() == "" or bool(re.fullmatch(r"[#>*+\-\d.| ]*", prefix))

            kind = None
            if re.match(r"^[a-z]+[A-Z]", tok) or re.match(r"^[A-Z][a-z]+[A-Z]", tok):
                kind = "camel"
            elif re.match(r"^[A-Z]{2,6}$", tok):
                kind = "upper"
            elif re.search(r"[-.]", tok):
                kind = "compound"
            elif re.match(r"^[A-Z][a-z]+", tok):
                kind = "cap"
            elif FILENAME.fullmatch(tok):
                kind = "file"

            if kind == "file":
                res["file"].add(tok)
            elif kind:
                if at_line_head or is_heading or is_list:
                    res["mid"].add(tok)
                else:
                    res["high"].add(tok)
            first = False

        for fm in FILENAME.finditer(line):
            res["file"].add(fm.group(0))

    for m in URL.finditer(body):
        for seg in re.split(r"[/?#=&._-]", m.group(0)):
            if re.match(r"^[A-Za-z][A-Za-z0-9]{2,}$", seg) and seg.lower() not in STOP:
                res["url"].add(seg)

    low_body = body.lower()
    missed = sorted({
        w for w in LOWER_TECH
        if re.search(r"\b" + re.escape(w) + r"\b", low_body)
        and not any(w in c.lower() for c in inline)
        and w not in {x.lower() for x in res["high"] | res["mid"] | res["file"] | res["url"]}
    })

    return res, missed


def main():
    report = {}
    for path in sys.argv[1:]:
        text = open(path, encoding="utf-8", errors="replace").read()
        res, missed = extract(text)
        name = os.path.basename(path)
        total = sum(len(v) for v in res.values())
        print(f"\n{'='*62}\n{name}   候选合计 {total}\n{'='*62}")
        for key, label in [("inline", "① 行内代码（几乎必然保留）"),
                           ("high", "② 句中大写/驼峰/缩写/复合（高置信）"),
                           ("mid", "③ 行首·标题·列表（需裁决）"),
                           ("file", "④ 文件名"),
                           ("url", "⑤ URL 里的词")]:
            vals = sorted(res[key])
            if vals:
                print(f"\n{label} [{len(vals)}]")
                print("  " + ", ".join(vals[:30]) + (" ..." if len(vals) > 30 else ""))
        print(f"\n❌ 规则仍然漏网的小写技术词 [{len(missed)}]")
        print("   " + ", ".join(missed))
        report[name] = {k: sorted(v) for k, v in res.items()} | {"missed": missed, "total": total}

    out = os.path.join(os.path.dirname(os.path.abspath(__file__)), "report.json")
    json.dump(report, open(out, "w", encoding="utf-8"), ensure_ascii=False, indent=2)
    print(f"\n→ {out}")


if __name__ == "__main__":
    main()
