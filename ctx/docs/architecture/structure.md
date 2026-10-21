# Package Structure

- Path: `ctx/docs/architecture/structure.md`
- Changed: `20261021`

One private repository owns one npm artifact, `@flancer32/pde-desk-app-web`. The package is a browser/pwa application scaffold.

`Pde_Desk_App_Web_` maps to `./src` with `.mjs`. The sole token `Pde_Desk_App_Web_PackageInfo$` reports package identity only.

Consumers select implementations at explicit runtime-specific Composition Roots; a namespace declaration is not application activation. No shared monorepo, server assembly or universal registry is introduced.
