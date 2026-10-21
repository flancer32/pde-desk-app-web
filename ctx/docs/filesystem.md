# Repository Map

- Path: `ctx/docs/filesystem.md`
- Changed: `20261021`

src/ contains namespace-addressed components, types.d.ts their type map. lib/ contains public ESM factories/capabilities and Node delivery entries where applicable; web/ contains browser presentation where applicable. package.json exports and files declare consumer scope; package-lock.json pins the graph. test/ owns local or designated group verification; scripts/ owns local tools. ctx/ is private package context and .agents/ routes maintenance. README.md is the consumer entry; LICENSE and CHANGELOG.md record distribution provenance. No sibling source root is required.
