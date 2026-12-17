# Annotation All

Annotation All is an independent browser extension, local control center, and AI Coding Agent feedback-loop infrastructure.

## Governance & Product Workbench (`.pm/`)

- **Single source of truth**: `.pm/` is the only authoritative governance workspace (`charter.md`, `methodology.md`, `roadmap.md`, `milestones/`, `tasks.md`, `backlog.md`, `decisions/`, `experiments/`, `journal.md`).
- Before starting any non-trivial work, read `.pm/methodology.md`, `.pm/charter.md`, `.pm/tasks.md`, and `.pm/backlog.md` in one parallel batch.
- Follow `.pm/methodology.md` strictly: domain-model driven OOP, contract-first design, root-cause fixes (no patches/workarounds/dual-track compatibility), batch read/design/write/verify, and clean final state.
- Record every discovered defect into `.pm/backlog.md` with severity and root-cause layer (`模型` / `契约` / `路线` / `方法论`). Never mark a task `done` in `.pm/tasks.md` without reproducible command/test/visual evidence. Record architectural or route changes in `.pm/decisions/ADR-{n}.md` and round recaps in `.pm/journal.md`.

## Architecture & Engineering Contracts

- Read `README.md` for installation and the public page API, `design.md` for resource identity and aggregates, `server/design.md` for the service contract, and `docs/contracts/target-evidence-contract.md` for target/evidence boundaries.
- Model domain behavior through objects and explicit contracts. Keep invariants with their owning aggregate; resolve structural defects at the owner rather than adding caller-specific workarounds.
- Use the same application operations (`extension/application/library-contract.js`) for UI and page API calls. Keep page-global handles document-local and privileged capture in the extension worker.
- Author related contracts, implementations, tests and documentation as a coherent batch. Preserve current user work; create a git commit checkpoint before major refactors.

## UI, Verification & Environment

- Keep UI components and tokens in `ui/design-system/`, product composition in `ui/overlay/` and `ui/library/`, and isolated Storybook fixtures in `ui/stories/`.
- Before visible UI changes, use `/component-docs` and `/write-stories`. Validate affected stories and accessibility; use `/ui-review` to show the result.
- Use Node.js 24+. Run `npm test`, `npm run build`, `npm run storybook:typecheck`, and affected browser/Storybook checks from this repository root.
- Local LAN debugging binds `192.168.10.4` (or `0.0.0.0` accessed via `192.168.10.4`) without auth; never hardcode temporary machine IPs in generic docs or code.
- Build output belongs in ignored directories. Do not commit `node_modules/`, `.cache/`, `dist/`, `extension/ui-build/`, or local `*.sqlite*` files.
- Preserve applicable third-party copyright and license obligations when using dependencies.
