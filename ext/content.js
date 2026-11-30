console.log('[GHZ] content v0.6.0 已注入');

/**
 * 内容脚本 v0.4.0
 *
 * 新增：
 *   1. 三态显示：off / dual（双语对照）/ zh（仅译文）
 *   2. 表格单元格紧凑排版，避免表格被撑高
 *
 * 仅译文的实现：渲染时把原文包进 <span class="ghz-orig">，
 * 切换模式只改 body 上的 class，不动 DOM。
 */
(() => {
  const CONFIG = { concurrency: 3, maxChars: 1800, bootDelay: 800 };
  const MODE_KEY = 'ghz:mode';   // 'off' | 'dual' | 'zh'

  // ─────────── 样式 ───────────
  const style = document.createElement('style');
  style.textContent = `
    .ghz-zh{display:block;margin-top:.45em;padding-left:.7em;
      border-left:3px solid rgba(88,166,255,.45);color:#57606a;
      font-size:.94em;line-height:1.75;word-break:break-word}
    .ghz-zh img.emoji{width:1em;height:1em;vertical-align:-.15em}
    .ghz-zh code{font-size:.92em;padding:.1em .3em;border-radius:4px;background:rgba(175,184,193,.2)}

    /* 表格/表头里更紧凑，避免把表格撑高一倍 */
    td .ghz-zh, th .ghz-zh{
      margin-top:.15em;padding-left:0;border-left:none;
      font-size:.86em;line-height:1.45;color:#6e7781;font-weight:normal;
    }
    th .ghz-zh{text-align:center}

    /* 仅译文模式：只隐藏原文，译文照常显示 */
    body.ghz-mode-zh .ghz-orig{display:none}
    body.ghz-mode-zh .ghz-zh{margin-top:0;padding-left:0;border-left:none;color:inherit;font-size:inherit}

    /* 官方中文版提示条 */
    .ghz-banner{
      display:flex;gap:10px;align-items:center;flex-wrap:wrap;
      margin:0 0 14px;padding:9px 14px;font-size:13px;
      border:1px solid var(--borderColor-muted,#d0d7de);border-radius:6px;
      background:var(--bgColor-muted,#f6f8fa);color:var(--fgColor-default,#1f2328);
    }
    .ghz-banner .ghz-banner-text{flex:1;min-width:200px}
    .ghz-banner a{color:var(--fgColor-accent,#0969da);text-decoration:none}
    .ghz-banner a:hover{text-decoration:underline}
    .ghz-banner button{
      padding:3px 10px;font-size:12px;cursor:pointer;
      border:1px solid var(--borderColor-muted,#d0d7de);border-radius:6px;
      background:var(--bgColor-default,#fff);color:inherit;
    }
    .ghz-banner button:hover{border-color:var(--fgColor-accent,#0969da);color:var(--fgColor-accent,#0969da)}

    @media(prefers-color-scheme:dark){
      .ghz-zh{color:#8b949e;border-left-color:rgba(88,166,255,.35)}
      td .ghz-zh, th .ghz-zh{color:#8b949e}
      .ghz-banner{background:#161b22;border-color:#30363d;color:#e6edf3}
      .ghz-banner button{background:#0d1117;border-color:#30363d}
    }
  `;
  document.head.appendChild(style);

  // ─────────── 页面识别 ───────────
  const RESERVED_FIRST = new Set([
    'settings', 'notifications', 'explore', 'trending', 'marketplace', 'sponsors',
    'features', 'topics', 'collections', 'events', 'pricing', 'login', 'join', 'signup',
    'organizations', 'orgs', 'users', 'site', 'about', 'contact', 'security', 'apps',
    'codespaces', 'copilot', 'enterprise', 'team', 'solutions', 'resources',
    'customer-stories', 'readme', 'logos', 'search', 'dashboard', 'issues', 'pulls',
    'account', 'logout', 'sessions', 'stars', 'watching', 'gist', 'gists',
    'blog', 'changelog', 'community', 'education', 'mobile', 'open-source', 'nonprofit',
    'partners', 'press', 'privacy', 'terms', 'site-policy', 'new', 'import',
  ]);

  function isRepoHome() {
    const m = location.pathname.match(/^\/([^/]+)\/([^/]+)\/?$/);
    if (!m) return false;
    if (RESERVED_FIRST.has(m[1].toLowerCase())) return false;
    return true;
  }

  // ─────────── 占位符 ───────────
  const isProtectable = (w) => {
    if (w.length < 2) return false;
    const upper = (w.match(/[A-Z]/g) || []).length;
    const lower = (w.match(/[a-z]/g) || []).length;
    if (upper === 0) return false;
    if (lower === 0 && upper >= 2) return true;
    if (upper >= 2) return true;
    if (/^[A-Z][A-Za-z]*\d/.test(w)) return true;
    if (/^[A-Z][A-Za-z0-9]*[-/][A-Za-z0-9-]+$/.test(w)) return true;
    return false;
  };

  const TOKEN_RE = /[A-Za-z][A-Za-z0-9_\-./]*/g;
  const EMOJI_RE = /\p{Extended_Pictographic}(?:\uFE0F|\u200D\p{Extended_Pictographic})*/gu;

  const pushSlot = (v, slots, node) => {
    const at = slots.findIndex((s) => s.text === v);
    if (at >= 0) return '⟦' + at + '⟧';
    slots.push({ text: v, node: node || null });
    return '⟦' + (slots.length - 1) + '⟧';
  };

  const protect = (text, slots) => {
    const withEmoji = text.replace(EMOJI_RE, (m) => pushSlot(m, slots));
    return withEmoji.replace(TOKEN_RE, (w) => {
      if (!isProtectable(w)) return w;
      return pushSlot(w, slots);
    });
  };

  // ─────────── 提取 ───────────
  const extract = (el, asHeading) => {
    const slots = [];
    let out = '';
    const walk = (node) => {
      if (node.nodeType === 3) { out += protect(node.nodeValue, slots); return; }
      if (node.nodeType !== 1) return;
      const tag = node.tagName;

      if (tag === 'PRE') { out += ' '; return; }

      if (tag === 'CODE' || tag === 'KBD' || tag === 'SAMP') {
        const t = node.textContent.trim();
        if (!t) return;
        out += pushSlot(t, slots, node.cloneNode(true));
        return;
      }

      if (tag === 'IMG') {
        const src = node.getAttribute('src') || '';
        const alt = (node.getAttribute('alt') || '').trim();
        let v = '';
        const codeMatch = src.match(/emoji\/unicode\/([0-9a-f]+)/i);
        if (codeMatch) {
          try { v = String.fromCodePoint(parseInt(codeMatch[1], 16)); } catch (e) { v = ''; }
        }
        if (!v) v = alt.slice(0, 40);
        if (v) { out += pushSlot(v, slots, node.cloneNode(true)); return; }
        out += ' ';
        return;
      }

      // 链接：整段保留节点，否则译文里的链接点不了
      if (tag === 'A') {
        const t = node.textContent.trim();
        const href = node.getAttribute('href') || '';
        // 只处理短链接文字（长文本可能包着整段，交给子节点递归）
        if (t && t.length <= 80 && href && !href.startsWith('#')) {
          out += pushSlot(t, slots, node.cloneNode(true));
          return;
        }
        for (const c of node.childNodes) walk(c);
        return;
      }

      // 行内格式：保留节点，让粗体/斜体/删除线在译文里还在
      // 例外：标题模式（如 <li><strong>问题？</strong></li>）下当普通文字，否则整个标题会被包成一个占位符
      if (!asHeading && (tag === 'STRONG' || tag === 'B' || tag === 'EM' || tag === 'I' || tag === 'DEL' || tag === 'S')) {
        const t = node.textContent.trim();
        if (t && t.length <= 60) {
          out += pushSlot(t, slots, node.cloneNode(true));
          return;
        }
        for (const c of node.childNodes) walk(c);
        return;
      }

      if (tag === 'BR' || tag === 'HR' || tag === 'SVG' || tag === 'MATH') { out += ' '; return; }
      if (tag === 'SCRIPT' || tag === 'STYLE') return;
      for (const c of node.childNodes) walk(c);
    };
    walk(el);
    return { template: out.replace(/\s+/g, ' ').trim(), slots };
  };

  // ─────────── 通信 ───────────
  const send = (msg) =>
    new Promise((resolve, reject) => {
      try {
        chrome.runtime.sendMessage(msg, (res) => {
          if (chrome.runtime.lastError) return reject(new Error(chrome.runtime.lastError.message));
          if (!res) return reject(new Error('后台无响应'));
          resolve(res);
        });
      } catch (e) { reject(e); }
    });

  const translate = async (text, context, skipCache) => {
    const res = await send({ type: 'translate', text, context, skipCache });
    if (!res.ok) throw new Error(res.error);
    return res;
  };

  const phIndexes = (out) => {
    const found = new Set();
    const re = /⟦(\d+)⟧/g;
    let m;
    while ((m = re.exec(out))) found.add(Number(m[1]));
    return found;
  };
  const placeholdersAlive = (out, slots) => {
    const found = phIndexes(out);
    for (let i = 0; i < slots.length; i++) if (!found.has(i)) return false;
    for (const i of found) if (i >= slots.length) return false;
    return true;
  };

  // ─────────── 渲染 ───────────
  const buildZh = (zh, slots) => {
    const span = document.createElement('span');
    span.className = 'ghz-zh';
    span.lang = 'zh-CN';
    const re = /⟦(\d+)⟧/g;
    let last = 0;
    let m;
    while ((m = re.exec(zh))) {
      if (m.index > last) span.appendChild(document.createTextNode(zh.slice(last, m.index)));
      const slot = slots[Number(m[1])];
      if (slot) {
        if (slot.node) span.appendChild(slot.node.cloneNode(true));
        else span.appendChild(document.createTextNode(slot.text));
      }
      last = m.index + m[0].length;
    }
    if (last < zh.length) span.appendChild(document.createTextNode(zh.slice(last)));
    return span;
  };

  const render = (el, zh, slots) => {
    el.dataset.ghzDone = '1';
    // 原文包进 .ghz-orig，便于「仅译文」模式整体隐藏
    if (!el.querySelector(':scope > .ghz-orig')) {
      const wrapper = document.createElement('span');
      wrapper.className = 'ghz-orig';
      while (el.firstChild) wrapper.appendChild(el.firstChild);
      el.appendChild(wrapper);
    }
    el.appendChild(buildZh(zh, slots));
  };

  // ─────────── 官方中文版检测 ───────────
  // 在 README 里找指向中文自述的链接。命中就不自动翻译，让用户自己选。
  const ZH_README_RE = /(readme[^/]*(zh[-_]?cn|zh[-_]?hans|chinese|_cn\b)|\.\/?zh[-_]?cn\/readme)/i;

  function findZhReadme(root) {
    for (const a of root.querySelectorAll('a[href]')) {
      const href = a.getAttribute('href') || '';
      if (!/readme/i.test(href) && !/readme/i.test(a.textContent || '')) continue;
      if (ZH_README_RE.test(href) || /(简体中文|中文版|Chinese)/i.test((a.textContent || '').trim())) {
        return { href: a.href, label: (a.textContent || '中文版').trim().slice(0, 40) };
      }
    }
    return null;
  }

  function showZhBanner(root, found, onTranslate) {
    if (document.querySelector('.ghz-banner')) return;
    const bar = document.createElement('div');
    bar.className = 'ghz-banner';

    const text = document.createElement('span');
    text.className = 'ghz-banner-text';
    text.textContent = '此仓库提供了官方中文版自述文件，直接看它比机器翻译更准。';

    const link = document.createElement('a');
    link.href = found.href;
    link.target = '_blank';
    link.rel = 'noopener';
    link.textContent = '查看「' + found.label + '」';

    const go = document.createElement('button');
    go.textContent = '仍然机器翻译';
    go.addEventListener('click', () => {
      bar.remove();
      onTranslate();
    });

    const close = document.createElement('button');
    close.textContent = '忽略';
    close.title = '本次不提示';
    close.addEventListener('click', () => bar.remove());

    bar.append(text, link, go, close);
    root.parentElement.insertBefore(bar, root);
  }

  // ─────────── 模式 ───────────
  const applyMode = (mode) => {
    document.body.classList.toggle('ghz-mode-zh', mode === 'zh');
  };

  const getMode = async () => {
    try {
      const got = await chrome.storage.local.get(MODE_KEY);
      const v = got[MODE_KEY];
      return v === 'off' || v === 'zh' ? v : 'dual';
    } catch (e) {
      return 'dual';
    }
  };

  // ─────────── 自检 ───────────
  const auditPage = () => {
    const bad = [...document.querySelectorAll('.ghz-zh')].filter((e) => /\u27E6/.test(e.textContent));
    if (bad.length) {
      console.error(
        `%c[GHZ] ⚠️ 自检失败：${bad.length} 处译文残留占位符（已用红框标出）`,
        'color:#fff;background:#c00;font-weight:bold;padding:2px 6px'
      );
      bad.forEach((e) => { e.style.outline = '2px solid #c00'; });
    } else {
      console.log('%c[GHZ] ✅ 自检通过：全页无占位符残留', 'color:#0a7');
    }
    return bad.length;
  };

  const clearAll = () => {
    document.querySelectorAll('.ghz-zh').forEach((e) => e.remove());
    document.querySelectorAll('.ghz-orig').forEach((w) => {
      const parent = w.parentElement;
      if (!parent) return;
      while (w.firstChild) parent.insertBefore(w.firstChild, w);
      w.remove();
    });
    document.querySelectorAll('[data-ghz-done]').forEach((e) => { delete e.dataset.ghzDone; });
    document.body.classList.remove('ghz-mode-zh');
    console.log('[GHZ] 已清除页面译文');
  };

  // ─────────── 主流程 ───────────
  let running = false;
  let skipZhCheck = false;  // 用户选择了「仍然机器翻译」

  async function run(skipCache) {
    if (running) return;
    if (!isRepoHome()) return;

    const mode = await getMode();
    applyMode(mode);
    if (mode === 'off') { console.log('[GHZ] 已关闭，跳过'); return; }

    const root = document.querySelector('#readme article.markdown-body')
      || document.querySelector('article.markdown-body');
    if (!root) return;

    // 已有官方中文版：不自动翻，给出选择（右键「重新翻译」可强制跳过此检查）
    if (!skipCache && !skipZhCheck) {
      const found = findZhReadme(root);
      if (found) {
        console.log('[GHZ] 检测到官方中文版：' + found.href + '（未自动翻译）');
        showZhBanner(root, found, () => { skipZhCheck = true; run(false); });
        return;
      }
    }

    running = true;

    const units = [];
    let skippedNumeric = 0;
    let heading = '';   // 当前所在章节标题，作为翻译上下文
    let prevPlain = '';  // 上一段的可读原文（标题检测不到时的兜底）

    for (const el of root.querySelectorAll('p, h1, h2, h3, h4, h5, h6, li, td, th, li > strong, li > b')) {
      if (el.dataset.ghzDone) continue;
      if (/^(STRONG|B)$/.test(el.tagName)) {
        const li = el.parentElement;
        if (li && li.textContent.trim() === el.textContent.trim()) continue; // li 只有这段粗体 → 由 li 本身处理
      }
      if (el.querySelector('p, h1, h2, h3, h4, h5, h6, li, ul, ol, table, blockquote, pre')) continue;
      if (el.closest('pre')) continue;
      // ── 标题判定（必须在 extract 之前：标题要按纯文本提取）──
      // 1) h1-h6
      // 2) 纯粗体的 li（很多 README 用 <li><strong>问题？</strong></li> 当小标题）
      // 3) 独立的 strong / b
      let isHeading = /^H[1-6]$/.test(el.tagName) || /^(STRONG|B)$/.test(el.tagName);
      if (!isHeading && el.tagName === 'LI') {
        const inner = el.querySelector(':scope > strong, :scope > b');
        if (inner && el.textContent.trim() === inner.textContent.trim()) isHeading = true;
      }

      const { template, slots } = extract(el, isHeading);
      if (!template) continue;
      if (/[\u4e00-\u9fff]/.test(template)) continue;
      const prose = template.replace(/⟦\d+⟧/g, '').trim();
      if (prose.length < 3) continue;
      if (/^[\d.,\s+~]+$/.test(prose)) { skippedNumeric++; continue; }
      if (/^[\d.,\s+~]*(MB\/s|GB\/s|KB\/s|MB|GB|KB|ms|ns|%)?$/i.test(prose)) { skippedNumeric++; continue; }
      if (template.length > CONFIG.maxChars) continue;

      // 标题文本只取纯文字：GitHub 会把徽章 <img> 渲染进 <h2>，
      // 直接还原占位符会得到「Artify Build Status 0.5.1」这种垃圾上下文。
      const plain = template.replace(/⟦\d+⟧/g, ' ').replace(/\s+/g, ' ').trim();

      const context = isHeading ? '' : (heading || prevPlain).slice(0, 200);
      units.push({ el, template, slots, context });
      if (isHeading && plain) heading = plain;
      prevPlain = plain;
    }

    if (!units.length) { running = false; return; }
    console.log(`[GHZ] ${units.length} 段待翻译${skippedNumeric ? `（跳过 ${skippedNumeric} 个纯数字单元格）` : ''}${skipCache ? ' · 强制重翻模式' : ''}`);

    // ── 诊断：上下文到底有没有拿到 ──
    const withCtx = units.filter((u) => u.context).length;
    const headingCount = units.filter((u) => /^H[1-6]$/.test(u.el.tagName) || /^(STRONG|B)$/.test(u.el.tagName)).length;
    console.log(
      `[GHZ] 诊断：标题单元 ${headingCount} 个 | 带上下文的段落 ${withCtx}/${units.length} | li>strong 命中 ${document.querySelectorAll('li > strong, li > b').length} 个`
    );
    console.log('[GHZ] 前 3 段上下文预览：', units.slice(0, 3).map((u) => ({
      文本: u.template.slice(0, 34),
      标签: u.el.tagName,
      上下文: (u.context || '(空)').slice(0, 40),
    })));

    let ok = 0, hit = 0, fail = 0, phBad = 0, idx = 0;
    const errors = [];

    const worker = async () => {
      while (idx < units.length) {
        const u = units[idx++];
        try {
          let r = await translate(u.template, u.context, skipCache);
          if (!placeholdersAlive(r.text, u.slots)) {
            r = await translate(u.template, u.context, skipCache);
            if (!placeholdersAlive(r.text, u.slots)) { phBad++; continue; }
          }
          render(u.el, r.text, u.slots);
          ok++;
          if (r.cached) hit++;
        } catch (e) {
          fail++;
          if (errors.length < 3) errors.push(e.message);
        }
      }
    };

    const t0 = performance.now();
    await Promise.all(Array.from({ length: CONFIG.concurrency }, worker));
    const sec = ((performance.now() - t0) / 1000).toFixed(1);

    console.log(
      `[GHZ] 完成：${ok} 成功（其中 ${hit} 段命中缓存）/ ${fail} 失败 / ${phBad} 占位符未过，${sec}s`,
      'color:#0a7;font-weight:bold'
    );
    if (errors.length) console.log('[GHZ] 错误示例：', errors);
    auditPage();
    running = false;
  }

  // ─────────── 监听 ───────────
  // 右键菜单触发：清掉现有译文，忽略缓存重翻
  chrome.runtime.onMessage.addListener((msg) => {
    if (!msg || msg.type !== 'forceRefresh') return;
    if (running) { console.log('[GHZ] 正在翻译中，等它跑完再试'); return; }
    console.log('[GHZ] 强制重翻：清除现有译文并绕过缓存');
    clearAll();
    setTimeout(() => run(true), 120);
  });

  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== 'local') return;

    if (changes[MODE_KEY]) {
      const mode = changes[MODE_KEY].newValue;
      if (mode === 'off') { clearAll(); return; }
      applyMode(mode);
      if (mode === 'dual' && !document.querySelector('.ghz-zh')) setTimeout(run, 100);
    }
  });

  setTimeout(run, CONFIG.bootDelay);
  ['turbo:load', 'turbo:render', 'pjax:end'].forEach((ev) =>
    document.addEventListener(ev, () => setTimeout(run, CONFIG.bootDelay))
  );
})();
