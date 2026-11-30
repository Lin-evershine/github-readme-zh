# 翻译引擎接入规格

> 配套 [技术方案.md](技术方案.md) §4。本文回答一个问题：**默认用哪个免费服务、用户怎么换、换的时候代码层面要处理什么。**

---

## 1. 设计目标

1. **装上就能用**：零配置、零注册、零 Key
2. **随时可换**：设置页一键切换，不用改代码
3. **换的时候不塌**：不同引擎能力不同，切换后行内结构策略自动适配
4. **挂了能活**：任何一家失效，自动轮到下一家

第 3 条是工程难点：**有的引擎保留 HTML 标签，有的完全不保留。** 如果按「保留」写死，切到「不保留」的引擎上页面就会出乱码。所以能力位必须显式声明。

---

## 2. 能力矩阵

> **硬约束：默认引擎必须在国内网络直连可用，不需要任何代理。**
>
> 标记 ✅ 表示已实测或公开资料核实；⚠️ 表示需 M0 实测确认。
>
> 实测环境为国内网络（2026-11-30）：`translate.googleapis.com` 连接超时、`edge.microsoft.com/translate/auth` 返回 404、百度/腾讯/有道均返回 200。**这直接决定了排序。**

| 引擎 | 国内直连 | HTML 保留 | 批量 | 需要 Key | 本机 | 免费额度 | 备注 |
|---|---|---|---|---|---|---|---|
| **Chrome 内置 Translator** | ✅ 无需网络¹ | ❌ | 逐段 | ❌ | ✅ | 无限 | 首选：唯一零配置又不出境 |
| **腾讯云 TMT** | ✅ 实测 200 | ⚠️ | ⚠️ | ✅ | ❌ | **500 万字符/月** | 额度最大方，签名复杂 |
| **百度翻译开放平台** | ✅ 实测 200 | ⚠️ | ⚠️ | ✅ | ❌ | **100 万字符/月**（实名） | 签名最简单，适合首选接入 |
| **有道智云** | ✅ 实测 200 | ⚠️ | ⚠️ | ✅ | ❌ | 有小额免费体验 | 备选 |
| **阿里云 / 火山引擎** | ✅ 实测可达 | ⚠️ | ⚠️ | ✅ | ❌ | 需核实 | 备选 |
| **Google `translateHtml`** | ❌ 实测超时 | ✅ | ✅ 数组 | ⚠️ | ❌ | 无明确额度 | **不能作默认** |
| **Google Cloud v2** | ❌ | ✅ `format=html` | ✅ | ✅ | ❌ | 有每月额度 | 需代理，仅高阶用户 |
| **微软 `translatetext`** | ⚠️ 端点已变更 | ❌ 无 markup | ✅ 数组 | ❌ | ❌ | 非官方 | [2026-07 换端点](https://github.com/mengxi-ream/read-frog/commit/f4bcbf080663c4fc73fbac2f87529854475c3b4e.patch)，旧 token 端点已 404 |
| **DeepL API Free** | ⚠️ 可达需 Key | ✅ `tag_handling=html` | ✅ | ✅ | ❌ | 每月有限额度 | 质量好，但国内访问不稳定 |
| **自定义 HTTP** | 用户定 | 用户声明 | 用户声明 | 用户填 | 用户定 | 用户自定 | 留给自建服务 |

¹ Chrome 内置翻译的**推理**在本机，不需要网络；但首次下载语言模型可能依赖 Google 的 CDN，国内是否可达必须实测。若模型下载失败，自动降级到词库层。

### 2.1 三个必须记住的结论

**结论零：没有任何一个「零配置的云端免费端点」可以依赖。**

两轮实测（2026-11-30，用户真实网络 + 本机沙箱交叉验证）：

| 端点 | 结果 | 解读 |
|---|---|---|
| Google `translate_a/single` | **429** / 1.95s | 网络**可达**，但已被限流。429 比超时更麻烦——它活着，只是对你关门 |
| Google `translate-pa/v1/translateHtml` | 404 / 1.85s | 用 GET 测的；该端点只收 POST，**需 POST 复测**，且大概率要 Key |
| 微软 `translatetext` | **000** / 6.0s | 不可达 |
| 百度翻译 | **200** / 0.25s | 通，需 Key |
| 腾讯云 TMT | **200** / 0.09s | 通，最快，需 Key |

注意两个环境给出的结果并不一致：本鱼沙箱里 Google 是 `000`（超时），用户环境里是 `429`。**这说明网络环境差异极大，任何硬编码的默认顺序都是错的。**

所以：

- ❌ **Google 免费端点不能做默认**：限流，且未来可能更严
- ❌ **微软不能做默认**：不可达
- ✅ **真正的零配置只剩两样**：词库（离线）+ Chrome 本机翻译（实测 `downloadable`）
- ✅ **想要云端质量** → 引导用户配一个国内 Key（百度签名最简单，腾讯额度最大）
- ✅ **必须运行时探测**，不能写死顺序

> 一句话：**「装上就能用」的免费云端翻译，在这个场景下不存在。** 要质量就得配一次 Key，要么就接受本机翻译的水平。

**结论一：微软免费端点不能保留结构。**

它的旧 token 端点（`edge.microsoft.com/translate/auth`）已在 2026-07 被上游移除并返回 404；新端点 `edge.microsoft.com/translate/translatetext` 未认证、接收裸 JSON 字符串数组，但**没有 markup 保留模式**。read-frog 因此把微软从「仅翻译页面」模式里移除。

→ 在微软上，所有行内元素必须退化为**纯文本占位符**。

**结论二：Google 会翻标签「之间」的文本，只保护标签本身。**

Google Cloud Translation Basic 官方说明：不翻译任何 HTML 标签，只翻标签之间的文本，输出保留标签，且**标签顺序可能因语序变化而改变**。

→ 这意味着 `<code>npm install</code>` 里的 `npm install` **会被当成自然语言翻译**。所以代码必须抽成占位符，不能指望标签保护它。这正是技术方案 §2.2 的核心。

---

## 3. 路由与熔断

### 3.1 默认路由链（国内网络优先）

```
用户配置 > 当地可用性 > 离线兜底
```

```
┌─ 用户显式指定了引擎？ ────────────► 用它（失败直接报，不偷偷换）
│
├─ 词库命中？ ────────────────────► 直接替换（离线，任何网络都能用）
│
├─ Chrome ≥138 且语言模型已就绪？ ──► L1 本机翻译（零网络、零成本）
│
├─ 用户配了国内 Key？ ────────────► 腾讯 / 百度 / 有道（按连通性挑）
│
├─ 没配 Key？ ────────────────────► 引导配置（约 3 分钟），期间只用词库
│
└─ 全挂 ─────────────────────────► 停用，图标红点
```

**为什么不再自动兜底 Google / 微软**：

- Google 在目标网络下**不可达**（实测连接超时）
- 微软 token 端点**已 404**
- 偷偷尝试一个必然失败的端点，只会让用户白等 8 秒超时，然后看到「翻译失败」

**首启连通性探测**（一次，结果缓存 24 小时）：

```
启动时并行探测：百度 / 腾讯 / 有道 / Chrome 本机模型状态
→ 全部失败：提示「请配置翻译服务」+ 一键跳转设置页
→ 部分可用：自动选中延迟最低且已配 Key 的那个
```

**「用户显式指定」必须不偷偷换**：用户选了腾讯，就不能在失败时悄悄把内容发给别家——这是隐私承诺的一部分。免费端点这条尤其重要，因为免费服务通常没有隐私承诺。

### 3.2 熔断参数

| 参数 | 值 |
|---|---|
| 连续失败阈值 | 3 次 |
| 熔断时长 | 60s |
| 退避 | 1s → 2s → 4s |
| 单请求超时 | 8s |
| 全链失败上限 | 12s 后放弃本批 |

### 3.3 节流

```
全局队列，最小间隔 120ms
同域并发 2
批量窗口：收集 120ms 内的待译段落合并
```

参考社区实践（[fluentread](https://github.com/bistutu/fluentread) 记录了 Google 免费端点的 120ms 收集、32 项/10000 转义字符分包、共享限流退避），这套参数不是拍脑袋的。

---

## 4. 逐家接入规格

> **阅读顺序按国内可用性排，不是按知名度排。**
> 4.1 Chrome 本机 → 4.5 腾讯 → 4.6 百度（这三家是实际会用的）
> 4.2/4.3 Google 系、4.4 微软、4.7 DeepL 在目标网络下不可用或受限，保留规格是为了「用户有代理时能用」，**不作为默认**。
> 想加有道/阿里/火山，照着 4.5 的模板写即可（`capabilities` 待实测）。

### 4.1 Chrome 内置 Translator API ⭐ 首选

**优势**：本地推理、内容不出机、免费无限、无需 Key。对私有仓库是唯一可用的云端级质量方案。

```ts
// 可用性检查
const availability = await Translator.availability({ sourceLanguage: 'en', targetLanguage: 'zh' });
// 'unavailable' | 'downloadable' | 'downloading' | 'available'

if (availability === 'downloadable') {
  // 需要用户确认后下载模型（数 MB，一次性）
  const translator = await Translator.create({
    sourceLanguage: 'en',
    targetLanguage: 'zh',
    monitor(m) {
      m.addEventListener('downloadprogress', e => updateProgress(e.loaded / e.total));
    }
  });
}
```

**接入注意**：

- 首次需要下载语言包，必须有进度提示，不能卡住
- 必须检测 `chrome.i18n` / `self.ai` 可用性，不能假定存在
- **不支持 HTML**：输入必须是纯文本，所有行内元素退化为占位符
- 逐段调用，无批量接口 → 用并发 2–4 提速
- 质量中等，适合做默认兜底而非「高质量选项」的卖点
- Firefox / Safari 不支持（`Translator` 全局不存在）

**隐私价值极高**：这是唯一能对私有仓库开启的「自动翻译」。

---

### 4.2 Google `translateHtml` 免费端点

社区使用中，内置于 Chrome 用于翻译网页。**注意：不要硬编码他人的 API Key。**

```
POST https://translate-pa.googleapis.com/v1/translateHtml
Content-Type: application/json+protobuf
X-Goog-API-Key: <用户自填或留空实测>

[[["Hello world","Next paragraph"],"en","zh-CN"],"wt_lib"]
```

- Body 是数组，**天然支持批量**
- 返回结构与输入对应，保留 HTML 标签
- 中文资料显示该端点被作为旧免费端点的替代（[参考](https://locdd.com/t/topic/83955/9)）

**风险**：

- 非官方接口，无 SLA，历史上已有关停先例
- 是否需要有效 Key 必须实测
- 触发限流时的响应形态未知

**策略**：作为「默认免费」候选之一，但**永远配好备用引擎**，且不承诺稳定性。

> 关于是否内置社区公开的 Key：**不建议**。既可能随时失效，也有合规风险。做法是端点内置、Key 由用户自填（可留空先试）。

---

### 4.3 Google Cloud Translation v2（用户自备 Key）

最稳的 Google 路线，用户自己有 GCP 项目即可。

```
POST https://translation.googleapis.com/language/translate/v2
{
  "q": ["Use ⟦0⟧ to install.", "..."],
  "source": "en",
  "target": "zh-CN",
  "format": "html"
}
```

- `format: "html"` 是关键——保留标签、按语序重排
- 支持批量数组
- 有每月免费额度，超出按字符计费（以官网为准）
- 隐私：内容发往 Google，需在设置页明确告知

---

### 4.4 微软 `translatetext`（免费、无结构）

```
POST https://edge.microsoft.com/translate/translatetext
Content-Type: application/json
Body: ["Hello world", "Next paragraph"]
```

- 未认证、裸 JSON 字符串数组
- **无 markup 保留模式** → 所有行内结构必须走占位符
- 旧 token 端点已 404，不要再用
- 非官方接口，随时可能变

---

### 4.5 腾讯云 TMT（推荐给国内用户）

额度最大方的一家：**每月 500 万字符免费**（[参考](https://cloud.tencent.com/product/tmt)）。需要用户自己申请，并注意关闭后付费以免超量扣费。

```
POST https://tmt.tencentcloudapi.com
X-TC-Action: TextTranslate
{
  "SourceText": "...",
  "Source": "en",
  "Target": "zh",
  "ProjectId": 0
}
```

- 需要 SecretId / SecretKey，**签名逻辑需要实现 TC3-HMAC-SHA256**（或用官方 SDK）
- ⚠️ 是否支持 HTML / 批量：待实测
- 国内访问快，这是相对 Google 的明显优势

---

### 4.6 百度翻译开放平台

**100 万字符/月**（完成实名认证后；未认证 5 万）。需要 AppID + 密钥。

```
POST https://fanyi-api.baidu.com/api/trans/vip/translate
q=<文本>&from=en&to=zh&appid=..&salt=..&sign=..
```

- ⚠️ 是否支持 HTML / 批量：待实测
- 有单次长度限制，需要切分
- 签名 = MD5(appid + q + salt + 密钥)，实现简单

---

### 4.7 DeepL API Free

结构支持最好的一家：`tag_handling=html` 会保留 `<code>`、`<strong>` 等标签，且对占位符友好。

```
POST https://api-free.deepl.com/v2/translate
text=...&target_lang=ZH&tag_handling=html&source_lang=EN
```

- 质量通常优于 Google，尤其在技术文本上
- 免费额度有限（以官网为准），适合作为「用户想花钱换质量」的首选
- 支持批量（多个 `text` 参数）

---

### 4.8 自定义 HTTP 引擎

给「我有自己的翻译服务」的用户。配置形如：

```json
{
  "id": "custom-1",
  "name": "我的自建翻译",
  "capabilities": { "html": true, "batch": 10, "maxChars": 5000, "local": false, "needsKey": true },
  "request": {
    "url": "https://my-translator.example/api",
    "method": "POST",
    "headers": { "Authorization": "Bearer {{key}}" },
    "body": { "texts": "{{texts}}", "target": "{{lang}}" }
  },
  "response": { "path": "data.translations[].text" }
}
```

- `{{texts}}` / `{{text}}` / `{{lang}}` / `{{key}}` 是模板变量
- 支持数组或单条
- 必须让用户自己声明 `capabilities`，我们不做猜测

**这一条是「也可以（自己搭）」的答案。**

---

## 5. 切换引擎时会发生什么

这是整套设计里最容易被忽略的地方。用户从 Google 切到微软，**行内结构的处理方式必须自动改变**：

| 切换方向 | 发生什么 |
|---|---|
| 支持 HTML → 不支持 | 后续翻译全部改用纯文本占位符模式；已渲染的旧译文保持原样（不重译） |
| 不支持 HTML → 支持 | 新翻译使用 HTML 模式；建议提示「切换后新页面生效」 |
| 云端 → 本地 | 私有仓库自动解锁翻译能力 |
| 本地 → 云端 | 若当前是私有仓库，**阻止并提示** |

实现上就是 `serialize.ts` 读取 `provider.capabilities.html` 走两条分支。两条分支必须共用同一套占位符编解码与校验逻辑，只是「标签处理」不同。

---

## 6. 密钥与配置

```ts
// chrome.storage.local
{
  "ghz.provider": "google-free" | "chrome-local" | "microsoft-free" | "custom-1" | ...,
  "ghz.allowLocal": true,
  "ghz.keys": { "deepl": "...", "tencent": { "id": "...", "key": "..." } },
  "ghz.customProviders": [ ... ]
}
```

- Key 存在本机，**UI 必须明示「本机可读取，未加密」**
- 导出配置时排除 Key（除非用户勾选）
- 不把 Key 写进任何日志

---

## 7. 合规与署名

- 复用 [github-chinese](https://github.com/MaydayV/github-chinese) 词库前，**先确认其许可证并保留署名**
- 使用各家翻译服务需遵守其服务条款；免费端点的商用/高频使用可能违反条款，设置页应提示
- 不在扩展名、图标中使用 GitHub 商标元素
- 隐私政策需列出所有可能的接收方域名

---

## 8. M0 实测清单（引擎部分）

以下每一条都要用真实请求验证，结果回填进上表：

**Google**
- [ ] `translate-pa` 端点不带 Key 是否可用？
- [ ] 带社区 Key 是否可用？返回结构？
- [ ] 批量数组上限？单段字符上限？
- [ ] HTML 标签保留情况：`<strong>`、`<a>`、`<code>`
- [ ] 连续请求多少条第几次开始 429？

**微软**
- [ ] `translatetext` 端点当前是否可用？
- [ ] 请求体格式确认
- [ ] 是否真的完全没有 markup 模式
- [ ] 批量上限

**Chrome 内置**
- [ ] `Translator.availability()` 在实际浏览器的返回值
- [ ] 模型下载体积与耗时
- [ ] 中文译文质量抽样（10 段技术文本打分）
- [ ] 并发调用是否安全

**腾讯 / 百度 / DeepL**
- [ ] 是否支持 HTML
- [ ] 是否支持批量
- [ ] 单次长度上限
- [ ] 签名实现验证

**占位符**
- [ ] `⟦0⟧` 在每家引擎的存活率（这一条最重要）

---

## 9. 一句话总结

> **默认路径必须国内直连：词库保住离线可用，Chrome 本机平移零配置，腾讯/百度接管质量。把「换引擎」做成设置页的一行下拉框，用 `capabilities.html` 这个开关隔开两套结构策略。** 境外服务保留规格但不作默认——它们在你用户那边大概率连不上。

另外请记住本鱼实测踩到的两个坑：

- Google 翻译：**连不上**，别当默认
- 微软 `edge.microsoft.com/translate/auth`：**404**，别照旧文档写
