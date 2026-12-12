<div align="center">
  <img src="brand/logo/logo-wordmark-dark.svg" width="320" alt="Annotation All" />
  <h1>Web feedback, handed to your agent.</h1>
  <p><strong>把网页反馈，交给你的 Agent。</strong></p>
  <p>
    <img alt="Chrome MV3" src="https://img.shields.io/badge/Chrome-MV3-3c82f7?style=flat-square" />
    <img alt="Node 24+" src="https://img.shields.io/badge/Node-24%2B-282a2e?style=flat-square" />
    <img alt="Local-First SQLite" src="https://img.shields.io/badge/Local--First-SQLite-282a2e?style=flat-square" />
    <img alt="MCP Native" src="https://img.shields.io/badge/MCP-Native-282a2e?style=flat-square" />
  </p>
  <p>A local-first Chrome extension for annotating pages and screenshots, organizing evidence in an addressable resource graph, and handing confirmed feedback to people or connected AI agents.</p>
  <p><a href="https://github.com/aigotowork/annotation-all">GitHub</a> · <a href="docs/QUICKSTART.md">Quick start</a> · <a href="docs/MCP-AGENT-GUIDE.md">MCP guide</a> · <a href="README.zh-CN.md">简体中文</a></p>
  <a href="https://annotation-all.aigotowork.work/#promo"><img src="assets/video/poster.jpg" width="960" alt="Watch the 30-second Annotation All introduction" /></a>
</div>

## Keep the target and the evidence together

Select the actual page element, attach a comment, and include screenshots, layout drafts, or available React diagnostics. Keep a cross-page draft locally, copy Markdown to an issue, save a reusable resource, or send a frozen submission to an agent you configured.

## Three-minute quick start

Requires **Node.js 24+**. Run commands from the source repository root. Initial downloads and builds depend on your environment.

```sh
git clone https://github.com/aigotowork/annotation-all.git
cd annotation-all
npm ci
npm run build
```

1. Open `chrome://extensions`, enable Developer mode, and load `extension/` as an unpacked extension. In OpenCode desktop, add the same local folder through browser extension settings.
2. Run `npm run server`, open <http://127.0.0.1:4400/library/>, and let the extension initialize its workspace and reserve root numbers.
3. In another terminal, run `npm run example:react`, open <http://127.0.0.1:4397/>, enable the extension, and annotate a button.
4. Copy the feedback as Markdown or save it locally. To send it to an agent, configure the token and MCP client first.

Reload Chrome's extension after rebuilding. OpenCode installs a folder snapshot: select the original folder again and confirm replacement to retain the extension ID and library. See the [scenario-based quick start](docs/QUICKSTART.md) (Chinese).

## Core capabilities

| Capability | What it enables |
| --- | --- |
| **Element-level feedback** | Bind one comment to multiple targets and review a complete cross-page draft |
| **Addressable resource graph** | Reference nested resources as `[100.1.1]`; traverse ownership, references, and annotations |
| **React and DOM evidence** | Capture component paths, available development source locations, props/state/hooks, and DOM snapshots |
| **Style, layout, wireframe** | Preview styles and compose layout feedback with hierarchy and container-local coordinates |
| **Screenshots and drawing** | Keep annotation numbers in screenshots; edit text, shapes, and marks |
| **Local persistence and MCP** | Work with IndexedDB replicas, a local SQLite library, frozen submissions, and replies in the original thread |

<img src="assets/images/agent-mcp-visual.jpg" width="960" alt="Brand illustration of structured MCP handoff; not a live product screenshot" />

Open Shadow DOM and same-origin iframes support internal targets. Cross-origin iframes and canvas use their outer element. React source locations depend on development metadata and are not guaranteed on production sites. Style previews do not rewrite source files.

## Architecture

```mermaid
flowchart LR
  P[Page / React / Screenshot] --> X[Chrome MV3\nShadow DOM overlay]
  API[window.annotation] <--> X
  X <--> I[(IndexedDB\nDrafts / Attachments / Queue)]
  I <-->|Idempotency / Version checks| S[Node.js 24+\n127.0.0.1:4400]
  L[React library] <--> S
  S <--> D[(SQLite)]
  A[User-configured agent] <-->|MCP / Bearer| S
  S -->|SSE / Optional Webhook| A
```

## Give feedback an address

```text
[100]        Page feedback root
├─ [100.1]   Comment: “Please adjust the button spacing”
│  └─ [100.1.1]  Attached file
└─ [100.2]   DOM target ← annotated by the comment
```

This is an illustrative tree; actual numbers follow creation order. Mention `[100.1.1]` in feedback, use pixel/rectangle anchors for images and line ranges for files. Renaming and sorting within the same tree preserve addresses. Moving ownership or promoting a resource assigns a new address; previous references can become missing.

## Connect your coding agent

```sh
export ANNOTATION_AGENT_TOKEN='replace-with-your-long-random-token'
export ANNOTATION_DB="$HOME/.local/state/annotation-all/annotation-all-library.sqlite"
npm run server
```

Configure a **Streamable HTTP** MCP connection to `http://127.0.0.1:4400/mcp` with `Authorization: Bearer <token>`. Generic configuration example; map fields to your client's current schema:

```json
{
  "mcpServers": {
    "annotation-all": {
      "url": "http://127.0.0.1:4400/mcp",
      "headers": { "Authorization": "Bearer REPLACE_WITH_LOCAL_TOKEN" }
    }
  }
}
```

Tools: `list_submissions` → `get_submission` → `read_attachment` → `reply_to_feedback`. Bearer-authenticated `GET /api/v1/events` supports `Last-Event-ID` replay. Optional Webhook receivers deduplicate by `Idempotency-Key`. See the [MCP contract and integration guide](docs/MCP-AGENT-GUIDE.md) (Chinese with executable examples).

**Copy** creates Markdown without publishing or sending. **Save** publishes to the local library. **Send** freezes a version and queues delivery. Acceptance into the local queue does not mean an agent has processed it. Collaboration tools read sent snapshots and authorized attachments, not unsent drafts.

## Local-first, with explicit conditions

Offline work requires an initialized workspace and available reserved root numbers. First connection and replenishing numbers require the local service. Resource changes and sync intents commit in one IndexedDB transaction, then synchronize to SQLite. Version conflicts preserve both sides. The default service binds only to loopback. Annotation All does not require a cloud account and does not include cloud sync, hosted agents, or a managed multiplayer workspace.

## Roadmap

- [x] v0.1.0: web/screenshot annotation, cross-page drafts, style/layout feedback, and React diagnostics.
- [x] v0.1.0: resource addressing, offline queues, local SQLite, MCP, SSE, and optional Webhook delivery.
- [ ] Community discussion: improve onboarding documentation, target restoration, and sync visibility based on reproducible reports.

Discussion items are proposed directions, without a committed version or delivery date. Maintainer decisions and repository issues are the source of scheduling information.

## Documentation and contributing

The detailed guides currently use Chinese, with protocol names and runnable code in their original form.

| Guide | Contents |
| --- | --- |
| [Quick start](docs/QUICKSTART.md) | Chrome, OpenCode, React example, offline checks |
| [Architecture](docs/ARCHITECTURE.md) | Resource graph, transactions, page API, storage |
| [MCP Agent guide](docs/MCP-AGENT-GUIDE.md) | Auth, tools, SSE, Webhook, end-to-end checks |
| [Contributing](CONTRIBUTING.md) | Environment, testing, Storybook, PR expectations |
| [Security](SECURITY.md) | Local trust boundary, tokens, privacy, reporting |
| [Searchable docs portal](docs/docs-site/index.html) | Zero-build static documentation |

```sh
npm test
npm exec -- playwright install chromium
npm run test:browser
npm run storybook
```

Contribute through [Issues](https://github.com/aigotowork/annotation-all/issues) and [Pull requests](https://github.com/aigotowork/annotation-all/pulls). Storybook is the project's development workbench; Storyfeedback is a development-only review dependency. Check the source repository's actual license files before adopting or redistributing; this document does not infer pricing or commercial support.
