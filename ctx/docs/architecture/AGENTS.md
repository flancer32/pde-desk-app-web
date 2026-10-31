# Architecture Context

- Path: `ctx/docs/architecture/AGENTS.md`
- Changed: `20261031`

## Purpose

Defines the architecture documentation level. Documents at this level describe stable engineering structure, package responsibilities, integration boundaries, and durable constraints.

## Level Map

- `AGENTS.md` — level definition and local routing.
- `overview.md` — package architecture and ownership boundaries.
- `integration.md` — package integrations and contracts.
- `decisions.md` — durable architectural decisions.

## Level Boundary

Defines package architecture and its constraints.

Does NOT define product meaning, runtime environment, or code-level implementation details.

## Reading and Editing

Read [overview.md](overview.md), [integration.md](integration.md), [decisions.md](decisions.md). Maintain one owner per statement and current implementation/deferred distinctions. Canonical PDE contracts remain external. This area does not own verification run evidence.
