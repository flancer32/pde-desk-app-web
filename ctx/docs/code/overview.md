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
Reload creates fresh volatile Core state and requires explicit new Trust/Mount
approvals; identity persistence supplies no Grants or old Secure Session.
Node `./session` is an explicit verification fixture, with optional injected
identity capability; it does not claim browser storage persistence.
