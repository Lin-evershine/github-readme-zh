/**
 * GitHub UI 汉化 v0.2 —— 位置限定版
 *
 * 核心改进：用 aria-label 而不是 class 定位区域。
 *   class 是随机哈希（prc-Button-ButtonBase-9n-Xk），每次发版都可能变
 *   aria-label 是语义化的，稳定得多
 *
 * 两种模式：
 *   strict（默认）  只翻 REGIONS 里列出的区域，区域外物理上碰不到
 *   global          全局扫，靠词库白名单 + aria-label 禁译兜底
 *
 * 用法：
 *   1. 打开 GitHub 仓库页面
 *   2. Command + Option + J
 *   3. 粘贴运行 → 默认执行 strict
 *   4. 想对比 global，在控制台再跑一句：ghzTranslate('global')
 *   5. 刷新页面恢复英文
 */
(() => {
  const DICT = {
    'Code': '代码', 'Issues': '议题', 'Pull requests': '拉取请求', 'Agents': '智能体',
    'Actions': '操作', 'Projects': '项目', 'Security and quality': '安全与质量', 'Insights': '洞察',
    'Settings': '设置', 'About': '关于', 'Resources': '资源', 'Activity': '动态', 'Readme': '自述文件',
    'Stars': '星标', 'Watchers': '关注者', 'Forks': '派生', 'Commits': '提交', 'Add file': '添加文件',
    'More': '更多', 'Public': '公开', 'Private': '私有', 'Archived': '已归档', 'Sponsor': '赞助',
    'Releases': '发行版', 'Packages': '软件包', 'Contributors': '贡献者', 'Languages': '语言',
    'Watch': '关注', 'Unwatch': '取消关注', 'Fork': '派生', 'Star': '星标', 'Unstar': '取消星标',
    'Report repository': '举报仓库', 'Dismiss banner': '关闭横幅',
    'Copy': '复制', 'Edit': '编辑', 'Delete': '删除', 'Save': '保存', 'Cancel': '取消',
    'Open menu': '打开菜单', 'Homepage': '主页', 'Switch repository': '切换仓库',
    'Create new...': '新建…', 'All issues': '所有议题', 'All pull requests': '所有拉取请求',
    'All repositories': '所有仓库', 'You have no unread notifications': '你没有未读通知',
    'Open user navigation menu': '打开用户导航菜单', 'Chat with Copilot': '与 Copilot 对话',
    'Sign in': '登录', 'Sign up': '注册', 'Sign out': '退出登录',
    'Repository navigation': '仓库导航', 'Enable 2FA': '启用双重验证',
    'Update': '更新', 'update': '更新',
    'Type / to search': '输入 / 搜索', 'to search': '搜索', 'Search or jump to...': '搜索或跳转…',
    'Latest commit': '最新提交', 'Browse files': '浏览文件', 'Go to file': '跳转到文件',
    'Download ZIP': '下载 ZIP', 'Copy path': '复制路径', 'Copy permalink': '复制永久链接',
    'Blame': '追溯', 'Raw': '原始文件', 'History': '历史', 'Compare': '比较',
    'New issue': '新建议题', 'New pull request': '新建拉取请求', 'Filters': '筛选',
    'Labels': '标签', 'Milestones': '里程碑', 'Sort': '排序',
    'Assignee': '负责人', 'Reviewers': '评审者', 'Notifications': '通知',
    'Feedback': '反馈', 'Terms': '条款', 'Privacy': '隐私', 'Security': '安全',
    'Status': '状态', 'Docs': '文档', 'Contact': '联系我们', 'Manage cookies': '管理 Cookie',
  };

  /**
   * 正向区域：只翻这些里面的内容。
   * 全部基于 aria-label / landmark，不含任何随机 class。
   */
  const REGIONS = [
    'header[aria-label="Global navigation menu"]',   // 顶部全局导航
    'nav[aria-label="Repository"]',                  // 仓库标签页 Code/Issues/PR…
    '[aria-label="Repository files"]',               // 文件区工具栏（实测不是 nav）
    'nav[aria-label="Breadcrumbs"]',                 // 面包屑
    '[class*="SidebarSection-module"]',              // 右侧栏各区块：About/Releases/Contributors…
    '[class*="OverviewSidebar-module"]',             // 右侧栏外层容器
    'footer',                                        // 页脚
  ];

  /**
   * 反向禁译：元素自身或祖辈带这些 aria-label 的，一个都不碰。
   * 这是 GitHub 自带的「内容标记」，比猜 class 准得多。
   */
  const DENY_ARIA = [
    /,\s*\((Directory|File|Submodule|Symlink)\)$/i,  // 文件名 / 目录名
    /^commits? by /i,                                // 提交者（人名）
    /^Commit [0-9a-f]{7,}/i,                         // commit hash
    /^(View|Go to|Open) .* (page|history|profile)/i, // 跳转类，通常带人名
  ];

  const SKIP_TAGS = new Set(['INPUT', 'TEXTAREA', 'SCRIPT', 'STYLE', 'CODE', 'PRE', 'KBD', 'SAMP', 'SVG', 'SELECT', 'OPTION']);
  const SKIP_SEL = 'article.markdown-body, .markdown-body, .blob-code, .diff-table, [contenteditable]';
  const CJK = /[\u4e00-\u9fff]/;

  let stat = { scanned: 0, replaced: 0, skipped: 0 };

  const denied = (el) => {
    let cur = el;
    while (cur && cur !== document.documentElement) {
      const a = cur.getAttribute && cur.getAttribute('aria-label');
      if (a && DENY_ARIA.some((re) => re.test(a))) return true;
      cur = cur.parentElement;
    }
    return false;
  };

  const collectFrom = (root, out) => {
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    let node;
    while ((node = walker.nextNode())) {
      const raw = node.nodeValue;
      const text = raw.trim();
      if (!text) continue;
      stat.scanned++;

      const el = node.parentElement;
      if (!el) continue;
      if (SKIP_TAGS.has(el.tagName)) { stat.skipped++; continue; }
      if (el.closest(SKIP_SEL)) { stat.skipped++; continue; }
      if (denied(el)) { stat.skipped++; continue; }
      if (/^\d+$/.test(text)) { stat.skipped++; continue; }
      if (text.length > 60) { stat.skipped++; continue; }
      if (CJK.test(text)) { stat.skipped++; continue; }

      const zh = DICT[text];
      if (!zh) { stat.skipped++; continue; }
      out.push([node, raw, zh]);
    }
  };

  const apply = (pairs) => {
    for (const [node, raw, zh] of pairs) {
      const lead = raw.match(/^\s*/)[0];
      const trail = raw.match(/\s*$/)[0];
      node.nodeValue = lead + zh + trail;
      stat.replaced++;
    }
  };

  window.ghzTranslate = (mode = 'strict') => {
    stat = { scanned: 0, replaced: 0, skipped: 0 };
    const pairs = [];

    if (mode === 'global') {
      collectFrom(document.body, pairs);
    } else {
      for (const sel of REGIONS) {
        document.querySelectorAll(sel).forEach((root) => collectFrom(root, pairs));
      }
    }

    apply(pairs);
    console.log(
      `%c🐟 [${mode}] 扫描 ${stat.scanned} | 替换 ${stat.replaced} | 跳过 ${stat.skipped}`,
      'color:#0a7;font-weight:bold;font-size:13px'
    );
    return stat;
  };

  const report = () => {
    console.log('%c各区域命中情况：', 'font-weight:bold');
    for (const sel of REGIONS) {
      const roots = document.querySelectorAll(sel);
      console.log(`  ${roots.length ? '✓' : '✗'} ${sel}  (${roots.length} 个)`);
    }
  };

  report();
  window.ghzTranslate('strict');
  console.log('想对比全局模式：ghzTranslate("global")。刷新页面即恢复英文。');
})();
