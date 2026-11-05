# Verification Documentation

- Path: `ctx/docs/verification/AGENTS.md`
- Changed: `20261021`

## Purpose

Relate current package declarations to bounded executable observations; do not certify planned functionality.

## Level Map

- `architecture/` — durable architecture verification specifications.
- `AGENTS.md` — verification routing.

## Level Boundary

Cross-cutting verification, not a fifth declarative level. Specifications do not redefine product or architecture; run evidence is distinct from durable specifications.

## Specification Routing and Review

The Verification Layer root is mandatory even without specifications. Create a primary-target category only for an actual durable specification, place each specification under its primary declarative target, and link secondary declarations. Read applicable declarations and matching semantic skins before editing; preserve traceability, applicability, interpretation bounds and blind spots. Keep observations and operational feedback separate from specifications. Escalate conflicts in accepted meaning.
