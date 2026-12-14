> **POST-HOC RECORD** — This proposal records the twenty-nine approved corrections (RB3.1–RB3.29) from the second review pass of section 3 (Run and close) of the `/sai-build` walk, applied on top of `build-run-and-close` (3.1–3.16). Specs were edited in place; ADR 0292 and ADR 0293 carry amendments instead of new records.

## Why

The first application of section 3 left reproducible gaps. A recreated build directory adopted any linear commit as the run's own; GREEN's restore rule checked out `HEAD` and lost a prior fix RED edit; a failed expert stage checked out `build_head` over the user's staged work; a checkpoint committed later edits to an accepted path; a passing suite on the working tree could differ from the committed tree, and E2 reused a green suite on the same `HEAD` tree with different dirty contents; proof coverage counted the inputs of approved checks that never ran; telemetry overwrote or committed user edits to its file. Around them, the prompts executed the same tests twice, duplicated policy text, scheduled fix RED and proof only for GREEN-first paths, closed report directories before retiring workers, printed the composed report twice, and kept stale flag-replacement notices across retries.

## What Changes

**Git ownership and restoration (RB3.1, 3.2, 3.11, 3.17, 3.19)**

- `plan-git.js` keeps a commit ledger in the worktree's Git directory, keyed by the run identity and base; `--adopt-head` adopts only the commits it proves, position by position.
- `scope` records accepted content; `checkpoint` and `finalize` refuse a path changed since (`unaccepted-content`).
- `snapshot --preserve-file [--keep-preserved]` and the new `restore` bring back pre-intervention content of scope-attributed paths only, never the index, and refuse on any doubt. GREEN's guarded tests, Build's failed expert stage and Deep Review's failed expert pass use it.
- `scope --admit-new` adds a declared new file beside a product file to Build's product in the same call.

**Proof and step review (RB3.3–3.10)**

- Fix RED is created on first need, for a finding's test or a plan-test correction; proof is approved before the first approvable worker check, fix RED or GREEN.
- Workers iterate with the approved check itself; `plan-proof.js verify` covers a changed path only through the inputs of selected checks that verified; an uncovered or unverified step joins the coordinator's one selected run.
- Implement delegates selection, running and classification mechanics to `test-execution.md` and reuses `step-paths.json` for both.
- An all-green step is reviewed against its existing code; a passing fix RED test of behavior that already works is a missing test, committed without GREEN after the coordinator's own run.

**Workers and reports (RB3.12–3.16, 3.18, 3.20, 3.21)**

- Implement disposes workers (retiring handles) before closing directories, and keeps GREEN only for an expert stage that will run next.
- The expert-change relay sends no test command; GREEN answers `test_command: ""`.
- The expert is created on first need through one procedure in `expert-checkpoint.md` § Workers; report delivery is recovered before a pass counts as failed.
- Under Build `ask`, the decision is asked through the native picker after the last round, and a revert or dismissal undoes only the disputed changes; Deep Review keeps its own rule.
- A review turn whose edits carry no patch gets a report-only correction instead of an early close.
- `implement-run@1` rejects a different `review_base` until `build_reset`.

**Final candidate and E2 (RB3.22, 3.23)**

- `snapshot --candidate` binds the final verification to the tree `finalize` commits and refuses a differing working tree; E2 compares snapshot tokens in Build and requires a clean status in the other callers.

**Telemetry and publication (RB3.24–3.27)**

- `change-telemetry.md` keeps only operational rules; explanations move to `docs/change-telemetry.md`.
- The collector seals its file with a digest, skips an edited file, and returns the blob id every caller checks before committing or staging.
- Pending findings merge by origin, location and issue.
- Build publication delegates push, publish and recovery sequencing to `to-pr`.

**Close (RB3.28, 3.29)**

- Implement prepares the composed report; Build and Deep Review print it once.
- `build-open` rewrites `answers.txt` on every opening, empty when no flag replaced an answer.

## Shared callers

- Deep Review shares the restore mechanism for its failed expert pass and the E2 status rule; its assessment, commits and final squash are unchanged.
- Direct Build and `/sai-merge` keep their orchestration; they inherit the E2 status rule and, for Direct Build, the telemetry blob check.
- Plan's `--run-dir` mode is unchanged.
