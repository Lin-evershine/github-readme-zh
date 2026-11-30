/**
 * GitHub UI 框架汉化 —— 控制台版（v0.1）
 *
 * 白名单式：只替换词库里「完全相等」的文本节点，其余一律不碰。
 * 不会翻译：搜索框内容、用户名、仓库名、文件名、commit 信息、README 正文。
 *
 * 用法：
 *   1. 打开任意 GitHub 页面
 *   2. Command + Option + J
 *   3. 粘贴全部内容，回车（被拦就手敲 allow pasting 再回车）
 *   4. 页面 UI 立刻变中文；刷新页面即恢复英文
 *
 * 自检：控制台会打印「扫描 / 替换 / 跳过」的统计。
 */
(() => {
  const DICT = {
    // 仓库导航
    'Code': '代码', 'Issues': '议题', 'Pull requests': '拉取请求', 'Agents': '智能体',
    'Actions': '操作', 'Projects': '项目', 'Security and quality': '安全与质量', 'Insights': '洞察',
    'Settings': '设置', 'About': '关于', 'Resources': '资源', 'Activity': '动态', 'Readme': '自述文件',
    // 统计与操作
    'Stars': '星标', 'Watchers': '关注者', 'Forks': '派生', 'Commits': '提交', 'Add file': '添加文件',
    'More': '更多', 'Public': '公开', 'Private': '私有', 'Archived': '已归档', 'Sponsor': '赞助',
    'Releases': '发行版', 'Packages': '软件包', 'Contributors': '贡献者', 'Languages': '语言',
    'Watch': '关注', 'Unwatch': '取消关注', 'Fork': '派生', 'Star': '星标', 'Unstar': '取消星标',
    'Report repository': '举报仓库', 'Dismiss banner': '关闭横幅',
    'Copy': '复制', 'Edit': '编辑', 'Delete': '删除', 'Save': '保存', 'Cancel': '取消',
    // 菜单与导航
    'Open menu': '打开菜单', 'Homepage': '主页', 'Switch repository': '切换仓库',
    'Create new...': '新建…', 'All issues': '所有议题', 'All pull requests': '所有拉取请求',
    'All repositories': '所有仓库', 'You have no unread notifications': '你没有未读通知',
    'Open user navigation menu': '打开用户导航菜单', 'Chat with Copilot': '与 Copilot 对话',
    'Sign in': '登录', 'Sign up': '注册', 'Sign out': '退出登录',
    'Repository navigation': '仓库导航', 'Enable 2FA': '启用双重验证',
    'Update': '更新', 'update': '更新',
    // 搜索与提示
    'Type / to search': '输入 / 搜索', 'to search': '搜索', 'Search or jump to...': '搜索或跳转…',
    // 文件与提交
    'Latest commit': '最新提交', 'Browse files': '浏览文件', 'Go to file': '跳转到文件',
    'Download ZIP': '下载 ZIP', 'Copy path': '复制路径', 'Copy permalink': '复制永久链接',
    'Blame': '追溯', 'Raw': '原始文件', 'History': '历史', 'Compare': '比较',
    // 议题相关
    'New issue': '新建议题', 'New pull request': '新建拉取请求', 'Filters': '筛选',
    'Labels': '标签', 'Milestones': '里程碑', 'Sort': '排序',
    'Assignee': '负责人', 'Reviewers': '评审者', 'Notifications': '通知',
    // 页脚
    'Feedback': '反馈', 'Terms': '条款', 'Privacy': '隐私', 'Security': '安全',
    'Status': '状态', 'Docs': '文档', 'Contact': '联系我们', 'Manage cookies': '管理 Cookie',
  };

  const PATTERNS = [
    [/^(\d+) stars?$/, '$1 星标'],
    [/^Fork (\d+)$/, '派生 $1'],
  ];

  const SKIP_REGION_SEL = [
    'article.markdown-body', '.markdown-body', '.blob-code', '[data-testid="blob-content"]',
    '.diff-table', '.CodeMirror', '.monaco-editor', '[contenteditable]',
    '.commit-title', '.commit-message', '.repository-description',
    '.author', '.user-mention', '[data-hovercard-type="user"]',
    '[data-testid="tree-item"] a', '.js-navigation-open',
    'time-ago', 'time-until', 'select', 'option',
  ].join(',');

  const SKIP_TAGS = new Set(['INPUT', 'TEXTAREA', 'SCRIPT', 'STYLE', 'CODE', 'PRE', 'KBD', 'SAMP', 'SVG']);
  const CJK = /[\u4e00-\u9fff]/;
  const PATHY = /^[A-Za-z0-9_.\-\/]+(\.[a-z]{1,5})?$/;

  let scanned = 0, replaced = 0, skipped = 0;

  const shouldSkipNode = (node) => {
    let el = node.parentElement;
    if (!el) return true;
    while (el && el !== document.documentElement) {
      if (SKIP_TAGS.has(el.tagName)) return true;
      if (el.matches && el.matches(SKIP_REGION_SEL)) return true;
      el = el.parentElement;
    }
    return false;
  };

  const translateText = (text) => {
    if (Object.prototype.hasOwnProperty.call(DICT, text)) return DICT[text];
    for (const [re, to] of PATTERNS) {
      if (re.test(text) && !text.replace(re, to).includes('\u0000')) {
        return text.replace(re, to);
      }
    }
    return null;
  };

  const run = () => {
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    let node;
    const targets = [];
    while ((node = walker.nextNode())) {
      const raw = node.nodeValue;
      const text = raw.trim();
      if (!text) continue;
      scanned++;

      if (shouldSkipNode(node)) { skipped++; continue; }
      // 文本级保险：数字 / 长句 / 已有中文 / 像路径的，一律不动
      if (/^\d+$/.test(text)) { skipped++; continue; }
      if (text.length > 80) { skipped++; continue; }
      if (CJK.test(text)) { skipped++; continue; }
      if (PATHY.test(text) && !DICT[text]) { skipped++; continue; }

      const zh = translateText(text);
      if (!zh) { skipped++; continue; }
      targets.push([node, raw, zh]);
    }

    for (const [node, raw, zh] of targets) {
      const lead = raw.match(/^\s*/)[0];
      const trail = raw.match(/\s*$/)[0];
      node.nodeValue = lead + zh + trail;
      replaced++;
    }

    console.log(
      `%c🐟 GitHub UI 汉化：扫描 ${scanned} 个文本节点，替换 ${replaced} 个，跳过 ${skipped} 个`,
      'color:#0a7;font-weight:bold;font-size:13px'
    );
    if (replaced === 0) {
      console.log('没替换到任何东西？可能是：① 这页 UI 词条不在词库里 ② 页面结构变了 ③ 已经跑过一次了');
    }
  };

  run();

  // GitHub 是 SPA，切页面后重新跑
  ['turbo:load', 'turbo:render', 'pjax:end'].forEach((e) => {
    document.addEventListener(e, () => setTimeout(run, 300), { once: false });
  });

  console.log('提示：刷新页面即可恢复英文。词库在 docs/wordbook.zh.json。');
})();
