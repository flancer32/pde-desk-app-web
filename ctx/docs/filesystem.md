# Repository Map

- Path: `ctx/docs/filesystem.md`
- Template Version: `20260707`
- Changed: `20261105`

`src/` contains DI composition and Node delivery modules; `web/` contains the browser application, transport and presentation. `types.d.ts` and declarations under `web/` describe public contracts. `package.json` declares exports and dependencies; `package-lock.json` pins the development graph, including adjacent local package dependencies. `test/` owns local verification, `scripts/` supplies startup and `ctx/` is private package context. `README.md` is the consumer entry; LICENSE and CHANGELOG.md record distribution provenance.

## Boundary

This document is for root-level repository navigation. Follow the applicable local `AGENTS.md` files for deeper directory structure and instructions.
