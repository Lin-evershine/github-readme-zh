/**
 * 设置页逻辑
 *
 * 配置存在 chrome.storage.local，background 每次请求时读取（带内存缓存）。
 * Key 只发往用户填写的 baseURL。
 */

const K = {
  apiKey: 'ghz:apiKey',
  baseURL: 'ghz:baseURL',
  model: 'ghz:model',
};
const CACHE_PREFIX = 'ghz:c:';

const $ = (id) => document.getElementById(id);
const provider = $('provider');
const baseURL = $('baseURL');
const model = $('model');
const apiKey = $('apiKey');
const statusEl = $('status');
const cacheCount = $('cacheCount');
const cacheStatus = $('cacheStatus');

function setStatus(el, text, kind) {
  el.textContent = text;
  el.className = 'status' + (kind ? ' ' + kind : '');
}

// ─────────── 加载 ───────────
async function load() {
  const got = await chrome.storage.local.get([K.apiKey, K.baseURL, K.model]);
  apiKey.value = got[K.apiKey] || '';
  baseURL.value = got[K.baseURL] || 'https://api.deepseek.com';
  model.value = got[K.model] || 'deepseek-chat';

  // 匹配预设服务商
  const match = [...provider.options].find(
    (o) => o.value === baseURL.value + '|' + model.value
  );
  provider.value = match ? match.value : 'custom';

  await refreshCacheCount();
}

async function refreshCacheCount() {
  const all = await chrome.storage.local.get(null);
  const n = Object.keys(all).filter((k) => k.startsWith(CACHE_PREFIX)).length;
  cacheCount.textContent = n + ' 条';
}

// ─────────── 服务商联动 ───────────
provider.addEventListener('change', () => {
  if (provider.value === 'custom') return;
  const [b, m] = provider.value.split('|');
  baseURL.value = b;
  model.value = m;
});

// ─────────── 显示/隐藏 Key ───────────
$('toggleKey').addEventListener('click', () => {
  const hidden = apiKey.type === 'password';
  apiKey.type = hidden ? 'text' : 'password';
  $('toggleKey').textContent = hidden ? '隐藏' : '显示';
});

// ─────────── 保存 ───────────
$('save').addEventListener('click', async () => {
  const key = apiKey.value.trim();
  if (!key) return setStatus(statusEl, '请先填写 API Key', 'bad');
  if (!/^[A-Za-z0-9_\-]{8,}$/.test(key)) {
    return setStatus(statusEl, 'Key 格式不对：应该是纯英文数字（不能有中文或空格）', 'bad');
  }

  const url = baseURL.value.trim().replace(/\/$/, '');
  let origin;
  try {
    origin = new URL(url).origin + '/*';
  } catch (e) {
    return setStatus(statusEl, '接口地址格式不对', 'bad');
  }

  // 自定义服务商需要动态申请访问权限（必须在点击事件里请求）
  const has = await chrome.permissions.contains({ origins: [origin] });
  if (!has) {
    const granted = await chrome.permissions.request({ origins: [origin] });
    if (!granted) {
      return setStatus(statusEl, '没有授权访问 ' + origin + '，请求会失败', 'bad');
    }
  }

  await chrome.storage.local.set({
    [K.apiKey]: key,
    [K.baseURL]: url,
    [K.model]: model.value.trim(),
  });
  setStatus(statusEl, '已保存 ✓ 回到 GitHub 页面刷新即可生效', 'ok');
});

// ─────────── 测试连接 ───────────
$('test').addEventListener('click', async () => {
  const key = apiKey.value.trim();
  if (!key) return setStatus(statusEl, '请先填写 API Key', 'bad');

  const base = baseURL.value.trim().replace(/\/$/, '');
  const url = base + '/chat/completions';
  try {
    const origin = new URL(base).origin + '/*';
    const has = await chrome.permissions.contains({ origins: [origin] });
    if (!has) {
      setStatus(statusEl, '请先点「保存」授权访问该地址', 'bad');
      return;
    }
  } catch (e) {
    setStatus(statusEl, '接口地址格式不对', 'bad');
    return;
  }
  setStatus(statusEl, '正在测试…');

  const t0 = Date.now();
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer ' + key,
      },
      body: JSON.stringify({
        model: model.value.trim(),
        messages: [{ role: 'user', content: '回复两个字：正常' }],
        max_tokens: 16,
        stream: false,
      }),
    });
    const ms = Date.now() - t0;
    if (!res.ok) {
      const body = await res.text().catch(() => '');
      return setStatus(statusEl, `失败 HTTP ${res.status}：${body.slice(0, 120)}`, 'bad');
    }
    const data = await res.json();
    const reply = data.choices?.[0]?.message?.content?.trim() || '(空)';
    setStatus(statusEl, `连接正常 ✓ 耗时 ${ms}ms，模型回复：${reply.slice(0, 40)}`, 'ok');
  } catch (e) {
    setStatus(statusEl, `连接失败：${e.message}`, 'bad');
  }
});

// ─────────── 清空缓存 ───────────
$('clearCache').addEventListener('click', async () => {
  const all = await chrome.storage.local.get(null);
  const keys = Object.keys(all).filter((k) => k.startsWith(CACHE_PREFIX));
  await chrome.storage.local.remove(keys);
  await refreshCacheCount();
  setStatus(cacheStatus, `已清空 ${keys.length} 条缓存`, 'ok');
});

load();
