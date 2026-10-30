# Package Boundaries

- Path: `ctx/docs/architecture/integration.md`
- Changed: `20261030`

Browser paths depend on public `pde-desk-core`, `pde-wire` and TeqFW DI. There is no Office Runtime dependency. Node-only asset delivery is exposed through `./assets`, `./production-host`, `./development-host` and `./start`. Gate/Resource hosts consume those public surfaces without browser-runtime internals. Development host accepts only explicit loopback origins; production retains exact HTTPS configuration and ancestor restrictions. Resource-owned assets enter through a closed public asset map. Current private development uses coordinated `file:../` checkouts; imports remain public package names.
