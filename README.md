# PDE Desk Web

Reusable current PDE v3 browser Desk application and runtime. The npm package is `@flancer32/pde-desk-web`; its Git history remains in `pde-desk-app-web`.

Browser composition injects public Wire/Core factories, adapters and runtime storage into `createDeskApplication`. Office attachment requires an explicitly configured parent origin and Person confirmation. Gate trust is approved locally, independently from the attachment. Resource developers consume Desk API contracts and supply their own application/resource/definition assets.

Public Node delivery:

```js
import {startDevelopment} from '@flancer32/pde-desk-web/development-host';
const host = await startDevelopment({trustedOfficeOrigins: ['http://127.0.0.1:3000']});
// host.origin is the loopback HTTP address; await host.close() stops delivery.
```

`./production-host` retains strict HTTPS public origin and trusted ancestor configuration. `./assets` exposes the closed browser asset map, `./router` and `./presentation` expose reusable presentation capabilities. No cross-component runtime imports, old Mount machinery or compatibility facades are provided.

Use coordinated sibling checkouts for current private development and matching `package-lock.json`; public imports remain package-facing. Run `npm test`, `npm run typecheck` and `teqfw-platform .`; ESM checks select DI components and report intentional Node composition exceptions separately.

Authored implementation stays under `src/` and browser runtime `web/`. `src/{Assets,DevelopmentHost,ProductionHost,Start}.mjs` are intentional Node-only composition entrypoints using static native imports; ESM component checks target `Application` and `PackageInfo`, while delivery integration verifies those composition paths. The platform metadata declares these exact non-DI composition exclusions.
