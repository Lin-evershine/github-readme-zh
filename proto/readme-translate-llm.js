/**
 * GitHub README 中文化 v0.2 —— LLM 版
 *
 * 双保险：
 *   ① 规则占位符：大小写混排 / 全大写 / 大写+数字的 token 先抽成 ⟦n⟧，LLM 碰不到
 *   ② LLM 翻译：DeepSeek（OpenAI 兼容接口），负责剩下的自然语言 + 识别规则漏掉的产品名
 *
 * 用法：
 *   1. 把下面 CONFIG 里的 apiKey 填成你自己的 DeepSeek Key（不会发给任何人，只在本地用）
 *   2. 打开英文 README 的仓库首页
 *   3. Command + Option + J → 粘贴运行
 *
 * 如果报「CORS」或「Failed to fetch」，说明浏览器拦了跨域，需要改用扩展版（下一步做）。
 */
(async () => {
  // ═══════════ 配置（改这里）═══════════
  const CONFIG = {
    apiKey: 'sk-在这里填你的DeepSeekKey',
    baseURL: 'https://api.deepseek.com',
    model: 'deepseek-chat',
    temperature: 0.2,
    concurrency: 3,
    maxChars: 1800,
  };
  // ═══════════════════════════════════

  if (!CONFIG.apiKey || CONFIG.apiKey.includes('在这里填')) {
    console.log('❌ 请先填 CONFIG.apiKey');
    return;
  }

  const SYSTEM_PROMPT = `你是 GitHub 技术文档的翻译器，把用户给的英文段落翻译成简体中文。

硬性规则：
1. ⟦0⟧ ⟦1⟧ 这类占位符必须原样保留，可按中文语序调整位置，但不得增删、改写或翻译。
2. 以下内容一律保持英文原样，不要翻译：代码、命令、参数、文件路径、函数名、API 名、产品名、公司名、设备型号、版本号、协议名（PCIe、USB、FPGA、DMA、HDMI 等）。
3. 领域术语用行业惯例译法：Thunderbolt→雷电，repository→仓库，pull request→拉取请求，issue→议题，commit→提交。
4. 只输出译文本身。不要解释，不要加「译文：」前缀，不要用 markdown 代码块包裹。`;

  // ─────────── 样式 ───────────
  const style = document.createElement('style');
  style.textContent = `
    .ghz-zh{display:block;margin-top:.45em;padding-left:.7em;border-left:3px solid rgba(88,166,255,.45);
      color:#57606a;font-size:.94em;line-height:1.75;word-break:break-word}
    @media(prefers-color-scheme:dark){.ghz-zh{color:#8b949e;border-left-color:rgba(88,166,255,.35)}}
  `;
  document.head.appendChild(style);

  // ─────────── 规则保护 ───────────
  const isProtectable = (w) => {
    if (w.length < 2) return false;
    const upper = (w.match(/[A-Z]/g) || []).length;
    const lower = (w.match(/[a-z]/g) || []).length;
    if (upper === 0) return false;                   // 全小写：交给 LLM 判断
    if (lower === 0 && upper >= 2) return true;      // GBOX / USB / FPGA
    if (upper >= 2) return true;                     // PCILeech / CaptainDMA / PCIe
    if (/^[A-Z][A-Za-z]*\d/.test(w)) return true;    // Thunderbolt3 / NeTV2
    if (/^[A-Z][A-Za-z0-9]*[-/][A-Za-z0-9-]+$/.test(w)) return true; // XC7A100T-484
    return false;
  };

  const TOKEN_RE = /[A-Za-z][A-Za-z0-9_\-./]*/g;
  const protect = (text, slots) =>
    text.replace(TOKEN_RE, (w) => {
      if (!isProtectable(w)) return w;
      if (slots.includes(w)) return '⟦' + slots.indexOf(w) + '⟧';
      slots.push(w);
      return '⟦' + (slots.length - 1) + '⟧';
    });

  // ─────────── 提取 ───────────
  const extract = (el) => {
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
        if (slots.includes(t)) { out += '⟦' + slots.indexOf(t) + '⟧'; return; }
        slots.push(t);
        out += '⟦' + (slots.length - 1) + '⟧';
        return;
      }
      if (tag === 'IMG' || tag === 'BR' || tag === 'HR' || tag === 'SVG' || tag === 'MATH') { out += ' '; return; }
      if (tag === 'SCRIPT' || tag === 'STYLE') return;
      for (const c of node.childNodes) walk(c);
    };
    walk(el);
    return { template: out.replace(/\s+/g, ' ').trim(), slots };
  };

  // ─────────── LLM ───────────
  const callLLM = async (text) => {
    const res = await fetch(CONFIG.baseURL.replace(/\/$/, '') + '/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer ' + CONFIG.apiKey,
      },
      body: JSON.stringify({
        model: CONFIG.model,
        messages: [
          { role: 'system', content: SYSTEM_PROMPT },
          { role: 'user', content: text },
        ],
        temperature: CONFIG.temperature,
        stream: false,
      }),
    });
    if (!res.ok) {
      const body = await res.text().catch(() => '');
      throw new Error('HTTP ' + res.status + ' ' + body.slice(0, 120));
    }
    const data = await res.json();
    let out = (data.choices?.[0]?.message?.content || '').trim();
    // 清掉模型偶尔加的外壳
    out = out.replace(/^```[a-z]*\n?/i, '').replace(/\n?```$/, '').trim();
    out = out.replace(/^(译文|翻译)[:：]\s*/, '').trim();
    return out;
  };

  const placeholdersAlive = (out, slots) => {
    for (let i = 0; i < slots.length; i++) if (!out.includes('⟦' + i + '⟧')) return false;
    return true;
  };
  const restore = (out, slots) => {
    let s = out;
    for (let i = 0; i < slots.length; i++) s = s.split('⟦' + i + '⟧').join(slots[i]);
    return s;
  };

  // ─────────── 渲染 ───────────
  const render = (el, zh) => {
    el.dataset.ghzDone = '1';
    const span = document.createElement('span');
    span.className = 'ghz-zh';
    span.lang = 'zh-CN';
    span.textContent = zh;
    el.appendChild(span);
  };

  // ─────────── 主流程 ───────────
  // 先诊断：容器在哪、上一轮有没有残留
  const CANDIDATES = [
    '#readme article.markdown-body',
    'article.markdown-body',
    '.markdown-body',
    '#readme',
    '[data-testid="readme"]',
  ];
  console.log('%c🔍 容器探测：', 'font-weight:bold');
  CANDIDATES.forEach((s) => {
    try {
      console.log(`   ${document.querySelectorAll(s).length} 个  ${s}`);
    } catch (e) {
      console.log(`   ⚠️ 非法选择器 ${s}`);
    }
  });
  const leftovers = document.querySelectorAll('[data-ghz-done]').length;
  const zhSpans = document.querySelectorAll('.ghz-zh').length;
  if (leftovers > 0 || zhSpans > 0) {
    console.log(
      `%c⚠️ 页面上残留了上一轮的痕迹（已标记 ${leftovers} 处 / 译文章节 ${zhSpans} 个）——请先刷新页面再跑。`,
      'color:#c80;font-weight:bold'
    );
    console.log('   不刷新也能跑，但已被标记的段落会被跳过，所以会是 0。');
    return;
  }

  const root = document.querySelector('#readme article.markdown-body')
    || document.querySelector('article.markdown-body')
    || document.querySelector('.markdown-body');
  if (!root) { console.log('⚠️ 没找到 README 容器（这页可能不是仓库首页）'); return; }

  const stat = { total: 0, done: 0, container: 0, inPre: 0, empty: 0, chinese: 0, short: 0, toolong: 0 };
  const units = [];
  for (const el of root.querySelectorAll('p, h1, h2, h3, h4, h5, h6, li, td, th')) {
    stat.total++;
    if (el.dataset.ghzDone) { stat.done++; continue; }
    if (el.querySelector('p, h1, h2, h3, h4, h5, h6, li, ul, ol, table, blockquote, pre')) { stat.container++; continue; }
    if (el.closest('pre')) { stat.inPre++; continue; }
    const { template, slots } = extract(el);
    if (!template) { stat.empty++; continue; }
    if (/[\u4e00-\u9fff]/.test(template)) { stat.chinese++; continue; }
    const prose = template.replace(/⟦\d+⟧/g, '').trim();
    if (prose.length < 3) { stat.short++; continue; }
    if (template.length > CONFIG.maxChars) { stat.toolong++; continue; }
    units.push({ el, template, slots });
  }

  console.log(`📄 候选块 ${stat.total} 个 → 可翻 ${units.length} 个（占位符 ${units.reduce((a, u) => a + u.slots.length, 0)} 个）`);
  if (!units.length) {
    console.log('淘汰原因：', stat);
    console.log('如果 chinese 很多 → 这页已经有中文；如果 total 是 0 → 容器选择器不对');
    return;
  }

  let ok = 0, fail = 0, phBad = 0, idx = 0;
  const errors = [];

  const worker = async () => {
    while (idx < units.length) {
      const u = units[idx++];
      try {
        let zh = await callLLM(u.template);
        if (!placeholdersAlive(zh, u.slots)) {
          zh = await callLLM(u.template);              // 重试一次
          if (!placeholdersAlive(zh, u.slots)) { phBad++; continue; }
        }
        render(u.el, restore(zh, u.slots));
        ok++;
      } catch (e) {
        fail++;
        if (errors.length < 3) errors.push(e.message);
      }
      if ((ok + fail + phBad) % 5 === 0) console.log(`  进度 ${ok + fail + phBad}/${units.length}`);
    }
  };

  const t0 = performance.now();
  await Promise.all(Array.from({ length: CONFIG.concurrency }, worker));
  const sec = ((performance.now() - t0) / 1000).toFixed(1);

  console.log(
    `%c🐟 完成：${ok} 成功 / ${fail} 失败 / ${phBad} 占位符校验未过，耗时 ${sec}s`,
    'color:#0a7;font-weight:bold;font-size:13px'
  );
  if (errors.length) {
    console.log('前几个错误：', errors);
    console.log('若是 CORS / Failed to fetch，说明浏览器拦了跨域，需要改用扩展版。');
  }
})();
