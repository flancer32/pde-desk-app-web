# Code and Public Consumption

- Path: `ctx/docs/code/overview.md`
- Changed: `20261021`

web/ owns UI/browser composition; lib/session.mjs composes Desk Core, RT identity and the local Echo adapter. ./development-host is a Node-only demo server, separate from browser graphs. Echo has no authority or signing key. Browser codec is reused from Office RT Web as an explicit shared capability.

src/PackageInfo.mjs, where present, remains identity-only and follows the canonical TeqFW type map. lib/ and web/ are ordinary ESM boundaries with their own exported contracts and behavior tests; they are not fictitious DI components. Keep dependencies injected in Core, select implementations in App.

See [test layout](testing.md).
