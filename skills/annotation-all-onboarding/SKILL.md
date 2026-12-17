---
name: annotation-all-onboarding
description: Integrate any web project into Annotation All's automated feedback-to-fix loop. Covers declaring window.appinfo, installing the OpenCode V2 plugin and skills, registering the application routing binding, enabling extension auto-injection, and running a live end-to-end verification.
---

# Annotation All · Project Onboarding Skill

Use this skill when connecting a web application (or monorepo subproject) to Annotation All so feedback from the browser automatically routes to the right OpenCode project, working directory, and primary agent.

## Prerequisites

1. **Annotation All local service** is running (`npm run server`, default port `4400`; use `HOST=0.0.0.0` when accessing from LAN or another device).
2. **Annotation All Chrome MV3 extension** is loaded from `extension/` in Chrome or OpenCode Desktop.
3. **OpenCode V2** is running and reachable (`opencode service status`).

## Step 1: Declare Stable Application Identity (`window.appinfo`)

Development servers use random ports and ephemeral URLs, so Annotation All **never** routes by URL or port. Add `window.appinfo` in the application's HTML `<head>` or entry script before user interaction:

```js
window.appinfo = {
  schemaVersion: 1,
  appId: "com.yourorg.yourapp",       // Reverse-domain stable identifier
  displayName: "Your App Name",       // Human-readable name shown in Control Center
  projectId: "",                      // Optional: distinguish monorepo subprojects
};
```

Validation rules (`extension/domain/application-identity.js`):
- `schemaVersion` must be `1`.
- `appId`: alphanumeric with `._-`, starting and ending with alphanumeric (max 128 chars).
- `displayName`: 1–120 non-empty characters.
- `projectId`: optional string matching the same pattern as `appId`.

## Step 1.5: Enable High-Precision React & DOM Targeting (Recommended)

Annotation All automatically extracts DOM geometry, computed styles, React `componentPath`, source locations (`_debugSource` / `_debugStack`), and Fiber diagnostic trees — both via the browser extension and via the extension-free `/api/v1/agent/guides/inspect.js` helper.

To maximize localization accuracy for Coding Agents:
1. **Prefer Dev Server over minified production bundles during visual review**: Vite / Next.js / Webpack dev servers preserve readable React component names and source file/line stacks. Minified production builds compress component names (e.g. `CR › y4 › JA`), reducing fix precision.
2. **If you must review a built/staging bundle**: enable `build.sourcemap: true` (or a non-minified staging mode) and keep semantic `aria-label` or stable `data-testid` attributes on key containers and interactive controls.
3. **Self-check during onboarding**: verify both `window.appinfo` and readable React `componentPath` via `window.annotation` or `AnnotationAgentInspect.inspectTarget('<selector>')`.

## Step 2: Zero-Pollution Agent Guides & Optional OpenCode Plugin

Annotation All **does not require installing global skills** into `~/.config/opencode/skills/`. Every dispatched prompt and copied external handoff pack is self-contained and links directly to the running server's self-hosted guide endpoints:

- `GET http://<host>:4400/api/v1/agent/guides` — JSON catalog of all guides
- `GET http://<host>:4400/api/v1/agent/guides/resolver.md` — task resolution & reporting workflow
- `GET http://<host>:4400/api/v1/agent/guides/operator.md` — `window.annotation` browser contract
- `GET http://<host>:4400/api/v1/agent/guides/visual-review.md` — 5-axis visual/UX audit & aggregation discipline
- `GET http://<host>:4400/api/v1/agent/guides/onboarding.md` — this onboarding guide
- `GET http://<host>:4400/api/v1/agent/guides/page-api.d.ts` — full TypeScript declaration
- `GET http://<host>:4400/api/v1/agent/guides/target-contract.md` — surface-agnostic Target & Evidence contract
- `GET http://<host>:4400/api/v1/agent/guides/inspect.js` — extension-free DOM + React Fiber inspector

**Optional enhancement (OpenCode V2 native tools)**:
If you want OpenCode agents to call structured `annotation_*` tools instead of HTTP/`curl`, add `<annotation-all-repo>/opencode-plugin` to the `"plugins"` array in `~/.config/opencode/opencode.json` (or project-local `opencode.json`) and verify with `opencode plugin list`.

## Step 3: Pair OpenCode & Bind the Application

Open the Control Center at `http://127.0.0.1:4400/library/` (or `http://<lan-ip>:4400/library/`) → **应用与路由**:

1. Click **连接本机 OpenCode** (or paste a one-time link from `opencode pair`).
2. Click **添加应用绑定** and fill:
   - **OpenCode 项目**: select the target repository in OpenCode.
   - **主控 Agent**: select `Build` (or your preferred primary agent).
   - **appId / 子项目 ID / 页面项目名称**: match `window.appinfo` exactly.
   - **OpenCode 工作目录**: absolute path inside the selected OpenCode project (e.g. `/path/to/repo/apps/web`).
3. Click **验证并添加绑定**, then click **开启自动处理**.

*(Tip: If you already submitted feedback before binding, the Control Center lists the detected identity under **发现的未绑定应用** for one-click form prefill, and the submission's `unbound` banner lets you click **已绑定，立即派发**.)*

### Programmatic Binding (for Automation / External Agents)

```sh
# 1. Inspect current overview & existing bindings
curl -sS [http://127.0.0.1:4400/api/v1/opencode/overview](http://127.0.0.1:4400/api/v1/opencode/overview)

# 2. Update bindings (preserves existing bindings if included in the array)
curl -sS -X PUT [http://127.0.0.1:4400/api/v1/opencode/bindings](http://127.0.0.1:4400/api/v1/opencode/bindings) \
  -H 'Content-Type: application/json' \
  --data '{"bindings":[...]}'
```

## Step 4: Enable Extension Auto-Injection (Optional)

In the extension's Options page (`options.html`), add the development origin (e.g. `http://127.0.0.1:4397`) under **网站自动注入** so the annotation toolbar activates automatically on load.

## Step 5: Verify the Live Loop

1. Open the target web page and verify `window.annotation?.session.state.appinfo` returns the expected identity.
2. Add a real annotation, send feedback, and confirm in **反馈收件箱** that the task enters `queued` → `dispatched` (not `unbound`) and links to the OpenCode host session.
3. Confirm the OpenCode agent reads the task via `annotation_get_task`, verifies in a real browser (calling `window.annotation?.toolbar.setPaused(true)` before clicking controls), and submits a complete per-feedback report entering `review`.
