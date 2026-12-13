> **⚠ POST-HOC RECORD** — This proposal was written after implementation, from the pruning decisions taken while walking the `/sai-explore` Direct Build route diagram (section 7), file `steps/pipeline-direct-build.md` only. It describes decisions already made, not ones being proposed. The coordinator card `direct-build-coordinator.md` is walked in a later pass.

## Why

`steps/pipeline-direct-build.md` (10.2k, always loaded on the route) mostly restated the Direct Build coordinator card it fetches, the `explore-slice@1` machine, and `route-selector.md`. The walk logged:

- **Duplicated by the card.** The route description and the delegated write scope (card preamble and § Goal, near verbatim); the export command, its `BLOCK_NOT_FOUND` / `BLOCK_EXPORT_FAILED` escalation, the `arguments_value` block, the re-export points, the run-state initialization, and the resume load (§ Document provider, Obstacles, Start); the terminal report (§ Close); the chain's expert answer reuse (Start 3b); the per-slice commit and push authorization (§ Goal, § Publication).
- **Duplicated by the machine.** First-pending selection, `ALREADY_RUNNING` and `ROUTE_CHOICE_REQUIRED` handling, the archive done effect, the single-slice `set_complete`, and the three-step route projection, now the `build-implement`, `backfill`, `archive` stages of `explore-slice@1` (`--help explore-slice@1`).
- **Duplicated by `route-selector.md`.** The no-`openspec list` / no re-sort rule, the fresh route picker, the explicit-answer wait, the continuation question asked once, `Plan` and `Parar` marking no slice, and the uncommitted-changes stop of § Slice branch chain.
- **Redundant loads.** `stage-machine.md` and `stage-machine-documents.md` are loaded before this file (`instructions.md`, `route-selector.md`) and again by the card.
- **Non-instructions and stale text.** The dispatchable-blocks paragraph (the document emit refuses a non-dispatchable set); the `changed_files` union after archive, which nothing reads; the functional-fix cap of a Step 2 the card no longer runs.
- **Timing fixed.** The archive `complete` emit now belongs explicitly to the slice transition, after the final commit and the publication, because the card's publication needs the slice still in `pending`.

## What Changes

- **`steps/pipeline-direct-build.md`** opens with its objective and completion criterion and keeps only explore's own parts: the first export of the `run.active` document and the card fetch with that pair as `arguments_value` (the card verifies it at Start before its own re-exports), the slice-machine emits (`complete` for `Build/Implement` and `Backfill`, `fail`, `cancel`), and the slice transition with its three `continuation` branches. The transition is entered only after a clean archive and a confirmed final commit, because the card's § Close runs in every outcome. The `auto_continue` branch keeps the pending-expert-checkpoint guard, which only conversation state holds, states that the continuation answer covers the slice's stage commits and final commit (the continuation question names only the final commit), and takes `route_choice` on a rejected `auto-continue`.
- **Specs.** `explore-pipeline-supervision` lists what the step keeps; `mode-specific-explore-todo` no longer says route state is conversation-only (it lives in `explore-slice@1` since the route-selection pruning).
- **Test.** The document-transport assertion reads the card, which now carries the export.
- **Flow diagram** section 7 redraws the step's flowchart and labels the inventory edge `document emit`.

## User-visible differences

None.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `explore-pipeline-supervision`: the step's own-parts list.
- `mode-specific-explore-todo`: route state held by `explore-slice@1`.

## Impact

- `sai/commands/explore/steps/pipeline-direct-build.md` (10.2k → 2.0k).
- `openspec/specs/explore-pipeline-supervision/spec.md`, `openspec/specs/mode-specific-explore-todo/spec.md`.
- `test/sai-state-document-emit.test.js`.
- `docs/internal/flow-diagrams/commands/sai-explore.md` (section 7 and regenerated sizes).

Out of scope: design.md, tasks.md, implementation.md — not generated for a post-hoc record.
