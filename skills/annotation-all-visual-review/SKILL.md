---
name: annotation-all-visual-review
description: Visual, UX, and conceptual-model review methodology for web applications using Annotation All. Teaches agents what to audit, how to walk real user flows from a user's perspective, and how to aggregate findings into cohesive, high-signal feedback submissions instead of scattered nitpicks.
---

# Annotation All · Visual & UX Review Methodology Skill

Use this skill when reviewing a web UI (such as a dashboard, console, form, or product page) and filing structured feedback through Annotation All for a coding agent to fix.

## 1. Review Principles: User Perspective First

Never review a UI by reading code alone. Always load the real running application in a browser (prefer the **dev server** URL when available so React Fiber exposes readable component names and source locations instead of minified symbols), walk actual user journeys step-by-step, and inspect rendered screenshots across primary states (default, empty, active/selected, error, dark/light, narrow viewport).

Audit across **5 concrete axes**:

1. **Conceptual Model & Task Alignment**
   - Does the screen's primary structure match the user's real mental model and core job-to-be-done, or is it leaking internal database/implementation abstractions?
   - Are there competing state models (e.g. two different "done/resolved" mechanisms) or buried primary workflows?
2. **Visual Hierarchy & Primary CTA Clarity**
   - Is there **one clear primary action** per context? Flag competing bright primary buttons in the same viewport.
   - Are high-frequency statuses scannable at a glance using compact badges, icons, and semantic color (never color alone)?
3. **Cohesion & Progressive Disclosure**
   - Are secondary or infrequent controls (advanced settings, raw JSON, follow-up textareas, destructive actions) tucked behind clean icon buttons, tooltips, or expandable disclosures rather than permanently eating vertical space?
   - Eliminate **verbose filler explanations** ("对应回复已显示在批注下方", redundant status sentences) and **generic undifferentiated big cards** that lack visual rhythm.
4. **Information Density & Scannability**
   - In list/inbox views, can the user distinguish items immediately (actual feedback summary + status + app badge), or do rows repeat identical boilerplate titles/URLs?
   - Are empty toolbars, dead whitespace, or misaligned controls wasting viewport height?
5. **Interactive & Visual Polish**
   - Verify active/selected states (e.g. navigation tabs accurately reflecting the current tab, focus rings not sticking on wrong controls).
   - Verify contrast on buttons, borders, and badges in both light and dark themes.
   - Verify narrow-screen usability and keyboard navigation.

## 2. Feedback Aggregation Discipline (Critical!)

Scattered, one-off micro-annotations cause fragmented patches and poor architectural outcomes. Follow these aggregation rules:

### Group into ONE Cohesive Submission When:
- Multiple issues belong to the **same surface, workflow, or conceptual theme** (e.g., "Control Center Inbox & Reading Pane UX Polish", or "Routing Console Hierarchy & Binding Editing").
- Fixing them together requires a unified layout/component decision (e.g., tightening the header toolbar, collapsing the follow-up input, and deduplicating status text on the same detail view).

### Split into SEPARATE Submissions When:
- Issues belong to **different applications (`window.appinfo`)** or different repositories.
- One issue is a **blocking functional bug** (e.g., broken tab active state or failed API call) while another is a **separate new feature initiative**.

### Per-Annotation Quality Standard
Each individual annotation inside a submission should target a specific DOM element (or screenshot region) and state:
1. **What is wrong** (concrete observation from user perspective — e.g., "Top-right primary button `复制反馈` competes visually with `确认已解决`, and the toolbar row above has 90% empty space").
2. **Why it hurts the user** (cognitive load, wasted vertical space, unclear next action).
3. **Desired outcome / direction** (e.g., "Demote `复制反馈` to a secondary icon/action when a task is in `review`, and merge the toolbar actions into the title header row").
4. **Evidence**: attach a screenshot when the issue is visual/layout-related.

## 3. Standard Review-to-Fix Workflow

1. **Walk & Capture**: Pause Annotation All (`window.annotation?.toolbar.setPaused(true)`) while navigating states and testing real clicks; resume (`setPaused(false)`) when placing element annotations.
2. **Cluster & Deduplicate**: Review your findings list before submitting. Merge overlapping observations into 3–6 crisp, root-cause annotations per cohesive submission.
3. **Verify Identity**: Check `window.annotation?.session.state.appinfo` so the submission routes cleanly to the bound OpenCode project.
4. **Submit & Handoff**:
   - **With browser extension (`typeof window.annotation === 'object'`)**: run `window.annotation.feedback.add(...)`, `await window.annotation.images.capture()`, `await window.annotation.session.flush()`, and `await window.annotation.session.submit()`.
   - **Without browser extension (`typeof window.annotation === 'undefined'`, e.g., headless Playwright / Ego Browser)**: load `<serverUrl>/api/v1/agent/guides/inspect.js` into the page (on strict-CSP pages with `script-src 'self'`, use Playwright `page.addInitScript({ content })` instead of inline `addScriptTag`), call `AnnotationAgentInspect.inspectTarget(selector)` to collect full DOM + React Fiber (`component` & `diagnostic`) + `TargetAdapter` evidence (optional `installRuntimeCollector()` / `readRuntimeEvidence()`), then submit via `POST <serverUrl>/api/v1/agent/submissions` or one-shot CLI `npx annotation-all submit --url <serverUrl> --target <pageUrl> --comment "..." --screenshot <file.png>`. This enters the exact same Control Center inbox and auto-dispatch pipeline with full React component parity.
   - Let the bound OpenCode Build Agent address the batch holistically, then visually verify the updated screenshots before clicking **确认已解决**.
