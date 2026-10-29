# PDE v3 browser Desk runtime

`main` implements PDE v3. Normal HTTP delivery uses `npm start`:

```bash
DELIVERY_ORIGIN=https://desk.example DELIVERY_PORT=4060 npm start
```

`DELIVERY_HOST` defaults to `127.0.0.2`; production binds loopback behind an HTTPS proxy.
The proxy must send the loopback Host. `DELIVERY_ORIGIN` is an exact HTTPS origin.
Node 24+ is required. The reusable package supplies a harmless default adapter;
concrete Desks select their own application/resource/definition assets through public
`./start` (`startDelivery`) or `./production-host` (`startProduction`).
No Office/Account/Gate context, credentials, browser identity or trust is configured on the server.
`/.well-known/pde-release` identifies application and immutable release, or explicitly `unpackaged`
when running a source checkout. SIGTERM closes delivery within the bounded shutdown window.

Opening the Desk directly initializes or restores its IndexedDB installation UUID
and non-extractable Ed25519 key, and displays identity/key readiness and Echo call.
No Office connection, Trust, Mount Grant or Session is created by standalone startup.
No Office registration form or saved connection registry is required; old
`pde.desk.connections.v1` entries are ignored and never migrated into authority.

Gate limits its own wait for an Invocation. A request already sent can arrive and
execute on Desk after Gate's timeout, subject to the current session and Grants.
Check the affected resource before manually repeating an operation whose outcome
is unknown.

Office selects the Desk URL, embeds it and initiates existing Hello/Ready and
installation discovery. The Desk pins the actual HTTPS sender origin and exact
iframe parent window, then enforces channel/query nonces and ordered readiness.
The first transit selects untrusted Account/Office routing claims. Its existing
signed `session.hello` carries the proposed Gate key; bounded decoding creates no
trust. Signature/context checks and independently validated retained Mount records
precede authorization. A new relationship requires separate explicit Gate key and
Mount Grant approval; an established relationship reconnects only after retained
authority verification and a fresh Session. No active Session survives reload.

Production CSP permits HTTPS Office embedding; exact message source/origin and
signed evidence remain mandatory. Only exact postMessage targets are used.
Identity, storage, protocol and authorization failures close the connection without
a temporary identity. Different Offices may connect sequentially. One active
document per installation is supported; simultaneous Sessions and multi-tab
coordination are excluded. Cross-site browser storage partitions may have distinct
installations and relationships. Echo has no external Resource credentials;
Resource configuration is separate from connecting an Office.

Development and test environments are explicit:

```bash
npm run start:dev -- OFFICE_ORIGIN ACCOUNT_UUID OFFICE_UUID 'GATE_PUBLIC_JWK_JSON' [PORT]
npm test
npm run smoke
```

`./development-host` preserves the bounded loopback fixture with server-supplied test values;
it is not the normal production entrypoint. Development tooling is not installed at runtime.

# @flancer32/pde-desk-app-web

Browser Desk composition and presentation. Private, unpublished Apache-2.0 development package.

Native approval UI, harmless Echo composed through the approved Resource Adapter API and generic Desk Core Catalog, fixed complete Echo Definition and separate production/development HTTP delivery.

web/ owns UI/browser composition; lib/session.mjs and web/session.mjs select the same echoAdapter from lib/echo.mjs, supply explicit initialGrants (default [call], optionally empty) and compose Desk Core with RT identity. The shared adapter validates arguments and returns explicit Desk API outcomes. Browser asset paths remain unchanged. ./development-host is a Node-only demo server, separate from browser graphs. Echo has no authority or signing key. Browser codec is reused from Office RT Web as an explicit shared capability.

Install locked dependencies explicitly with npm ci (private GitHub access may be required). Run npm run verify for complete repository-local verification; no sibling checkout or remote-main freshness is needed after installation. App group commands have separate documented scopes.

Deferred: Dynamic Catalog changes, Grant expansion, advanced async effect/authorization coordination, durable identity/execution state, production Resource execution and full production administration; SDK v1 Echo is separate.

The canonical [package architecture](https://github.com/flancer32/pde-skill/blob/main/skills/pde-skill/references/implementation/package-architecture.md) and [verification strategy](https://github.com/flancer32/pde-skill/blob/main/skills/pde-skill/references/implementation/verification-and-compatibility.md) own first-party allocation. Local [context](ctx/docs/ai-intro.md) records concrete commands and limitations. PackageInfo is identity evidence only; no production readiness or complete PDE conformance is claimed.

Group Smoke establishes one signed relationship and executes one authorized harmless Echo. Two independent adapters through the installed public Core API remain in Group Full. Group Full verifies fail-fast Definition validation and all signed execution outcomes; the browser demonstration remains the fixed harmless Echo profile. Follow the canonical [rapid-evolution principle](https://github.com/flancer32/pde-skill/blob/main/skills/pde-skill/references/concepts.md#intelligent-operation-and-rapid-evolution).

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
Reload restores installation identity and independently validated established
Mount facts; fresh Core Session/replay state requires explicit Reconnect.
Node `./session` is an explicit verification fixture, with optional injected
identity capability; it does not claim browser storage persistence.


Phase II.5.1 adds a direct Person-controlled `Revoke call` development action
for the established Mount. Core immediately removes execution authority, then
`onSnapshot` awaits RT `update(record)` before signing and forwarding the current
complete Snapshot. The UI shows current Grants, revision and Authorization;
local commit and Office handoff never claim Gate acceptance. Failed persistence
invalidates the live Session and attempts the existing durable reconnect barrier.
Established records retain original approval and current empty Grants after
reduction. Reload restores the same installation/key and tuple-scoped record;
explicit existing-mode reconnect signs the retained current revision without
new approval or Acceptance. New relationships commit with a null Snapshot
before signed Trust Acceptance is handed to Office. One explicit Person
decision covers the proposed Gate key, Account and initial Grants; the UI
keeps Gate confirmation uncertain until independent evidence arrives.
Snapshot publication is separate from initial establishment. Missing,
malformed, disabled and orphaned records cannot be replaced implicitly. No old Session/replay/Invocation state is persisted.
Only one live document per installation is supported. Grant expansion, dynamic
Catalog, `continue`, cross-endpoint Mount removal/reassociation, active-tab coordination,
automatic synchronization/retries and delayed external Resource effects remain
outside this profile. Gate persistence belongs to Gate App.

### Selective verification

`npm run verify:fast` exercises actual application asset composition and independent host lifetime. `npm run verify` remains full L1. Select integration and deep checks by the [canonical verification policy](https://github.com/flancer32/pde-skill/blob/main/skills/pde-skill/references/implementation/verification-and-compatibility.md); see [local commands and limits](ctx/docs/code/testing.md). Standards follow the [modern-first strategy](https://github.com/flancer32/pde-skill/blob/main/skills/pde-skill/references/implementation/teqfw.md#modern-first-external-standards).

Explicit Chromium qualification uses `npm run verify:browser` with
`PDE_PLAYWRIGHT_MODULE` (absolute Playwright module), `PDE_CHROMIUM_EXECUTABLE`
and `PDE_OFFICE_RT_ARTIFACT` (absolute Office RT tarball from `npm pack`).
It verifies packed assets and Office readiness/discovery without registration,
new signed approval, existing reconnect and fail-closed negative cases.

## Common Desk overview

The browser entry contains a reusable overview before the application-specific controls. It shows this installation, the current Office channel, validated locally stored Mounts, currently processed requests, and at most 20 completed request records from the last 7 days. Activity metadata is stored locally per browser installation and can be cleared from the overview; arguments and result Payload are never retained. An empty list does not establish that no earlier Operation ran. The records are local observations, not evidence of Gate acceptance or result delivery. Concrete applications may place `#desk-dashboard` in their own shell while the reusable Desk App continues updating it.

### Remove a local Mount

Open the Desk directly, choose Settings, and select Remove Mount beside the Gate and Account. Confirm the local removal. Office is not required. The Desk removes its Mount and Grants, but the Gate may retain its independent record. Remove that record at Gate separately. The installation and other Mounts remain; already started work may continue.
