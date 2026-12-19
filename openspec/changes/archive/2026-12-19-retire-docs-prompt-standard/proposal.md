> **POST-HOC RECORD** — This proposal records the approved prompt-standard pass over `/sai-retire-docs`, decisions RD.1–RD.7 and editorial notes E.1–E.6, applied on top of the agent ↔ subagent protocol passes (P.1–P.34), the `/sai-plan`, `/sai-build`, `/sai-backfill` (B.1–B.23), `/sai-merge` (M.1–M.32), `/sai-archive` (A.1–A.25), `/sai-commit`, `/sai-direct-build` (DB.1–DB.17), `/sai-deep-review` (DR.1–DR.23), `/to-backlog` (TB.1–TB.24), `/to-pr` (TP.1–TP.17), backlog-assignment (BIS.1–BIS.13), spec worker (SW.1–SW.17), plan RED (RW.1–RW.17), GREEN (GW.1–GW.14), budget agents (BA.1–BA.11), `/sai-retrospective` (RT.1–RT.9), and skills (BU.1, FE.1–FE.6, FB.1–FB.6, FN.1–FN.4) passes. No spec changed; ADR 0354 records the qualifying decision.

## Why

The `/sai-retire-docs` card (`sai/commands/retire-docs/body.md`) kept the pre-standard layout: a `<TASK>` frame, load headings, a `## Run` section, and a trailing "Follow instruction on <TASK> step by step", with no Goal or completion criterion. Its role paragraph restated the description, and a glossary aside applied to no step. Step 5 named `tool-resolution.md` without loading it, so a session that skipped the chat-language read resolved its tools from a policy it did not hold. The card fetched `subagent-coordinator.md` whole and read two of the three sections the `budget-subagent` binding already requires, which dragged the conditional stage-machine chain into the Load tree. It carried the verdicts file as a JSON example and restated the byte-range rules that `validate` enforces, while `validate --help` described no shape and the reviewer handed back a report it had never checked. The fields of `scan`, `remove`, and `shift` that Step 5 reads were defined in no help.

## What Changes

**Card (`sai/commands/retire-docs/body.md`, one card for Claude Code and opencode)**

- RD.1: the card opens with `# \`/sai-retire-docs\``, the header directives (the hand-back directive byte-for-byte), and `## Goal` (objective, the analyst's role, the request, the candidate and evidence boundaries, the no-OpenSpec rule, and the completion criterion). The `<TASK>` frame, the load headings, `## Run`, and the trailing line leave. Steps become `## Step 1` … `## Step 5`; the final report moves to a closing `## Report`.
- RD.2: Step 5 resolves `retire-docs-passages.js` and `subagent-reports.js` in one path-mode call and runs them as ``Fetch? `@sai/policies/tool-resolution.md` `` says; the chat-language `Fetch?` stays.
- RD.3: the `subagent-coordinator.md` `Fetch?`, the helper-directory sentence, "read its report file directly", and the reviewer dispose sentence leave; the `budget-subagent` binding owns them (it has the dispatcher read § Budget helpers, § Continue, and § Dispose on both harnesses). The dispatch names the helper report directory opened as § Budget helpers says and the report file, without restating the envelope lines. The close of the helper directory stays.
- RD.4: the task message keeps the semantic checks and passes `<passages-path>`; the reviewer saves as its report the verdicts file of `validate --help` once `validate` accepts its draft. The JSON example and byte-range rules leave the card. The analyst's own `validate --out-file` stays.
- RD.5: one sentence points to `<scan|remove|shift> --help` for each verb's result fields and refusal reasons; the `remove` → `shift` field mapping and "so only pending ranges are checked" leave; the card keeps which passages count as decided. "Removal deletes only the confirmed range; …" becomes the guardrail "Leave headings and the surrounding bytes as the removal left them, even when a section becomes empty."
- RD.6: the glossary aside and ", and name what each choice means" leave (`question-context.md` requires the latter); the per-question content lists, the Step 1 skip rules, the ledger, the dispositions, and the Step 4 items stay.
- E.1: "Before the first explanatory message or worker dispatch" → "Before the first explanatory message". E.2, E.4, E.5: the named sentences stay. E.3: "A dispatch, delivery, or validation failure" (no `acceptance`).

**Tool help (`sai/tools/retire-docs-passages.js`, `USAGE` only)**

- RD.4: `validate --help` gains the verdicts-file example with placeholders, the rules `validate()` enforces, and the result and summary fields.
- RD.5: `scan --help` names the result, record, finding, and summary fields and the meaning of `citation`; `remove --help` the success fields and the refusal reasons `hash-mismatch`, `invalid-range`, `quote-mismatch`, `range-mismatch`; `shift --help` the success fields and the refusal reasons `hash-mismatch`, `range-intersects`. Outputs, exit codes, and module exports are unchanged.

**Tests, flow page, and records**

- `test/retire-docs-passages.test.js`: the `validate --help` example, filled from a fixture scan, is accepted; the fields and reasons each help names match the fixture results; the E.3 regex.
- RD.7, E.6: `docs/internal/flow-diagrams/commands/sai-retire-docs.md` § 1 (frame `§ Goal … § Report`, box `B` header loads, `RV` "reviewer validates its draft", `FIN` `§ Report`), then `node test/helpers/flow-diagrams.js --write`: sizes, and the Load tree without `subagent-coordinator.md` → `stage-machine-steps.md` → `stage-machine.md`. `fetch.js` merges the two `Fetch?` edges from the card to `tool-resolution.md` into one, so `test/helpers/flow-diagrams.js` labels it "chat language read or Step 5 tool resolution".
- ADR 0354 (the retire-docs reviewer validates its verdicts file before delivery; the format lives in `validate --help`; refs 0273, 0288), indexed under `/sai-retire-docs`.
- Specs: none changed. `retire-docs-analysis` § Adversarial passage review stays true (the utility still validates before showing a finding); `verified-precondition-handback` lines 68 and 83 hold (directive unchanged).
- User docs: no user-visible change; `docs/commands/sai-retire-docs.md`, `docs/on-demand-commands.md`, `docs/models.md`, `docs/project-settings.md`, and `README.md` hold.

**Measured loads (characters, Claude Code)**

| Moment | Before | After |
|---|---|---|
| Card | 15,111 | 13,558 |
| Start (wrapper, `fetch`, card, four policies, two skills) | 41,154 | 39,601 |
| Chat-language read (+ `tool-resolution.md`, `tool-call-notes.md`) | 51,628 | 50,075 |
| Step 5 without reviewer, chat-language read skipped | 41,154, with `tool-resolution.md` named but not loaded | 50,075 (`tool-resolution.md` loaded by its `Fetch?`) |
| Step 5 with reviewer (after the read) | 64,966 (+ binding 3,074, whole `subagent-coordinator.md` 8,496, § The switch 1,768) | 57,606 (+ binding 3,074, its three sections 2,689, § The switch 1,768) |
| Tool help, read only when needed | `scan` 1,006, `validate` 747, `remove` 565, `shift` 812 | `scan` 1,680, `validate` 1,987, `remove` 828, `shift` 1,124 |

The reviewer makes one more read-only `validate` call per review. The flow page's "with every on-demand file" total falls from 64.6k to 45.0k.

## Shared callers

- No shared policy or skill changes: `tool-resolution.md`, `subagent-coordinator.md`, `chat-language.md`, `question-context.md`, `remember.md`, `obstacle-escalation.md`, `verified-precondition-handback.md`, both `budget-subagent` bindings, `budget-agent.md`, `subagent-worker.md`, and both `fetch` skills are byte-identical.
- Wrappers `commands/{claude,opencode}/sai-retire-docs.md`, the `utility-write` profile, the manifest, models, and efforts are unchanged.

## Guardrails

- Candidates only from the active index sections; every proposal on a `path:line` evidence ledger; no OpenSpec prerequisite; read-only analysis with no `openspec validate --specs` and no repair.
- One read-only reviewer per record; a dispatch, delivery, or validation failure blocks the candidate; the analyst validates before showing any passage.
- One question per surviving passage and per archival; nothing moves or is removed before its confirmation; a kept, unresolved, or unsuccessfully removed passage blocks archival; headings and surrounding bytes stay as the removal left them.
- English artifacts and chat language unchanged.

## Impact

- Files: `sai/commands/retire-docs/body.md`, `sai/tools/retire-docs-passages.js`, `test/retire-docs-passages.test.js`, `test/helpers/flow-diagrams.js`, `docs/internal/flow-diagrams/commands/sai-retire-docs.md`, `docs/adr/0354-the-retire-docs-reviewer-validates-its-verdicts-before-delivery.md`, `docs/adr/0000-INDEX.md`.
- Observations left open: O.1 (`utility-write` grants more than the card uses), O.2 (deterministic candidate set and archival move), O.3 (the reread has no recorded baseline), O.4 (cost discipline versus "you run the analysis yourself"), O.5 (the reviewer's English `reason` in the passage question), O.6 (wrapper description); from earlier passes, skills O.1, budget-agents O.4, and retrospective O.2.
