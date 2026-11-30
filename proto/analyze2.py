import json, os, re
from html.parser import HTMLParser

BASE=os.path.dirname(os.path.abspath(__file__))
EXACT=set(json.load(open(os.path.join(BASE,'..','docs','wordbook.zh.json'),encoding='utf-8'))['exact'])
SRC=os.path.join(BASE,'samples','pcileech.html')
VOID={"area","base","br","col","embed","hr","img","input","link","meta","source","track","wbr"}
SKIP={"script","style","svg","template","noscript","code","pre","kbd","samp"}

class N:
    __slots__=("tag","attrs","kids","parent")
    def __init__(s,t,a,p=None): s.tag=t; s.attrs=a; s.kids=[]; s.parent=p

class B(HTMLParser):
    def __init__(s):
        super().__init__(convert_charrefs=True)
        s.root=N("#root",{}); s.cur=s.root; s.texts=[]
    def handle_starttag(s,t,attrs):
        d={}
        for k,v in attrs: d.setdefault(k,v or "")
        n=N(t,d,s.cur); s.cur.kids.append(n)
        if t not in VOID: s.cur=n
    def handle_endtag(s,t):
        if t in VOID: return
        n=s.cur
        while n is not None and n.tag!=t: n=n.parent
        if n is not None and n.parent is not None: s.cur=n.parent
    def handle_data(s,d):
        if d.strip(): s.texts.append((d.strip(), s.cur))

def is_md(n):
    while n is not None:
        if 'markdown-body' in (n.attrs.get('class') or ''): return True
        n=n.parent
    return False

HASH=re.compile(r'^([A-Za-z0-9]+-module)_[A-Za-z0-9_-]{3,}_')
def sel_of(n):
    a=n.attrs
    if a.get('aria-label') and len(a['aria-label'])<80: return f'{n.tag}[aria-label="{a["aria-label"]}"]'
    if a.get('data-testid'): return f'[data-testid="{a["data-testid"]}"]'
    if a.get('role'): return f'{n.tag}[role="{a["role"]}"]'
    if a.get('itemprop'): return f'{n.tag}[itemprop="{a["itemprop"]}"]'
    cls=a.get('class','')
    if cls:
        first=cls.split()[0]; m=HASH.match(first)
        return f'[class*="{m.group(1) if m else first}"]'
    return ''

REGIONS=['header[aria-label="Global navigation menu"]','nav[aria-label="Repository"]',
 '[aria-label="Repository files"]','nav[aria-label="Breadcrumbs"]',
 '[class*="SidebarSection-module"]','[class*="OverviewSidebar-module"]','footer']
def covered(sel):
    for r in REGIONS:
        m=re.search(r'\[class\*="([^"]+)"\]',r)
        if m and m.group(1) in sel: return True
        if r==sel: return True
    return False

p=B(); p.feed(open(SRC,encoding='utf-8').read())

agg={}
for text, parent in p.texts:
    if text not in EXACT: continue
    if is_md(parent): continue
    # 向上找最近的有稳定标识的祖先
    cur=parent; anchor=None
    while cur is not None:
        s=sel_of(cur)
        if s and not s.startswith('<'):
            anchor=(cur,s); break
        cur=cur.parent
    if not anchor: continue
    node,sel=anchor
    if sel not in agg: agg[sel]={'n':0,'words':[]}
    agg[sel]['n']+=1
    agg[sel]['words'].append(text)

print("="*90)
print("按「最近有名容器」聚合：每个容器实际拥有的 UI 词数")
print("="*90)
for sel,v in sorted(agg.items(),key=lambda x:-x[1]['n'])[:30]:
    flag="已覆盖" if covered(sel) else "★未覆盖"
    print(f"  {v['n']:>2}  [{flag}] {sel}")
    if not covered(sel):
        print(f"        {', '.join(dict.fromkeys(v['words']))[:100]}")

print("\n"+"="*90)
print("data-testid 全清单（最稳的选择器来源）")
print("="*90)
tids={}
stack=[p.root]
while stack:
    n=stack.pop()
    if isinstance(n,str): continue
    t=n.attrs.get('data-testid')
    if t: tids[t]=tids.get(t,0)+1
    stack.extend(n.kids)
for k,v in sorted(tids.items(),key=lambda x:-x[1]):
    print(f"  {v:>2}  {k}")
