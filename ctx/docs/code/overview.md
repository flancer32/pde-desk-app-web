# Code and Public Consumption

- Path: `ctx/docs/code/overview.md`
- Changed: `20261021`

web/ owns UI/browser composition; lib/session.mjs and web/session.mjs select the same echoAdapter from lib/echo.mjs, supply explicit initialGrants (default [call], optionally empty) and compose Desk Core with RT identity. The shared adapter validates arguments and returns explicit Desk API outcomes. Browser asset paths remain unchanged. ./development-host is a Node-only demo server, separate from browser graphs. Echo has no authority or signing key. Browser codec is reused from Office RT Web as an explicit shared capability.

src/PackageInfo.mjs, where present, remains identity-only and follows the canonical TeqFW type map. lib/ and web/ are ordinary ESM boundaries with their own exported contracts and behavior tests; they are not fictitious DI components. Keep dependencies injected in Core, select implementations in App.

See [test layout](testing.md).

Phase II.4.1: browser composition now imports adapters, initialGrants and
qualifyDefinition from application.mjs. Concrete apps supply three allowlisted
asset URLs to the common independent development host. Default assets preserve
the original Echo fixture. Node session options can select adapters explicitly.
