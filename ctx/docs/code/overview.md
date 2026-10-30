# Source and Public Consumption

- Path: `ctx/docs/code/overview.md`
- Changed: `20261030`

Browser startup, application composition, IndexedDB storage, attachment transport, router and Presentation v1 live in the Web runtime. `src/Application.mjs` is the DI composition component; `PackageInfo` reports the current npm identity. Node-only asset/delivery/start modules implement public composition boundaries and never enter the browser import graph. Public asset URLs are independent of repository layout.

A concrete Resource application supplies `/resource-application.mjs`, `/resource.mjs`, `/definition.mjs` and its allowlisted `/resource/*.mjs` implementation modules. The reusable harmless Echo is only a default application fixture. Production and loopback development share the same closed asset inventory. No browser code imports Office or Gate implementation internals.
