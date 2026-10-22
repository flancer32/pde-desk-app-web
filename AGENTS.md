# pde-desk-app-web

Read `.agents/skills/project-conventions/SKILL.md`, `ctx/AGENTS.md`, `ctx/docs/filesystem.md` and `ctx/docs/ai-intro.md` before changes. Package purpose and implementation limits belong to ctx/docs/product/overview.md and architecture/decisions.md. Canonical PDE meaning belongs to [pde-skill](https://github.com/flancer32/pde-skill/blob/main/skills/pde-skill/SKILL.md).

Communicate in Russian; write code, comments, documentation, identifiers and commits in English. Work on main, inspect local/upstream state, preserve work and use safe fast-forwards. Explain new production dependencies. Commit/push only with task authorization; publication requires separate authorization. Select checks by the canonical scope/risk policy below; report exact evidence and omitted coverage.

Run every gh command with sandbox_permissions: "require_escalated". Never read, print, export or replace credentials. Runtime namespace mappings are actual only when declared in package.json; naming reservations grant no execution or authority.

## Standards and Verification

Follow the [modern-first strategy](https://github.com/flancer32/pde-skill/blob/main/skills/pde-skill/references/implementation/teqfw.md#modern-first-external-standards) (latest stable specifications; older clients are compatibility) and [canonical verification policy](https://github.com/flancer32/pde-skill/blob/main/skills/pde-skill/references/implementation/verification-and-compatibility.md) (L0–L4, scope and risk). Use meaningful fast checks routinely, deep tests at the changed responsibility, and minimum successful-path integration for relevant package changes. Preserve security invariants and every existing deep suite. Report actual commands, results and omitted coverage; documentation validation is not runtime qualification. Local commands: `npm run verify:fast` (L0), `npm run verify` (full L1); see `ctx/docs/code/testing.md` for scope and group ownership.
