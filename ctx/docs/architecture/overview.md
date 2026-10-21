# Implementation Boundary

- Path: `ctx/docs/architecture/overview.md`
- Changed: `20261021`

web/ owns UI/browser composition; lib/session.mjs composes Desk Core, RT identity and the local Echo adapter. ./development-host is a Node-only demo server, separate from browser graphs. Echo has no authority or signing key. Browser codec is reused from Office RT Web as an explicit shared capability.

Native ESM; application Composition Roots select capabilities explicitly. DI is not an isolation boundary. Public ./lib exports are ordinary ESM factory/capability boundaries, deliberately outside the namespace-addressed src/ component tree. Node delivery entries are separate public subpaths; never import them into a browser.

[Integration](integration.md) owns dependency policy; [decisions](decisions.md) owns limits.
