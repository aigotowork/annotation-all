# Implementation Plan: Annotation All 发布与真实项目闭环

Source specs: [`spec/capability-map.md`](../spec/capability-map.md), the module specs in `spec/`, `README.md`, `server/design.md`, and the user-provided release objective.

## Overview

Deliver a clean, reproducible Docker deployment on `long@192.168.10.9:~/works/annotation-all`, then use that deployment to onboard `/Users/long/longcode/genimages` as a real project. The completed OpenCode V2 feedback loop remains the foundation: immutable submissions, capability-scoped Agent tasks, human review rounds, and evidence-linked replies. The release path must prove build, persistence, LAN access, OpenCode routing, genimages visual review, Agent fixes, After evidence, and repeated human acceptance.

## Architecture Decisions

- Keep the extension on `127.0.0.1` and validate the Host against the actual local IP and port for both transports. Add normal HTTP routes for configuration, statistics, and task links to the existing server. Keep the existing `HOST` default; explicit `HOST=0.0.0.0` enables LAN access.
- Store configuration in the existing SQLite settings table. Persist the OpenCode base URL, selected project ID, primary agent ID, Annotation All public LAN URL, enabled switch, and dedicated host session ID.
- Have Annotation All enqueue a job in the same database transaction as the submission snapshot. A worker notifies the dedicated OpenCode project primary session with a task URL and fresh queue statistics. That primary agent owns triage, deduplication decisions, and specialist delegation; Annotation All owns durable facts and lifecycle transitions.
- Give each task an opaque, unguessable URL. It scopes unauthenticated GET/POST operations to the submission's frozen snapshot, permitted attachments, report, and replies. URLs are capabilities inside the explicitly LAN-only trust model.
- Require a complete per-feedback report, then move the task to review. Only the user can resolve it. Continue, retry, blocked, and failed states stay visible in the original delivery receipt.
- Use OpenCode V2 HTTP API requests with stable session and message IDs so a timeout or Annotation All restart can safely resume. Query persisted session/message state on recovery; do not depend on live-only events.
- Validate the running configuration before creating or prompting the host session. Never set project-local paths or manipulate unrelated OpenCode sessions.
- Keep deployment configuration explicit and reproducible: Docker image builds the UI, runs Node 24, uses host networking for same-machine OpenCode access, and persists SQLite only through a named volume.
- Keep target-project integration owned by the target project: `window.appinfo`, stable semantic selectors, readable React source metadata, and a LAN dev server are required before routing feedback.
- Treat each real review cycle as a milestone with recorded task URL, submission ID, round, screenshots, Agent replies, verification commands, and human decision.

## Task List

### Phase 1: OpenCode connection and LAN service

- [x] Task 1: OpenCode configuration repository and HTTP API adapter
- [x] Task 2: LAN access through the existing 4400 service and settings interface

### Checkpoint: Connection

- [x] Configuration persists across restart and defaults to disabled.
- [x] OpenCode project and agent discovery works through a mock HTTP API.
- [x] `HOST=0.0.0.0` exposes the existing Annotation All 4400 listener; no second listener is introduced.

### Phase 2: Durable jobs and Agent link API

- [x] Task 3: Submission job queue and primary Agent orchestration
- [x] Task 4: Unauthenticated task capability API for snapshot, attachments, reports, and replies

### Checkpoint: Server loop

- [x] Both submission paths enqueue exactly one job when enabled.
- [x] Duplicate and uncertain requests resume with stable IDs after restart.
- [x] LAN HTTP tests read and report tasks without authentication using a mock OpenCode V2 endpoint.
- [ ] Live dispatch with a LAN-accessible OpenCode instance (user opt-in).
- [x] Other OpenCode sessions and unrelated submissions remain isolated.

### Phase 3: Review and verification

- [x] Task 5: Delivery status and human review controls

### Checkpoint: Complete

- [x] Configuration, queue counts, Agent replies, and review state show the same persisted facts.
- [x] Only explicit user confirmation resolves work.
- [x] Unit, browser, Storybook, and build verification all pass.

### Phase 4: Docker release foundation

- [x] Task 6: Add Docker image, Compose deployment, persistent volume, health/doctor documentation, and LAN defaults.
- [x] Task 7: Build and run the image on `long@192.168.10.9` from `~/works/annotation-all`; verify restart persistence and LAN HTTP access.

### Checkpoint: Docker release

- [x] Remote image builds without host-only dependencies.
- [x] Container serves `/library/` and all self-hosted Agent guides on `192.168.10.9:4400`.
- [x] SQLite data survives container recreation through the named volume.
- [x] OpenCode on `127.0.0.1:49374` is reachable through the deployment's host network.

### Phase 5: Genimages onboarding

- [ ] Task 8: Add `window.appinfo`, semantic review selectors, readable React inspection metadata, LAN dev-server instructions, and a versioned target-project Docker deployment to genimages.
- [ ] Task 9: Deploy genimages on `192.168.10.9:8767`, bind `com.genimages.studio` to the real OpenCode project/`Build` Agent, and verify extension-free submissions and dispatch.

### Checkpoint: Genimages integration

- [ ] Reviewer can load genimages through the LAN URL and inspect target/component/source evidence.
- [ ] Annotation All discovers the app identity and routes it to the correct working directory.
- [ ] A real submission creates exactly one task with the correct project, directory, Agent, and task URL.
- [ ] The task remains usable after Annotation All restart and remote container restart.

### Phase 6: Real Agent visual optimization loop

- [ ] Task 10: Run a zero-context user-perspective visual review of genimages and record Before evidence for every actionable feedback item.
- [ ] Task 11: Dispatch the real OpenCode Resolver, implement root-cause fixes in genimages, and upload feedback-linked After evidence.
- [ ] Task 12: Human-accept the first round or continue with a documented Round 2; repeat until all feedback is resolved and the final UI is verified at desktop, narrow, empty, active, error, and prototype states.

### Checkpoint: Release candidate

- [ ] Every feedback item has an Agent reply and matching evidence or an explicit resolution reason.
- [ ] Human acceptance is recorded through the Control Center, not inferred from Agent text.
- [ ] No stale task, failed dispatch, unbound application, missing evidence, or unresolved routing issue remains.
- [ ] Full Annotation All and genimages test/build suites pass from clean deployment state.

### Phase 7: Release handoff

- [ ] Task 13: Record deployment commands, environment variables, volume backup/restore, upgrade and rollback procedure, and final verification evidence.
- [ ] Task 14: Review the complete diff and remove temporary artifacts, stale plans, and unused integration work.

### Checkpoint: Goal complete

- [ ] Docker deployment is reproducible from the repository.
- [ ] Genimages completes the real Reviewer → Agent → After evidence → human acceptance loop.
- [ ] The platform is usable without hidden local-machine assumptions or manual recovery steps.

## Risks and Mitigations

| Risk | Impact | Mitigation |
|---|---|---|
| OpenCode API request times out after applying | Duplicate host messages | Stable session/message IDs; read back the persisted message before retrying |
| Primary session becomes unusable | Jobs stall | Reject mismatched sessions and show delivery errors; retry after the configured session is available |
| LAN task URL is forwarded beyond the trusted subnet | Anyone holding it can read or report that task | Keep each link scoped to one immutable submission and explain that LAN links grant access |
| New LAN binding changes local network exposure | Existing library is reachable from peers on the subnet | Preserve existing same-origin asset behavior; make the LAN address visible and document shared no-login boundary |
| Agent returns partial or malformed work | Feedback appears complete when it is not | Validate every feedback ID and require complete coverage before review |
| An old disabled task runs after configuration changes | Unexpected edits | Dispatch only jobs associated with the currently enabled project configuration; pause, do not delete, on configuration mismatch |

## Open Questions

- None for V1. Use one dedicated primary session per configured project and let that primary make specialist-agent decisions.

## Current state and recovery note

- **Completed foundation:** OpenCode routing, task capability API, delivery UI, inspect.js, CLI review, round semantics, and full local validation are complete.
- **Release work started:** `Dockerfile`, `.dockerignore`, `docker-compose.yml`, `docs/deployment-docker.md`, and README Docker instructions exist locally.
- **Verified environment:** remote host has Docker 28.5.2, Compose v2.40.3, OpenCode v2.5.1 on `127.0.0.1:49374`, and empty `/home/long/works/annotation-all`.
- **Target project:** `/Users/long/longcode/genimages` is Python + React/Vite. Local changes declare `window.appinfo`, stable selectors, source maps, and review instructions. Local checks: pytest 4/4, Vite typecheck/build pass; bundle warning: 686 KB. Remote host lacks Node/uv/pnpm; Docker is required to run the target.
- **Completed:** Annotation All Docker deployment is live at `:4400`; Genimages API and Vite review profile are live at `:8767` and `:5173`. Task 8 passed tests and readable `App › InfiniteCanvas` inspection. Annotation All is paired to remote OpenCode; `com.genimages.studio` binds to Genimages project `5ead55679cf5bad6c74ba3155c81cfe77ffc9d96`, canonical `/vol1/1000/.home-long/works/genimages`, Build agent. Extension-free submission `QW4txeNHwWz5` preserved appinfo, React source metadata, selector, and Before screenshot; dispatch created session `ses_odJp6IPWEy2S`.
- **Active milestone:** Phase 6 / Task 10. Reviewer submission task `http://192.168.10.9:4400/api/v1/agent/tasks/oh3IvteD0NrC` is in human `review`, round 1; contains feedback `genimages-r1-workspace-focus`, one complete reply, and one linked After artifact. Resolver removed default Copilot width reservation, hid creation tools for empty canvas, consolidated empty-state actions; remote Vite typecheck/build passed. It used local headless Chromium; Annotation All's real browser extension was unavailable for that Agent.
- **Next dependency order:** user reviews round 1 in Control Center → resolve or continue with notes → real Reviewer follow-up if needed → finish desktop/narrow/prototype/error-flow coverage → runbook, backup/restore, final audit Tasks 13–14.
