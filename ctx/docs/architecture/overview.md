# Architecture Boundary

- Path: `ctx/docs/architecture/overview.md`
- Changed: `20261021`

Ownership: Future explicit browser Composition Root selecting Desk Core, Desk RT Web and user-authored Resource adapters; independent administration without Office. Excluded: A DI security sandbox for third-party JavaScript, mandatory Office startup and concrete Resource implementation.

`Pde_Desk_App_Web_` maps to `./src` with `.mjs`. The sole token `Pde_Desk_App_Web_PackageInfo$` reports package identity only.

Future integrations: Desk Core, Desk RT Web, Desk API and selected user-authored adapters. None are installed sibling dependencies. [Integration](integration.md) and [decisions](decisions.md) record the current boundary.

[Package architecture](https://github.com/flancer32/pde-skill/blob/96400f5410eaf5d913e94bb7b02181ae8cc689da/skills/pde-skill/references/implementation/package-architecture.md), [TeqFW strategy](https://github.com/flancer32/pde-skill/blob/96400f5410eaf5d913e94bb7b02181ae8cc689da/skills/pde-skill/references/implementation/teqfw.md), [Desk component](https://github.com/flancer32/pde-skill/blob/96400f5410eaf5d913e94bb7b02181ae8cc689da/skills/pde-skill/references/components/desk.md), [browser profile](https://github.com/flancer32/pde-skill/blob/96400f5410eaf5d913e94bb7b02181ae8cc689da/skills/pde-skill/references/protocols/browser.md), [Wire browser bindings](https://github.com/flancer32/pde-skill/blob/96400f5410eaf5d913e94bb7b02181ae8cc689da/skills/pde-skill/references/protocols/wire-v1-browser.md), [Mount lifecycle](https://github.com/flancer32/pde-skill/blob/96400f5410eaf5d913e94bb7b02181ae8cc689da/skills/pde-skill/references/contracts/desk-mount-lifecycle.md), [Invocation contract](https://github.com/flancer32/pde-skill/blob/96400f5410eaf5d913e94bb7b02181ae8cc689da/skills/pde-skill/references/contracts/invocation-execution.md), [trust](https://github.com/flancer32/pde-skill/blob/96400f5410eaf5d913e94bb7b02181ae8cc689da/skills/pde-skill/references/contracts/trust-establishment.md).
