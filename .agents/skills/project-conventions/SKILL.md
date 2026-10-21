---
name: project-conventions
description: Use for every task in the @flancer32/pde-desk-app-web repository.
---

# Project Conventions

Root AGENTS.md governs workflow, authorization, language and GitHub access. Read ctx/docs/ai-intro.md, the owning package documents and the canonical sources they link before editing. Inspect local skill entries and resolve symlinks before reading them. Root and ctx share one repository and one package history.

Use installed adsm-ctx for context, teqfw-platform for namespace source/test topology and teqfw-esm-validator for applicable ESM/type-map rules. Context owns the exact test scope; npm run verify is the independent local gate. No sibling source imports, speculative adapter catalog, automatic Invocation retry or DI security sandbox. Preserve unknown/unimplemented mechanisms explicitly.

Known network npm/git operations use require_escalated initially. Local inspections need no escalation. Review git diff --check and packed filenames before an authorized commit. Keep secrets and private context outside npm artifacts. Shared memory is flancer32/ai-memo, source flancer32/pde-desk-app-web; this does not authorize posting messages/issues. Cross-repository commit references use full GitHub URLs.
