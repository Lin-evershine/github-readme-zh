/**
 * 最终验证：「词形规则」保护 vs 「裸翻检测」保护
 *
 * 上一轮发现的问题：
 *   ① 用「裸翻后词还在不在」判断需要保护谁 → 不可靠
 *      因为 GBOX 裸翻时幸存，但换成占位符上下文后变成了 Gbox
 *   ② 全抽 → 介词失去宾语，over 被翻成「超过」或干脆不翻
 *
 * 本轮的规则：不看翻译结果，只看词形
 *   大小写混排 / 全大写+数字  → 一定保护
 *   普通英文词形              → 不保护（交给词库）
 *   反引号内                  → 不保护（天然安全）
 *
 * 用法同前：GitHub 页面 → 先点一下 → Command+Option+J → 粘贴 → 回车
 */
(async () => {
  if (typeof Translator === 'undefined') {
    console.log('❌ 浏览器不支持 Translator API（需要 Chrome 138+）');
    return;
  }

  console.log('⏳ 准备模型…');
  const translator = await Translator.create({ sourceLanguage: 'en', targetLanguage: 'zh' });

  /** 词形规则：判断这个词是否「长得就很危险」 */
  const needsProtection = (w) => {
    // 含大小写混排（camelCase / PascalCase / 全大写 + 小写组合）
    if (/[A-Z]/.test(w) && /[a-z]/.test(w) && /[A-Z].*[A-Z]/.test(w)) return true;
    // 全大写（可能带数字），如 GBOX / USB3 / ZDMA
    if (/^[A-Z0-9]{3,}$/.test(w)) return true;
    // 数字 + 字母混排，如 Thunderbolt3、X16
    // 这类通常引擎能保留，标为低风险 → 不保护
    return false;
  };

  const cases = [
    {
      label: '① 设备名 + 介词（决定性案例）',
      raw: 'Supported devices: ZDMA, GBOX and CaptainDMA over Thunderbolt3.',
      candidates: ['ZDMA', 'GBOX', 'CaptainDMA', 'Thunderbolt3'],
    },
    {
      label: '② 两个设备名 + 连接方式',
      raw: 'This build requires CaptainDMA over USB3 and Thunderbolt3.',
      candidates: ['CaptainDMA', 'USB3', 'Thunderbolt3'],
    },
    {
      label: '③ 大小写敏感的产品名',
      raw: 'FPGA modules used together with the PCILeech DMA attack toolkit.',
      candidates: ['PCILeech'],
    },
    {
      label: '④ 对照组：反引号内代码 + 普通词',
      raw: 'Compile with `cargo build --release` for the Rust target.',
      candidates: ['cargo build --release', 'Rust'],
    },
  ];

  const translateWith = async (raw, words) => {
    if (!words.length) return { restored: await translator.translate(raw), used: [] };
    let tpl = raw;
    words.forEach((w, i) => { tpl = tpl.replace(w, '⟦' + i + '⟧'); });
    const out = await translator.translate(tpl);
    let restored = out;
    words.forEach((w, i) => { restored = restored.replace('⟦' + i + '⟧', w); });
    return { restored, used: words };
  };

  for (const c of cases) {
    console.log('%c【' + c.label + '】', 'font-weight:bold;font-size:13px;color:#06c');
    console.log('原文        ：' + c.raw);

    const protect = c.candidates.filter(needsProtection);
    console.log('词形判定保护：' + (protect.length ? protect.join('、') : '（无）'));

    const zhRaw = await translator.translate(c.raw);
    console.log('裸翻        ：' + zhRaw);

    const wf = await translateWith(c.raw, protect);
    console.log('词形规则翻  ：' + wf.restored);

    const all = await translateWith(c.raw, c.candidates);
    console.log('全抽对照    ：' + all.restored);

    // 自动打分：专有名词是否全部原样出现
    const keep = c.candidates.filter((w, i, a) => true);
    const broken = keep.filter((w) => !wf.restored.includes(w));
    console.log('词形规则结果：' + (broken.length ? '❌ 仍损坏 → ' + broken.join('、') : '✅ 专有名词全部原样'));
    console.log('——————————————————————');
  }

  console.log('%c把全部输出复制给大肥鱼。', 'color:#0a7;font-weight:bold');
  console.log('本鱼要看：① 里「超过」有没有修好、Gbox 有没有变回 GBOX。');
})();
