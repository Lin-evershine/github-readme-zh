/**
 * 关键实验：占位符保护到底有没有用？
 *
 * 上一轮测试暴露了两个真问题：
 *   ① PCILeech → PCIleech        （大小写被"规范化"）
 *   ② CaptainDMA → CAPPERDMA     （专有名词被猜成了一个别的词）
 *
 * 这个脚本把同一句话翻两遍：一遍裸翻，一遍把专有名词换成占位符再翻，当场对比。
 *
 * 用法：
 *   1. 打开 GitHub 页面，先点一下页面（需要用户手势）
 *   2. Command + Option + J
 *   3. 粘贴运行（若被拦，手敲 allow pasting 回车）
 *
 * 跑完把全部输出复制给大肥鱼。
 */
(async () => {
  if (typeof Translator === 'undefined') {
    console.log('❌ 浏览器不支持 Translator API');
    return;
  }

  console.log('⏳ 准备模型…（已下载过的话很快）');
  const translator = await Translator.create({ sourceLanguage: 'en', targetLanguage: 'zh' });

  const cases = [
    {
      label: '① 四个设备名（上一轮 CAPPERDMA 那题）',
      raw: 'Supported devices: ZDMA, GBOX and CaptainDMA over Thunderbolt3.',
      slots: ['ZDMA', 'GBOX', 'CaptainDMA', 'Thunderbolt3'],
    },
    {
      label: '② 大小写敏感的 API 名（上一轮 PCIleech 那题）',
      raw: 'FPGA modules used together with the PCILeech DMA attack toolkit.',
      slots: ['PCILeech'],
    },
    {
      label: '③ 命令 + 术语（代码 vs 术语要分开处理）',
      raw: 'Use `npm install` to install dependencies, then run the build script.',
      slots: ['npm install'],
    },
    {
      label: '④ 文件路径',
      raw: 'Edit the config at `src/config/default.yaml` and restart the service.',
      slots: ['src/config/default.yaml'],
    },
    {
      label: '⑤ 混合：产品名 + 命令 + 普通词',
      raw: 'Run `cargo build --release` to compile Rust code for your target.',
      slots: ['cargo build --release', 'Rust'],
    },
  ];

  for (const c of cases) {
    // 构造占位符版本：把 slot 依次替换成 ⟦0⟧ ⟦1⟧ …
    let tpl = c.raw;
    c.slots.forEach((s, i) => {
      tpl = tpl.replace(s, '⟦' + i + '⟧');
    });

    let zhRaw, zhTpl, restored;
    try {
      zhRaw = await translator.translate(c.raw);
      zhTpl = await translator.translate(tpl);
      restored = zhTpl;
      c.slots.forEach((s, i) => {
        restored = restored.replace('⟦' + i + '⟧', s);
      });
    } catch (e) {
      console.log('逐句翻译失败：' + e.message);
      continue;
    }

    const alive = c.slots.every((_, i) => zhTpl.includes('⟦' + i + '⟧'));

    console.log('%c【' + c.label + '】', 'font-weight:bold;font-size:13px;color:#06c');
    console.log('原文      ：' + c.raw);
    console.log('裸翻      ：' + zhRaw);
    console.log('占位符输入：' + tpl);
    console.log('占位符输出：' + zhTpl);
    console.log('还原后    ：' + restored);
    console.log('占位符状态：' + (alive ? '✅ 全部存活' : '❌ 有占位符被吃掉'));
    console.log('——————————————————');
  }

  console.log('%c把上面全部内容复制给大肥鱼。', 'color:#0a7;font-weight:bold');
})();
