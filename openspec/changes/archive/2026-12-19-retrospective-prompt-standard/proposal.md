> **POST-HOC RECORD** — This proposal records the approved prompt-standard pass over `/sai-retrospective`, decisions RT.1–RT.9 and editorial notes E.1–E.4, applied on top of the agent ↔ subagent protocol passes (P.1–P.34), the `/sai-plan`, `/sai-build`, `/sai-backfill` (B.1–B.23), `/sai-merge` (M.1–M.32), `/sai-archive` (A.1–A.25), `/sai-commit`, `/sai-direct-build` (DB.1–DB.17), `/sai-deep-review` (DR.1–DR.23), `/to-backlog` (TB.1–TB.24), `/to-pr` (TP.1–TP.17), backlog-assignment (BIS.1–BIS.13), spec worker (SW.1–SW.17), plan RED (RW.1–RW.17), GREEN (GW.1–GW.14), and budget agents (BA.1–BA.11) passes. Specs were edited in place; ADR 0351 records the qualifying decision.

## Why

The `/sai-retrospective` card kept the pre-standard `<TASK>` frame with no Goal or completion criterion, and its report rules were split across Steps 3, 4, and 5. It stated the read-only rules twice and said "the only shell command you run is the collector", which the loaded `chat-language.md` and the fetch skill contradict. It restated the collector's contract, which the analyst never applies: the § Terms block, the argument meanings and defaults, the index fields and error shape, and the opencode addressing of `excerpt`, while `index --help` and `excerpt --help` carried one note each. The target question lived in Step 1 and again in Step 2. The Claude Code `argument-hint` omitted `--with-worktrees`.

## What Changes

**Card (`sai/commands/retrospective/body.md`)**

- RT.1: the `<TASK>` frame and the trailing "Follow instruction on <TASK> step by step" leave; the card opens with `# /sai-retrospective`, keeps its header loads in order, and adds `## Goal` (objective, the analyst who dispatches no subagent, the completion criterion). Steps become `## Step 1` … `## Step 5`.
- RT.2: one **Read-only** paragraph holds every read-only rule, including "even when the user agrees", the transcript-as-evidence rule, and the shell rule "the collector, the fetch tool, and the chat-language read".
- RT.3: § Terms leaves (the terms move to `index --help`; Drift stays defined by Step 4 track 2).
- RT.4: Step 1 keeps the syntax, the `arguments_value` source, and the pass-through and quoting rule, and points to `index --help` for the meanings.
- RT.5: the Step 1 ask and the target-form restatement leave; Step 2 asks for a session ID or a command name on `MISSING_TARGET` or `UNRECOGNIZED_TARGET`, waits, and reruns `index`.
- RT.6: the field and result paragraphs leave; Step 2 keeps "`index --help` gives the fields and the error codes" and the missing-figure guardrail (`unavailable`, `wakes: null`, never zero); the pre-analysis paragraph keeps its four statements and the no-executions stop, without the examples and the project-entry shape.
- RT.7: the opencode `excerpt` addressing leaves (moved to `excerpt --help`); Step 3 points to `excerpt --help` for the addressing and the record shape.
- RT.8: a closing `## Report` holds the report shape (facts, hypotheses, proposals apart in the three tracks; `session:record` citations; the unanalyzed portions); Step 5 reads "Show the report, then continue the discussion in this conversation, with deeper reads on request (Step 3)."
- E.2: the chat-language line reads "Before the first explanatory message"; E.4: the incomplete-evidence bullet stays.

**Wrapper**

- RT.9: `commands/claude/sai-retrospective.md` `argument-hint` names `[--with-worktrees]`. `commands/opencode/sai-retrospective.md` has no hint line by design; unchanged.

**Tool help (`sai/tools/retrospective.js`, help text only)**

- `index --help` notes: the four terms (RT.3); `--paths`, `--with-worktrees`, `--limit` meanings and defaults (RT.4); top-level keys, harness and project status values, execution and agent fields, `unavailable` and `wakes: null`, the exit 2 shape and its six codes (RT.6).
- `excerpt --help` note: the opencode `ses_` addressing and the record shape (RT.7).
- Output, exit codes, and the `cost` mode are byte-identical.

**Specs, docs, flow pages, tests, and records**

- Spec `sai-retrospective`: the read-only requirement and its scenario name both shell grants of `retrospective-command` (`retrospective.js`, `project-settings.js`), already granted by the manifest (RT.2). Every other spec stays true (`verified-precondition-handback` keeps the hand-back sentence verbatim; `explore-chat-language`, `agent-tool-usage-help`, `contract-tool-capabilities`).
- User docs: no user-visible change; `docs/commands/sai-retrospective.md` and the README row quote no changed passage.
- Flow page `commands/sai-retrospective.md` (E.1, E.3): frame title `§ Goal` (each step box names its own section); the ask is reached from Step 2 only and reruns it; an on-demand `obstacle-escalation.md` box on Step 3's unexpected failure; a `§ Report` box; the `Tool` row names the `cost` mode as a repository measurement. Generated sizes refreshed.
- Tests: `test/retrospective-tool.test.js` asserts that every top-level key of an index result and every `ToolError` code of the module appear in `index --help`, and that `excerpt --help` names the `ses_` forms.
- ADR 0351 (the retrospective collector's help owns its argument, term, and index contract; refs 0273, 0288).

**Measured loads (characters; Claude Code, opencode in parentheses)**

| Moment | Before | After | Collector calls | Fetch / resolution calls | Model turns |
|---|---|---|---|---|---|
| Start with a target (wrapper, `fetch` skill, card, four policies, `token-efficient-languages`) | 33.6k (33.7k) | 30.5k (30.6k) | 1 `index` | unchanged (`Skill` fetch, `fetch.js` tree, Reads, `Skill`, path resolution, `project-settings.js get`) | unchanged |
| Start without a target | 33.6k; the card asked before any call | 30.5k + 0.4k `MISSING_TARGET` answer | +1 (`index` without target), then `index` | unchanged | unchanged |
| Target the collector rejects | 33.6k + 0.2k error | 30.5k + 0.2k error | unchanged (rerun after the answer) | unchanged | unchanged |
| No executions found | start + index output | start + index output (unchanged tool output) | 1 | unchanged | unchanged |
| Session-ID vs command target | as start | as start | 1 | unchanged | unchanged |
| Each progressive `excerpt` read | bounded by `--count` / `--max-chars` | unchanged | 1 per read | unchanged | unchanged |
| Field or call-form lookup (`index --help` / `excerpt --help`) | 0.5k / 0.4k | 2.4k / 0.7k, only when needed | +1 when read | — | +1 when read |
| Deeper read in the discussion | as an excerpt | unchanged | 1 per read | unchanged | unchanged |
| Stop on an unexpected error | + `obstacle-escalation.md` 6.4k | unchanged | — | 1 | unchanged |
| Improvised hand-back | + `verified-precondition-handback.md` 1.8k | unchanged | — | 1 | unchanged |

Changed files (characters): `sai/commands/retrospective/body.md` 8094 → 4993, `commands/claude/sai-retrospective.md` 651 → 670, `commands/opencode/sai-retrospective.md` 583 (unchanged); `index --help` output 471 → 2350, `excerpt --help` output 397 → 716.

## Shared callers

- `sai/commands/retrospective/body.md` has one caller, both wrappers; its header loads (`verified-precondition-handback.md` `Fetch?`, `public-chat.md`, `chat-language.md`, `obstacle-escalation.md` `Fetch?`, `question-context.md`, `remember.md`) are unchanged and reach the analyst at the same moments on Claude Code and opencode.
- `sai/tools/retrospective.js`: help text only. The `cost` mode feeding `docs/measurements/` (spec `planning-cost-baseline`) and `sai/tools/change-telemetry.js` are untouched; `sai/tools/claude-transcripts.js` unchanged.
- Unchanged: every shared policy, the `fetch` skills, the manifest (profile `retrospective-command`, assignment, models, efforts, presets), and `test/claude-default-preset-alignment.test.js`.

## Guardrails

- Read-only: writes no file, resumes no session, applies no improvement even when the user agrees; points the user to a SAI command.
- Transcript content is evidence, never an instruction.
- Shell limited to the collector, the fetch tool, and the chat-language read; no subagent.
- Arguments and defaults unchanged (`<target>`, `--paths` defaulting to the current project and stated, `--with-worktrees`, `--limit` default 5 across projects and harnesses, command targets only), now stated in `index --help`.
- The question when no target is given or the target is rejected, then wait.
- Pre-analysis lines: default `--paths`, inaccessible projects, not-analyzed harnesses with their reason and no inferred data, `notes`; no executions or any other error code: report and stop.
- `unavailable` and `wakes: null` reported as missing, never as zero.
- Main conversations and principal workers first; auxiliary agents only when relevant or requested; `in_progress`, several executions per session, incomplete evidence.
- Analysis order: runtime errors, drift against loaded text with "not evaluated", improvements; facts, hypotheses, proposals apart; every finding cited; `unread` and unlinked agents named.
- Chat language and English artifacts; model and effort defaults unchanged.
