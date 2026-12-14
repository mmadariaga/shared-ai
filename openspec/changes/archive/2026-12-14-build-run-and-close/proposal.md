> **POST-HOC RECORD** — This proposal records the sixteen approved decisions (3.1–3.16) from section 3 (Run and close) of the `/sai-build` walk. Sections 1 and 2 landed separately; ownership, inspection, discard, the start-up interview, answer resolution, target capture and `build-open` keep their contracts.

## Why

The implement segment and `/sai-build` assembled Git by prose and repeated work Plan's tools already proved. Step commits went through the real index, so user-staged work was at risk; the final squash used `git reset --soft`, and an interruption between the reset and the commit left a staged index that blocked the next run; any unreported changed path was adopted as the worker's. Every step's tests ran twice, once by the worker and once by the coordinator, and the test command was resolved even when no work remained. Two defects hid in the stages: the review worker diffed from the expert stage's own temporary commit, so it always read an empty diff, and nothing recorded that the expert stage had closed, so a retry between the stages could lose the review.

## What Changes

**Behavior changes**

- One Git tool and one proof tool serve Plan, the implement segment (Build segment 1 and Deep Review's fix segment), and Build (3.4, 3.6, 3.7). `plan-git.js` gains a `--build-dir` mode: per-step commits with their own Conventional Commits messages, Build's stage and decision-record commits, `snapshot`/`scope` around every worker turn with adoption of unreported in-surface paths and guarded tests, and Build's `finalize` squash bound to the verified snapshot in place of `git reset --soft`; a same-run retry whose build directory was recreated adopts its linear earlier commits (`--adopt-head`), and a rerun with nothing to commit completes without a final commit. Foreign changes are never committed or undone. GREEN and the fix RED run their approved check with `plan-proof.js` and return receipts; the coordinator verifies them and runs only what valid current proof does not cover (3.4, 3.5). Build's expert proves the failed tests of its correction rounds the same way.
- Implement checks for work before resolving the test command, resolves it once when first needed, and keeps it in the build directory for the final verification (3.1). Each step checks its own plan tests when it starts; an already passing test that correctly verifies its requirement is kept, and an all-green covered step closes without GREEN (3.2, 3.3).
- Build fixes the stage product once from the build's committed changes, attributes every expert pass, review turn and correction round through the Git tool, and reports unclaimed foreign changes instead of undoing them (3.11). An empty product skips the stages without creating workers (3.15).
- Build's request lists Implement's pending findings beside the stage disagreements; Implement's Close copies them to the build directory first (3.14). Every closing outcome prints an `Answers:` line for differing flag replacements, persisted in the build directory (3.16). Under `no`, the stopped report's retry names a fix or `--expert auto` (3.10).

**Defect fixes**

- The review stage diffs from `review_base`, the head before the expert stage (3.12).
- `implement-run@1` records `review_base` and `expert_checkpoint` `expert`, so a retry runs only the pending review stage (3.13).

**Prompt pruning**

- Step-mode scenario coverage runs in a step's first pass and again only when a pass's delta touches a test file (3.8).
- After compaction, Implement takes the report directory from the run view and stops with `Rerun /sai-{caller} {name}` when it is gone (3.9).
- The dead `final-suite` hand-back sentence is deleted; `final-suite` names the failed restore of the base check (3.10).

## Shared callers

- Deep Review's fix segment inherits 3.1–3.10 through the shared Implement card; its handed-over reports enter the first step commit. Its assessment commits, expert stage (own product, out-of-product check, temporary commit, `done`) and final `git reset --soft` squash stay as they were, now written in its own card.
- Plan keeps `plan-git.js --run-dir` and `plan-proof.js` with unchanged inputs, verdicts, records and tests.
- Direct Build keeps `build/publication.md`'s contract; only what `/sai-build` hands it changed.

## Guardrails

Foreign work is never committed or undone; the user's index keeps unrelated staged bytes; an interrupted commit or squash completes from its pending record and never commits twice; nothing is committed or published after a failed verification; nothing is pushed.

## Capabilities

- `implement-green-cycle`, `test-execution`, `scenario-test-coverage`: Implement start, step checks, proof, Git attribution and resuming.
- `build-expert-stages`, `review-worker-patch-mode`, `sai-build-command`, `build-publication`: stage product and attribution, review base, checkpoint, squash, retry text, pending findings and the Answers line.
- `deep-review-command`, `plan-whole-plan-expert`: the shared tools and the procedures each caller keeps.

## Impact

- `sai/tools/plan-git.js` (build mode, help and examples per caller), `sai/tools/plan-proof.js` (help), `sai-state/machines/implement-run.js`, `sai-state/implement-open.js`.
- Implement, Build, expert-checkpoint, Deep Review, review worker and expert worker cards, the new `sai/commands/implement/proof.md`, shared policies, OpenSpec contracts, `docs/commands/sai-build.md` and flow diagrams, for both harnesses.
- ADRs 0292 and 0293.

The checked initial Build load is 43,702 characters on Claude Code and opencode, up from 40,829. The Implement entry load is 164,726 on Claude Code and 166,418 on opencode, up from 161,147 and 162,839. These are entry-load measurements, not estimates of runtime traffic.

No design or task artifacts were generated for this post-hoc record.
