<div align="center">
  <img src="brand/logo/logo-wordmark-dark.svg" width="320" alt="Annotation All" />
  <h1>Web feedback, handed to your agent.</h1>
  <p><strong>把网页反馈，交给你的 Agent。</strong></p>
  <p>
    <img alt="Chrome MV3" src="https://img.shields.io/badge/Chrome-MV3-3c82f7?style=flat-square" />
    <img alt="Node 24+" src="https://img.shields.io/badge/Node-24%2B-282a2e?style=flat-square" />
    <img alt="Local-First SQLite" src="https://img.shields.io/badge/Local--First-SQLite-282a2e?style=flat-square" />
    <img alt="Agent-Native" src="https://img.shields.io/badge/Agent--Native-Zero--Pollution-282a2e?style=flat-square" />
  </p>
  <p>Agent-native visual feedback and verification loop infrastructure for web apps: capture live DOM/React evidence, drive OpenCode or external coding agents via zero-pollution self-hosted guides, receive After-fix screenshots, and verify in one local Control Center.</p>
  <p><a href="https://github.com/aigotowork/annotation-all">GitHub</a> · <a href="docs/QUICKSTART.md">Quick start</a> · <a href="docs/ARCHITECTURE.md">Architecture</a> · <a href="README.zh-CN.md">简体中文</a></p>
  <a href="https://annotation-all.aigotowork.work/#promo"><img src="assets/video/poster.jpg" width="960" alt="Watch the 30-second Annotation All introduction" /></a>
</div>

## Core capabilities

| Capability | What it enables |
| --- | --- |
| **Live DOM & React evidence** | Cross-page element selection across open Shadow DOM and same-origin iframes, React component paths, source locations, layout/wireframe drafts, and numbered screenshots |
| **Zero-pollution bidirectional Agent protocol** | Browser-side `window.annotation` (`setPaused(true)` anti-interception) + server-hosted guides (`/api/v1/agent/guides`) and self-contained prompts — no global skill pollution |
| **Auto-routing & external handoff** | Route by stable `window.appinfo` (independent of ephemeral dev ports) to OpenCode, or copy a self-contained Agent Task Pack for Claude Code / Cursor / Codex with live callback |
| **Before / After verification loop** | Single-source-of-truth SQLite task state machine (`unbound → queued → dispatched → running → review → resolved`), After-fix verification screenshots, and multi-round human approval |
| **Zero-dependency CLI & offline-first** | `annotation-all start / doctor / init / bind / guides`; IndexedDB offline drafts, idempotent sync, and conflict preservation |

## Three-minute quick start

Requires **Node.js 24+**:

```sh
git clone [https://github.com/aigotowork/annotation-all.git](https://github.com/aigotowork/annotation-all.git)
cd annotation-all
npm ci
npm run build
node bin/annotation-all.mjs start --host 0.0.0.0 --port 4400
```

1. Load `extension/` as an unpacked extension in `chrome://extensions` (or OpenCode Desktop browser extension settings).
2. Open the Control Center at <http://127.0.0.1:4400/library/> and run `node bin/annotation-all.mjs doctor`.
3. Run `npm run example:react`, open <http://127.0.0.1:4397/>, annotate elements, and send feedback.
4. Pair OpenCode and bind your app in **Routing** (or click **Copy Agent Task Pack** for any external coding agent), review the agent's per-feedback replies and After-fix screenshots, and click **Confirm Resolved**.

## Documentation

| Guide | Contents |
| --- | --- |
| [Quick start](docs/QUICKSTART.md) | Extension install, CLI `start`/`doctor`/`bind`, OpenCode & external handoff |
| [Architecture](docs/ARCHITECTURE.md) | Bidirectional Agent collaboration, self-hosted guides, Control Center |
| [Feedback delivery](docs/feedback-delivery.md) | Copy/save/send semantics, task state machine, multi-round review |
| [Server contract](server/design.md) | HTTP endpoints, verification artifacts, idempotency, SQLite schema |
| [Target & evidence contract](docs/contracts/target-evidence-contract.md) | Surface-agnostic protocol for DOM, React, and future Canvas scenes |
| [Contributing](CONTRIBUTING.md) · [Security](SECURITY.md) | Tests, Storybook, local trust boundaries, vulnerability reporting |
