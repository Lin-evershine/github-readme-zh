/**
 * GitHub README 中文化 v0.1
 *
 * 范围：只翻 article.markdown-body 里的正文。UI、代码、专有名词一律不动。
 * 策略：整段翻译 + 占位符保护 + 双语对照（原文保留，译文附在下面）
 * 引擎：Chrome 内置翻译（本机推理，零配置，不联网）
 *
 * 用法：
 *   1. 打开任意英文 README 的 GitHub 仓库首页
 *   2. Command + Option + J
 *   3. 粘贴运行（被拦就手敲 allow pasting 回车）
 *   4. 等十几秒，段落下面陆续出现中文
 *
 * 自检：控制台会打印「单元数 / 成功 / 失败 / 占位符校验」统计。
 */
(async () => {
  // ─────────────── 配置 ───────────────
  const README_SELECTOR = '#readme article.markdown-body, article.markdown-body';
  const BLOCK_SELECTOR = 'p, h1, h2, h3, h4, h5, h6, li, td, th';
  const CONCURRENCY = 4;
  const MAX_CHARS = 1200;

  // ─────────────── 样式 ───────────────
  const style = document.createElement('style');
  style.textContent = `
    .ghz-zh {
      display: block;
      margin-top: .45em;
      padding-left: .7em;
      border-left: 3px solid rgba(88,166,255,.45);
      color: #57606a;
      font-size: .94em;
      line-height: 1.75;
      word-break: break-word;
    }
    @media (prefers-color-scheme: dark) {
      .ghz-zh { color: #8b949e; border-left-color: rgba(88,166,255,.35); }
    }
    .ghz-zh code {
      font-size: .92em;
      padding: .1em .3em;
      border-radius: 4px;
      background: rgba(175,184,193,.2);
    }
  `;
  document.head.appendChild(style);

  // ─────────────── 翻译器 ───────────────
  if (typeof Translator === 'undefined') {
    console.log('❌ 浏览器没有 Translator API（需要 Chrome 138+）');
    return;
  }
  console.log('⏳ 准备翻译模型…');
  let translator;
  try {
    translator = await Translator.create({ sourceLanguage: 'en', targetLanguage: 'zh' });
  } catch (e) {
    console.log('❌ 模型创建失败：' + e.name + ' — ' + e.message);
    console.log('   先在页面上点一下再重跑（需要用户手势）。');
    return;
  }
  console.log('✅ 模型就绪');

  // ─────────────── 提取一个块 ───────────────
  // 返回 { template, slots }，slots 是必须原样保留的片段
  const extract = (el) => {
    const slots = [];
    let out = '';
    let sawBlockCode = false;

    const walk = (node) => {
      if (node.nodeType === 3) { out += node.nodeValue; return; }
      if (node.nodeType !== 1) return;
      const tag = node.tagName;

      if (tag === 'PRE') { sawBlockCode = true; out += ' '; return; }
      if (tag === 'CODE' || tag === 'KBD' || tag === 'SAMP') {
        const text = node.textContent.trim();
        if (!text) return;
        slots.push(text);
        out += '⟦' + (slots.length - 1) + '⟧';
        return;
      }
      if (tag === 'IMG' || tag === 'BR' || tag === 'HR') { out += ' '; return; }
      if (tag === 'SCRIPT' || tag === 'STYLE') return;
      if (tag === 'SVG' || tag === 'MATH') { out += ' '; return; }

      for (const c of node.childNodes) walk(c);
    };

    walk(el);
    return { template: out.replace(/\s+/g, ' ').trim(), slots, sawBlockCode };
  };

  const hasChinese = (s) => /[\u4e00-\u9fff]/.test(s);

  // ─────────────── 收集单元 ───────────────
  const root = document.querySelector(README_SELECTOR);
  if (!root) {
    console.log('⚠️ 没找到 README 容器（这页可能不是仓库首页？）');
    return;
  }

  const units = [];
  for (const el of root.querySelectorAll(BLOCK_SELECTOR)) {
    if (el.dataset.ghzDone) continue;
    // 跳过包含其他块级元素的容器（让子元素自己处理）
    if (el.querySelector('p, h1, h2, h3, h4, h5, h6, li, ul, ol, table, blockquote, pre')) continue;
    // 代码块内部整体跳过
    if (el.closest('pre')) continue;

    const { template, slots, sawBlockCode } = extract(el);
    if (!template || template.length < 3) continue;
    if (hasChinese(template)) continue;
    // 纯占位符 / 纯符号，没自然语言就不翻
    const prose = template.replace(/⟦\d+⟧/g, '').trim();
    if (prose.length < 3) continue;
    if (sawBlockCode && prose.length < 10) continue;
    if (template.length > MAX_CHARS) continue;

    units.push({ el, template, slots });
  }

  console.log(`📄 README 里找到 ${units.length} 个可翻段落`);
  if (!units.length) {
    console.log('没有可翻的内容（可能已经是中文，或页面结构变了）');
    return;
  }

  // ─────────────── 校验 ───────────────
  const placeholdersAlive = (out, slots) => {
    for (let i = 0; i < slots.length; i++) {
      if (!out.includes('⟦' + i + '⟧')) return false;
    }
    return true;
  };

  const restore = (out, slots) => {
    let s = out;
    for (let i = 0; i < slots.length; i++) {
      s = s.split('⟦' + i + '⟧').join(slots[i]);
    }
    return s;
  };

  // ─────────────── 渲染 ───────────────
  const render = (el, zhText) => {
    el.dataset.ghzDone = '1';
    const span = document.createElement('span');
    span.className = 'ghz-zh';
    span.lang = 'zh-CN';
    span.textContent = zhText;
    el.appendChild(span);
  };

  // ─────────────── 并发执行 ───────────────
  let ok = 0, fail = 0, phBad = 0;
  const queue = [...units];
  let index = 0;

  const worker = async () => {
    while (index < queue.length) {
      const unit = queue[index++];
      try {
        const zh = await translator.translate(unit.template);
        if (!placeholdersAlive(zh, unit.slots)) {
          phBad++;
          continue;
        }
        render(unit.el, restore(zh, unit.slots));
        ok++;
      } catch (e) {
        fail++;
      }
      if ((ok + fail + phBad) % 5 === 0) {
        console.log(`  进度 ${ok + fail + phBad}/${units.length}`);
      }
    }
  };

  const t0 = performance.now();
  await Promise.all(Array.from({ length: CONCURRENCY }, worker));
  const sec = ((performance.now() - t0) / 1000).toFixed(1);

  console.log(
    `%c🐟 README 中文化完成：${ok} 段成功 / ${fail} 段失败 / ${phBad} 段占位符校验未过，耗时 ${sec}s`,
    'color:#0a7;font-weight:bold;font-size:13px'
  );
  console.log('原文完整保留，刷新页面即恢复。');
})();
