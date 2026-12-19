> **POST-HOC RECORD** — This proposal records the approved prompt-standard pass over `sai-2-red-worker` (the plan RED), decisions RW.1–RW.17 and editorial notes E.1–E.2, applied on top of the agent ↔ subagent protocol passes (P.1–P.34), the `/sai-plan`, `/sai-build`, `/sai-backfill` (B.1–B.23), `/sai-merge` (M.1–M.32), `/sai-archive` (A.1–A.25), `/sai-commit`, `/sai-direct-build` (DB.1–DB.17), `/sai-deep-review` (DR.1–DR.23), `/to-backlog` (TB.1–TB.24), `/to-pr` (TP.1–TP.17), backlog-assignment (BIS.1–BIS.13), and spec worker (SW.1–SW.17) passes. Specs were edited in place; ADRs 0343–0346 record the qualifying decisions.

## Why

The plan RED loaded about 52.5k of instructions to write its first report, much of it restated or unused: the test bound, the stub rule, the regression-guard rule, and the `needs_input` trigger stated in both its card and `red-step.md`; a YAML copy of a report shape whose source is the validator; the validator's unfiltered help (13.8k) for one command's row; `plan/validation.md` (4.2k) for one producer step; `remember.md` (2.8k) for two of its rules, two others contradicting the worker's boundaries; `repository-artifact-scope.md` (1.5k), which never applies to a RED write surface; and `sai-learnings-format.md` (7.9k) for its 1.3k § Consumption. The `implement` help example showed no `plan_tests`, and the `plan-red-worker` spec still said the report's `test_command` runs every plan test.

## What Changes

**Tool (`sai/tools/worker-report-validator.js`; RW.9)**

- `validate --help --command <name>` prints the usage, the schema head, only that command's role row, and only its content example; an unknown name with `--help` exits 2. The `implement` filtered example carries a valid `plan_tests` and `modified_tests`. The unfiltered help is byte-identical to the baseline (checked with `cmp`), and `validate` is unchanged.
- Tests (`test/worker-report-validator.test.js`): every command's filtered help shows exactly its row and one content example that validates; the `implement` example carries `plan_tests` (with `regression_guard`) and `modified_tests`, its `test_command` equal to the first entry's; an unknown `--command` is a usage error; the unfiltered help equals `usage()` and keeps every row and example.

**Prompts**

- `design/red-worker.md`: completion criterion beside the role; one-sentence lifetime with the continuations named (RW.2); § Allowed files is the one source of the bound and the stub rule, without the plan-artifact list (RW.3, RW.4); § Done names the coverage verdict and leaves naming to the step (RW.5); § Needs input loses its restated clause (RW.11); a closing § Report holds the producer proof rule, run before each report, with `scenario-coverage.js change` always and `plan-proof.js run` when a message supplies check IDs (RW.10), and the report rule: `plan_tests` and `modified_tests` shaped by `validate --help --command implement`, every scenario step listed, `test_command` the first entry's command because every declared command must match an approved check (RW.8).
- `implement/steps/red-step.md` § Plan brief: the bound and the guard steps go (RW.4, RW.6); the stub step points to the card (RW.4); naming stays here, and the matching note says only camel case fails (RW.5); the last step runs the tests and returns the card's report (RW.8); the `needs_input` line goes (RW.11); the shared `SAI_LEARNINGS.md` line fetches the consumption policy (RW.15). § Finding brief unchanged (RW.16).
- `implement/worker-common.md`: `token-efficient-languages` and the OpenSpec direct-path line replace `remember.md` (RW.12); `repository-artifact-scope.md` leaves (RW.13); the help pointer names `--command implement`, and `--command direct-build` for the Direct Build implementer (RW.9); the YAML block, the retired-status note, and the duplicate subagent prohibition go (RW.7, RW.8); the plan RED copies its receipts as its card says (RW.10); § Lifetime is one sentence (E.1). The quality stack stays (RW.14).
- `implement/green-worker.md`, `explore/direct-build-worker.md`: fetch `repository-artifact-scope.md` themselves (RW.13); the Direct Build card points to `--command direct-build` (RW.9).
- `design/coordinator.md` § Phase 2: the brief's write list names "the existing tests inside the bound of its card" without restating it (RW.4).
- RW.9 repoints: `plan/worker-common.md` (`spec` or `design`), `backfill/worker.md`, `archive/worker.md`, `review/worker.md`, `audit/worker-common.md`.
- RW.15: new `sai/policies/sai-learnings-consumption.md` with the three reader rules and the silent skip, its reporting clauses generalized to the RED and GREEN workers; `sai-learnings-format.md` keeps the writer side and points readers there; `design/steps/research.md`, `implement/steps/green-step.md`, `review/steps/resolve-review-analysis.md` repointed, and the two `§ Consumption` mentions of `green-step.md` and `design/steps/tasks.md` name the new policy; `sai/SAI_AGENTS.md` names both policies.

**Manifest, specs, docs, flow pages, and records**

- `sai/install-manifest.json`: the `sai-2-red-worker` description names "its coordinator", both harnesses (RW.1); model and effort unchanged. The new policy installs through the `sai-policies` directory projection on both harnesses; no file is deleted, so no retirement.
- Specs: `plan-red-worker` (RW.17: `test_command` is the first `plan_tests` entry's command); `sai-learnings-consumption` (RW.15: the readers fetch the consumption policy, the implement coordinator the format policy). `code-quality-priority-stack`, `repository-artifact-scope`, `sai-learnings-file`, `design-plan-tests`, and `plan-segment-cycle` stay true; retired command names stay (O.2).
- User docs: no user-visible change.
- Flow pages (E.2): `workers/sai-2-red-worker.md` redrawn (step file row, one brief, § Allowed files as the source, coverage and proof nodes in § Report, continuations, report shape from the validator); the fix RED and GREEN report sections point to the validator; the spec, review, and Direct Build pages name their `--command`; generated Load trees and sizes of the worker, plan, build, deep-review, archive, direct-build, and explore pages; a label for the new policy in `test/helpers/flow-diagrams.js`.
- Tests: load pins in `test/build-load-cap.test.js`; the conditional-edge pins of `test/fetch-tool.test.js`; the help-pointer pins of `test/worker-report-transport.test.js` and `test/audit-worker-counts.test.js`.
- ADR 0343 (filtered help per command), ADR 0344 (the plan RED's proof rule in its card; refs 0341), ADR 0345 (the implement worker base loads only what every caller uses), ADR 0346 (`SAI_LEARNINGS.md` readers load a consumption policy).

**Measured loads (Claude Code; opencode adds 0.14k to every startup figure)**

Startup is the closure that `test/plan-load-cap.test.js` and `test/build-load-cap.test.js` measure: the agent file's fetches, the card and its fetches, and the skills they name. The step file and the help are read after it.

| Moment | Before | After | SAI tool calls | Test-runner runs | Model turns | `needs_input` |
|---|---|---|---|---|---|---|
| Plan RED creation, create or update mode (startup + `red-step.md` + `implement` help + `plan/validation.md` at the first report) | 30.8k + 3.7k + 13.8k + 4.2k = 52.5k | 25.7k + 2.4k + 2.4k = 30.5k | unchanged (each step's test command, `scenario-coverage.js change`) | unchanged | one fewer fetch (no `plan/validation.md`) | unchanged |
| … with `SAI_LEARNINGS.md` | + 7.9k = 60.4k | + 1.3k = 31.8k | unchanged | unchanged | unchanged | unchanged |
| `plan-tests` fix attempt | 0 new (loaded copies) | 0 new | unchanged; `plan-proof.js run` per supplied check | unchanged | unchanged | unchanged |
| E13 answer | 0 new | 0 new | unchanged | unchanged | unchanged | unchanged |
| Replacement worker | as creation, plus the hand-over summary | as creation, plus the hand-over summary | unchanged | unchanged | unchanged | unchanged |
| Fix RED startup + step + help | 33.1k + 3.7k + 13.8k | 28.6k + 2.4k + 2.4k | unchanged | unchanged | unchanged | unchanged |
| GREEN startup + help | 33.9k + 13.8k | 31.0k + 2.4k | unchanged | unchanged | unchanged | unchanged |
| Direct Build implementer startup + help | 43.9k + 13.8k | 41.0k + 1.8k | unchanged | unchanged | unchanged | unchanged |

Changed files: `design/red-worker.md` 4.6k → 4.1k, `implement/steps/red-step.md` 3.7k → 2.4k, `implement/worker-common.md` 4.7k → 4.3k, `implement/green-worker.md` 2.9k → 3.0k, `explore/direct-build-worker.md` 8.5k → 8.7k, `sai-learnings-format.md` 7.9k → 6.9k, new `sai-learnings-consumption.md` 1.3k. The design, review, and GREEN readers of `SAI_LEARNINGS.md` load the 1.3k policy instead of the 7.9k format.

## Shared callers

- Fix RED: same `implement` report and `put`; its § Finding brief, `red-steps@1`, and `implement/coordinator.md` pointer unchanged; loses `remember.md` and `repository-artifact-scope.md`, whose rules it could not apply.
- GREEN and the Direct Build implementer: keep the protected surfaces through their own cards; the Direct Build implementer's chat-language rule still prevails over the language skill.
- Design worker, review worker: same `SAI_LEARNINGS.md` rules from the new policy.
- `worker-report-validator.js`: `validate` verdicts, `schemaNotes()`, and the unfiltered help unchanged for `subagent-reports.js put`, `plan-proof.js`, `subagent-coordinator.md`, and every coordinator.
- `plan/validation.md`, `remember.md`, `repository-artifact-scope.md`, `code-quality-priority-stack.md`, `sai-learnings-format.md` (writer and `lint.js`): unchanged for their other callers. `plan/cycle.md`, `plan/stage.md`, `sai-state/`, `file-manifest.js`, `plan-git.js`, `plan-proof.js`, `scenario-coverage.js`: unchanged.

## Guardrails

- Write surface: new tests, fixtures, helpers; stubs only at `## Target State` paths with the declared signature and no satisfying logic; existing tests only inside the bound, each in `modified_tests` with its reason; out-of-bound breakage named in `notes`; never the plan artifacts, other production files, or git.
- Tests from the specs and the design; one test per scenario named with its literal title as space-separated words; coverage clean or `n/a`.
- Every failure by assertion; regression guards pass now and are flagged; nothing skipped, disabled, or expected-to-fail.
- Every scenario step in `plan_tests`; `test_command` the first entry's command.
- `needs_input` with `closure` / `rewrite` after writing every other test.
- Receipts copied unchanged when a message supplies proof IDs; the coordinator verifies (E3, E5, E6 unchanged).
- English artifacts and reasoning; OpenSpec direct paths; no checkbox edits; no subagent dispatch; dependency ladder kept.
- GREEN and Direct Build keep the protected surfaces.
- `SAI_LEARNINGS.md`: entries win over contradicting code; execution settles a doubt and is reported with key and failure; review checks conventions; silent skip when absent.
- Unfiltered `validate --help` and every validator verdict unchanged.
