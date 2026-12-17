> **POST-HOC RECORD** — This proposal records the approved prompt-standard pass over `/sai-merge`, decisions M.1–M.32 and editorial notes E.1–E.4, applied on top of the agent ↔ subagent protocol passes (P.1–P.34) and the `/sai-backfill` pass (B.1–B.23). Specs were edited in place; ADRs 0310–0313 record the qualifying decisions.

## Why

The `/sai-merge` coordinator loaded about 97k characters on every run, a clean merge included: a 15.5k `mechanics.md` that restated what each `merge.js` call returns, `test-execution.md` and `incremental-review.md` that only a conflicted run uses, and a card that restated the protocol, the obstacle policy, the test policy, and the start grammar. Deterministic work ran as prose: parsing the arguments and the open start questions, opening and closing the run state and its directories, finding the run that owns an operation in progress, the stop shortcut, copying report fields into files for the tool, and the whole ADR/DDR renumbering algorithm, which needed a worker. The worker composed every region twice (for `write`, and again inside its `summary`), loaded `remember.md` and `tool-resolution.md` it does not use, and leaked the `Chat language:` lines into its pointer parse.

## What Changes

**Tools (M.5, M.8, M.10, M.11, M.16, M.17, M.19, M.29, M.31, M.32)**

- `merge.js preflight --arguments` parses the invocation: the exact refusal, `--squash` over `--rebase`, `source_ref` (`origin/<rest>` is a remote-tracking ref), `method`, the ordered `open_questions` with candidates and the autostash condition, and the `staged` paths.
- New `merge.js shortcut`: routes every file of a stop, checks out `--ours` for each shortcut file in the working tree, checks it in the materialized phase, gives a rejected file its captured bytes back, and writes `stop-{n}-shortcuts.md`; it never touches the index.
- `merge.js write --resolution` takes `{regions, whole_side, decisions}` and records the complete resolution payload; the merge report names it in a new `resolution {path, sha256}` role field; `merge.js resolution` reads the payload from that record (hash-checked) instead of a `summary` heading, and `--confirmed` defaults to the report's `decisions`. `merge.js correction --source` reads a report's `corrections`.
- `merge.js collision` computes the whole renumbering plan (survival through git rename detection, dating from the provenance shas, ADR 0173c suffixes for the whole group, H1, index label, every canonical reference, and the `ambiguous`, `orphan`, `delete-modify`, and `undated` escalations); new `merge.js renumber` applies it to the working tree and prints the `git mv` lines; with `--dirty-baseline` it refuses, writing nothing, a plan that touches a path of the dirty git state.
- Every `merge.js` subcommand's `--help` carries the contract `mechanics.md` held (receipt fields, exit codes, each output, simulation, indicators, signature, duplicates, payload, correction ranges); `test-select.js command --help` names its answer's fields.
- New `sai-state merge-open` (fresh, `stale-closed`, `resumed` with a present or lost store, `owned`, `foreign`) and `merge-close` (close, session close, completed-only removal of the run, simulation, and report directories, a `closed.txt` marker in a kept run directory so a lost-store rebuild, which also requires the integrated `source_sha`, never resumes an ended run, residue instead of failure), in `sai-state/merge-open.js` and `sai-state/merge-close.js`, installed through the existing `sai-state` projection.
- The validator's `merge` role gains `resolution` and drops `applicability`, `renames`, and `reference_updates`.

**Coordinator card (M.1–M.7, M.9–M.24)**

- Opens with § Goal (objective, done criterion, nothing pushed, asks only at the start and on escalation, the budget-explorer override) and the standard **Chat language** line; the driver paragraph and the argument grammar go.
- One resolution line for the tools the card calls; Terms keep dirty git state, stop, commit intent, and run directory; a **Records** paragraph holds the record and receipt rules.
- Start runs `preflight --arguments`, `merge-open` for an operation in progress, one question step from `open_questions`, the simulation, `merge-open`, the provenance into `<run>/provenance.json`, the test command, the `launch` emit, and the launch.
- § The worker states the creation rule once; § Worker reports goes. The stop shortcut runs through `merge.js shortcut`; resolve and reuse check with `resolution --source` and no confirmed files; escalation and § Obstacles keep only the merge-specific parts.
- `incremental-review.md` loads at the first review pass of a stop (the reuse review or step 6) and `test-execution.md` at Final verification; Final 2 keeps only merge's test-set rules; corrections are captured with `correction --source`; Final 3 runs `collision`, `renumber`, and the `git mv` lines.
- The commit inventory is `git log --reverse --format='- %s' <range>`; § Run state points at `sai-state --help merge-run@1`; § Close disposes, reports, and runs `merge-close`.
- `mechanics.md` is retired.

**Worker (M.25–M.28, M.30, M.31)**

- `worker.md` strips the two chat-language lines before the pointer and writes `summary` in that language; it no longer loads `remember.md` or `tool-resolution.md`, and drops what the protocol and the validator state.
- `steps/strategy.md` folds into `steps/resolve.md` § Decide; `steps/resolve.md` writes once with `--resolution` and reports `decisions`, `resolution`, and an optional `recipe`, whose format moves in from `mechanics.md`; `steps/reuse.md` follows; `steps/renumbering-plan.md` is retired.
- `steps/common.md` keeps the decision rules and points at `bundle --help`; both correction steps point at `correction --help` for the range format.

**Policies, manifest, specs, docs, and records (M.14, E.1–E.4)**

- `incremental-review.md` names the `/sai-merge` stop review among its users and its starting point; the implement segment's behavior is unchanged.
- `sai/install-manifest.json` retires `commands/merge/mechanics.md`, `commands/merge/steps/strategy.md`, and `commands/merge/steps/renumbering-plan.md` with `managedHashes`.
- Specs reconciled where a decision made them false: `sai-merge-command` (loads and tools of `:398`, start guards, conflict stop, escalation, shortcut, reuse, worker creation, collision, run directory, simulation directory), `merge-collision-metadata`, `merge-resolution-write`, `merge-run-state`, `merge-worker-discipline`, `incremental-review`, `test-execution`, `tool-input-file-delivery`, and `code-quality-worker-coverage`.
- Flow pages redrawn (command § 1–4 and Obstacles, worker flow and Load tree) and regenerated; the user page says the tool plans the renumbering.
- ADR 0310 (contracts in the help), ADR 0311 (`merge-open` / `merge-close`), ADR 0312 (the collision plan), ADR 0313 (the recorded resolution, `correction --source`, and `shortcut`). The other decisions are single-source moves.

**Measured loads**

- Coordinator Load tree (`fetch.js`): 97.3k → 54.3k always loaded (125.1k → 102.2k with every on-demand file). A clean merge loads neither `incremental-review.md` (4.5k) nor `test-execution.md` (15.6k); a conflicted run adds them on demand with the worker binding.
- Worker: 16.6k → 2.6k before its steps; a typical resolve adds `steps/common.md` and `steps/resolve.md` (10.5k, was 13.2k with `steps/strategy.md`).
- Tool calls, not model turns: a fresh start goes from about 13 calls (spawn, status, mkdtemp, start, record, stash and baseline writes, …) to 8; a shortcut stop drops the per-file checkout, the synthetic source, and the confirmed file; each resolve drops the confirmed-file write; a collision repair needs no worker; the close goes from about 5 calls to 2.

## Shared callers

- `sai/policies/incremental-review.md`: header and Terms only; the implement segment's loop is unchanged.
- `sai/tools/test-select.js`: help text only; `/sai-build`, `/sai-deep-review`, and Direct Build use it unchanged.
- `bin/sai-state.js`: two new verbs; no existing verb and no `merge-run@1` semantics change.
- `sai/tools/worker-report-validator.js`: only the `merge` role, used only by `/sai-merge`.
- `sai/tools/merge.js` and `sai/commands/merge/`: no caller outside `/sai-merge`.

## Guardrails

- The coordinator owns the branch, the launch, every test run, staging, review, and every git mutation; `shortcut`, `write`, and `renumber` change the working tree only, and no tool touches the index. The worker only judges and writes resolution content through `merge.js write`.
- The dirty git state captured before the launch is never owned, staged, or reverted; the conflict record precedes any worker write and is never overwritten; the shortcut's indicators decide nothing by themselves, the safety check must hold, and a rejected file goes to the worker.
- Resolution by commit intent, region-scoped and tool-composed writes, every resolution checked in the authored and materialized phases; the pre-launch simulation stays advisory; the single start question step and the method picker; provenance validated before the launch and immutable after it.
- Tests only after integration on the final tree; the full suite only after a production or build conflict (ADR 0263); no weakening test correction without an explicit decision; the final-tree review; ADR/DDR repair with ascending-commit-date suffixes (ADR 0173c) and escalations reported, never modified.
- The run key per worktree and resuming from `merge-run@1`; obstacle budgets of 3, force majeure, an escalation option that leaves the repository as it is, abort only on the user's choice; a stopped or escalated run keeps its directories; the harness-native picker (ADR 0272); the protocol's guardrails; local finalization only, no push.
