# Dependency and Public Boundaries

- Path: `ctx/docs/architecture/integration.md`
- Changed: `20261021`

Current dependencies and actual namespace mappings are authoritative in package.json; exact resolved revisions belong to package-lock.json. The prefix `Pde_Desk_App_Web_` maps src/ identity components; public lib/ factories are consumed through declared exports.

Canonical [package architecture](https://github.com/flancer32/pde-skill/blob/main/skills/pde-skill/references/implementation/package-architecture.md) and [verification strategy](https://github.com/flancer32/pde-skill/blob/main/skills/pde-skill/references/implementation/verification-and-compatibility.md) own cross-package policy. Direct GitHub dependencies are permitted during unpublished development; publication restrictions do not ban them now. No local sibling source dependency is permitted. Updating a locked dependency is intentional and requires relevant consumer checks. Remote main freshness is optional maintenance, never L1.
