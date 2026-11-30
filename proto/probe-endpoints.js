/**
 * 翻译端点连通性自测  v2
 *
 * ⚠️ 这是 JavaScript，不是 Java。
 * ⚠️ 不需要安装任何东西，浏览器自带运行环境。
 *
 * 用法（Chrome / Edge）：
 *   1. 打开 https://github.com/ufrisk/pcileech-fpga
 *   2. Mac 按 Command + Option + J   （Windows 按 F12 或 Ctrl + Shift + J）
 *   3. 点上方/底部那个 "Console" 标签
 *   4. 如果 Chrome 不让你粘贴，先在输入框里敲一行：allow pasting  然后回车
 *   5. 把本文件全部内容粘进去，按回车
 *   6. 等 10 秒左右看结果
 */
(async () => {
  const rows = [];

  const probe = async (name, url, group) => {
    const t0 = performance.now();
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), 6000);
    let ok = false;
    try {
      // no-cors 只能判断「能不能连上」，读不到内容，但足够回答「国内通不通」
      await fetch(url, { mode: 'no-cors', cache: 'no-store', signal: ctl.signal });
      ok = true;
    } catch (e) {
      ok = false;
    } finally {
      clearTimeout(timer);
    }
    rows.push({
      分组: group,
      服务: name,
      结论: ok ? '✅ 能连上' : '❌ 连不上',
      耗时: Math.round(performance.now() - t0) + 'ms',
    });
  };

  console.log('%c🐟 开始测翻译服务连通性…', 'font-size:14px;font-weight:bold');

  // 国内直连（这些是方案要用的）
  await probe('百度翻译',    'https://fanyi-api.baidu.com/api/trans/vip/translate', '国内');
  await probe('腾讯云 TMT',  'https://tmt.tencentcloudapi.com', '国内');
  await probe('有道智云',    'https://openapi.youdao.com/api', '国内');

  // 境外（大概率不通，用来对照）
  await probe('Google 翻译', 'https://translate.googleapis.com/translate_a/single?client=gtx&sl=en&tl=zh-CN&dt=t&q=test', '境外');
  await probe('微软 Edge',   'https://edge.microsoft.com/translate/translatetext', '境外');
  await probe('DeepL',       'https://api-free.deepl.com/v2/translate', '境外');

  console.table(rows);

  // ---- 最关键的一项：Chrome 自带翻译能不能用 ----
  console.log('%c🔍 检查 Chrome 本机翻译能力…', 'font-weight:bold');
  try {
    if (typeof Translator === 'undefined') {
      console.log('❌ 浏览器不支持内置翻译 API（需要 Chrome 138 或更新版本）');
    } else {
      const a = await Translator.availability({ sourceLanguage: 'en', targetLanguage: 'zh' });
      console.log('本机翻译状态：', a, '（available=已就绪 / downloadable=需下载 / unavailable=用不了）');
    }
  } catch (e) {
    console.log('本机翻译检测出错：', e.message);
  }

  // ---- GitHub API 配额（这个能真正读到内容）----
  try {
    const r = await fetch('https://api.github.com/rate_limit', { cache: 'no-store' });
    const j = await r.json();
    console.log('GitHub API 剩余配额：', j.rate.remaining, '/', j.rate.limit, '（未登录每小时 60 次）');
  } catch (e) {
    console.log('GitHub API 读取失败：', e.message);
  }

  // ---- 一句话结论 ----
  const okList = rows.filter(r => r.结论.includes('✅')).map(r => r.服务);
  console.log(
    '%c🐟 结论：本机网络下能直接用的翻译服务 → ' + (okList.length ? okList.join('、') : '一个都没连上'),
    'font-size:13px;color:#0a7;font-weight:bold'
  );
  console.log('把上面这些结果截图或复制下来发给大肥鱼就行。');
})();
