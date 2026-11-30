# Architecture Context

- Path: `ctx/docs/architecture/AGENTS.md`
- Template Version: `20260708`
- Changed: `20261105`

## Purpose

Defines the architecture documentation level. Documents at this level describe stable engineering structure, package responsibilities, integration boundaries, and durable constraints.

## Level Map

- `url-allocation.md` — application URL and delivery allocations.

- `dem-transitions.md` — application-owned storage model transitions.

- `AGENTS.md` — level definition and local routing.
- `browser-composition.md` — first-party browser Desk composition and delivery.
- `decisions.md` — durable architectural decisions.
- `integration.md` — package integrations and contracts.
- `overview.md` — package architecture and ownership boundaries.

## Level Boundary

Defines package architecture and its constraints.

Does NOT define product meaning, runtime environment, or code-level implementation details.

## Reading and Editing

Read [overview.md](overview.md), [integration.md](integration.md), [decisions.md](decisions.md). Maintain one owner per statement and current implementation/deferred distinctions. Canonical PDE contracts remain external. This area does not own verification run evidence.

## Template Local Rule

- Preserve project-specific nested architecture subdirectories such as runtime, state, integration, or lifecycle areas when they improve maintainability.
