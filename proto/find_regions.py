#!/usr/bin/env python3
"""
从真实页面里找出「值得翻译的 UI 区域」——为位置限定式翻译准备选择器。

判据：landmark 元素（header/nav/aside/footer）、aria-label、role、以及 GitHub 特有的 class。
输出每个区域：选择器候选、文本量、其中有多少是词库里能命中的 UI 词。
"""
import json
import os
import re
from html.parser import HTMLParser

BASE = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(BASE, "samples", "pcileech.html")
DICT = json.load(open(os.path.join(BASE, "..", "docs", "wordbook.zh.json"), encoding="utf-8"))
EXACT = set(DICT["exact"])

VOID = {"area","base","br","col","embed","hr","img","input","link","meta","source","track","wbr","path"}


class RegionFinder(HTMLParser):
    """找出 landmark 元素，统计其中的文本与词库命中数。"""
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.stack = []      # [(tag, cls, aria, depth)]
        self.regions = []    # dict
        self.depth = 0
        self.cur = None

    def handle_starttag(self, tag, attrs):
        d = dict(attrs)
        cls = d.get("class", "") or ""
        aria = d.get("aria-label", "") or d.get("role", "") or ""
        if tag in VOID:
            return
        self.depth += 1
        landmark = tag in ("header", "nav", "aside", "footer", "main")
        if landmark or aria:
            sel = tag
            if cls:
                first = cls.split()[0]
                sel += "." + first
            if aria:
                sel += f'[aria-label="{aria}"]'
            self.cur = {"sel": sel, "tag": tag, "cls": cls, "aria": aria,
                        "depth": self.depth, "texts": [], "hits": 0}
            self.regions.append(self.cur)
        self.stack.append((tag, cls, aria))

    def handle_endtag(self, tag):
        if tag in VOID:
            return
        self.depth -= 1
        for i in range(len(self.stack) - 1, -1, -1):
            if self.stack[i][0] == tag:
                del self.stack[i:]
                break
        if self.cur and self.depth < self.cur["depth"]:
            self.cur = None

    def handle_data(self, data):
        t = " ".join(data.split())
        if not t or self.cur is None:
            return
        if self.cur["texts"] is not None and len(self.cur["texts"]) < 400:
            self.cur["texts"].append(t)
            if t in EXACT:
                self.cur["hits"] += 1


def main():
    html = open(SRC, encoding="utf-8").read()
    p = RegionFinder()
    p.feed(html)

    seen = set()
    rows = []
    for r in p.regions:
        if r["sel"] in seen:
            continue
        seen.add(r["sel"])
        rows.append(r)

    rows.sort(key=lambda r: -r["hits"])
    print(f"{'命中':>4}  {'文本数':>5}  选择器")
    print("-" * 78)
    for r in rows:
        if r["hits"] == 0 and len(r["texts"]) < 5:
            continue
        print(f"{r['hits']:>4}  {len(r['texts']):>5}  {r['sel']}")
        if r["hits"]:
            sample = [t for t in r["texts"] if t in EXACT][:8]
            print(f"       └ {', '.join(sample)}")

    print("\n" + "=" * 78)
    print("只有 aria-label / role 的区域（通常是最稳的选择器）")
    print("=" * 78)
    for r in rows:
        if r["aria"]:
            print(f"  {r['sel']:60} 命中 {r['hits']}, 文本 {len(r['texts'])}")


if __name__ == "__main__":
    main()
