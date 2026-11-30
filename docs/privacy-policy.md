# 隐私政策 · Privacy Policy

**GitHub README 中文阅读层**（Chrome 扩展，以下简称「本扩展」）
最后更新：2026-11-30

---

## 概要

本扩展没有服务器，不收集任何用户数据。所有翻译请求由用户自己配置的第三方接口处理。

## 收集哪些数据

**不收集。** 本扩展不收集、不上传、不存储任何个人信息、浏览记录、账号信息或使用统计。

## 页面内容如何处理

打开 GitHub 仓库首页时，本扩展读取该页面 README 的正文文字，并在本机做以下处理：

1. 抽取需要翻译的段落
2. 把代码、图片、型号等片段替换为占位符
3. 将处理后的文字发送到**你自己在设置页填写的翻译接口**
4. 收到译文后在本机还原并显示

**这些文字不会发送给本扩展的作者，作者也无法获取。** 本扩展没有服务器，没有后端，没有日志收集。

发送目标由你决定，见设置页的「接口地址」。你使用的翻译服务商如何处理这些文字，适用该服务商自己的隐私政策。

## 本地存储

本扩展使用浏览器的 `chrome.storage.local` 保存两类数据，**均只存在于你的设备上**：

| 数据 | 用途 |
|---|---|
| API Key、接口地址、模型名 | 调用你配置的翻译接口 |
| 译文缓存 | 避免重复翻译同一段文字 |

卸载扩展会一并清除上述数据。

## 权限说明

| 权限 | 用途 |
|---|---|
| `storage` | 保存上述配置与缓存 |
| `contextMenus` | 提供「重新翻译本页」右键菜单 |
| 访问 `github.com` | 读取仓库首页的 README 文字，并把译文插入页面 |
| 访问 `api.deepseek.com` / `api.openai.com` / `api.moonshot.cn` | 向这三家内置接口发送翻译请求 |
| 可选的任意站点访问 | 仅在你自己填写了自定义接口地址、并点击确认授权后才会申请 |

## 不做什么

- 不注入广告
- 不修改 GitHub 账号数据
- 不读取你在 GitHub 上的输入内容（搜索框、评论框等）
- 不跟踪你的浏览行为

## 儿童隐私

本扩展不面向 13 岁以下儿童，也不收集任何年龄相关信息。

## 政策变更

若本政策有实质变更，会更新本文档的「最后更新」日期并在仓库提交记录中体现。

## 联系方式

通过本项目的 GitHub Issues 反馈：<https://github.com/Lin-evershine/github-readme-zh/issues>

---

# Privacy Policy (English)

**GitHub README Chinese Reader** (Chrome extension)

This extension has no server and collects no user data. All translation requests are handled by a third-party endpoint that you configure yourself.

It reads the README text on repository home pages, replaces code and identifiers with placeholders locally, sends the remaining text to **the endpoint you configured**, and renders the result back into the page. Nothing is sent to the extension's author.

Configuration and translation cache are stored locally via `chrome.storage.local` and are removed when the extension is uninstalled. No analytics, no tracking, no ad injection.

Permissions: `storage` (save settings and cache), `contextMenus` (the "re-translate this page" menu item), access to `github.com` (read README text and insert translations), access to the three built-in translation endpoints, and optional access to any custom endpoint you choose to configure.

Contact: <https://github.com/Lin-evershine/github-readme-zh/issues>
