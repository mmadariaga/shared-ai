> **⚠ POST-HOC RECORD** — This proposal was written after implementation, from the pruning decisions taken while walking the `/sai-explore` idea-stages diagram (section 3). It describes decisions already made, not ones being proposed.

## Why

The idea stages of `/sai-explore` carried a store that kept data no transition read, rules written two to six times, exposition, no-ops, and three latent defects: a material change left the edge-case and implementation-details sections agreed, so the next `next-step` skipped them; the POC dispatch instructions lived in a file the lane is not allowed to load; and the issue trigger lived in the file it was meant to load. The issue intake forked into two paths with an assessment that overlapped the drift check. The questions, pickers, and stage endings the user sees stay as they were, except where noted below.

## What Changes

- **`explore-idea@1`** stores `exploration`, `stage`, section states, and `moves` (ADR 0274). The `recordedList` event, the empty-list auto-advance, `pocLane`, `candidateList`, every list, and the section `source` and `list` are gone; a list stage closes with one `next-step`. The `change-document.js sections` seed carries the state alone.
- **`steps/common.md`** (17.3k → 11.7k): one ¶ Explore tokens for `next-step`, `resume-explore`, `poc-lane`, and `review-loop`; ¶ Staged progression in one rule; ¶ List stages owns list-answer evaluation; ¶ Presentation currency, ¶ Sections and `goto`, ¶ Approach comparison, and ¶ POC trigger keep only agent behavior; ¶ Material change reopens the later sections in the store; the issue trigger moves here.
- **Issue intake** (DDR 0167): an issue is a URL import or text with four of the six issue headings; one path for every issue (reading, summary, precheck, one round with the drift check); the project assessment is retired; the work steps move to the new `steps/issue-intake-work.md`; `Maturity` gates only the tool-composed document.
- **POC**: `poc-entry.md` keeps the go/no-go (its `No` emits `next-step`) and the late entry; `poc-lane.md` owns the agreed-lists and return rules once, the `--no-specs` dispatch profile (moved from `pipeline-direct-build.md`), and the destroy question, which runs the new `worktree.js destroy`.
- **List stages and selectors**: `review-edge-cases.md`, `list-writing.md`, and `implementation-details.md` lose their restatements; `stage-selectors.md` owns both selectors without the capability contract that no harness exposed.
- **Callers**: `instructions.md` (Leaving, stage machines), `review-loop.md`, `crystallization-protocol.md`, `slicing-assessment.md`, `route-selector.md`, `direct-build-coordinator.md` point to the new names.

## User-visible differences

- Text that the user calls an issue but that carries fewer than four of the six issue headings is explored as an ordinary idea.
- An issue that is not `Ready to propose` is summarized instead of shown in full, gets no project assessment, and asks the work question and the drift check in one round.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `explore-stage-machine`, `explore-issue-intake`, `explore-viability-poc-pause`, `explore-direct-build-no-specs`, `explore-stage-choice-selectors`, `explore-pre-crystallization-stages`, and the other explore specs whose statements the change made false (see the spec diff).

## Impact

- `sai-state/machines/explore-idea.js`, `sai/tools/change-document.js`, `sai/tools/worktree.js`.
- `sai/commands/explore/{instructions,list-writing,direct-build-coordinator}.md`, `steps/{common,issue-intake,issue-intake-work,poc-entry,poc-lane,review-edge-cases,implementation-details,stage-selectors,review-loop,crystallization-protocol,slicing-assessment,route-selector,pipeline-direct-build}.md`.
- `docs/commands/sai-explore.md`; ADR 0274, DDR 0167; `docs/internal/flow-diagrams/commands/sai-explore.md` and regenerated flow diagrams; tests.

Out of scope: design.md, tasks.md, implementation.md — not generated for a post-hoc record.
