> **POST-HOC RECORD** — This proposal records the approved prompt-standard pass over `/sai-status`, decisions ST.1–ST.6 and editorial notes E.1–E.5, applied on top of the agent ↔ subagent protocol passes (P.1–P.34), the `/sai-plan`, `/sai-build`, `/sai-backfill` (B.1–B.23), `/sai-merge` (M.1–M.32), `/sai-archive` (A.1–A.25), `/sai-commit`, `/sai-direct-build` (DB.1–DB.17), `/sai-deep-review` (DR.1–DR.23), `/to-backlog` (TB.1–TB.24), `/to-pr` (TP.1–TP.17), backlog-assignment (BIS.1–BIS.13), spec worker (SW.1–SW.17), plan RED (RW.1–RW.17), GREEN (GW.1–GW.14), budget agents (BA.1–BA.11), `/sai-retrospective` (RT.1–RT.9), skills (BU.1, FE.1–FE.6, FB.1–FB.6, FN.1–FN.4), `/sai-retire-docs` (RD.1–RD.7), and skill-pages (SO.1–SO.2, TL.1, CW.1–CW.5, CB.1–CB.5) passes. Specs were edited in place; ADR 0356 and ADR 0357 record the qualifying decisions.

## Why

`sai/policies/status-picker.md` (6.0k) had one loader, the status card, which fetched it on every run. ADR 0065 created it to keep the `See all` option out of the shared `change-picker.md`; since then the resolution moved into `sai/tools/change-picker.js` and `See all` became the tool flag `--bulk-option`, so the separate file bought no deferred load, only an indirection, a `> BULK-MODE ACTIVE` hand-over between two files, and about 4.4k of restatement of the tool help, `tool-resolution.md`, and `remember.md` § Closed-choice prompts. Its closed-choice wording also contradicted `remember.md`: it sent every `select` to the native picker, which caps at four options on Claude Code.

The card carried a `status.js` exit-1 branch ("the tool refused, the change does not exist") that no run can take: the tool never throws its `Refusal`, its renderers always return `ok: true`, and an unknown change fails `openspec status` and exits 2. The tool's help still declared `1 = refused`. Neither tool's help named the result fields the card and `change-picker.md` branch on.

## What Changes

**Status card (`sai/commands/status/body.md`)**

- ST.1: the card resolves the change name in its own `## Step 1 — Resolve the change`: the envelope-only name source, the invocation literal `node <tool-path> resolve "<arguments_value>" --bulk-option --json --cwd <project-root>` (byte-identical), the five outcomes (`supplied`, exit 1 `no-active-changes`, `confirm`, `select`, exit 2) with every user literal, and the closed-choice pointer. It fetches `sai/policies/tool-resolution.md` itself (it arrived before only through `status-picker.md`). `sai/policies/status-picker.md` is deleted.
- ST.2: Step 1 keeps only what the tool help and `remember.md` do not carry. Gone: the no-candidate rule (`tool-resolution.md` § When a tool does not resolve), the flag explanations and the exit-code table (`change-picker.js resolve --help`), the native-picker mechanics (`remember.md` § Closed-choice prompts, always loaded), the repeated "do not proceed" and "no See all option" clauses, § Resolved name substitution (one clause), the `FAST-TRACK` comparison and the stale `sai-status.md` name, "(do NOT write it to any file)" and § Read-only invariant (one read-only line in § Goal), and the uppercase emphasis. Kept: every literal, the `see-all` value, the `option_count` mapping, "ask only with the options the tool reports, in its order and with its labels", the decline rule with no retry, the unbounded re-prompt, exit 2 printing no literal, and the `question-context.md` § Concise format pointer (named, not fetched).
- ST.3: Step 2 has one exit line: "Exit 2 (a change that is neither active nor archived, a usage error, or a CLI failure): report the tool's stderr and stop." The exit-1 sentence is gone.
- ST.5: `<TASK>` … `</TASK>` and "Follow the task instructions exactly as written above." give way to a `# `/sai-status`` heading and a `## Goal` with the objective, the completion criterion ("done when the panel or the table is printed, or when a stop below has printed its text"), and the read-only line. "or worker dispatch" leaves the chat-language line; "## Load instructions (in order)", the "read-only panel … delegates all rendering" paragraph, and "an archived change prints the same way" leave. Header load order: verified-precondition-handback (`Fetch?`), public-chat, chat-language, obstacle-escalation (`Fetch?`), tool-resolution (new), remember.

**`change-picker.md` (`/sai-archive`)**

- ST.1: only the pointer clause at line 3 changes: "`sai-status` uses `sai/policies/status-picker.md` instead." → "`sai-status` resolves its change in its own card." Lines 5–43 are byte-identical.

**Tools**

- ST.3: `sai/tools/status.js` `USAGE` declares top-level notes with the exit codes "0 = rendered; 2 = usage error, unknown change, or CLI failure (stderr)" (no 1). `panel` notes: print `panel`; an active change reports `archived: false`, `changeName`, `cells`, `specsCell`, `implProgress`, `next`; an archived change reports `archived: true`, `archivePath`, `archiveDate`, and a `panel` naming the archive path and date; an unknown change fails with exit 2. `bulk` notes: print `table`; with active changes the payload's `changeCount`, `rows` (each with `change`, `cells`, `specsCell`, `implProgress`, `next`, or `error` and `message`), and `table`; no active change gives only `ok`, `action`, `changes: []`, and `table: "(no active changes)"`; its exit line names 0 and 2 without "unknown change". The unreachable exit-1 code path stays.
- E.1: the `status.js` header comment states exit codes 0 and 2.
- ST.4: `sai/tools/change-picker.js` `resolve` notes name the JSON result: `ok`, `action`, `outcome`, `resolved_name`, `candidate`, `changes`, `bulk_option`, `options` (`{ label, value }`), `option_count`; the shape of each outcome, with `{ label: "See all", value: "see-all" }` first under `--bulk-option` (the value rendered from `BULK_VALUE`); and the exit-1 refusal payload (`refused: true`, `reason: no-active-changes`, `message`, `outcome: none`).
- E.2: the `change-picker.js` header comment names "`change-picker.md` and the status card".
- Non-help stdout, exit codes, and exports of both tools are unchanged.

**Manifest**

- Retirement `retired-status-picker-policy` (class `sai`, path `policies/status-picker.md`, harnesses `claude` and `opencode`) with the SHA-256 of each of the 13 distinct committed versions of the file under `sai/policies/` and its earlier path `sai/instructions/`.

**Specs (only sentences a decision made false)**

- `status-picker`: the capability is the status card's Step 1; every `status-picker.md` subject becomes the status card; the first scenario reads "sai-status resolves in its own card". E.3: the zero-change literal reads "Run `/sai-explore` to create one." in the requirement and its scenario.
- `sai-status-change-picker`: the requirement, the Migration note (the file retired into the card), its scenario, and the consumer-list sentence name the card. The historical Reason sentences stay.
- `change-name-resolution-tool`: the literal owners and the delegating callers are `sai/policies/change-picker.md` and `sai/commands/status/body.md`; the invocation literal is byte-identical; "Each caller SHALL map `outcome`"; the scenario "the policies name the tool rather than the mechanics" keeps the "do not list, second-guess, or let the tool phrase" instruction on `change-picker.md` only (ST.2 removed it from the status side) and asks both to present only the reported options.
- `thin-command-surface`: "the status-picker policy invocation" → "the change-name resolution through `change-picker.js`" (requirement and element list); the bulk scenario's WHEN is "the user selects `See all` and the card prints the `> BULK-MODE ACTIVE` signal"; the See all scenario names "the status picker". ST.3: "exits with code 0, 1, or 2" → "0 or 2". E.4: the tool-path scenario reads "per `sai/policies/tool-resolution.md`" without the stale candidate list.
- `bulk-status-table`: "selected in the status picker" (Purpose and requirement).
- `routed-harness-support`: the inspected file list names `sai/commands/status/body.md` instead of `sai/policies/status-picker.md`.
- Rechecked and unchanged: `change-picker` (its consumer-scope sentence names the `status-picker` capability, still true), `envelope-only-card-resolution` (names no file), `status-execution`, `sai-status-progress-panel`, `sai-status-archive-aware` (none states a `status.js` exit 1), `agent-tool-usage-help` (already lists both tools).

**Tests**

- `test/change-picker-tool.test.js`: the status constant points at `sai/commands/status/body.md` (`STATUS_CARD`); every asserted literal is unchanged. New: `resolve --help` names every result field the tool returns for supplied, confirm, and select (with and without `--bulk-option`), every option field, every outcome, the refusal reason and fields, and `BULK_VALUE` verbatim.
- `test/status-tool.test.js`: new help-drift test (general, `panel`, and `bulk` help name exit code 0 and no `1 =`; the panel help names every payload field of an active panel, through a stub `openspec`, and of an archived panel; the bulk help names every field of the empty and the populated payload, rows included, through injected list and gather functions). New: the retirement is declared for both harnesses with the hash of every committed version, and the source file is gone.
- `test/helpers/flow-diagrams.js`: the `status-picker.md` role leaves.

**Docs**

- ST.6: `docs/internal/flow-diagrams/commands/sai-status.md` drops the `Satellite` row; § Role says the card resolves the change name with `change-picker.js` (plus `See all`); § 1 draws frames `status/body.md › § Goal` (one box for the header loads, one for the chat-language read with `project-settings.js get`), `› § Step 1 — Resolve the change`, and `› § Step 2 — Print the status`; the exit edge reads "exit 2: stderr". `node test/helpers/flow-diagrams.js --write` regenerated the sizes and the Load tree (no `status-picker.md` node; `tool-resolution.md` under the card).
- E.5: `docs/commands/sai-status.md`, `README.md` (the `/sai-status` row), and `docs/on-demand-commands.md` (the `/sai-status` row) hold unchanged.
- ADR 0356 (Supersedes 0065) and ADR 0357 (Refs 0273, 0288, 0355); the ADR index marks 0065 superseded under `/sai-status`, § Argument passing & change-name resolution, the relationship table, and § Superseded ADRs.

## Load before and after

Characters (`wc -c`). Claude Code; opencode adds 38 (wrapper −19, `fetch` skill +57).

| Moment | Before | After | Tool calls / turns |
|---|---|---|---|
| Start, every run (wrapper + `fetch` skill + card + public-chat + chat-language + [`status-picker.md`] + tool-resolution + tool-call-notes + remember + token-efficient-languages) | 535 + 10,354 + 1,523 + 4,448 + 3,052 + 6,051 + 7,787 + 2,687 + 2,771 + 874 = 40,082 (opencode 40,120) | 535 + 10,354 + 3,189 + 4,448 + 3,052 + 7,787 + 2,687 + 2,771 + 874 = 35,697 (opencode 35,735) | `Skill` fetch, `fetch.js`, 7 Reads → 6 Reads, `Skill`; 3 turns |
| Chat-language read | 0 | 0 | path-mode `fetch.js` + `project-settings.js get`; 2 turns |
| `resolve`, name supplied (common path) | 0 | 0 | 1 call, 1 turn |
| `status.js panel`, active or archived | 0 | 0 | 1 call, 1 turn |
| Common path total | 40,082 | 35,697 | unchanged (O.1 left open) |
| `resolve` → `no-active-changes` (exit 1) | 0 | 0 | 1 call; stop literal |
| `resolve` → `confirm` yes / decline | 0 | 0 | 1 call + 1 question (+ panel on yes) |
| `resolve` → `select` with a change / `See all` | 0 | 0 | 1 call + 1 question + `panel` or `bulk` |
| `resolve` / `panel` / `bulk` exit 2 | + `obstacle-escalation.md` 6,426 | + 6,426 | 1 fetch + 1 Read |
| `status.js` exit 1 | prose branch, never reached | no branch | — |
| Improvised hand-back | + `verified-precondition-handback.md` 1,831 | + 1,831 | 1 Read |
| Tool help, read only when needed | `resolve --help` 733; `panel --help` 249; `bulk --help` 176 | 1,397; 734; 590 | +1 when read |
| Load tree (flow page `Size`) | 28.8k / 37.0k | 24.5k / 32.7k | — |

## Shared callers

- `/sai-archive`: `change-picker.md` changes only its pointer clause at line 3; it loads, asks, stops, and resolves as before. `change-picker.js` keeps every non-help stdout, exit code, and export (`main, commandResolve, listChangeNames, usage, USAGE, BULK_VALUE`).
- `status.js`: `renderPanel`, `renderBulk`, `main`, and the exports are unchanged; only `USAGE` and the header comment changed. No caller besides the status card.
- Unchanged: every other shared policy (`public-chat.md`, `chat-language.md`, `remember.md`, `tool-resolution.md`, `tool-call-notes.md`, `question-context.md`, `obstacle-escalation.md`, `verified-precondition-handback.md`), both `fetch` skills, both `sai-status` wrappers (description, `argument-hint`, model and effort lines, fetch line, envelope), the `status-command` profile, models, efforts, and presets.

## Guardrails

- The change name comes only from the wrapper's `arguments_value`; the run is read-only; the closed-choice rules of `remember.md`; the stop literal "No active changes found. Run `/sai-explore` to create one."; both questions and both plain-text fallbacks; `> BULK-MODE ACTIVE` printed in chat before the bulk table; the decline stops with no retry; an unmatched reply re-prompts with no limit; exit 2 reports stderr and prints no literal; chat language.

## Observations left open

- O.1 the supplied-name `resolve` call; O.2 `--json` on `status.js`; O.3 the unknown-change report (exit 2 stderr instead of a refusal); O.4 archive match by suffix in `detectArchived`; O.5 `question-context.md` named, not fetched; O.6 chat-language and public-chat on the panel-only path; O.7 the `status-command` profile grants; O.8 `tool-call-notes.md` riding along with `tool-resolution.md`; O.9 the wrapper description omits `See all`; O.10 model and effort.
