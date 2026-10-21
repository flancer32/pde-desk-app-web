# Architecture Review

- Path: `ctx/docs/architecture/checklists.md`
- Changed: `20261021`

Check intended ownership (Future explicit browser Composition Root selecting Desk Core, Desk RT Web and user-authored Resource adapters; independent administration without Office) and exclusions (A DI security sandbox for third-party JavaScript, mandatory Office startup and concrete Resource implementation) before adding behavior.

Require approved public contracts, correct dependency direction, explicit host composition and [scaffold verification](../verification/architecture/scaffold.md). Package checks do not qualify PDE or platform behavior.
