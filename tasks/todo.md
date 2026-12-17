# Tasks: OpenCode feedback loop

## Goal tracking: Docker release + genimages real loop

**Current milestone:** Phase 6 / Task 10 — the real Genimages review submission is dispatched to remote OpenCode `Build`. Finish its review/fix/report, then human acceptance and follow-up rounds. Annotation All is live at `:4400`; Genimages review and API are live at `:5173` and `:8767`.

**Definition of done:** Docker deployments serve the LAN Control Center and Genimages with persistent SQLite; stable app identity routes tasks to the intended OpenCode project and agent; real user-flow reviews drive root fixes, After evidence, and human acceptance through required rounds; final tests, docs, and cleanup pass.

**Recovery order after context compression:**
1. Read `tasks/plan.md` current state and active milestone.
2. Read this section and the first unchecked task.
3. Verify remote state with `ssh long@192.168.10.9` before changing deployment files.
4. Preserve existing user changes; record command output and task IDs in this file.

### Phase 4: Docker release

## Task 6: Docker release files

**Status:** Complete locally.

**Acceptance criteria:**
- [x] `Dockerfile` uses Node 24, builds the UI, listens on `0.0.0.0:4400`, and stores SQLite under `/data`.
- [x] `docker-compose.yml` uses host networking and a named persistent volume.
- [x] `.dockerignore` excludes generated output, dependencies, databases, and test artifacts.
- [x] `docs/deployment-docker.md` documents start, verify, backup, upgrade, and OpenCode behavior.

**Verification:** Local `npm run build` passed. Remote Docker build and deployment are verified under Task 7.

## Task 7: Remote Docker build and deployment

**Description:** Copy the current repository to `/home/long/works/annotation-all`, build and start the container, then verify LAN service, guide catalog, doctor output, persistence, and same-host OpenCode reachability.

**Acceptance criteria:**
- [x] Remote source is reproducible and contains no `node_modules`, build output, Python caches, or local database.
- [x] `docker compose build` succeeds on 192.168.10.9 (Node 24.21.0, 345 packages installed, `npm run build` passed).
- [x] `docker compose up -d` starts `annotation-all` on port 4400.
- [x] `/library/`, `/api/v1/agent/guides`, and `doctor` pass through `192.168.10.9`; doctor reports 7 guides and expected unpaired/no-binding state.
- [x] SQLite DB/WAL/SHM files are on named volume `app_annotation-data`; container restart preserves HTTP availability and DB files.

**Verification:** Remote build completed; `/library/` returned HTTP 200, 527 bytes; guide index HTTP 200, 3015 bytes; doctor OK for Node v24.21.0, server and 7 guides; OpenCode endpoint at `127.0.0.1:49374` returned HTTP 200 from container; restart left `/library/` at HTTP 200; SQLite exists on `app_annotation-data`.

**Dependencies:** Task 6.

**Files likely touched:** `Dockerfile`, `docker-compose.yml`, `docs/deployment-docker.md`, deployment directory.

**Estimated scope:** Medium.

### Phase 5: Genimages onboarding

## Task 8: Genimages target contract integration

**Description:** Add stable `window.appinfo` and semantic selectors to the genimages React studio, preserve readable component/source metadata in review builds, and document the Annotation All onboarding contract in the target project.

**Acceptance criteria:**
- [x] `window.appinfo` declares `com.genimages.studio` and a stable display name before React renders.
- [x] Primary canvas, toolbar, drawers, modals, prototype player, and key actions expose stable `aria-*` or `data-testid` selectors.
- [x] Vite review mode preserves readable React component/source metadata; production sourcemaps are enabled.
- [x] The target project documents the LAN dev URL, app identity, and review commands.

**Verification:** pytest 4/4; Vite typecheck/build passed. `AnnotationAgentInspect.inspectTarget()` returned `App › InfiniteCanvas` and `src/App.tsx:53:21`; browser console had no errors. Vite review page returned HTTP 200 at `:5173`.

**Dependencies:** Task 7.

**Files likely touched:** `/Users/long/longcode/genimages/web/src/main.tsx`, React components, `web/vite.config.ts`, README/onboarding docs.

**Estimated scope:** Medium.

**Progress:** Complete. API container runs on `:8767`; Docker Vite review profile runs on `:5173`. API and review page returned HTTP 200. Local pytest 4/4; Vite typecheck/build pass. Remote Docker review image build and readable React-source inspection passed.

## Task 9: Genimages routing and submission

**Description:** Run genimages on a stable LAN URL, bind its OpenCode project and working directory, and prove both extension-native and extension-free submission routes create the correct task.

**Acceptance criteria:**
- [x] Genimages is reachable at stable LAN URLs: review `:5173`, API `:8767`.
- [x] `com.genimages.studio` routes to `/vol1/1000/.home-long/works/genimages` (same inode as `/home/long/works/genimages`) and the `Build` agent.
- [x] Extension-free submission `QW4txeNHwWz5` preserved appinfo, React component/source metadata, selector, and a 174,342-byte screenshot.
- [x] OpenCode dispatched to the real remote engine and returned task URL `/api/v1/agent/tasks/oh3IvteD0NrC` and session `ses_odJp6IPWEy2S`.

**Verification:** Overview confirms enabled pairing and exact binding. Snapshot at `http://192.168.10.9:4400/api/v1/agent/tasks/oh3IvteD0NrC` is `review`, round 1, with one reply and one linked After artifact; session uses `build` in `/vol1/1000/.home-long/works/genimages`.

**Dependencies:** Tasks 7–8.

**Files likely touched:** genimages deployment config, Annotation All binding state, integration test fixture if needed.

**Estimated scope:** Medium.

### Phase 6: Real visual optimization

## Task 10: Reviewer visual audit

**Description:** Use the real Reviewer Agent on genimages from a clean context, follow user journeys, inspect desktop and narrow layouts, and submit structured feedback with Before screenshots and precise component/source localization.

**Acceptance criteria:**
- [ ] Review covers first-run, project/canvas, drawer/modal, prototype, empty/error, and narrow viewport states.
- [ ] Every feedback item states user impact, expected behavior, and evidence location.
- [ ] Before screenshots are stored and each actionable item has a stable feedback ID.
- [ ] Submission is in `review` or a documented dispatch state with no missing feedback IDs.

**Verification:** Reviewer task URL, submission ID, Control Center screenshot, and task snapshot JSON.

**Dependencies:** Task 9.

**Estimated scope:** Medium.

## Task 11: Resolver fixes and After evidence

**Description:** Dispatch the real OpenCode Resolver against genimages, fix root causes, verify normal user journeys, and submit a complete feedback-mapped report with After screenshots.

**Acceptance criteria:**
- [ ] Agent reads all feedback and reports progress through the capability API.
- [ ] Code changes address owning domain/layout contracts rather than caller-specific patches.
- [ ] Each fixed item has an After screenshot linked by `feedbackId`.
- [ ] Final report covers every feedback ID and moves the task to human `review`.

**Verification:** genimages diff, test/build output, After artifact hashes, replies, and Control Center delivery state.

**Dependencies:** Task 10.

**Estimated scope:** Large; split target-project fixes into coherent batches.

## Task 12: Human acceptance rounds

**Description:** Compare Before/After evidence in Control Center, explicitly resolve accepted items, and continue to a new human round when any issue remains.

**Acceptance criteria:**
- [ ] Round semantics remain correct: retry/reset preserve the round; human continue increments it.
- [ ] No item is marked resolved without human confirmation.
- [ ] Round 2 runs when required and ends with complete replies and evidence.
- [ ] Final genimages review passes required desktop, narrow, active, empty, error, and prototype states.

**Verification:** Human decision response, task round/status snapshots, final screenshots, and browser console output.

**Dependencies:** Task 11.

**Estimated scope:** Medium.

### Phase 7: Release handoff

## Task 13: Deployment runbook and backup verification

**Description:** Record the exact production commands, environment variables, volume backup/restore, upgrade, rollback, and OpenCode pairing procedure.

**Acceptance criteria:**
- [ ] A clean operator can deploy from the runbook without local source assumptions.
- [ ] Backup and restore are tested against a disposable database copy.
- [ ] Upgrade and rollback leave task and submission data intact.

**Verification:** Fresh remote runbook execution and command transcript.

**Dependencies:** Tasks 7–12.

**Estimated scope:** Small.

## Task 14: Final audit and cleanup

**Description:** Review the complete Annotation All and genimages changes, remove temporary artifacts, validate docs against behavior, and close every release gap.

**Acceptance criteria:**
- [ ] Full Annotation All build, unit, Storybook, browser, and doctor checks pass.
- [ ] Genimages tests, typecheck, production build, and LAN smoke checks pass.
- [ ] No stale task, failed route, unbound app, temporary screenshot, or untracked deployment gap remains.

**Verification:** Final command matrix and `git status`/remote deployment inventory.

**Dependencies:** Task 13.

**Estimated scope:** Medium.

## Task 1: OpenCode configuration repository and HTTP API adapter

**Description:** Persist the opt-in OpenCode settings in SQLite and add a small V2 HTTP adapter that verifies the connection, lists known projects and agents, and never exposes project filesystem paths to the browser.

**Acceptance criteria:**
- [x] Integration starts disabled and remains disabled until explicitly enabled.
- [x] URL, project ID, primary Agent ID, LAN service URL and host-session mapping persist across restart.
- [x] Discovery results are validated and return only stable IDs and display names.
- [x] Configuration errors use the service's normal structured error response.

**Verification:** `node --test tests/opencode.test.mjs` with mocked OpenCode endpoints; `npm test`.

**Dependencies:** None.

**Files likely touched:** `server/opencode.mjs`, `server/repository.mjs`, `server/index.mjs`, `tests/opencode.test.mjs`.

**Estimated scope:** Medium.

## Task 2: LAN access through the existing 4400 service and settings interface

**Description:** Let browsers and OpenCode access the existing service through a LAN address, while keeping the extension's internal library synchronization transport working. Add configuration and connection-status controls to the existing library page.

**Acceptance criteria:**
- [x] `HOST=0.0.0.0 npm run server` enables LAN access on the existing 4400 listener; default bind is preserved.
- [x] Config and task links use port 4400; the extension's loopback synchronization remains compatible.
- [x] The settings page lists OpenCode projects/agents and clearly shows the default-off switch, connection errors and configured state.
- [x] The visible Agent base URL is usable from the same subnet and is persisted with the configuration.
- [x] OpenCode `pair` connects without manually entering addresses or passwords; current project and Build agent are preselected, then appinfo bindings select each application's working directory.

**Verification:** HTTP checks through `127.0.0.1` and a non-loopback interface with LAN binding enabled; `npm run build`; affected Storybook stories and accessibility checks.

Live verification: OpenCode 2.5.1 `opencode pair`, real `Build` report and second-round acceptance; 49 affected stories and accessibility checks passed.

**Dependencies:** Task 1.

**Files likely touched:** `server/index.mjs`, `ui/library/index.jsx`, `ui/library/opencode.jsx`, `ui/library/workspace.css`, `ui/stories/02-Overlay-Components/OpenCode.stories.tsx`.

**Estimated scope:** Large; split UI and listener changes into two commits if implementation exceeds five files.

## Task 3: Submission job queue and primary Agent orchestration

**Description:** Create one durable task alongside each new immutable submission when enabled, and notify a dedicated project primary Agent session with its task URL and current queue statistics.

**Acceptance criteria:**
- [x] Both `ResourceLibrary.submit` and `submitPageDraft` create a task within the same SQLite transaction as the snapshot.
- [x] Disabled configuration and historical submissions do not create or dispatch tasks.
- [x] Replayed submissions, session creation and prompt delivery use stable identifiers and do not duplicate tasks/messages.
- [x] Restart recovery resumes jobs; configuration changes pause mismatched jobs without deleting them.
- [x] Task and pairing IDs use 12 alphanumeric characters; OpenCode session/message IDs retain required type prefixes with 12-character random values.
- [x] The primary prompt concisely explains task reading, implementation, verification, complete feedback-mapped report and human acceptance.
- [x] The primary session is created/reused only by this integration and is never an arbitrary user's existing session.

**Verification:** Mock OpenCode HTTP integration test covering both submit routes, deduplication, session/message recovery, config toggle and restart.

**Dependencies:** Tasks 1–2.

**Files likely touched:** `server/agent-tasks.mjs`, `server/opencode.mjs`, `server/repository.mjs`, `server/index.mjs`, `tests/opencode.test.mjs`.

**Estimated scope:** Medium.

## Task 4: Unauthenticated task capability API

**Description:** Serve per-submission links on port 4400 for frozen feedback, authorized attachment downloads, progress updates, per-feedback replies and structured final reports.

**Acceptance criteria:**
- [x] A task link only reads or changes its bound submission and authorized attachment hashes.
- [x] Reply/report writes are idempotent; same request replays its result and changed payload conflicts.
- [x] Only complete, validated reports enter review; report text never resolves its own task.
- [x] All endpoints use the normal JSON response/error shape and need no authentication header.

**Verification:** Unit and HTTP tests for scope isolation, arbitrary invalid IDs, unauthorized attachments, idempotency, malformed/partial reports and service restart.

**Dependencies:** Task 3.

**Files likely touched:** `server/agent-api.mjs`, `server/agent-tasks.mjs`, `server/repository.mjs`, `server/index.mjs`, `tests/opencode.test.mjs`.

**Estimated scope:** Medium.

## Task 5: Delivery status and human review controls

**Description:** Show task state, primary/child Agent progress, report and replies alongside the existing submission receipt. Let the user continue, retry or explicitly resolve the task.

**Acceptance criteria:**
- [x] Queue counts and individual task state come from the same SQLite records used by dispatch and Agent links.
- [x] Existing received/reply states stay distinct from review/resolved and personal inbox marks.
- [x] Continue/retry/resolution actions validate current task state and current round.
- [x] Stories cover disabled, queued, active, blocked, review, resolved, failed and network-error states.

**Verification:** `npm run storybook:test`, `npm run test:browser`, `npm test` and `npm run build`.

**Dependencies:** Tasks 1–4.

**Files likely touched:** `ui/library/delivery.jsx`, `ui/library/delivery.js`, `ui/library/opencode.jsx`, `ui/library/index.jsx`, `ui/stories/02-Overlay-Components/Delivery.stories.tsx`.

**Estimated scope:** Large; split delivery state and settings/summary UI by surface.
