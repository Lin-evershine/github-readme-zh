# GitHub README Chinese Reader

A Chrome extension (Manifest V3) that translates the **README on a repository's home page** into Simplified Chinese.

Translations appear under each original paragraph as a bilingual pair. The original text is kept intact. Code and identifiers stay in English; product names and model numbers are kept in English by the model, with pattern rules covering three common shapes.

**Languages:** English ｜ [简体中文](README.zh-CN.md)

---

## What it does

- Translates body text, headings, lists and table cells of the README on repository home pages
- Shows translations as bilingual pairs; can switch to Chinese only (hides the original)
- Three shapes are protected by rules before sending: all-caps (`GBOX`), capital plus digits (`Thunderbolt3`), identifiers containing digits (`XC7A100T-484`). Everything else is left to the model
- Preserves original elements: inline code, images and emoji, links (with translated text), bold formatting
- Uses the nearest section heading as context, which resolves abbreviations and back-references
- Caches translations: each unique paragraph is translated once
- If the repository ships an official Chinese README, shows a notice instead of translating automatically

## What it does not do

Explicit boundaries:

- **Does not translate the interface** (menus, buttons, sidebars). Use something like [github-chinese](https://github.com/setube/github-chinese) for that; the two do not conflict
- **Does not translate** issues, pull requests, wikis, code file pages, or commit messages
- **Does not modify repositories** or change page routing
- **Does not upload** page content to the author's servers (this project has no servers)

## Install

Requires a Chromium-based browser (Chrome, Edge, Brave, Arc — version 110 or later).

### Option 1: Edge Add-ons store

> Currently under review. Once published, this section will link to the store listing.

### Option 2: Load manually

1. Download the zip from [Releases](../../releases) and extract it
2. Open `edge://extensions` (or `chrome://extensions`)
3. Enable **Developer mode**
4. Click **Load unpacked** and select the extracted folder
5. The options page opens automatically on first install

> There is no Chrome Web Store listing. The Chrome Web Store charges a one-time $5 developer fee that requires an international credit card, which the author does not have. The same package works in Chrome when loaded manually.

## Configure

The extension needs an OpenAI-compatible translation endpoint. Three are built in:

| Provider | Base URL |
|---|---|
| DeepSeek | `https://api.deepseek.com` |
| OpenAI | `https://api.openai.com/v1` |
| Kimi / Moonshot | `https://api.moonshot.cn/v1` |

Any OpenAI-compatible endpoint works too (you will be asked to grant access to that domain when saving).

Enter an API key, click **Save**, then **Test connection**.

**The key is stored locally in `chrome.storage.local`** and is sent only to the endpoint you configure.

## Usage

Open any repository home page. After about a second, translation starts and Chinese appears top-to-bottom.

Click the extension icon to cycle through three states:

| Badge | State |
|---|---|
| `OFF` | Disabled |
| `双` | Bilingual pairs (default) |
| `中` | Chinese only, original hidden |

**Right-click anywhere and choose 重新翻译本页（忽略缓存）** — discards current translations, calls the API again, and overwrites the cache with the new results.

If a repository ships an official Chinese README (a link to `README.zh-CN.md` or similar), a notice appears at the top and translation does **not** start automatically. You can open the official version or translate anyway.

## How it works

```
Extract block-level elements inside .markdown-body
  ↓
Slot out fragments the model must not touch:
  · ⟦0⟧        code, images, model numbers
  · ⟦o0⟧…⟦c0⟧  bold / links — markup kept, text inside still translated
  ↓
Send to the model, with the nearest heading as context
  ↓
Verify placeholders and pair order
  · pass  → restore original DOM nodes
  · fail  → retry once, then drop formatting and keep the text
  ↓
Insert translation (original untouched)
```

Placeholders keep the model from seeing what it must not translate. Code, images and the three rule-matched identifier shapes are sent as placeholders and restored as the original nodes. Other proper nouns — `CaptainDMA`, `PCILeech` — are left visible to the model and depend on its judgement; see the trade-off section below.

## Design trade-off: why there are so few rules

Protecting proper nouns with pattern rules is easy to get wrong. Every rule introduced so far produced false positives somewhere:

- `Right-click` was treated as a model number and left untranslated
- `CaptainDMA` protected correctly, but the placeholder it produced prevented the model from reordering the sentence

After testing, only three forms are still matched by rules — all-caps (`GBOX`), capital plus digits (`Thunderbolt3`), and identifiers containing digits (`XC7A100T-484`). Everything else is left to the model's judgement, with the model told which categories to keep in English.

**The cost:** on a weaker or cheaper model, proper nouns may be translated incorrectly, and there is no rule-based fallback. If you switch models, verify against a page like `ufrisk/pcileech-fpga` first.

## Limitations

Known, deliberate, or unresolved:

- **Requires an API key; usage costs money.** A medium README is 30–80 segments, roughly a fraction of a cent per first translation at DeepSeek pricing. Cached pages cost nothing.
- **Repository home pages only.** Issues, pull requests, wikis and file pages are not supported.
- **First translation is slow.** A 400-segment README takes about 2 minutes at concurrency 3; cached pages load in about a second.
- **Formatting may occasionally be dropped.** Bold text and link text are translated through paired markers. If the model breaks a pair, that paragraph falls back to plain text — content still translated, formatting lost.
- **Inline code stays English.** This is by design.
- **Chinese in table cells makes tables taller.** Compact cell styles help but do not eliminate this.
- **Translation quality depends on the model.** The default model is acceptable for technical writing; long sentences can read stiffly.
- **GitHub redesigns may break extraction.** The selectors will need updating when the page structure changes.

## Privacy

- Page content goes only to the translation endpoint you configure; it never touches the author's infrastructure
- Translations are cached in your local `chrome.storage.local`
- No analytics or telemetry
- Uninstalling the extension clears configuration and cache

## Status

Early (0.8.x). The core flow works; edge cases are still being handled. See Issues for known problems.

## Development

```
ext/            Extension source (load this directory directly)
  manifest.json
  content.js    Extraction, placeholders, rendering
  background.js API calls, cache, toggle, context menu
  options.html  Settings page
  options.js

docs/           Design and research notes (optional reading)
proto/          Experiment scripts kept as a record of how decisions were made
```

## License

MIT
