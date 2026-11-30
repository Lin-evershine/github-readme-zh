/**
 * 后台 Service Worker
 *
 * 职责：
 *   1. 调 DeepSeek（页面 CSP 会拦 content script 的 fetch，这里不受限）
 *   2. 缓存：同一段原文只翻一次，跨页面、跨会话有效
 *   3. 开关：点扩展图标切换，立刻生效
 *
 * ⚠️ apiKey 已配置。换 Key 后需在 chrome://extensions 点「重新加载」。
 */

const CONFIG_KEYS = {
  apiKey: 'ghz:apiKey',
  baseURL: 'ghz:baseURL',
  model: 'ghz:model',
};
const DEFAULTS = { apiKey: '', baseURL: 'https://api.deepseek.com', model: 'deepseek-chat' };

// 运行时配置：启动时从 storage 载入，改动后实时同步
let CONFIG = { ...DEFAULTS, temperature: 0.2 };

async function loadConfig() {
  try {
    const got = await chrome.storage.local.get([
      CONFIG_KEYS.apiKey, CONFIG_KEYS.baseURL, CONFIG_KEYS.model,
    ]);
    CONFIG = {
      apiKey: got[CONFIG_KEYS.apiKey] || '',
      baseURL: got[CONFIG_KEYS.baseURL] || DEFAULTS.baseURL,
      model: got[CONFIG_KEYS.model] || DEFAULTS.model,
      temperature: 0.2,
    };
  } catch (e) {
    // 读失败就保持默认
  }
}
loadConfig();

chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== 'local') return;
  if (CONFIG_KEYS.apiKey in changes || CONFIG_KEYS.baseURL in changes || CONFIG_KEYS.model in changes) {
    loadConfig();
  }
});

const CACHE_PREFIX = 'ghz:c:';
/**
 * 翻译流水线版本。
 * 只在「prompt 改了口径」或「译文还原方式变了」时才 +1。
 * 提取逻辑变化（正文文本变了）不用动它：文本变 → 哈希变 → 旧缓存自然查不到。
 */
const PIPELINE_VERSION = 2;
const MODE_KEY = 'ghz:mode';   // 'off' | 'dual' | 'zh'

const SYSTEM_PROMPT = `你是 GitHub 技术文档的翻译器，把用户给的英文段落翻译成简体中文。

硬性规则：
1. 占位符有两种：
   - ⟦0⟧ 这类单个占位符，代表代码/型号/产品名，原样保留，位置可调。
   - ⟦o0⟧ … ⟦c0⟧ 是成对格式标记（粗体、链接），必须成对保留、不增删、不改编号，中间的英文要翻译。
     即使中间只有占位符或极短内容，也必须保留这对标记。
2. 以下内容一律保持英文原样，不要翻译：代码、命令、参数、文件路径、函数名、API 名、产品名、公司名、设备型号、版本号、协议名、规格标识（gen2、x4、T-484、MB/s 等）。
3. 领域术语用行业惯例译法：Thunderbolt→雷电，repository→仓库，pull request→拉取请求，issue→议题，commit→提交。
4. 原文中已经出现的中文片段保持原样，不要翻译、不要删除，它们通常是界面文字或专有名称。
5. 只输出译文本身。不要解释，不要加「译文：」前缀，不要用 markdown 代码块包裹。`;

// ─────────── 哈希（FNV-1a，够用且快）───────────
function hash(str) {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(36);
}

// ─────────── API ───────────
async function callLLM(text, context) {
  await loadConfig();
  if (!CONFIG.apiKey) {
    throw new Error('还没配置 API Key。点扩展图标右键 →「选项」，或到 chrome://extensions 打开本扩展的「扩展选项」填一个。');
  }
  if (!/^[A-Za-z0-9_-]{8,}$/.test(CONFIG.apiKey)) {
    throw new Error('API Key 格式不对（不能包含中文或空格），请在设置页重新填写。');
  }

  const res = await fetch(CONFIG.baseURL.replace(/\/$/, '') + '/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: 'Bearer ' + CONFIG.apiKey,
    },
    body: JSON.stringify({
      model: CONFIG.model,
      messages: [
        {
          role: 'system',
          content: context
            ? SYSTEM_PROMPT + '\n\n补充背景：这段文字所在章节的标题是「' + context + '」。' +
              '只用于理解缩写与指代，标题本身不需要翻译，也不要把它写进译文。'
            : SYSTEM_PROMPT,
        },
        { role: 'user', content: text },
      ],
      temperature: CONFIG.temperature,
      stream: false,
    }),
  });

  if (!res.ok) {
    const body = await res.text().catch(() => '');
    throw new Error('HTTP ' + res.status + ' ' + body.slice(0, 160));
  }

  const data = await res.json();
  let out = (data.choices?.[0]?.message?.content || '').trim();
  out = out.replace(/^```[a-z]*\n?/i, '').replace(/\n?```$/, '').trim();
  out = out.replace(/^(译文|翻译)[:：]\s*/, '').trim();
  return out;
}

// ─────────── 带缓存的翻译 ───────────
async function translateWithCache(text, context, skipCache) {
  const key = CACHE_PREFIX + hash(PIPELINE_VERSION + '|' + (context || '') + '|' + text);
  if (!skipCache) {
    let hit;
    try {
      const got = await chrome.storage.local.get(key);
      hit = got[key];
    } catch (e) {
      hit = null;
    }
    if (hit && typeof hit.zh === 'string') return { text: hit.zh, cached: true };
  }

  const zh = await callLLM(text, context);
  try {
    await chrome.storage.local.set({ [key]: { zh, t: Date.now() } });
  } catch (e) {
    // 存储写满时不影响翻译本身
  }
  return { text: zh, cached: false };
}

// ─────────── 三态开关：off → dual → zh → off ───────────
const MODES = ['off', 'dual', 'zh'];
const BADGE = {
  off:  { text: 'OFF', color: '#8b949e' },
  dual: { text: '双',  color: '#0969da' },
  zh:   { text: '中',  color: '#1a7f37' },
};

async function getMode() {
  const got = await chrome.storage.local.get(MODE_KEY);
  const v = got[MODE_KEY];
  return v === 'off' || v === 'zh' ? v : 'dual'; // 默认双语
}

function paintBadge(mode) {
  const b = BADGE[mode] || BADGE.dual;
  chrome.action.setBadgeText({ text: b.text });
  chrome.action.setBadgeBackgroundColor({ color: b.color });
}

chrome.action.onClicked.addListener(async () => {
  const cur = await getMode();
  const next = MODES[(MODES.indexOf(cur) + 1) % MODES.length];
  await chrome.storage.local.set({ [MODE_KEY]: next });
  paintBadge(next);
  const label = { off: '关闭', dual: '双语对照', zh: '仅译文' }[next];
  console.log('[GHZ] 模式 → ' + label);
});

// ─────────── 右键菜单：强制重翻 ───────────
chrome.runtime.onInstalled.addListener((details) => {
  // 首次安装：直接打开设置页，别让用户面对一个不会工作的扩展
  if (details.reason === 'install') chrome.runtime.openOptionsPage();
  // 先清掉可能残留的旧菜单，否则 id 重复会报错
  chrome.contextMenus.removeAll(() => {
    chrome.contextMenus.create({
      id: 'ghz-refresh',
      title: '重新翻译本页（忽略缓存）',
      contexts: ['page'],
      documentUrlPatterns: ['https://github.com/*'],
    });
  });
});

chrome.contextMenus.onClicked.addListener((info, tab) => {
  if (info.menuItemId !== 'ghz-refresh' || !tab?.id) return;
  chrome.tabs.sendMessage(tab.id, { type: 'forceRefresh' }, () => void chrome.runtime.lastError);
});

// ─────────── 消息 ───────────
chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (!msg || msg.type !== 'translate') return;
  // 全量打印，方便在控制台里搜关键词
  console.log('[GHZ] 请求 | ctx=' + JSON.stringify((msg.context || '').slice(0, 50)) +
    ' | text=' + JSON.stringify(msg.text.slice(0, 46)));
  translateWithCache(msg.text, msg.context, msg.skipCache)
    .then(({ text, cached }) => sendResponse({ ok: true, text, cached }))
    .catch((e) => sendResponse({ ok: false, error: String(e.message || e) }));
  return true;
});

// 缓存统计接口（给 content 打印用）
chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (!msg || msg.type !== 'cacheStats') return;
  chrome.storage.local.get(null).then((all) => {
    const keys = Object.keys(all).filter((k) => k.startsWith(CACHE_PREFIX));
    sendResponse({ ok: true, entries: keys.length });
  }).catch(() => sendResponse({ ok: false }));
  return true;
});

chrome.runtime.onInstalled.addListener(async () => {
  paintBadge(await getMode());
  console.log('[GHZ] background v0.5.1 ready | pipeline v' + PIPELINE_VERSION + ' | key 长度 =', CONFIG.apiKey.length);
});

// 调试接口：在 Service Worker 控制台里可直接调用
globalThis.__ghzDebug = {
  callLLM: (text, context) => callLLM(text, context),
  translateWithCache: (text, context) => translateWithCache(text, context),
  clearCache: async () => {
    const all = await chrome.storage.local.get(null);
    const keys = Object.keys(all).filter((k) => k.startsWith(CACHE_PREFIX));
    await chrome.storage.local.remove(keys);
    return keys.length;
  },
  CONFIG,
};

// Service Worker 每次被唤醒都打一次，便于确认跑的是新代码
console.log('[GHZ] SW alive | pipeline v' + PIPELINE_VERSION);
