> **⚠ POST-HOC RECORD** — This proposal was written after implementation, from the pruning decisions taken while walking the `/sai-explore` Crystallize diagram (section 4). It describes decisions already made, not ones being proposed.

## Why

The Crystallize stage of `/sai-explore` loaded about 69k characters of prompts per crystallization (protocol, slicing assessment, two language gates, the origin-preservation policy, and the issue format), much of it restating tool contracts, stage order, and slice-shape rules owned elsewhere. The close ran `check`, `issue-precheck.js`, and `check-set` per round (2N+1 calls), the slice `I` coverage rules lived only in prose, the fast path restated (and diverged from) the intake's own decision, and its close enumerated a partial sequence that skipped the reference precheck, so `/sai-plan` could refuse a fast-path document. The artifact-review language gate was loaded only through the crystallization protocol, so an artifact review before crystallization had no gate. The questions, pickers, and stage endings the user sees stay as they were, except where noted below.

## What Changes

- **Close** (ADR 0276): `change-document.js check-set` is the single pre-emit check: paired `--verdicts-file`, `--cwd`, and `--slice`; per document the `check` result plus `references {missing, unchecked[, error]}`; for sets, the slice `I` coverage (exactly once across the two implementation sections, global order, identical text). The close is check → emit → print → route; the expert document mode, the expert amendment, and the single-slice amendment run the same call.
- **`compose`** preserves every existing `## Change` line; `--explore-origin` appends without duplicates and `--specs` / `--backlog-origin` override.
- **Explore origin**: `change-telemetry.js explore-origin` reads `experimental.changeTelemetry` itself, validates the session shape, merges the inherited list, and returns the line value; `collect` reads the setting itself too.
- **Hygiene judgment** stays (the only pre-dispatch filter on the plan → build path); `sai-state` no longer stores verdicts, which no reader used; the verdict shape and the dispatchable checks live in `change-document.js check --help`.
- **`steps/crystallization-protocol.md`** (24.7k → 8.9k): the fast path moves to `issue-intake-work.md` **Resume**, its sole decider, and runs the full close; one owner for composition, no-specs, explore origin, backlog origin (the `issue-origin-preservation.md` fetch is gone), and the reference judgments.
- **`steps/slicing-assessment.md`** (6.1k → 3.5k): ¶ Routing is the sole owner of shape and order; the POC paragraph, the stage-4 restatement, and the keyed-records sediment go.
- **Language gates**: `crystallization-language-gates.md` (5.8k → 2.6k) is self-contained and no longer loads `artifact-review-language-gate.md`; `common.md` points to the artifact-review gate for every artifact-review turn, and `review-loop.md` fetches it.
- **`steps/common.md`**: ¶ Emission gate and ¶ Rationale ownership go; the Readiness Statement is defined in the closure bullet (ADR 0275, superseding ADR 0038).
- **`sai/policies/issue-format.md`** (23.9k → 18.0k): the dispatchable checks, the example, and the transport command lines point to the tools' `--help` and `stage-machine-documents.md`; `Specs:`, `Creates:`, `Explore origin:`, and `Depends on:` keep their meaning and who decides.
- **`open-decisions.md`**, **`block-hygiene-judgment.md`**, **`change-telemetry.md`**: restatements and the caller-side setting read go.

## User-visible differences

- The no-specs question is asked only when Explore recommends no specs, with `yes` as the recommended answer; when Explore recommends specs, nothing is asked, whatever the kind of change.
- A review of an OpenSpec artifact before any crystallization now gets the artifact-review language question.
- A fast-path document runs the reference precheck, so a missing reference is resolved before `/sai-plan` sees it.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `no-specs-changes`, `explore-crystallization-on-demand`, `explore-crystallization-language-gate`, `bounded-hygiene-judgment`, `crystallization-close`, and the other specs whose statements the change made false (see the spec diff).

## Impact

- `sai/tools/change-document.js`, `sai/tools/change-telemetry.js`, `bin/sai-state.js`; tests.
- `sai/commands/explore/steps/{crystallization-protocol,slicing-assessment,crystallization-language-gates,artifact-review-language-gate,open-decisions,common,issue-intake-work,review-loop,route-selector}.md`, `sai/commands/expert/{brief,worker}.md`.
- `sai/policies/{issue-format,block-hygiene-judgment,change-telemetry,expert}.md`.
- `docs/commands/sai-explore.md`; ADR 0275, ADR 0276; `docs/internal/flow-diagrams/commands/sai-explore.md` and regenerated flow diagrams.

## Follow-ups

- Wire the no-commit guard into the `/sai-plan`, `/sai-build`, and `/sai-deep-review` dispatches; today it runs only in archive, backfill, commit, and Direct Build (found by the adversarial check of D17).
- `route-selector.md` § Inventory still says "A `recordedList` replaces `set`" (section 5).

Out of scope: design.md, tasks.md, implementation.md — not generated for a post-hoc record.
