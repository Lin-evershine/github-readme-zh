# Chrome Web Store 上架材料

提交地址：<https://chrome.google.com/webstore/devconsole>
（需先注册开发者账号，一次性 $5）

---

## 基本信息

| 字段 | 内容 |
|---|---|
| 名称 | GitHub README 中文阅读层 |
| 简称（English） | GitHub README Chinese Reader |
| 类别 | 开发工具（Developer Tools）或 生产工具（Productivity） |
| 语言 | 中文（简体）、English |
| 主页 | https://github.com/Lin-evershine/github-readme-zh |
| 隐私政策 | https://github.com/Lin-evershine/github-readme-zh/blob/main/docs/privacy-policy.md |

---

## 简短描述（132 字符以内）

**中文：**

```
把 GitHub 仓库首页的 README 翻译成中文。代码、型号、产品名保持原样，双语对照显示。
```

（38 字，安全）

**English:**

```
Translate GitHub repository README into Chinese. Code, model numbers and product names stay untouched.
```

（103 字符，安全）

---

## 详细描述

**中文：**

```
一个把 GitHub 仓库首页 README 翻译成中文的浏览器扩展。

译文以双语对照形式显示在原文下方，原文完整保留。代码、标识符、设备型号不会被翻译。


它做什么

· 翻译仓库首页 README 的正文、标题、列表、表格
· 双语对照，可切换为「仅译文」模式（隐藏原文）
· 保留原始元素：行内代码、图片与 emoji、粗体、链接
· 每个段落带上所属章节标题作为上下文，帮助消解缩写与指代
· 译文缓存，同一段落只翻译一次
· 仓库本身提供官方中文版 README 时，先提示而不是自动翻译


它不做什么

· 不翻译 GitHub 界面（菜单、按钮、侧边栏）
· 不翻译 issue、Pull Request、wiki、代码文件页
· 不修改仓库，也不改变页面跳转
· 不上传任何内容到作者服务器（本扩展没有服务器）


需要准备什么

本扩展需要你自己准备一个兼容 OpenAI 的翻译接口，填入 API Key 后使用。
设置页内置 DeepSeek、OpenAI、Kimi 三种，也可以填写任意 OpenAI 兼容地址。

Key 只保存在本机浏览器中，只发送到你填写的接口地址。
翻译产生的费用由你的服务商按量计费，一个中等长度的 README 首次翻译约几分钱，之后命中缓存不再产生费用。


已知限制

· 仅支持仓库首页，issue / PR / wiki 不生效
· 首次翻译较慢：400 段的 README 约需 2 分钟，缓存后约 1 秒
· 翻译质量取决于所选模型
· GitHub 页面改版可能导致需要更新选择器


使用方式

1. 安装后首次会自动打开设置页，填入接口地址与 API Key
2. 打开任意仓库首页，约 1 秒后开始翻译
3. 点扩展图标可在「关闭 / 双语 / 仅译文」之间切换
4. 页面上右键可选择「重新翻译本页（忽略缓存）」
```

**English:**

```
A browser extension that translates the README on a GitHub repository's home page into Chinese.

Translations appear as bilingual pairs under each original paragraph. The original text is kept intact. Code, identifiers and device models are not translated.


What it does

· Translates README body text, headings, lists and tables on repository home pages
· Bilingual pairs, with a Chinese-only mode that hides the original
· Preserves inline code, images and emoji, bold text and links
· Sends the nearest section heading as context, which helps resolve abbreviations
· Caches translations so each paragraph is translated once
· Shows a notice instead of translating when the repository ships an official Chinese README


What it does not do

· Does not translate the GitHub interface
· Does not translate issues, pull requests, wikis or code file pages
· Does not modify repositories or change page routing
· Does not upload anything to the author's servers (there are none)


What you need

This extension requires an OpenAI-compatible translation endpoint and an API key.
DeepSeek, OpenAI and Kimi are built in; any OpenAI-compatible endpoint also works.

The key is stored locally and sent only to the endpoint you configure. Usage is billed by your provider — a medium README costs a fraction of a cent for the first translation, and nothing afterwards thanks to caching.


Known limitations

· Repository home pages only
· First translation is slow: a 400-segment README takes about 2 minutes
· Quality depends on the chosen model
· GitHub redesigns may require selector updates
```

---

## 权限用途说明（提交表单逐条填写）

| 权限 | 填写内容（中文） |
|---|---|
| `storage` | 在本机保存 API Key、接口地址与译文缓存，不上传 |
| `contextMenus` | 提供「重新翻译本页（忽略缓存）」的右键菜单项 |
| `host_permissions` — `https://github.com/*` | 读取仓库首页 README 的文字，并把译文插入页面显示 |
| `host_permissions` — `https://api.deepseek.com/*` | 向用户选择的 DeepSeek 翻译接口发送请求 |
| `host_permissions` — `https://api.openai.com/*` | 向用户选择的 OpenAI 翻译接口发送请求 |
| `host_permissions` — `https://api.moonshot.cn/*` | 向用户选择的 Kimi 翻译接口发送请求 |
| `optional_host_permissions` — `https://*/*` | 仅当用户填写自定义接口地址并确认授权时，才访问该地址 |

**远程代码使用**：本扩展不加载任何远程代码，全部逻辑打包在扩展内。

**数据使用声明（Data usage）**：勾选「不收集用户数据」相关选项。
页面文字仅在用户设备与用户自己配置的接口之间传输，扩展作者无法获取。

---

## 图形素材

| 素材 | 规格 | 状态 |
|---|---|---|
| 扩展图标 | 128×128 PNG | ✅ `ext/icons/icon128.png` |
| 截图 | 1280×800 或 640×400，最多 5 张 | 待补充 |
| 小型宣传图 | 440×280 PNG/JPEG | 可选 |
| 大型宣传图 | 920×680 PNG/JPEG | 可选 |

### 建议的 5 张截图

1. **翻译前**：一个英文 README 的仓库首页，标题栏可见项目名
2. **双语对照**：同一页面，段落下方出现中文（核心卖点）
3. **仅译文模式**：点图标切到 `中`，页面只剩中文
4. **专有名词保留**：选一个含设备型号的 README（如 `pcileech-fpga`），证明 `CaptainDMA`、`XC7A100T-484` 没被翻坏
5. **设置页**：显示接口配置与缓存管理，证明 Key 只存本机

> 截图建议使用浅色主题，1280×800，窗口不要包含个人信息（用户名、私有仓库）。

---

## 审核可能被问的问题

**Q：为什么需要用户自己填 API Key？为什么不内置翻译服务？**

本扩展刻意不设服务器：内置服务意味着运营成本、内容中转和隐私风险。让用户使用自己的接口，可以保证页面内容只在用户与被选服务商之间流动，作者无法获取任何内容。这也是本扩展权限范围较小的原因。

**Q：为什么需要访问 github.com？**

扩展的全部功能就是在仓库首页读取 README 并把译文插入页面，没有该权限无法工作。

**Q：是否会修改用户数据？**

不会。扩展只读取 README 文本并插入译文元素，不修改仓库、不提交内容、不读取输入框。

---

## 提交前检查清单

- [ ] 开发者账号已注册（$5）
- [ ] 隐私政策链接可访问
- [ ] 截图已准备（至少 1 张，建议 5 张）
- [ ] 包体积检查（当前约 44 KB）
- [ ] 用打包后的 zip 实际安装验证过
- [ ] 检查 manifest 里没有硬编码的 Key
- [ ] 描述里没有「最好」「第一」这类无法验证的表述（商店政策禁止）
