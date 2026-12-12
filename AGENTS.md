# Annotation All

Annotation All is an independent browser extension and local resource-library project.

- Read `README.md` for installation and the public page API, `design.md` for resource identity and aggregates, and `server/design.md` for the service contract.
- Model domain behavior through objects and explicit contracts. Keep invariants with their owning aggregate; resolve structural defects at the owner rather than adding caller-specific workarounds.
- Use the same application operations for UI and page API calls. Keep page-global handles document-local and privileged capture in the extension worker.
- Author related contracts, implementations, tests and documentation as a coherent batch. Preserve current user work.
- Keep UI components and tokens in `ui/design-system/`, product composition in `ui/overlay/` and `ui/library/`, and isolated Storybook fixtures in `ui/stories/`.
- Before visible UI changes, use `/component-docs` and `/write-stories`. Validate affected stories and accessibility; use `/ui-review` to show the result.
- Use Node.js 24+. Run `npm test`, `npm run build`, and affected browser/Storybook checks from this repository root.
- Build output belongs in ignored directories. Do not commit `node_modules/`, `.cache/`, `dist/` or `extension/ui-build/`.
- Preserve applicable third-party copyright and license obligations when using dependencies.
