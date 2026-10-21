# Code Boundary

- Path: `ctx/docs/code/overview.md`
- Changed: `20261021`

src/PackageInfo.mjs is the sole production component. Its constructor attaches getName to this. No __deps__ is needed because it has no injected dependencies. types.d.ts maps its instance and constructor aliases. No imports or platform access occur in production source.

Use native .mjs and JavaScript JSDoc, no transpilation. Runtime-specific discovery belongs only to Composition Roots. No production dependencies are needed.

[Test guidance](testing.md).
