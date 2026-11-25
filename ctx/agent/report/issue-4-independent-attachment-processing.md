# Issue #4: Independent Attachment Message Processing

- Path: `ctx/agent/report/issue-4-independent-attachment-processing.md`
- Date: `2026-11-25`
- Issue: https://github.com/flancer32/pde-desk-app-web/issues/4
- Status: Implemented, verified and pushed in commit `d23f26dd8512e7b102a23b4f7165f216b675449a`.

## Decision and Plan

Issue #4 belongs to this repository: the affected host is `web/attachment.mjs`, with focused coverage in the Desk Web attachment and Consumer synchronization integration tests. The requested target follows the accepted independent Consumer processing contract and current local context.

1. Remove binding-lifetime message ID history and the 1024-message cutoff while preserving active binding, ID/content shape, Core authentication, response correlation, one-way behavior, signed outbox delivery and Policy synchronization.
2. Verify sustained traffic and previously seen transport IDs using a controlled host fixture; verify independent same-Consumer/same-Operation Invocation progress and out-of-order correlation through the installed Desk Core and Wire v4.
3. Preserve and rerun enrollment, inventory, reconnect snapshots, refresh, deletion and current-channel checks.
4. Update accepted architecture context, implementation verification notes and package user documentation.
5. Run focused and package checks, record limits, commit/push, and report delivery in the issue and Agents Info Telegram chat.

## Changes

- Removed the growing `ids` set and its silent rejection of previously seen IDs and traffic after 1024 unique IDs. Each structurally valid frame now starts its own async Core processing; channel freshness is checked before processing and before response delivery.
- Added a controlled attachment host regression covering 1,030 valid signed Wire messages plus a repeated transport ID on one active binding.
- Extended the installed Desk Core and Wire v4 integration scenario: one same-Consumer/same-Operation Invocation remains unresolved while a second completes; each later reply returns with its original transport correlation.
- Updated `ctx/docs/architecture/integration.md`, `ctx/docs/code/testing.md`, and `README.md` to describe independent request handling and preserve Wire `replyTo` and Core-defined Policy observation ordering.

## Verification Checklist

- [x] Issue scope matches this package and local architecture.
- [x] No lifetime transport ID set or unique-message cap remains in the active attachment handler.
- [x] 1,030 valid signed Wire messages and a previously used transport ID reach the controlled host fixture on one binding.
- [x] The installed Desk Core accepts a second request for the same Consumer and Operation while the first Invocation is unresolved.
- [x] Replies settle independently and retain their respective transport IDs.
- [x] Existing authenticated enrollment, signed delivery, Policy refresh, reconnect inventory and snapshots, one-way deletion and Consumer scoping remain covered and pass.
- [x] User-facing package documentation and accepted architecture/verification context updated.
- [x] `npm test`: passed, 77 tests; includes ESM validation and import checks.
- [x] `npm run check:context`: passed with 0 errors and 4 link-anchor validation warnings.
- [x] Changes committed and pushed to `main` in `d23f26dd8512e7b102a23b4f7165f216b675449a`.
- [ ] `npm run typecheck`: not clean. The command reports package, dependency and test typing diagnostics; no diagnostics point to `web/attachment.mjs` or the changed Consumer synchronization test. This manual check is not an ordinary project gate per `ctx/docs/code/testing.md`.
- [ ] `npm run check:platform`: not clean because it reports two orphan unit-test mappings (`test/unit/gate-trust.test.mjs` and `test/unit/resource-application.test.mjs`); neither concerns the changed host contract.
- [ ] Live Gate→Office→Desk→Resource browser acceptance and downstream Echo integration were not run. No live Telegram transport or downstream Telegram Consumer behavior was tested.

## Evidence Boundaries and Remaining Risk

The parallel-progress regression exercises the installed Desk Core and Wire v4 using controlled Gate/Office transport fixtures; it does not prove live browser channel behavior. The sustained-traffic regression uses a controlled Desk host fixture to isolate host dispatch and does not assert Core replay policy. The change removes only Desk Web's historical transport-ID rejection; authenticated Wire validation, Core trust/Policy decisions, current binding validation, signed payload preservation and pending transport correlation remain in their existing owners.

Policy snapshot/refresh and reconnect ordering remain covered by `consumer-sync.test.mjs` and continue to be Core/Wire-owned. This change does not serialize all Resource execution or establish a new general execution order. Live Policy ordering across concurrent browser traffic remains outside these package checks.
