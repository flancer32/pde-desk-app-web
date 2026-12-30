# Application DEM Transitions

- Path: `ctx/docs/architecture/dem-transitions.md`
- Changed: `20261230`

PDE Desk does not require legacy storage formats or automatic migrations. Incompatible state fails visibly; never silently discard or replace identity, authority or data. Apply the shared [transition and preservation contract](https://github.com/flancer32/pde-skill/blob/main/skills/pde-skill/references/implementation/dem-migrations.md#direct-transitions) to this application-owned storage.

## Direct transitions

If a transition is explicitly supported, follow the shared [first-party DEM transition policy](https://github.com/flancer32/pde-skill/blob/main/ctx/docs/code/dem-transitions.md#direct-transitions), preserving this application's actual storage, identity and authority.

## IndexedDB host procedure

For an explicitly supported transition, follow the shared [IndexedDB transition procedure](https://github.com/flancer32/pde-skill/blob/main/ctx/docs/code/dem-transitions.md#indexeddb-host-procedure) in this application's actual origin and effective storage partition.
