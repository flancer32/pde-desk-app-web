# Decisions and Open Design

- Path: `ctx/docs/architecture/decisions.md`
- Changed: `20261021`

Accepted initialization: one private repository and one npm package; private 0.1.0 baseline, Apache-2.0, Node 24+ tooling, native ESM, type checking without transpilation.

`Pde_Desk_App_Web_` maps to `./src` with `.mjs`. The sole token `Pde_Desk_App_Web_PackageInfo$` reports package identity only.

Open: Browser entrypoints, adapter registration, UI, independent administration and deployment. No domain API is accepted by this scaffold. Future Node/Mobile profiles, release/build/delivery mechanisms and cross-application compatibility test ownership remain separate work.

Canonical baseline: pde-skill commit `96400f5410eaf5d913e94bb7b02181ae8cc689da`. [Package architecture](https://github.com/flancer32/pde-skill/blob/96400f5410eaf5d913e94bb7b02181ae8cc689da/skills/pde-skill/references/implementation/package-architecture.md), [TeqFW strategy](https://github.com/flancer32/pde-skill/blob/96400f5410eaf5d913e94bb7b02181ae8cc689da/skills/pde-skill/references/implementation/teqfw.md), [Desk component](https://github.com/flancer32/pde-skill/blob/96400f5410eaf5d913e94bb7b02181ae8cc689da/skills/pde-skill/references/components/desk.md), [browser profile](https://github.com/flancer32/pde-skill/blob/96400f5410eaf5d913e94bb7b02181ae8cc689da/skills/pde-skill/references/protocols/browser.md), [Wire browser bindings](https://github.com/flancer32/pde-skill/blob/96400f5410eaf5d913e94bb7b02181ae8cc689da/skills/pde-skill/references/protocols/wire-v1-browser.md), [Mount lifecycle](https://github.com/flancer32/pde-skill/blob/96400f5410eaf5d913e94bb7b02181ae8cc689da/skills/pde-skill/references/contracts/desk-mount-lifecycle.md), [Invocation contract](https://github.com/flancer32/pde-skill/blob/96400f5410eaf5d913e94bb7b02181ae8cc689da/skills/pde-skill/references/contracts/invocation-execution.md), [trust](https://github.com/flancer32/pde-skill/blob/96400f5410eaf5d913e94bb7b02181ae8cc689da/skills/pde-skill/references/contracts/trust-establishment.md).
