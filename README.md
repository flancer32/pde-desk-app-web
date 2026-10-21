# @flancer32/pde-desk-app-web

Browser Desk composition and presentation. Private, unpublished Apache-2.0 development package.

Native approval UI, harmless Echo composed through the approved Resource Adapter API and generic Desk Core Catalog, fixed complete Echo Definition and separate loopback development delivery.

web/ owns UI/browser composition; lib/session.mjs and web/session.mjs select the same echoAdapter from lib/echo.mjs, supply explicit initialGrants (default [call], optionally empty) and compose Desk Core with RT identity. The shared adapter validates arguments and returns explicit Desk API outcomes. Browser asset paths remain unchanged. ./development-host is a Node-only demo server, separate from browser graphs. Echo has no authority or signing key. Browser codec is reused from Office RT Web as an explicit shared capability.

Install locked dependencies explicitly with npm ci (private GitHub access may be required). Run npm run verify for complete repository-local verification; no sibling checkout or remote-main freshness is needed after installation. App group commands have separate documented scopes.

Deferred: Dynamic Catalog changes, full Mount Grant lifecycle and subsequent Snapshot revision publication, advanced async effect/authorization coordination, durable identity/execution state, production Resource execution and independently deployable production administration/configuration; SDK v1 Echo is separate.

The canonical [package architecture](https://github.com/flancer32/pde-skill/blob/main/skills/pde-skill/references/implementation/package-architecture.md) and [verification strategy](https://github.com/flancer32/pde-skill/blob/main/skills/pde-skill/references/implementation/verification-and-compatibility.md) own first-party allocation. Local [context](ctx/docs/ai-intro.md) records concrete commands and limitations. PackageInfo is identity evidence only; no production readiness or complete PDE conformance is claimed.

Group Smoke includes two independent adapters through the installed public Core API. Group Full verifies fail-fast Definition validation and all signed execution outcomes; the browser demonstration remains the fixed harmless Echo profile. Follow the canonical [rapid-evolution principle](https://github.com/flancer32/pde-skill/blob/main/skills/pde-skill/references/concepts.md#intelligent-operation-and-rapid-evolution).

Concrete Desk applications may supply `applicationAssets` to `startDesk` from
`./development-host`: a closed Map of `/application.mjs`, `/resource.mjs` and
`/definition.mjs` to package-owned file URLs. The application entry exports
`adapters`, explicit `initialGrants`, and `qualifyDefinition`. Browser Session
composition selects these adapters and restores the persistent RT installation identity before creating fresh volatile Core state.
The application owns its complete Definitions and Resource implementation; it
receives no signing key. No global registry or dynamic installation is involved.
Node `./session` also accepts explicit adapters, retaining the Echo fixture default.

Phase II.4.2: browser initialization restores IndexedDB installation identity
before opening the channel or creating Desk Core. The installation UUID replaces
any host-provided Desk UUID. The recovered non-extractable private key and public
JWK are injected into Core for every operational signature; Resource adapters
receive neither key nor storage. Storage errors stop initialization visibly.
Reload creates fresh volatile Core state and requires explicit new Trust/Mount
approvals; identity persistence supplies no Grants or old Secure Session.
Node `./session` is an explicit verification fixture, with optional injected
identity capability; it does not claim browser storage persistence.
