# Code and Public Consumption

- Path: `ctx/docs/code/overview.md`
- Changed: `20261021`

web/ owns reusable UI/browser composition. web/session.mjs selects adapters and initialGrants from the application-owned application.mjs entry. lib/session.mjs accepts explicit adapters and retains echoAdapter as its fixture default. Browser composition restores the RT installation identity; Node fixtures remain explicitly ephemeral unless supplied an identity. Each selected adapter validates arguments and returns explicit Desk API outcomes. Browser asset paths remain unchanged. ./development-host is a Node-only demo server, separate from browser graphs. Echo has no authority or signing key. Browser codec is reused from Office RT Web as an explicit shared capability.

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


Phase II.4.3 browser composition loads the tuple-scoped established Mount through
Desk RT and Core validation after installation identity. A new relationship is
stored only after explicit key/Mount approvals and signed Acceptance/publication;
local persistence is not proof that Gate accepted it. Missing records remain new,
but reject incoming existing-mode Hello. Existing records require pinned-key and
Authorization continuity, fresh Challenge/Confirm and unchanged Snapshot, with
no repeated approval or Acceptance. Publication is handed to Office only after
the initial record commits. Existing/orphaned records are never overwritten by
new establishment. Failed storage stops initialization/publication without a
temporary fallback. `onRevoke` invalidates execution and durably disables future
reconnect before resolving; Grant-change Snapshot synchronization is deferred.
Only stable origin/storage, one live document per installation and the same
volatile Gate process are supported. No old Session, replay, Invocation or
Operator Permission is persisted. Gate persistence, `continue`, general Mount
removal/reassociation, revisions and concurrent active tabs remain deferred.
