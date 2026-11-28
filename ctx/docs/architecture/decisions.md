# Current Composition Decisions

- Path: `ctx/docs/architecture/decisions.md`
- Template Version: `20260605`
- Changed: `20261105`

The 2026-10-30 restructuring merges `pde-desk-rt-web` into this package and renames the npm package to `pde-desk-web`, retaining the existing Git repository. No compatibility facade preserves old imports. Independent Node/mobile apps can reuse unchanged Core through their own runtime capabilities, without Web dependencies.

New IndexedDB state uses the current identity/attachment/access model. Old protocol state is neither migrated nor reused. Storage failure stops initialization; no ephemeral key fallback pretends to restore an installation. The SharedWorker owns channels; a replaced document cannot deliver stale traffic through its invalidated binding. Request failure alone closes no shared channel.

## Decision Record Boundary

Record durable architectural decisions, their reasons, and relevant rejected alternatives here. Preserve the current decisions and their project-specific rationale; this document is not a changelog or backlog.
