> **POST-HOC RECORD** — This proposal records the approved prompt-standard pass over `sai-3-green-worker` (GREEN, the build worker), decisions GW.1–GW.14 and editorial notes E.1–E.4, applied on top of the agent ↔ subagent protocol passes (P.1–P.34), the `/sai-plan`, `/sai-build`, `/sai-backfill` (B.1–B.23), `/sai-merge` (M.1–M.32), `/sai-archive` (A.1–A.25), `/sai-commit`, `/sai-direct-build` (DB.1–DB.17), `/sai-deep-review` (DR.1–DR.23), `/to-backlog` (TB.1–TB.24), `/to-pr` (TP.1–TP.17), backlog-assignment (BIS.1–BIS.13), spec worker (SW.1–SW.17), and plan RED (RW.1–RW.17) passes. Specs were edited in place; ADRs 0347–0348 record the qualifying decisions.

## Why

GREEN read its proof rule three times (card § Done, `green-step.md` step 3, a `worker-common.md` bullet) and its test / stub-signature stop four times. The shared base carried `test_command` and `verification_receipts` bullets that named RED and GREEN rules together, although each producer card owns its own, and a § Step message that restated each step file's reading rule and named `task-intake`, a fileless machine stage. `green-step.md` enumerated `tasks.md` and `design.md` fields that the coordinator's brief already carries, gave audit findings no reading rule, and restated the `SAI_LEARNINGS.md` consumption policy. The card's § Expert-change list (0.7k) loaded at every GREEN creation although only the expert stage's relay uses it, named only `/sai-build`, and contradicted the three-sentence limit of `summary`. The agent description said "Lives for the whole run", which is inexact for a worker created at the first production step and disposed when the expert stage closes. The `build-expert-stages` spec still said the relay opens a new stages' report directory, which the protocol pass had replaced.

## What Changes

**Prompts**

- `implement/green-worker.md`: § Done holds the proof rule and the `test_command` meaning with its reason (GW.4, GW.5); § Needs input is the one source of the test / stub-signature stop (GW.6); § Expert-change list leaves, and a `Fetch?` line after the scope `Fetch` loads `implement/expert-change-list.md` when a message carries an expert-change list (GW.10). The role sentences and § Allowed files are unchanged.
- New `implement/expert-change-list.md` (GW.10): objective, completion criterion, and the verdict rule, one `<identifier>: accept|reject — <reason>` line per entry in `summary` beyond the three-sentence limit, no file change, `changed_files: []`, `test_command: ""`, unjudgeable changes in `notes`.
- `implement/steps/green-step.md`: step 1 reads the step's tests and what the brief names (plan references, or findings and the code they point at), replaces stub bodies, and fetches the consumption policy when the brief names `SAI_LEARNINGS.md` (GW.7); step 2 drops its policy copy and step 4 leaves (GW.8); step 3 points to the card's § Done and keeps the neighbouring-test rule (GW.4); the closure paragraph says how to check the criterion (GW.9); the restated stop leaves (GW.6).
- `implement/worker-common.md`: the header names its four callers only (GW.3); the help pointer names `--command implement` only, while § Report keeps `--command direct-build` for `put` (GW.3); § Step message is one reading paragraph plus the precedence rule (GW.2); the `test_command` and `verification_receipts` bullets leave (GW.4, GW.5).
- `build/expert-checkpoint.md` § Expert stage step 4 points to `implement/expert-change-list.md` (GW.10).
- `sai-state/machines/green-steps.js`: the comment names the implement segment of `/sai-build` and `/sai-deep-review` (E.3); machine data unchanged.

**Manifest, specs, docs, flow pages, and records**

- `sai/install-manifest.json`: the `sai-3-green-worker` description drops "Lives for the whole run", both harnesses (GW.1); model and effort unchanged. `expert-change-list.md` installs through the `sai-commands` directory projection on both harnesses; no file is deleted, so no retirement.
- Specs: `build-expert-stages` (GW.11: the relay opens with the `--report-dir` line of the build worker's segment-1 directory, kept open until the expert stage closes; the requirement title and scenario follow). `implement-green-cycle`, `green-conflict-stop`, `green-skeleton-completion`, `implement-worker-active-step-execution`, `build-worker-start-load`, `code-quality-priority-stack`, `code-quality-worker-coverage`, `glossary-location`, and `plan-red-worker` stay true.
- User docs: no user-visible change.
- Flow pages (E.1, E.2, E.4): `workers/sai-3-green-worker.md` redrawn (role and relay for both commands, one reading node, the three GREEN steps, § Done with the proof rule, § Needs input as the stop, the `Fetch?` expert-change node, the segment-1 directory paragraph, report section); `workers/sai-3-red-worker.md` § Step message node; generated sizes and Load trees of the GREEN, fix RED, plan RED, Direct Build, build, and deep-review pages; labels for the new node in `test/helpers/flow-diagrams.js`.
- Tests: load pins in `test/build-load-cap.test.js`.
- ADR 0347 (GREEN's proof and `test_command` rules live in its card; refs 0344, 0345), ADR 0348 (the expert-change list loads only at its relay; refs 0244, 0293).

**Measured loads (Claude Code; opencode adds 0.14k to every startup figure)**

Startup is the closure `test/build-load-cap.test.js` measures: the agent file's fetches, the `fetch` skill, `subagent-worker.md`, the card and its fetches, and the warming sections. The step file (`green-step.md`) and the filtered `validate --help --command implement` (2.4k, unchanged) are read after it. Every moment is the same in `/sai-build` and `/sai-deep-review`. Totals are rounded from the exact character counts, so a printed sum can differ by 0.1k.

| Moment | Before | After | SAI tool calls | Test-runner runs | Model turns | `needs_input` |
|---|---|---|---|---|---|---|
| GREEN creation, test-bearing step with proof (startup + step + help) | 31.0k + 2.2k + 2.4k = 35.5k | 29.0k + 1.0k + 2.4k = 32.4k | unchanged (`plan-proof.js run` per iteration, `put`) | unchanged | unchanged | unchanged |
| … without proof (`test_command`) | 35.5k | 32.4k | unchanged | unchanged | unchanged | unchanged |
| … closure-criterion step | 35.5k | 32.4k | unchanged | unchanged (the criterion's command, if any) | unchanged | unchanged |
| … finding step, without / with `SAI_LEARNINGS.md` | 35.5k / + 1.3k = 36.9k | 32.4k / + 1.3k = 33.7k | unchanged | unchanged | unchanged | unchanged |
| Later step, fix round, `needs_input` answer | 0 new (loaded copies) | 0 new | unchanged | unchanged | unchanged | unchanged |
| Expert-change relay, kept worker | 0 new (section in the card) | + 0.9k (`expert-change-list.md`, once) | unchanged | none | unchanged | unchanged |
| Expert-change relay, worker created for it (startup + help) | 31.0k + 2.4k = 33.3k | 29.0k + 0.9k + 2.4k = 32.3k | unchanged | none | unchanged | unchanged |
| Plan RED startup | 25.7k | 24.5k | unchanged | unchanged | unchanged | unchanged |
| Fix RED startup | 28.6k | 27.4k | unchanged | unchanged | unchanged | unchanged |
| Direct Build implementer startup | 41.0k | 39.8k | unchanged | unchanged | unchanged | unchanged |

Changed files: `implement/green-worker.md` 3.0k → 2.2k, `implement/steps/green-step.md` 2.2k → 1.0k, `implement/worker-common.md` 4.3k → 3.1k, `build/expert-checkpoint.md` 12.41k → 12.39k, new `implement/expert-change-list.md` 0.9k.

## Shared callers

- Plan RED (`design/red-worker.md`): keeps its reading rule in `red-step.md` § Plan brief, its card's "where `worker-common.md` says "the step"" sentence, and its own `test_command` and receipt rules (ADR 0344).
- Fix RED (`implement/red-worker.md`): keeps its `test_command` and receipt rules in its card and its reading rule in `red-step.md` § Finding brief.
- Direct Build implementer: replaces § Step message with its own; keeps its help pointer in its card and the `put --command direct-build` parenthetical of `worker-common.md` § Report; its own § Expert-change list (`explore/direct-build-expert.md`) is untouched.
- `build/expert-checkpoint.md` (`/sai-build`, and `/sai-deep-review` through `deep-review/coordinator.md`): only the pointer of § Expert stage step 4 changes.
- Unchanged: § Lifetime, the `needs_input` / `question-context.md` line, the `status`, `summary`, `changed_files`, and `notes` bullets, § Boundaries, the language skill, the OpenSpec direct-path line, the quality stack; `implement/coordinator.md`, `implement/proof.md`, `build/coordinator.md`, `deep-review/coordinator.md`, `linear-steps.js`, every tool, and every policy.

## Guardrails

- Write surface: the production files the step needs, extra ones named with reason in `notes`; never tests, fixtures, or stub signatures, even when a test looks wrong; a stub's body replaced, never its signature.
- Minimal production code for the tests and their scenarios; project conventions, `GLOSSARY.md` terms, and `SAI_LEARNINGS.md` entries through the consumption policy on demand.
- Done: the step's tests pass after the last edit (proof check or `test_command`), the last receipt copied unchanged, no placeholder, stub body, or `TODO` the behavior needs; a failing run is fixed, never hidden; iteration stops when attempts make no progress.
- A test that breaks next to the change is GREEN's to fix when it is a production defect.
- A closure-criterion step is checked by the worker and explained in `notes`; the review re-runs the criterion.
- `needs_input` with the failing test, the contradiction, the path, and options when passing needs a test or stub-signature change.
- `test_command` repeats the brief's command; `""` on an expert-change report.
- The expert-change list: verdicts only, one verdict line per entry beyond the three-sentence limit, no file change, `changed_files: []`, unjudgeable changes in `notes`; loaded at the relay by a kept worker and by a worker created for it.
- One question channel; the replacement's hand-over summary; brief and override precedence with differences in `notes`; one step fetch per session.
- English artifacts and reasoning; OpenSpec direct paths; no git mutation; no checkbox or plan-artifact edits; no subagent dispatch; protected surfaces; quality stack.
