---
name: annotation-all-operator
description: Operate Annotation All in a browser page via `window.annotation` to inspect React component trees, pause overlay interception before real user interactions, create cohesive visual annotations, and format feedback Markdown.
---

# Annotation All · Browser Operator Skill

Use this skill whenever you operate a web page that has the Annotation All extension active (`typeof window.annotation === "object"`). Full TypeScript contract: `extension/page-api.d.ts`.

## 1. Check Session & Application Identity

```js
const api = window.annotation;
if (!api) throw new Error("Annotation All is not active on this page");
const state = api.session.state;
// { active, paused, mode, url, rootId, appinfo, pages, addresses }
```

- Always inspect `state.appinfo` before filing feedback. If it is `null`, the submission will land in `unbound` status until the app declares `window.appinfo` and is bound in the Control Center.
- Use `Object.keys(handle)` to discover all public getters and methods on any cross-world handle.

## 2. Pause Overlay Before Real UI Interaction (Mandatory)

When Annotation All is active (`!paused`), clicks on page elements are intercepted to create annotations instead of activating real page controls.

**Always pause before clicking buttons, switching tabs, or verifying keyboard focus:**

```js
window.annotation.toolbar.setPaused(true);
// ... interact with real application controls and verify behavior ...
window.annotation.toolbar.setPaused(false);
```

`setPaused(boolean)` is idempotent and returns the resulting boolean `paused` state.

## 3. Inspect React Components & Source Locations

```js
window.annotation.toolbar.setStructure(true);
window.annotation.selection.select("button.primary-action");
const tree = window.annotation.structure.state;
```

- Targets accept a unique CSS selector or viewport coordinates `{ x, y }`.
- Pierce open Shadow DOM with ` >>> ` (e.g. `#library >>> .workspace-nav`).
- Enter same-origin iframes with ` ::frame `.

## 4. Create Cohesive, High-Signal Annotations

Follow the aggregation rules in `annotation-all-visual-review`: group related findings on the same workflow into one draft (typically 3–6 crisp annotations) instead of firing dozens of noisy single-item submissions.

```js
const note = window.annotation.feedback.add(
  "#library >>> .reader-toolbar",
  "Toolbar row wastes vertical space and `复制反馈` competes as a primary CTA with `确认已解决`. Merge secondary actions into the heading row."
);
await window.annotation.images.capture(); // capture visible viewport with numbered markers
await window.annotation.session.flush();
const receipt = await window.annotation.session.submit();
// { address, rootId, submissionId }
```

## 5. Boundaries & Handle Lifecycle

- Deleting an annotation, closing an editor, navigating, or ending the session invalidates old handles; re-read from `window.annotation`.
- `window.annotation.images.capture()` captures the visible tab (or `{ x, y, width, height }` region) and attaches it to the active draft; `window.annotation.session.submit()` freezes the draft and queues sync/dispatch to the configured Control Center server (local or LAN).
