# @flancer32/pde-desk-app-web

Customizable browser Desk assembly. Scaffold only; PDE behavior is not implemented. Not published. Version 0.1.0 identifies the initial private development baseline.

## Role and boundaries

Target: **Browser/PWA application scaffold**. Intended responsibility: Future explicit browser Composition Root selecting Desk Core, Desk RT Web and user-authored Resource adapters; independent administration without Office.

Excluded: A DI security sandbox for third-party JavaScript, mandatory Office startup and concrete Resource implementation. No protocol, authentication, transport, cryptography, admission, registration or serving behavior is implemented here. Applications have no operational entrypoint or start command.

`Pde_Desk_App_Web_` maps to `./src` with `.mjs`. The sole token `Pde_Desk_App_Web_PackageInfo$` reports package identity only.

Intended consumers: Desk application developers and Resource adapter authors. Future integrations: Desk Core, Desk RT Web, Desk API and selected user-authored adapters. No sibling PDE dependencies are installed. The development-only DI dependency verifies discovery and resolution; it provides no production application assembly.

## Development

Use Node.js 24+ and `npm ci`. Native JavaScript ESM; declaration checking has no transpilation.

```sh
npm test
npm run typecheck
npm run check:context
npm run check:platform
npm run check:esm
npm run pack:check
```

Context and platform checks require the installed `adsm-ctx`, `teqfw-platform` and `teqfw-esm-validator` CLIs. `.env` is local and ignored; no configuration is consumed. The npm file allowlist excludes development contexts, tests and configuration. `private: true` prevents publication; npm availability is not claimed.

## Design status

Open: Browser entrypoints, adapter registration, UI, independent administration and deployment. Node/Mobile Office and Desk communication profiles remain unapproved future work. Package checks establish scaffold integrity only, never PDE interoperability or browser security.

Canonical design ownership remains in pde-skill: [Package architecture](https://github.com/flancer32/pde-skill/blob/96400f5410eaf5d913e94bb7b02181ae8cc689da/skills/pde-skill/references/implementation/package-architecture.md), [TeqFW strategy](https://github.com/flancer32/pde-skill/blob/96400f5410eaf5d913e94bb7b02181ae8cc689da/skills/pde-skill/references/implementation/teqfw.md), [Desk component](https://github.com/flancer32/pde-skill/blob/96400f5410eaf5d913e94bb7b02181ae8cc689da/skills/pde-skill/references/components/desk.md), [browser profile](https://github.com/flancer32/pde-skill/blob/96400f5410eaf5d913e94bb7b02181ae8cc689da/skills/pde-skill/references/protocols/browser.md), [Wire browser bindings](https://github.com/flancer32/pde-skill/blob/96400f5410eaf5d913e94bb7b02181ae8cc689da/skills/pde-skill/references/protocols/wire-v1-browser.md), [Mount lifecycle](https://github.com/flancer32/pde-skill/blob/96400f5410eaf5d913e94bb7b02181ae8cc689da/skills/pde-skill/references/contracts/desk-mount-lifecycle.md), [Invocation contract](https://github.com/flancer32/pde-skill/blob/96400f5410eaf5d913e94bb7b02181ae8cc689da/skills/pde-skill/references/contracts/invocation-execution.md), [trust](https://github.com/flancer32/pde-skill/blob/96400f5410eaf5d913e94bb7b02181ae8cc689da/skills/pde-skill/references/contracts/trust-establishment.md). These are design-authoring references, not private-context prerequisites for consuming the scaffold. Apache-2.0; see LICENSE.
