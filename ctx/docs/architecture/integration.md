# Package Boundaries

- Path: `ctx/docs/architecture/integration.md`
- Changed: `20261031`

Browser paths depend on public `pde-desk-core`, `pde-wire` and TeqFW DI. There is no Office Runtime dependency. Node-only asset delivery is exposed through `./assets`, `./production-host`, `./development-host` and `./start`. Gate/Resource hosts consume those public surfaces without browser-runtime internals. Development host accepts only explicit loopback origins; production retains exact HTTPS configuration and ancestor restrictions. Resource-owned assets enter through a closed public asset map. Current private development uses coordinated `file:../` checkouts; imports remain public package names.

The Desk router and presentation listener are initialized before `application.announceAvailability()` sends the existing `pde.desk.available` notice to configured Office origins. Direct JSON-string Presentation v1 discovery is accepted only from the pinned parent Window and a configured exact origin; it does not use or activate the attachment MessagePort. A successful presentation discovery therefore does not imply Person-approved attachment, Gate connectivity, Wire trust or authorization.
