# Browser Composition

- Path: `ctx/docs/architecture/overview.md`
- Changed: `20261030`

Web owns IndexedDB installation custody and atomic state persistence, parent-window/origin validation and MessageChannel transport. Portable Desk Core owns PDE decisions. `src/Application.mjs` resolves public Wire/Core/application capabilities through TeqFW DI; browser startup selects it once. Application-selected Resource adapters receive no keys or transport internals. Runtime and presentation remain internally separate without separate npm packages.

`pde.desk.available` advertises initial document availability to the configured parent origins, only during attachment setup. `pde.attach` transfers one live MessagePort; the Desk validates exact parent/source/origin and requires Person approval before creating a Core attachment. `pde.attached` returns the previously reviewed Desk identity. Neither notification grants authority. Operational frames preserve original JWS strings. No per-Invocation readiness, retries or Gate inquiries exist.
