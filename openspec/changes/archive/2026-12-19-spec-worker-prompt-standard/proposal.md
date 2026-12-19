> **POST-HOC RECORD** — This proposal records the approved prompt-standard pass over `sai-1-spec-proposal-worker`, decisions SW.1–SW.17 and editorial notes E.1 and E.3–E.5, applied on top of the agent ↔ subagent protocol passes (P.1–P.34), the `/sai-plan`, `/sai-build`, `/sai-backfill` (B.1–B.23), `/sai-merge` (M.1–M.32), `/sai-archive` (A.1–A.25), `/sai-commit`, `/sai-direct-build` (DB.1–DB.17), `/sai-deep-review` (DR.1–DR.23), `/to-backlog` (TB.1–TB.24), `/to-pr` (TP.1–TP.17), and backlog-assignment (BIS.1–BIS.13) passes. Specs were edited in place; ADRs 0340–0341 record the qualifying decisions.

## Why

The spec worker loaded 29.1k of instructions at creation (14.5k after this pass), a third of them restatements: the intake/first-report rule in three places, its role and § Done copied from the card, `remember.md` for one path rule, `issue-origin-preservation.md` for one paragraph, `bounded-dispatch-retry.md` and `glossary-format.md` on runs that never dispatch or never write a term, and a `Fetch?` of `subagent-coordinator.md` whose closure (20.7k) the `budget-explorer` skill already replaced with a path-mode read. It wrote `.openspec.yaml` metadata and copied the document's notes byte for byte from prose that nothing checked, read `openspec/config.yaml` that `openspec instructions` already returns, kept a warning display block it never prints, and listed a report shape that had drifted from its validator (no `research_files`). Its validation step loaded the coordinator's 4.2k `plan/validation.md` to use one step of it.

## What Changes

**Tool (`sai/tools/change-document.js`; SW.7, SW.17)**

- New verb `plan-metadata --change <name> [--document-file <path>] [--proposal <path>] [--cwd <root>]`. With a document it merges `backlog_origin`, the flat `explore_origin` list (document order), and `skip_specs: true` (only for `Specs: none — <reason>` while `specs/` holds no file) into the existing `.openspec.yaml`, every other line kept; a different valid `backlog_origin` is kept with a warning; a non-canonical URL or an invalid explore value is left out with a warning; a file with CRLF line endings keeps them. With `--proposal` it writes the document's `## Additional notes` body byte for byte as `## Request Additional Notes` (before `## Additional Notes`, else at the end) and removes the section when the document has none. Without a document it changes nothing. Output `{ok, changed, changed_files, warnings}`.
- `--help` documents usage, flags, notes, examples, and an example `.openspec.yaml` before and after. Tests (`test/change-document-plan-metadata.test.js`): origins written in order, `skip_specs` with and without spec files and without a declaration, other lines kept, no document, conflicting origin, non-canonical URL, byte-exact notes (trailing spaces, non-ASCII, a heading inside a fence or an HTML comment, blank lines), CRLF files keeping their line endings, a commented existing origin, an invalid Explore origin at the template position, no notes, idempotence, `changed` true/false, and a help-drift test that runs both examples and compares the file the help shows. Existing verbs and `backfill-no-specs.js compose` are unchanged.

**Prompts (SW.2–SW.16, E.1, E.3)**

- `spec/worker.md`: completion criterion beside the objective (SW.10, § Done removed); the `bounded-dispatch-retry.md` fetch leaves (SW.8); the write surface names `.openspec.yaml` metadata through `plan-metadata` (SW.7); intake keeps the normative no-specs rule and drops the marker sentence, the origin paragraphs, and the `issue-origin-preservation.md` fetch (SW.7); the inline/first-report restatements go (SW.2); § Research hand-over states its two writes outside the report directory (SW.4) and points to the `budget-explorer` skill for helper directories (SW.11).
- `spec/steps/common.md`: § Role reduced to the glossary write, with `glossary-format.md` as `Fetch?` at the write (SW.9, SW.12); `remember.md` fetch out and its OpenSpec direct-path rule added to § Cost discipline (SW.5); § Step delivery reduced to the guardrail plus a reference to `worker-common.md` § Messages (SW.2); `bounded-dispatch-retry.md` as `Fetch?` before the first explorer dispatch (SW.8); the `subagent-coordinator.md` `Fetch?`, the explorer-directory mechanics, and the synthesis item out (SW.11); § Verification relies on the Spec checks (`openspec validate`) for spec files, scenarios, and `skip_specs` (SW.16).
- `spec/steps/proposal.md`: completion criterion first; config read out (SW.13); `plan-metadata` after `openspec new change` and before writing, again with `--proposal` after writing; changed paths and warnings reported; the notes rule reduced to its non-normative part (SW.7, SW.17).
- `spec/steps/validation.md`: Spec proof per `worker-common.md` § Messages (SW.14); the display block out and `other_side` labelled (SW.15); the dead `Cited-path gate skipped:` count out (E.3).
- `plan/worker-common.md`: `remember.md` fetch out (SW.5); § Lifetime folded (E.1); the producer proof rule replaces the `plan/validation.md` `Fetch?` (SW.14); § Report names `worker-report-validator.js validate --help` as the shape (SW.6) and drops exposition and the retired-status note (SW.3); the spec-only research exception leaves § Boundaries (SW.4).
- `design/steps/tasks.md`, `design/worker.md`: "per Plan validation" repointed to `worker-common.md` § Messages (SW.14).

**Manifest, specs, docs, flow pages, and records**

- `sai/install-manifest.json`: the `sai-1-spec-proposal-worker` and `sai-2-design-worker` descriptions name only `/sai-plan` and "its coordinator", both harnesses (SW.1); models and effort unchanged; no file deleted, so no retirement. The opencode projection snapshot hash in `test/claude-default-preset-alignment.test.js` follows the description.
- Specs: `spec-steps-library` (common.md contents, fixed fetches, the proposal sequence with `plan-metadata`, project context from the CLI). `spec-proposal-worker`, `explore-origin-metadata`, `no-specs-changes`, and `plan-segment-cycle` stay true.
- User docs: no user-visible change.
- Flow pages (E.4): `workers/sai-1-spec-proposal-worker.md` redrawn (no origin node, `plan-metadata` tool box, criterion instead of § Done, Spec proof per worker-common, report shape from the validator, on-demand glossary and dispatch-retry); generated Load trees and sizes of the spec, design, and `/sai-plan` pages; two edge labels in `test/helpers/flow-diagrams.js`. E.5 refuted, no change.
- ADR 0340 (`plan-metadata` writes the spec worker's metadata), ADR 0341 (the producer proof rule lives in `worker-common.md`). SW.6 records no new ADR: ADR 0304 already puts the report schema and every command's role fields in `worker-report-validator.js validate --help`.

**Measured loads (spec worker; instruction characters of fetched files, plus about 21.0k fixed per run from the agent file's `fetch` skill, `subagent-worker.md`, and the budget skills, unchanged)**

| Step pointer | Characters before → after | SAI tool calls | Helper dispatches | Model turns | `needs_input` |
|---|---|---|---|---|---|
| Creation + research (with explorers) | 42.1k → 26.6k (`subagent-coordinator.md` read in path mode, `bounded-dispatch-retry.md` on demand) | unchanged | unchanged | unchanged | unchanged |
| Creation + research (no explorer) | 30.9k → 16.3k | unchanged | 0 | unchanged | unchanged |
| proposal | 1.8k (+3.0k `tool-results.md` on the origin check) → 1.7k (+3.0k `plan-metadata --help` when read) | 0 → 2 (`plan-metadata` twice); the `config.yaml` read and the hand edits of `.openspec.yaml` go (about 3 file operations) | unchanged | about one fewer | unchanged |
| specs | 2.3k → 2.3k | unchanged | unchanged | unchanged | unchanged |
| validation | 6.6k (with `plan/validation.md`) → 2.1k | unchanged (`plan-proof.js run` per check) | unchanged | unchanged | unchanged |
| fix round | 0 → 0 | unchanged | unchanged | unchanged | unchanged |

Changed files: `spec/worker.md` 7.8k → 6.1k, `plan/worker-common.md` 4.6k → 4.0k, `spec/steps/common.md` 6.2k → 4.4k, `spec/steps/proposal.md` 1.8k → 1.7k, `spec/steps/validation.md` 2.4k → 2.1k. The design worker: always loaded 19.4k → 18.9k, with every on-demand file 23.6k → 18.9k.

## Shared callers

- Design worker: same report and validator (`put --command design`), same field meanings; keeps `remember.md` through `design/steps/common.md`; proof behavior unchanged (run the supplied checks, copy receipts), now read from `worker-common.md`; its own cited-path rule (`A` paths may stay absent) kept.
- `plan/validation.md`, `remember.md`, `glossary-format.md`, `bounded-dispatch-retry.md`, `subagent-coordinator.md`, `issue-origin-preservation.md`: unchanged; their other callers keep them.
- `change-document.js`: every existing verb keeps its output; `backfill-no-specs.js` is untouched.
- `spec/coordinator.md`, `plan/cycle.md`, `sai-state/`: unchanged (brief, pointers, report fields, proof flow, `.openspec.yaml` keys, review criteria).

## Guardrails

- Write surface: `proposal.md`, `specs/**`, `.openspec.yaml` through `plan-metadata`, and `GLOSSARY.md` for resolved terms.
- The document is the only input at Creation; Refinement keeps correct work; Name only never invents scope.
- `skip_specs: true` only from `Specs: none — <reason>` with an empty `specs/`; files on disk win; no judgment replaces the declaration.
- The origin is preserved and never replaced by a parent URL; a conflicting valid origin is kept with a warning.
- `## Request Additional Notes` is byte for byte and non-normative; research findings stay in `## Additional Notes`.
- Rule #1 and Rule #2, `proposal.md` non-empty, and the write-surface check stay in § Verification; the Spec checks run at `validation` and on every fix continuation.
- Report contract unchanged (the validator is its source); receipts in `verification_receipts`; `research_files` on every `completed` report.
- A fix round corrects exactly the listed findings; the worker opens no other step file.
- Explorer dispatches follow `bounded-dispatch-retry.md` and the protocol; English artifacts and reasoning through `budget-ro`.
