#!/usr/bin/env python3
"""
从真实 GitHub 页面里挖出所有「UI 文本」，为硬编码词库打底。

区分三类：
  UI   —— 导航、按钮、菜单、标签，应该翻译
  正文 —— .markdown-body 里的内容，这一版不碰
  禁译 —— input/textarea 里的值、用户名、仓库名，绝对不能碰
"""
import os
import re
import sys
from html.parser import HTMLParser

BASE = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(BASE, "samples", "pcileech.html")

# 容器级禁译（子树整个跳过）
SKIP_TAGS = {"script", "style", "svg", "template", "noscript", "code", "pre", "kbd", "samp"}
SKIP_CLASS = re.compile(r"markdown-body|blob-code|diff-|CodeMirror|monaco", re.I)
# 用户名 / 仓库名之类：挂了这些 class 的元素不翻
SKIP_TEXT_PARENT = re.compile(r"author|user-mention|actor|owner|repo-name|login", re.I)

VOID = {"area","base","br","col","embed","hr","img","input","link","meta","source","track","wbr","path"}


class Collector(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.stack = []          # [(tag, class_str)]
        self.items = []          # (kind, text, context)
        self.skip_depth = 0

    def in_skip(self):
        if self.skip_depth:
            return True
        for tag, cls in self.stack:
            if tag in SKIP_TAGS:
                return True
            if cls and SKIP_CLASS.search(cls):
                return True
        return False

    def handle_starttag(self, tag, attrs):
        d = dict(attrs)
        cls = d.get("class", "") or ""
        if tag not in VOID:
            self.stack.append((tag, cls))
        if tag == "input" or tag == "textarea":
            # 输入框永久禁译
            self.items.append(("禁译", "", "input"))

    def handle_endtag(self, tag):
        if tag in VOID:
            return
        for i in range(len(self.stack) - 1, -1, -1):
            if self.stack[i][0] == tag:
                del self.stack[i:]
                break

    def handle_data(self, data):
        t = " ".join(data.split())
        if not t or len(t) > 120:
            return
        if self.in_skip():
            return
        if not self.stack:
            return
        tag, cls = self.stack[-1]
        if tag in ("input", "textarea", "option") or SKIP_TEXT_PARENT.search(cls):
            self.items.append(("禁译", t, tag))
            return
        # 判断是否在 markdown 正文里
        md = any(c and "markdown-body" in c for _, c in self.stack)
        kind = "正文" if md else "UI"
        ctx = f"{tag}.{cls.split()[0] if cls else ''}"
        self.items.append((kind, t, ctx))


def main():
    html = open(SRC, encoding="utf-8").read()
    p = Collector()
    p.feed(html)

    ui, body, bad = {}, {}, {}
    for kind, t, ctx in p.items:
        bucket = ui if kind == "UI" else body if kind == "正文" else bad
        bucket.setdefault(t, 0)
        bucket[t] += 1

    print(f"UI 文本 {len(ui)} 种 | 正文 {len(body)} 种 | 禁译 {len(bad)} 种\n")

    print("=" * 70)
    print("UI 文本（去重，按出现次数）")
    print("=" * 70)
    for t, n in sorted(ui.items(), key=lambda x: -x[1]):
        print(f"  {n:2d}  {t}")

    print("\n" + "=" * 70)
    print("禁译样本（前 30）")
    print("=" * 70)
    for t, n in sorted(bad.items(), key=lambda x: -x[1])[:30]:
        print(f"  {n:2d}  {t}")

    with open(os.path.join(BASE, "ui-texts.txt"), "w", encoding="utf-8") as f:
        for t in sorted(ui):
            f.write(t + "\n")
    print(f"\n→ 已写出 proto/ui-texts.txt（{len(ui)} 行）")


if __name__ == "__main__":
    main()
