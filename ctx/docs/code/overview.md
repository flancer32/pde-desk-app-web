# Code and Public Consumption

- Path: `ctx/docs/code/overview.md`
- Changed: `20261026`

web/ owns reusable UI/browser composition. web/session.mjs selects adapters and initialGrants from the application-owned application.mjs entry. lib/session.mjs accepts explicit adapters and retains echoAdapter as its fixture default. Browser composition restores the RT installation identity; Node fixtures remain explicitly ephemeral unless supplied an identity. Each selected adapter validates arguments and returns explicit Desk API outcomes. The common Dashboard operation catalog shows each operation code and its supplied Definition description beside the local availability indicator; it does not treat that display as a Grant or Gate acceptance. The browser asset graph includes an optional reusable UI stylesheet module. ./production-host and ./start provide Office-independent Node HTTP delivery; ./development-host is the separate Node-only fixture. Neither enters browser graphs. Echo has no authority or signing key. Browser codec is reused from Office RT Web as an explicit shared capability.

`web/desk-ui.mjs` exports a network-neutral constructed-stylesheet source for
the common Dashboard and state indicators. Its semantic custom properties have
readable neutral fallbacks; a Desk supplies network theme values locally. The
common asset graph exposes this module through an explicit import-map entry and
package export without importing another application's CSS. An optional
same-origin `/avatar.webp` application asset belongs to the
concrete Desk, never to Desk App's required interface or trust state.

src/PackageInfo.mjs, where present, remains identity-only and follows the canonical TeqFW type map. lib/ and web/ are ordinary ESM boundaries with their own exported contracts and behavior tests; they are not fictitious DI components. Keep dependencies injected in Core, select implementations in App.

See [test layout](testing.md).

Phase II.4.1: browser composition now imports adapters, initialGrants and
qualifyDefinition from application.mjs. Concrete apps supply three allowlisted
asset URLs to the common independent development host. Default assets preserve
the original Echo fixture. Node session options can select adapters explicitly.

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
new approval or Acceptance. Initial records still commit before publication
handoff. Missing, malformed, disabled and orphaned records cannot be replaced
implicitly. No old Session/replay/Invocation state is persisted.
Only one live document per installation is supported. Grant expansion, dynamic
Catalog, `continue`, cross-endpoint Mount removal/reassociation, active-tab coordination,
background synchronization/retries and delayed external Resource effects remain
outside this profile. Gate persistence belongs to Gate App.

## Production and development startup

User-directed production convention: main targets PDE v3; npm start delivers the browser
application through the reusable production host. npm run start:dev and explicit test/group
scripts own development configuration. Production serves the closed installed asset graph,
application/release metadata, appropriate MIME/CSP/nosniff and bounded SIGTERM shutdown.
Server configuration includes loopback host/port and public HTTPS origin only.
Browser installation startup needs no Office configuration. Office initiates
Hello/Ready from the iframe parent; RT pins its actual supported origin/window.
Identity discovery is independent of Trust. First transit supplies untrusted
routing claims; signed Hello supplies a proposed Gate key. Bounded qualification,
signature and context checks precede retained Mount loading and Core verification.
New key/Mount authority requires explicit approval. Legacy connection storage is
ignored; referrer has no authorization role. No Wire or Core contract changes.
CSP allows HTTPS embedding across independent providers; channel source/origin, signed tuple
and Person approval checks retain authority. One active document per installation remains.

## Initial Snapshot handoff

The browser completes an explicitly approved new relationship by handing off the initial signed Snapshot after Trust Acceptance. App persists the Core-produced Snapshot through existing RT storage before handoff. This enables later existing-mode reconnect without weakening the Core rejection of incomplete retained records. No additional approval, Wire message, background service or persistence store is introduced.

Settings presents validated local Mounts and a Person-confirmed removal action without requiring Office. The composition invalidates an active selected relationship before requesting unchanged-record deletion from Web RT. It reports local success and unconfirmed Gate state separately; already-started Resource effects may continue. One active document per installation remains the supported profile.
