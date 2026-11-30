/**
 * 「最小必要保护」验证
 *
 * 上一轮发现：把 4 个词全抽成占位符，名字保住了，但 over ⟦3⟧ 被翻成「超过」——
 * 占位符抽多了，会把语义线索一起抽走。
 *
 * 这个脚本对比三种策略：
 *   裸翻        什么都不抽
 *   全抽        所有候选词都抽
 *   最小抽      先裸翻，自动检测哪个词被搞坏，只抽那几个
 *
 * 用法：
 *   1. 打开 GitHub 页面，先在页面上点一下（需要用户手势）
 *   2. Command + Option + J
 *   3. 粘贴运行（被拦就手敲 allow pasting 回车）
 *   4. 把全部输出复制给大肥鱼
 */
(async () => {
  if (typeof Translator === 'undefined') {
    console.log('❌ 浏览器不支持 Translator API（需要 Chrome 138+）');
    return;
  }

  console.log('⏳ 准备模型…');
  const translator = await Translator.create({ sourceLanguage: 'en', targetLanguage: 'zh' });

  const cases = [
    {
      label: '① 设备名 + 介词（上一轮「超过」那题）',
      raw: 'Supported devices: ZDMA, GBOX and CaptainDMA over Thunderbolt3.',
      candidates: ['ZDMA', 'GBOX', 'CaptainDMA', 'Thunderbolt3'],
    },
    {
      label: '② 两个设备名 + 连接方式',
      raw: 'This build requires CaptainDMA over USB3 and Thunderbolt3.',
      candidates: ['CaptainDMA', 'USB3', 'Thunderbolt3'],
    },
    {
      label: '③ 专有名词做主宾，介词依赖它',
      raw: 'ZDMA and CaptainDMA both connect over Thunderbolt3 to the host machine.',
      candidates: ['ZDMA', 'CaptainDMA', 'Thunderbolt3'],
    },
    {
      label: '④ 反引号里的代码（对照组：本来就不用抽）',
      raw: 'Compile with `cargo build --release` for the Rust target.',
      candidates: ['cargo build --release', 'Rust'],
    },
  ];

  const withPlaceholders = async (raw, words) => {
    let tpl = raw;
    words.forEach((w, i) => {
      tpl = tpl.replace(w, '⟦' + i + '⟧');
    });
    const out = await translator.translate(tpl);
    let restored = out;
    words.forEach((w, i) => {
      restored = restored.replace('⟦' + i + '⟧', w);
    });
    const alive = words.every((_, i) => out.includes('⟦' + i + '⟧'));
    return { tpl, out, restored, alive };
  };

  for (const c of cases) {
    console.log('%c【' + c.label + '】', 'font-weight:bold;font-size:13px;color:#06c');
    console.log('原文        ：' + c.raw);

    const zhRaw = await translator.translate(c.raw);
    console.log('裸翻        ：' + zhRaw);

    // 自动判定：哪些候选词在裸翻结果里消失了 → 说明被引擎改坏了 → 需要保护
    const need = c.candidates.filter((w) => !zhRaw.includes(w));
    console.log('自动判定需保护：' + (need.length ? need.join('、') : '（无，全部幸存）'));

    const all = await withPlaceholders(c.raw, c.candidates);
    console.log('全抽(' + c.candidates.length + ')       ：' + all.restored);

    if (need.length === 0) {
      console.log('最小抽      ：（与裸翻相同，无需保护）');
    } else {
      const min = await withPlaceholders(c.raw, need);
      console.log('最小抽(' + need.length + ')      ：' + min.restored);
      console.log('占位符存活  ：' + (min.alive ? '✅' : '❌'));
    }

    console.log('——————————————————————');
  }

  console.log('%c把上面全部内容复制给大肥鱼。', 'color:#0a7;font-weight:bold');
  console.log('重点看：最小抽的结果里，介词 / 连接方式有没有被翻对。');
})();
