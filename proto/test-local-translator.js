/**
 * 测试 Chrome 本机翻译（Translator API）的真实水平
 *
 * ⚠️ 这一步会真的下载中文语言模型（几十 MB），首次可能需要几十秒到几分钟。
 * ⚠️ 不消耗任何 API 额度，完全是浏览器本地的。
 *
 * 用法：
 *   1. 打开任意 GitHub 页面（https）
 *   2. 先在页面上随便点一下（重要：API 需要一次用户手势）
 *   3. Command + Option + J 打开 Console
 *   4. 粘贴本文件全部内容，回车
 *   5. 等它跑完，把译文复制给大肥鱼打分
 */
(async () => {
  if (typeof Translator === 'undefined') {
    console.log('❌ 这个浏览器没有 Translator API（需要 Chrome 138 或更新）');
    return;
  }

  const t0 = performance.now();
  console.log('⏳ 正在准备翻译模型…首次运行需要下载，请耐心等');

  let translator;
  try {
    translator = await Translator.create({
      sourceLanguage: 'en',
      targetLanguage: 'zh',
      monitor(m) {
        m.addEventListener('downloadprogress', (e) => {
          if (e.total > 0) {
            console.log('  下载中 ' + ((e.loaded / e.total) * 100).toFixed(1) + '%');
          }
        });
      },
    });
  } catch (e) {
    console.log('❌ 创建失败：' + e.name + ' — ' + e.message);
    console.log('   多半是因为没有用户手势：先在页面上点一下，再重跑这段。');
    return;
  }

  console.log('✅ 模型就绪，用时 ' + Math.round((performance.now() - t0) / 1000) + ' 秒');

  const samples = [
    'FPGA modules used together with the PCILeech DMA attack toolkit.',
    'Use `npm install` to install dependencies, then run the build script.',
    'This repository has been archived and is no longer maintained.',
    'Supported devices: ZDMA, GBOX and CaptainDMA over Thunderbolt3.',
    'Pull requests are welcome. Please read the contributing guidelines first.',
  ];

  console.log('%c—— 翻译样本 ——', 'font-weight:bold;font-size:13px');
  for (const s of samples) {
    try {
      const out = await translator.translate(s);
      console.log('原文：' + s);
      console.log('译文：' + out);
      console.log('—');
    } catch (e) {
      console.log('翻译失败：' + e.message);
    }
  }

  console.log('%c把上面所有译文复制给大肥鱼，本鱼来打分。', 'color:#0a7;font-weight:bold');
})();
