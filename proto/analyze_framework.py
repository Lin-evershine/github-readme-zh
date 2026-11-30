#!/usr/bin/env python3
"""
框架结构全量分析
从真实页面构建 DOM 树，找出：
  A. 所有「含 UI 文本」的容器，以及它们最稳定的选择器
  B. 哪些已经被当前 REGIONS 覆盖，哪些还漏着
  C. 页面里所有 aria-label / data-testid ——— 选择器的金矿
"""
import json
import os
import re
from html.parser import HTMLParser

BASE = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(BASE, "samples", "pcileech.html")
DICT = json.load(open(os.path.join(BASE, "..", "docs", "wordbook.zh.json"), encoding="utf-8"))
EXACT = set(DICT["exact"])

VOID = {"area","base","br","col","embed","hr","img","input","link","meta","source","track","wbr","path","circle","rect","g","use","defs"}
SKIP_TAGS = {"script", "style", "svg", "template", "noscript"}


class Node:
    __slots__ = ("tag", "attrs", "children", "parent")
    def __init__(self, tag, attrs, parent=None):
        self.tag = tag
        self.attrs = attrs
        self.children = []
        self.parent = parent


class Builder(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.root = Node("#root", {})
        self.cur = self.root

    def handle_starttag(self, tag, attrs):
        d = {}
        for k, v in attrs:
            d.setdefault(k, v if v is not None else "")
        node = Node(tag, d, self.cur)
        self.cur.children.append(node)
        if tag not in VOID:
            self.cur = node

    def handle_startendtag(self, tag, attrs):
        d = {}
        for k, v in attrs:
            d.setdefault(k, v if v is not None else "")
        self.cur.children.append(Node(tag, d, self.cur))

    def handle_endtag(self, tag):
        if tag in VOID:
            return
        n = self.cur
        while n is not None and n.tag != tag:
            n = n.parent
        if n is not None and n.parent is not None:
            self.cur = n.parent

    def handle_data(self, data):
        t = data
        if t.strip():
            self.cur.children.append(t)


def walk(node, fn):
    stack = [node]
    while stack:
        n = stack.pop()
        if isinstance(n, str):
            continue
        fn(n)
        stack.extend(reversed(n.children))


def texts_of(node, limit=4000):
    out = []
    stack = list(node.children)
    while stack:
        n = stack.pop()
        if isinstance(n, str):
            t = " ".join(n.split())
            if t:
                out.append(t)
                if len(out) > limit:
                    return out
        else:
            stack.extend(n.children)
    return out


def in_markdown(node):
    n = node
    while n is not None:
        cls = n.attrs.get("class", "") if isinstance(n, Node) else ""
        if cls and "markdown-body" in cls:
            return True
        n = n.parent if not isinstance(n, str) else None
    return False


HASHY = re.compile(r"^([A-Za-z0-9]+-module)_[A-Za-z0-9_-]{4,}_")


def class_prefix(cls):
    """把 SidebarSection-module_TOhNLG_sidebarSection → SidebarSection-module"""
    if not cls:
        return None
    first = cls.split()[0]
    m = HASHY.match(first)
    if m:
        return m.group(1)
    if re.match(r"^[a-z][a-z0-9-]*$", first):
        return first
    return first


def best_selector(node):
    a = node.attrs
    if a.get("aria-label"):
        return f'{node.tag}[aria-label="{a["aria-label"]}"]'
    if a.get("data-testid"):
        return f'[data-testid="{a["data-testid"]}"]'
    if a.get("role"):
        return f'{node.tag}[role="{a["role"]}"]'
    if a.get("itemprop"):
        return f'{node.tag}[itemprop="{a["itemprop"]}"]'
    if a.get("id") and not re.search(r"[0-9a-f]{8}", a["id"]):
        return f'#{a["id"]}'
    cp = class_prefix(a.get("class", ""))
    if cp:
        return f'[class*="{cp}"]'
    return f"<{node.tag}>"


REGIONS = [
    'header[aria-label="Global navigation menu"]',
    'nav[aria-label="Repository"]',
    '[aria-label="Repository files"]',
    'nav[aria-label="Breadcrumbs"]',
    '[class*="SidebarSection-module"]',
    '[class*="OverviewSidebar-module"]',
    'footer',
]


def covered(sel):
    for r in REGIONS:
        key = re.search(r'\[class\*="([^"]+)"\]', r)
        if key and key.group(1) in sel:
            return True
        if r == sel:
            return True
    return False


def main():
    html = open(SRC, encoding="utf-8").read()
    p = Builder()
    p.feed(html)

    hits = []
    def visit(node):
        if node.tag in SKIP_TAGS:
            return
        if in_markdown(node):
            return
        ts = texts_of(node, 300)
        if not ts:
            return
        matched = [t for t in ts if t in EXACT]
        if matched:
            hits.append((len(matched), node, matched))

    walk(p.root, visit)

    print("=" * 88)
    print("A. 含 UI 词库文本的容器（按命中数排序）")
    print("=" * 88)
    rows = {}
    for cnt, node, matched in hits:
        sel = best_selector(node)
        if sel in rows:
            continue
        rows[sel] = (cnt, matched, covered(sel))

    for sel, (cnt, matched, cov) in sorted(rows.items(), key=lambda x: -x[1][0])[:35]:
        flag = "已覆盖" if cov else "★未覆盖"
        print(f"  {cnt:>2}  [{flag}] {sel}")
        if not cov:
            print(f"       └ {', '.join(matched[:10])}")

    print("\n" + "=" * 88)
    print("B. 页面里所有 aria-label（去重，稳定选择器金矿）")
    print("=" * 88)
    labels = {}
    def collect(n):
        a = n.attrs.get("aria-label")
        if a:
            labels[a] = labels.get(a, 0) + 1
    walk(p.root, collect)
    for k, v in sorted(labels.items(), key=lambda x: -x[1]):
        if len(k) < 70:
            print(f"  {v:>2}  {k}")

    print("\n" + "=" * 88)
    print("C. 页面里所有 data-testid（去重）")
    print("=" * 88)
    tids = {}
    def collect_t(n):
        a = n.attrs.get("data-testid")
        if a:
            tids[a] = tids.get(a, 0) + 1
    walk(p.root, collect_t)
    for k, v in sorted(tids.items(), key=lambda x: -x[1]):
        print(f"  {v:>2}  {k}")


if __name__ == "__main__":
    main()
