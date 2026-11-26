# Source and Public Consumption

- Path: `ctx/docs/code/overview.md`
- Template Version: `20260605`
- Changed: `20261126`

`src/Application.mjs` composes browser dependencies through DI; `src/Assets.mjs`, `DevelopmentHost.mjs` and `ProductionHost.mjs` provide Node delivery components. The Resource host renders the shared `tmpl/web/` document and injects Resource assets into the closed map. Node delivers the browser application and holds no Desk Runtime. There is no Desk Web CLI start command.

`web/desk-entry.mjs` clears a trust launch fragment before further imports and starts the dedicated trust view or `web/desk.mjs`. The latter initializes installation and Core, then invokes the supplied `presentation.mount({document, container, capabilities, route, ready})`. `web/attachment.mjs` passes authenticated compact Wire v4 JWS to Core, and relays signed responses unchanged. The target excludes Policy snapshot and reconnect inventory delivery and replaces the current enrollment-specific handling with first-request initialization in Desk Core. `web/readiness.mjs` requires Runtime readiness, the Resource signal and mount completion. The Resource application entry supplies adapters, Default Exposition and presentation; its package fallback contains no Echo adapter and throws an explicit missing-composition error at mount. Validate this composition before owner acquisition and storage initialization.

`web/Application.mjs` acquires the exclusive Web Lock before opening IndexedDB or Core. `owner-broker.mjs` and `owner-broker-worker.mjs` allow limited discovery and ping without transferring ownership; the special `trust-view.mjs` uses a separate bounded protocol. Partition boundaries and actual browser behavior require acceptance. `router.mjs` and `presentation.mjs` support five standard routes and same-document Presentation navigation. Resource UI uses bounded capabilities from `capabilities.mjs`; `resource-settings-mount.mjs` mounts its optional settings once and permits retry after a failed mount. See [integration](../architecture/integration.md#settings-capability-and-migration-boundary) for authority limits.

`documentation-profile.json` maps the SPA browser documentation to this overview. A Resource owns its markup, assets, responsive design and route navigation. The shared document provides accessible loading and failure status, including a static JavaScript explanation; actual accessibility and browser layout remain subject to acceptance. PWA installability and lifecycle are pending.

## Standalone Gate Trust View and implementation limits

The trust view does not open installation storage or create Core. The owner retains trust validation and commit; the view's protocol is distinct from general owner discovery. Browser opener and partition behavior require qualification.

## Settings lifecycle and administrative availability

Desk Web enforces standalone owner eligibility for Gate-key approval, clean-install reset and Policy save, and embedded eligibility for Presentation reset. Clean-install reset closes the application and deletes the current and obsolete Desk databases before reloading. Resource configuration and storage remain Resource-owned; route navigation grants no authority.

## Monitor implementation

No generic Monitor DOM is supplied. A Resource may use the bounded owner-local reader; live observations and Invocation history remain unavailable.
