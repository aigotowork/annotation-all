# Feature: Page project identity and OpenCode routing

## Objective
Pages may use ephemeral development ports and cannot be identified by URL. A page can declare a stable application identity through `window.appinfo`; Annotation All persists that identity with page feedback and routes each submission through a server-owned binding to an OpenCode project, canonical working directory, and primary agent.

## Contract
`window.appinfo` is an optional plain object `{ schemaVersion: 1, appId: string, displayName: string, projectId?: string }`. `appId` is a stable identifier (reverse-domain names are recommended); `projectId` distinguishes subprojects within a monorepo. Annotation All snapshots it when a page session opens and reads the submitting document again when saving or sending; page content, title and URL remain source evidence and do not affect routing identity.

An OpenCode binding has `{ appId, projectId?, displayName, openCodeProjectId, workingDirectory, agentId }`. Bindings are owned by the local Annotation All service and keyed by application identity. A multi-page submission uses the identity of the page from which the user submits; all other pages remain evidence only. An absent or unbound identity creates no OpenCode task.

Submission and task snapshots freeze page identities and resolved routing. Later binding edits affect future submissions only. OpenCode connection credentials remain server-owned. No URL/port matching, implicit project inference, silent fallback, or task migration exists.

## Commands and structure
- Domain identity: `extension/domain/application-identity.js`.
- Capture boundary: `extension/application/resource-library.js`, page draft and page resource models.
- Routing aggregate and dispatch: `server/agent-tasks.mjs`, `server/agent-api.mjs`, `server/repository.mjs`.
- Settings UI: `ui/library/opencode.jsx` and its stories.
- Contracts: extension library contract, server design, product README, page API documentation.
- Verification: `npm test`, `npm run build`, OpenCode and browser integration tests, Storybook checks for changed settings states.

## Style
Domain invariants belong to value objects/aggregates. Validate external page metadata once at the boundary, persist normalized snapshots, and route through a resolved immutable destination.

## Success criteria
- Random page ports never change an application's identity or route.
- The page identity is visible in received resource/submission/task data.
- A unique server binding routes to its configured project directory and agent.
- No identity or an unknown identity creates no task. Cross-page evidence can contain different identities; routing uses only the submitting document.
- A task keeps its resolved destination when bindings later change.
- Multiple application identities and monorepo subprojects can be configured independently.
- Contracts, docs, unit tests, build, browser flow, and settings stories agree.

## Boundaries
- Always validate and bound page-supplied fields; treat them as untrusted display/routing hints.
- Always keep canonical paths and OpenCode credentials on the local service.
- No database migrations or backward compatibility: the existing uncommitted feature is being developed as one coherent release; update its schema and all fixtures together.
- Do not add dependencies.

## Out of scope
URL-pattern rules, automatic identity discovery from domains, signature-based identity authentication, cross-project task splitting, and multi-server OpenCode pairing.
