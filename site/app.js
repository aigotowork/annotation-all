/* ==========================================================================
   Annotation All Official Website — Interactive Sandbox & UI Controller
   Zero-dependency vanilla ES6+
   ========================================================================== */

(function () {
  'use strict';

  const promo = document.getElementById('promo');
  const film = promo.querySelector('video');
  document.getElementById('watch-promo').addEventListener('click', () => {
    promo.showModal();
    film.play().catch(() => film.focus());
  });
  promo.addEventListener('close', () => {
    film.pause();
    if (location.hash === '#promo') history.replaceState(null, '', location.pathname + location.search);
  });
  if (location.hash === '#promo') promo.showModal();

  /* ---------- 1. Theme Toggle ---------- */
  const root = document.documentElement;
  const themeToggle = document.getElementById('theme-toggle');

  if (themeToggle) {
    themeToggle.addEventListener('click', () => {
      const current = root.getAttribute('data-theme') === 'light' ? 'light' : 'dark';
      const next = current === 'dark' ? 'light' : 'dark';
      root.setAttribute('data-theme', next);
      try {
        localStorage.setItem('aa-site-theme', next);
      } catch (_) {}
    });
  }

  /* ---------- 2. Mobile Navigation ---------- */
  const mobileToggle = document.getElementById('mobile-menu-toggle');
  const mobileNav = document.getElementById('mobile-nav');

  if (mobileToggle && mobileNav) {
    mobileToggle.addEventListener('click', () => {
      const isOpen = !mobileNav.hidden;
      mobileNav.hidden = isOpen;
      mobileToggle.setAttribute('aria-expanded', String(!isOpen));
    });

    mobileNav.querySelectorAll('a').forEach((link) => {
      link.addEventListener('click', () => {
        mobileNav.hidden = true;
        mobileToggle.setAttribute('aria-expanded', 'false');
      });
    });
  }

  /* ---------- 3. Interactive Spatial Sandbox ---------- */
  const TARGET_CATALOG = {
    'export-btn': {
      label: '导出报表按钮',
      selector: 'header.orders-header > button.mock-btn-export',
      componentPath: ['OrdersPage', 'OrdersHeader', 'ExportButton'],
      source: 'src/pages/OrdersPage.tsx:42:12',
      defaultNote: '导出报表按钮缺少只读角色的禁用态提示，点击无反馈。',
      bounds: { x: 492, y: 18, width: 108, height: 32 },
      props: { variant: 'secondary', disabled: false, exportFormat: 'csv' }
    },
    'metric-pending': {
      label: '今日待处理指标卡',
      selector: 'section.orders-metrics > div[data-metric="pending"]',
      componentPath: ['OrdersPage', 'MetricsStrip', 'MetricCard'],
      source: 'src/components/MetricCard.tsx:15:4',
      defaultNote: '待处理数字建议补充与筛选条件的联动高亮。',
      bounds: { x: 20, y: 84, width: 288, height: 64 },
      props: { label: '今日待处理', value: 24, unit: '单' }
    },
    'filter-chip': {
      label: '待审核筛选条件',
      selector: 'section.orders-metrics > div[data-filter="pending-review"]',
      componentPath: ['OrdersPage', 'OrdersFilterBar', 'FilterChip'],
      source: 'src/components/FilterChip.tsx:28:8',
      defaultNote: '切换“仅异常”筛选后计数未与下方表格总条数同步。',
      bounds: { x: 320, y: 84, width: 288, height: 64 },
      props: { active: true, count: 12, onlyErrors: true }
    },
    'status-delay': {
      label: '同步延迟状态标签',
      selector: 'div.orders-row[data-id="ORD-9041"] > button.status-chip',
      componentPath: ['OrdersPage', 'OrderTable', 'OrderRow', 'OrderStatus'],
      source: 'src/components/OrderStatus.tsx:19:6',
      defaultNote: '“同步延迟”状态缺少悬停 tooltip 展示最近一次失败原因与重试时间。',
      bounds: { x: 186, y: 206, width: 78, height: 24 },
      props: { status: 'sync_delayed', orderId: 'ORD-9041', retryCount: 2 }
    },
    'retry-btn': {
      label: '重试回调按钮',
      selector: 'div.orders-row[data-id="ORD-9042"] > button.row-action-btn',
      componentPath: ['OrdersPage', 'OrderTable', 'OrderRow', 'RetryAction'],
      source: 'src/components/OrderRow.tsx:88:14',
      defaultNote: '已回调的订单行仍显示“重试回调”按钮，应改为查看回执。',
      bounds: { x: 510, y: 254, width: 72, height: 26 },
      props: { orderId: 'ORD-9042', status: 'delivered' }
    },
    'amount-cell': {
      label: '订单金额单元格',
      selector: 'div.orders-row[data-id="ORD-9043"] > button.amount-btn',
      componentPath: ['OrdersPage', 'OrderTable', 'OrderRow', 'AmountCell'],
      source: 'src/components/OrderRow.tsx:64:10',
      defaultNote: '金额列建议右对齐并保持 tabular-nums 对齐小数位。',
      bounds: { x: 342, y: 302, width: 96, height: 24 },
      props: { currency: 'CNY', amount: 18420.0 }
    }
  };

  function createInitialPins() {
    return [
      {
        index: 1,
        targetId: 'export-btn',
        note: TARGET_CATALOG['export-btn'].defaultNote
      },
      {
        index: 2,
        targetId: 'status-delay',
        note: TARGET_CATALOG['status-delay'].defaultNote
      }
    ];
  }

  let pins = createInitialPins();
  let selectedTargetId = 'status-delay';
  let viewMode = 'annotate'; // 'annotate' | 'react' | 'wireframe'
  let outputTab = 'markdown'; // 'markdown' | 'mcp'

  const mockBrowser = document.getElementById('mock-browser');
  const reactTreeBar = document.getElementById('react-tree-bar');
  const reactCrumbs = document.getElementById('react-crumbs');
  const reactSourceTag = document.getElementById('react-source-tag');
  const wireframeBar = document.getElementById('wireframe-bar');
  const sandboxCount = document.getElementById('sandbox-count');
  const sandboxResetBtn = document.getElementById('sandbox-reset');
  const pinEditor = document.getElementById('pin-editor');
  const editorPinBadge = document.getElementById('editor-pin-badge');
  const editorCompPath = document.getElementById('editor-component-path');
  const editorRemoveBtn = document.getElementById('editor-remove-btn');
  const pinNoteInput = document.getElementById('pin-note-input');
  const outputCode = document.getElementById('output-code');
  const outputHint = document.getElementById('output-hint');
  const copyOutputBtn = document.getElementById('copy-output-btn');

  const targetEls = Array.from(document.querySelectorAll('.sandbox-target'));
  const modeBtns = Array.from(document.querySelectorAll('.mode-btn'));
  const outputTabs = Array.from(document.querySelectorAll('.output-tab'));

  function reindexPins() {
    pins.forEach((p, idx) => {
      p.index = idx + 1;
    });
  }

  function findPin(targetId) {
    return pins.find((p) => p.targetId === targetId);
  }

  function buildMarkdownOutput() {
    const lines = [
      '# 页面反馈 · OrdersPage 订单管理',
      '',
      '- **URL**: `https://app.example.local/orders`',
      `- **资源根地址**: \`[100]\` · **模式**: \`${viewMode}\``,
      ''
    ];

    if (pins.length === 0) {
      lines.push('> 暂无批注目标。点击左侧 OrdersPage 中的按钮、状态或指标卡片即可添加 `#100.1` 批注锚点。');
      return lines.join('\n');
    }

    pins.forEach((pin) => {
      const meta = TARGET_CATALOG[pin.targetId];
      const commentAddr = `[100.${pin.index}]`;
      const targetAddr = `[100.${pin.index}.1]`;
      lines.push(`## ${commentAddr} ${meta.label}`);
      lines.push(`- **目标地址**: \`${targetAddr}\` (\`dom-element\`)`);
      lines.push(`- **组件摘要**: \`${meta.componentPath.join(' > ')}\``);
      lines.push(`- **选择器**: \`${meta.selector}\``);
      lines.push(`- **说明**: ${pin.note || '（未填写说明）'}`);
      lines.push('');
    });

    if (viewMode === 'wireframe') {
      lines.push('### 布局草稿快照 (LayoutDraft)');
      lines.push('- 画布 `640×420`，保留父子层级与容器内坐标。');
    }

    return lines.join('\n').trim();
  }

  function buildMcpOutput() {
    const payload = {
      tool: 'get_submission',
      endpoint: 'http://127.0.0.1:4400/mcp',
      submission: {
        submissionId: 'sub_100_v1',
        rootId: 100,
        status: 'queued',
        pageUrl: 'https://app.example.local/orders',
        resources: pins.map((pin) => {
          const meta = TARGET_CATALOG[pin.targetId];
          return {
            address: `[100.${pin.index}]`,
            type: 'annotation',
            note: pin.note,
            target: {
              address: `[100.${pin.index}.1]`,
              type: 'dom-element',
              relation: 'annotates',
              selector: meta.selector,
              bounds: meta.bounds,
              reactDiagnostics: {
                componentPath: meta.componentPath,
                devSource: meta.source,
                props: meta.props
              }
            }
          };
        }),
        ...(viewMode === 'wireframe'
          ? {
              layoutDraft: {
                mode: 'wireframe',
                canvas: { width: 640, height: 420 },
                nodes: ['OrdersHeader', 'MetricsStrip', 'OrderTable']
              }
            }
          : {})
      }
    };

    return JSON.stringify(payload, null, 2);
  }

  function renderReactBar(targetId) {
    if (!reactCrumbs || !reactSourceTag) return;
    const meta = TARGET_CATALOG[targetId] || TARGET_CATALOG['status-delay'];
    reactCrumbs.innerHTML = '';
    meta.componentPath.forEach((comp, i) => {
      if (i > 0) {
        const sep = document.createElement('span');
        sep.className = 'crumb-sep';
        sep.textContent = '→';
        reactCrumbs.appendChild(sep);
      }
      const crumb = document.createElement('span');
      crumb.className = i === meta.componentPath.length - 1 ? 'crumb is-leaf' : 'crumb';
      crumb.textContent = comp;
      reactCrumbs.appendChild(crumb);
    });
    reactSourceTag.textContent = meta.source;
  }

  function renderSandbox() {
    // 1. Update view mode bars
    if (mockBrowser) {
      mockBrowser.setAttribute('data-view-mode', viewMode);
    }
    if (reactTreeBar) {
      reactTreeBar.hidden = viewMode !== 'react';
    }
    if (wireframeBar) {
      wireframeBar.hidden = viewMode !== 'wireframe';
    }

    // 2. Render pins on targets
    targetEls.forEach((el) => {
      const targetId = el.getAttribute('data-target-id');
      const pin = findPin(targetId);
      const existingTag = el.querySelector('.sandbox-pin-tag');
      if (existingTag) existingTag.remove();

      el.classList.toggle('is-pinned', Boolean(pin));
      el.classList.toggle('is-selected', Boolean(pin && targetId === selectedTargetId));

      if (pin) {
        const badge = document.createElement('span');
        badge.className = 'sandbox-pin-tag';
        badge.textContent = `#100.${pin.index}`;
        el.appendChild(badge);
      }
    });

    // 3. Update count pill
    if (sandboxCount) {
      sandboxCount.textContent = `已标注 ${pins.length} 个目标`;
    }

    // 4. Update inline editor & React bar
    const activePin = findPin(selectedTargetId) || pins[0] || null;
    if (activePin) {
      selectedTargetId = activePin.targetId;
      const meta = TARGET_CATALOG[activePin.targetId];
      if (pinEditor) pinEditor.hidden = false;
      if (editorPinBadge) editorPinBadge.textContent = `#100.${activePin.index}`;
      if (editorCompPath) editorCompPath.textContent = meta.componentPath.join(' > ');
      if (pinNoteInput && document.activeElement !== pinNoteInput) {
        pinNoteInput.value = activePin.note;
      }
      renderReactBar(activePin.targetId);
    } else {
      if (pinEditor) pinEditor.hidden = true;
      renderReactBar('status-delay');
    }

    // 5. Update live structured output
    if (outputCode) {
      outputCode.textContent = outputTab === 'markdown' ? buildMarkdownOutput() : buildMcpOutput();
    }
    if (outputHint) {
      outputHint.textContent =
        outputTab === 'markdown'
          ? '默认 Markdown 仅含定位与组件摘要，不展开完整诊断 JSON'
          : 'Streamable HTTP /mcp · 仅读取已发送冻结快照与获授权附件';
    }
  }

  // Click or keyboard activate targets
  targetEls.forEach((el) => {
    const activateTarget = () => {
      const targetId = el.getAttribute('data-target-id');
      if (!targetId || !TARGET_CATALOG[targetId]) return;

      const existing = findPin(targetId);
      if (!existing) {
        pins.push({
          index: pins.length + 1,
          targetId,
          note: TARGET_CATALOG[targetId].defaultNote
        });
        reindexPins();
      }
      selectedTargetId = targetId;
      renderSandbox();
    };

    el.addEventListener('click', activateTarget);
    el.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        activateTarget();
      }
    });
  });

  // Mode switcher
  modeBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      viewMode = btn.getAttribute('data-mode') || 'annotate';
      modeBtns.forEach((b) => {
        const active = b === btn;
        b.classList.toggle('is-active', active);
        b.setAttribute('aria-selected', String(active));
      });
      renderSandbox();
    });
  });

  // Output format tabs
  outputTabs.forEach((tab) => {
    tab.addEventListener('click', () => {
      outputTab = tab.getAttribute('data-output') || 'markdown';
      outputTabs.forEach((t) => {
        const active = t === tab;
        t.classList.toggle('is-active', active);
        t.setAttribute('aria-selected', String(active));
      });
      renderSandbox();
    });
  });

  // Live edit pin note
  if (pinNoteInput) {
    pinNoteInput.addEventListener('input', (e) => {
      const activePin = findPin(selectedTargetId);
      if (!activePin) return;
      activePin.note = e.target.value;
      if (outputCode) {
        outputCode.textContent = outputTab === 'markdown' ? buildMarkdownOutput() : buildMcpOutput();
      }
    });
  }

  // Remove selected pin
  if (editorRemoveBtn) {
    editorRemoveBtn.addEventListener('click', () => {
      pins = pins.filter((p) => p.targetId !== selectedTargetId);
      reindexPins();
      selectedTargetId = pins[0] ? pins[0].targetId : '';
      renderSandbox();
    });
  }

  // Reset sandbox
  if (sandboxResetBtn) {
    sandboxResetBtn.addEventListener('click', () => {
      pins = createInitialPins();
      selectedTargetId = 'status-delay';
      renderSandbox();
    });
  }

  /* ---------- 4. Clipboard Helper ---------- */
  async function copyTextWithFeedback(text, buttonEl, defaultLabel) {
    const labelSpan = buttonEl.querySelector('span');
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(text);
      } else {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.setAttribute('readonly', '');
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
      }
      buttonEl.classList.add('is-copied');
      if (labelSpan) labelSpan.textContent = '已复制';
      setTimeout(() => {
        buttonEl.classList.remove('is-copied');
        if (labelSpan) labelSpan.textContent = defaultLabel;
      }, 1600);
    } catch (_) {
      if (labelSpan) labelSpan.textContent = '复制失败';
      setTimeout(() => {
        if (labelSpan) labelSpan.textContent = defaultLabel;
      }, 1600);
    }
  }

  if (copyOutputBtn && outputCode) {
    copyOutputBtn.addEventListener('click', () => {
      copyTextWithFeedback(outputCode.textContent || '', copyOutputBtn, '复制');
    });
  }

  /* ---------- 5. Interactive Quick Start Install Tabs ---------- */
  const INSTALL_TABS = {
    chrome: {
      title: '构建并加载 Chrome Manifest V3 扩展',
      desc: '要求 Node.js 24+。克隆仓库并构建扩展后，在 chrome://extensions 开启开发者模式并选择构建产出的扩展目录。',
      lang: 'bash',
      code: `# 1. 克隆 Annotation All 仓库 (v0.1.0)
git clone https://github.com/aigotowork/annotation-all.git
cd annotation-all

# 2. 安装依赖并构建 Chrome MV3 扩展（要求 Node.js 24+）
npm install
npm run build

# 3. 打开 Chrome 扩展管理页：chrome://extensions
#    开启「开发者模式」→ 点击「加载已解压的扩展程序」→ 选择 extension/dist`
    },
    opencode: {
      title: '在 OpenCode 桌面端 / CLI 接入本机 MCP',
      desc: '先启动 Annotation All 本机 SQLite 服务（127.0.0.1:4400），然后在 opencode.json 中登记 Streamable HTTP MCP 端点。',
      lang: 'json · opencode.json',
      code: `{
  "mcp": {
    "annotation-all": {
      "type": "remote",
      "url": "http://127.0.0.1:4400/mcp",
      "headers": {
        "Authorization": "Bearer YOUR_LOCAL_AGENT_TOKEN"
      },
      "enabled": true
    }
  }
}`
    },
    sqlite: {
      title: '启动本机 Node.js 24+ / SQLite 服务',
      desc: '本机服务使用原生 node:sqlite 持久化资源树、附件与版本戳，默认仅绑定回环地址 127.0.0.1:4400，无需云账号。',
      lang: 'bash',
      code: `# 确认 Node.js 版本 >= 24（内置 node:sqlite 支持）
node -v

# 启动单工作区本机服务（默认监听 http://127.0.0.1:4400）
npm run server

# 启动后可访问本机网页素材库：
# http://127.0.0.1:4400`
    },
    mcp: {
      title: '标准 MCP Streamable HTTP 客户端配置与工具集',
      desc: '支持任何兼容 Streamable HTTP 的 MCP 客户端（如 Cursor / Claude Code / OpenCode）。Agent 仅能读取已发送的冻结提交与获授权附件。',
      lang: 'json · mcp-client',
      code: `{
  "mcpServers": {
    "annotation-all": {
      "url": "http://127.0.0.1:4400/mcp",
      "headers": {
        "Authorization": "Bearer YOUR_LOCAL_AGENT_TOKEN"
      }
    }
  }
}

// 服务端暴露的核心 MCP 工具：
// - list_submissions   列出已发送的提交队列
// - get_submission     读取指定提交的资源图、评论与可用诊断
// - get_attachment     读取获授权的截图或文件附件
// - reply_submission   在原批注线程中写回 Agent 回复`
    }
  };

  const installTabBtns = Array.from(document.querySelectorAll('.install-tab'));
  const installTitle = document.getElementById('install-panel-title');
  const installDesc = document.getElementById('install-panel-desc');
  const installLang = document.getElementById('install-lang');
  const installCode = document.getElementById('install-code');
  const copyInstallBtn = document.getElementById('copy-install-btn');

  function renderInstallTab(key) {
    const item = INSTALL_TABS[key] || INSTALL_TABS.chrome;
    if (installTitle) installTitle.textContent = item.title;
    if (installDesc) installDesc.textContent = item.desc;
    if (installLang) installLang.textContent = item.lang;
    if (installCode) installCode.textContent = item.code;
  }

  installTabBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const key = btn.getAttribute('data-install') || 'chrome';
      installTabBtns.forEach((b) => {
        const active = b === btn;
        b.classList.toggle('is-active', active);
        b.setAttribute('aria-selected', String(active));
      });
      renderInstallTab(key);
    });
  });

  if (copyInstallBtn && installCode) {
    copyInstallBtn.addEventListener('click', () => {
      copyTextWithFeedback(installCode.textContent || '', copyInstallBtn, '复制命令');
    });
  }

  // Initial render
  renderSandbox();
  renderInstallTab('chrome');
})();
