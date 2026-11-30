#!/usr/bin/env python3
"""
拆开 Safari webarchive，取出主 HTML，并做初步结构探查。
webarchive 本质是 plist：WebMainResource + WebSubresources
"""
import glob
import gzip
import os
import plistlib
import re
import sys

BASE = os.path.dirname(os.path.abspath(__file__))
src = glob.glob(os.path.join(BASE, "..", "*.webarchive"))
if not src:
    sys.exit("没找到 .webarchive")
path = src[0]
print("文件:", os.path.basename(path), f"({os.path.getsize(path)/1e6:.1f} MB)")

with open(path, "rb") as f:
    archive = plistlib.load(f)

print("顶层键:", list(archive.keys()))
main = archive["WebMainResource"]
print("主资源 MIME:", main.get("WebResourceMIMEType"))
print("主资源 URL :", main.get("WebResourceURL"))
raw = main["WebResourceData"]
print("原始字节:", len(raw), "| 前 4 字节:", raw[:4])

html = gzip.decompress(raw) if raw[:2] == b"\x1f\x8b" else raw
html = html.decode("utf-8", errors="replace")
print("解码后大小:", len(html))

subs = archive.get("WebSubresources", [])
print("子资源数:", len(subs))
mimes = {}
for s in subs:
    m = (s.get("WebResourceMIMEType") or "?").split(";")[0]
    mimes[m] = mimes.get(m, 0) + 1
print("子资源类型:", dict(sorted(mimes.items(), key=lambda x: -x[1])[:8]))

out = os.path.join(BASE, "samples", "pcileech.html")
with open(out, "w", encoding="utf-8") as f:
    f.write(html)
print("\n已写出:", out)

print("\n" + "=" * 60)
print("初步结构探查")
print("=" * 60)
print("标题:", (re.search(r"<title>(.*?)</title>", html, re.S) or [None, "?"])[1][:120])

checks = {
    "embeddedData 出现": html.count("embeddedData"),
    "react-app.embeddedData": html.count('data-target="react-app.embeddedData"'),
    "markdown-body 出现": html.count("markdown-body"),
    "<pre 数量": len(re.findall(r"<pre\b", html)),
    "<code 数量": len(re.findall(r"<code\b", html)),
    "blob-code 出现": html.count("blob-code"),
    "highlight 出现": html.count("highlight"),
    "readme 容器": html.count('id="readme"'),
    'three-backticks ```': html.count("```"),
    'data-testid="readme"': html.count('data-testid="readme"'),
}
for k, v in checks.items():
    print(f"  {k:28} {v}")

# 找所有 script[type=application/json]
for m in re.finditer(r'<script[^>]*type="application/json"[^>]*>', html):
    print("  JSON script 属性:", m.group(0)[:150].replace("\n", " "))
