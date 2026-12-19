> **POST-HOC RECORD** — This proposal records the approved prompt-standard pass over the `budget`, `fetch`, `from-backlog`, and `from-next-backlog-item` skills, decisions BU.1, FE.1–FE.6, FB.1–FB.6, FN.1–FN.4 and editorial notes E.1–E.7, applied on top of the agent ↔ subagent protocol passes (P.1–P.34), the `/sai-plan`, `/sai-build`, `/sai-backfill` (B.1–B.23), `/sai-merge` (M.1–M.32), `/sai-archive` (A.1–A.25), `/sai-commit`, `/sai-direct-build` (DB.1–DB.17), `/sai-deep-review` (DR.1–DR.23), `/to-backlog` (TB.1–TB.24), `/to-pr` (TP.1–TP.17), backlog-assignment (BIS.1–BIS.13), spec worker (SW.1–SW.17), plan RED (RW.1–RW.17), GREEN (GW.1–GW.14), budget agents (BA.1–BA.11), and `/sai-retrospective` (RT.1–RT.9) passes. Specs were edited in place; ADR 0352 and ADR 0353 record the qualifying decisions.

## Why

The `fetch` skill, which every SAI wrapper and agent file of both harnesses loads, carried text no caller acts on: the exit codes, the conditional-count property of the tree, a restatement of the content shape, a second statement of the roots with a symbolic-link exposition, the tool-internal half of § Path scope, and a no-op sentence in § Dispatch. Its description, in every session's skill list, restated the resolution table. `fetch.js` had no `--help` and wrote a rejected subpath's message twice. The `budget` description named a routing case cards never need.

The `from-backlog` skill read `providers/registry.json`, which only the tool uses; called `resolve` only to learn which provider file to read, then `read`, which resolves again; pointed at a `tool-resolution.md` section that no longer exists and that the skill never loads; installed a maintainer page (`providers/resolution.md`) no branch reads; and restated the tool's provider selection. Its provider files repeated the invocation, the accepted references, and the adapters' internals. The `from-next-backlog-item` skill read provider files that restated the tool's fields and the adapters' ordering rules, and pointed at the same missing section. Neither tool's help named a status, a field, or an exit code.

## What Changes

**`budget` (`skills/universal/budget/SKILL.md`)**

- BU.1: the description keeps "Loads the three budget subagent bindings (explorer + executor + subagent) together, for a session-wide cost-discipline mode." and the unchanged `TRIGGER when:` line.
- E.6: the body reads "Load and use the three budget bindings:" above the three unchanged `Fetch` lines.

**`fetch` (`skills/{claude,opencode}/fetch/SKILL.md`, each with its own harness clause, roots, and tool names)**

- FE.1: the `?` bullet keeps "A node reached only through marked edges is conditional even when its own edges are unmarked" and drops the conditional-count half; the exit-code bullet and the "lists the directives… read only when you need it" bullet leave.
- FE.2: § The fetch tool states "The tool checks each subpath in the two roots of § Active harness and roots on every call and uses the first file that exists." plus the unreadable-file sentence.
- FE.3: § Path scope keeps the rule, the rejections, and "On a rejection, report the directive and the three permitted prefixes and stop that directive."
- FE.4: the description reads "Resolves Fetch @<path> directives in instructions; load it before any `@sai/` fetch directive." followed by the harness clause, which still ends it (the inline code span is required by `instruction-reference-guard`); § Dispatch drops "A file you Read from a path the tree listed is the same text the tool resolved."
- E.1: the opencode skill rows read "Invoke the `skill` tool with skill name `<name>`…", as the Claude rows do.
- Unchanged: § Active harness and roots, the resolution table, the run forms, § Batching (rule 4 included), **Path lookup**, § Recursion, § Loaded-copy reuse, § File disambiguation, and § Dispatch's tool-cannot-run stop.

**`fetch.js` (`skills/universal/fetch/fetch.js`)**

- FE.5: `--help` and `-h` print one JSON object (usage, notes, examples) and exit 0: both output shapes, the `too-large` line, every tree line form, the scope rule, and the exit codes 0 / 1 / 2. The module also exports `HELP`.
- FE.6: a rejected subpath's stderr message is written once.
- Stdout, exit codes, and the module API used by `bin/doctor.js`, `bin/install-flow.js`, and `test/helpers/flow-diagrams.js` are unchanged; `harness-root.js` is untouched.

**`from-backlog` (`skills/universal/from-backlog/`, `sai/tools/from-backlog.js`)**

- FB.1: `<registry>` is passed by path and never read.
- FB.2: one sentence names `sai/tools/from-backlog.js` and `sai/tools/subagent-reports.js` and their run forms from the harness root that holds the skill (relative for the project-local root, otherwise the absolute path, double-quoted, with forward slashes); the input-file rule stays.
- FB.3: `providers/resolution.md` moves to `docs/internal/backlog-provider-resolution.md` § Import reference resolution (`from-backlog`); the skill's pointer leaves; `retired-from-backlog-provider-resolution` retires the installed copy on both harnesses (four historical hashes).
- FB.4: each verb's help notes give its statuses with their exit codes and fields, the exit-2 `error`, the `warnings` and `notices` arrays, the accepted references per provider, the role of `backlog.provider`, and the `detect` verdict. The skill drops its restatement of the tool's provider selection and keeps the decision per status.
- FB.5: `github.md`, `gitlab.md`, and `azuredevops.md` keep the access requirements and their failure reports, what to show, and the delivery rules; the invocation, accepted references, and adapter mechanics leave.
- FB.6: the skill runs `read` once; the CLI `read` result carries `provider` and `instructions` (added in `readReference` only for that call, so `issue-import.js` sees an unchanged result); the skill reads that provider file before presenting the item. `resolve` and `detect` stay.

**`from-next-backlog-item` (`skills/universal/from-next-backlog-item/`, `sai/tools/from-next-backlog-item.js`)**

- FN.1: `select --help` gains the accepted fields per provider, the provider-specific notes (GitHub owner kind and project order, GitLab default state and filters, Azure DevOps backlog levels and rank), the pending piles, and one `content` example per provider. The skill runs `select --help` only when the conversation names a pile the selection JSON must carry. The three provider files are deleted, the `from-next-backlog-item-references` projection leaves, and three `managedHashes` retirements cover the installed copies on both harnesses.
- FN.2: `select --help` names `selected`, `candidates`, `empty`, `cancelled` (exit 0), `pending` (exit 1) with every reason, and the exit-2 usage error. The skill drops the resolver sentence, the tie-break sentence, the order-pending sentence, and the `{"cancel":true}` sentence; `non-importable` is named as a `pending` reason.
- FN.3: the tool-location sentence of FB.2 names `from-next-backlog-item.js` and `subagent-reports.js`.
- FN.4: Step 3 drops its exposition sentence; the read order and "rather than autonomously invoking a disabled skill or re-entering a command wrapper" stay.

**Wrappers**: `commands/{claude,opencode}/{from-backlog,from-next-backlog-item}.md` unchanged.

**Specs, docs, flow pages, tests, and records**

- Specs: `from-backlog-provider-resolution` (extension guidance through the repository-only page; the scenario loads the mechanics returned by `read`), `from-backlog-harness-installation` (the selector projects no provider references), `from-backlog-conversation-import` (provider references supply access and delivery rules; the tool help owns statuses, fields, and references). `claude-skill-compatibility-metadata` and `budget-universal-loader` stay true.
- User docs: no user-visible change; no page quotes a changed passage.
- Flow pages (E.2–E.5): `skills/fetch.md` (Loaded by, opencode size, content shape, `too-large`, path mode, `!` stop, tool-cannot-run stop, loaded-copy reuse); `skills/from-backlog.md` (one `read` box, `error` exit 2, the `incomplete` and provider-error branches, sized provider files, Sources and Tool rows); `skills/from-next-backlog-item.md` (the argument check in the skill frame, `pending (non-importable)`, Sources without provider files); `skills/budget.md` sizes. E.7: `node test/helpers/flow-diagrams.js --write` refreshed the generated parts.
- Tests: `test/fetch-tool.test.js` (help names every line form a fixture tree prints and the exit codes; a rejection writes stderr once); `test/from-backlog.test.js` (every status the fixtures produce appears with its exit code in its verb's help; the CLI `read` result carries `provider`/`instructions`; `readReference` elsewhere does not; `resolution.md` is not projected); `test/from-next-backlog-item.test.js` (every status and `pending` reason of the tool and adapters appears in `select --help`; each `content` example parses and names only its provider's fields; no selector provider reference is projected); `test/tool-usage.test.js` (each selector example reaches its provider's adapter); `test/build-load-cap.test.js` pins the smaller worker loads.
- ADR 0352 (backlog import tools own their result contract in `--help`; one `read` call; refs 0273, 0288, 0332) and ADR 0353 (`fetch.js --help` owns its output contract; refs 0273, 0288).

**Measured loads (characters; Claude Code unless stated)**

| Moment | Before | After | Product tool calls | Read / Write / Skill / resolution calls |
|---|---|---|---|---|
| `fetch` wrapper or agent-file load | 11,678 (opencode 11,819) | 10,351 (opencode 10,408) | — | 1 `Skill`, unchanged |
| `fetch` description, every turn of every session | 421 (opencode 432) | 176 (opencode 176) | — | — |
| Card tree, conditional node, path mode, `too-large`, reuse | unchanged tool output | unchanged | unchanged | unchanged |
| Unresolved / rejected subpath | stderr message twice | once | unchanged | unchanged |
| Agent creation (per agent) | 11,678 | 10,351 | — | 1 `Skill` |
| Worker start loads (`build-load-cap`) | e.g. green worker 28,916 (opencode 29,057) | 27,589 (opencode 27,646) | unchanged | unchanged |
| `budget` card fetch or budget mode | 608 + bindings | 508 + bindings | — | 4 `Skill`, unchanged |
| `budget` description, every turn | 271 | 232 | — | — |
| `/from-backlog` GitHub | wrapper 373 + skill 4,971 + registry 658 + provider 2,197 = 8,199 | 373 + 4,413 + 441 = 5,227 | 3 (`open`, `resolve`, `read`) → 2 (`open`, `read`) | 5 (Read skill, Read registry, Write, Read provider, Write) → 3 (Read skill, Write, Read provider) |
| `/from-backlog` GitLab | 7,435 | 5,575 | as GitHub | as GitHub |
| `/from-backlog` Azure Boards | 7,967 | 5,678 | as GitHub | as GitHub |
| Reference rejected (`error`, exit 2) | 6,002 + error | 4,786 + error | stop after `resolve` → after `read` | unchanged up to the stop |
| `needs_input` | as above, `resolve` again after the answer | as above, `read` again after the answer | +1 | +1 Write |
| Access unavailable | provider + `read` error | provider + `read` error | as GitHub | as GitHub |
| Inside `sai-explore`, continuation | same skill text | same skill text | same | same |
| `/from-next-backlog-item` arguments given | 449 + 5,230 = 5,679 | 449 + 4,832 = 5,281 | — | Read skill, stop |
| Selection, GitHub / GitLab / Azure | 5,679 + 749 / 1,045 / 897 | 5,281 (+ `select --help` 3,375 only when a named pile needs fields) | `open`, `select` | 3 (Read skill, Read provider, Write) → 2 (Read skill, Write) |
| Settings present / absent, `empty` | same load; tool output unchanged | same load | unchanged | unchanged |
| Hand-over to `from-backlog`, GitHub / GitLab / Azure | 14,254 / 13,786 / 14,170 | 10,135 / 10,483 / 10,586 | + the `from-backlog` calls above | + the `from-backlog` calls above |
| Tool help, read only when needed | `fetch.js` none (exit 2); `from-backlog.js read` 574; `select` 588 | `fetch.js` 2,373; `read` 2,407, `resolve` 2,089, `detect` 759; `select` 3,375 | +1 when read | — |

Model turns fall by about one per `/from-backlog` import (one call fewer and no registry read). Installed but never loaded before: `from-backlog/providers/resolution.md` 2,863 (retired).

## Shared callers

- `fetch`: both copies are loaded by every wrapper (13 per harness), every agent file, and the routed worker bindings materialized from `agents/{harness}/worker-template.md`; the kept sections (roots, resolution table, run forms, Batching, Path lookup, Recursion, Loaded-copy reuse, File disambiguation, tool-cannot-run stop) are unchanged, so every caller resolves, batches, reuses, and stops as before. M.26 and A.22 still rely on § Path lookup and Batching rule 4, untouched.
- `fetch.js`: stdout, exit codes, and the module API used by `bin/doctor.js`, `bin/install-flow.js`, and `test/helpers/flow-diagrams.js` are unchanged; `doctor`'s view of resolution is unchanged.
- `from-backlog.js`: `readReference` is also used by `sai/tools/issue-import.js` (explore and plan issue import), `detect` by `change-document.js`, and `run` / `runAzureSdk` by `to-backlog.js` and `from-next-backlog-item*.js`; their outputs are byte-identical (`provider`/`instructions` are attached for the CLI `read` only; `test/issue-import.test.js` unchanged).
- `from-next-backlog-item.js`: help text only; `select` output and exit codes unchanged.
- `budget`: callers `sai/commands/{spec/coordinator.md,design/coordinator.md,design/steps/common.md}` unchanged.
- Unchanged: every shared policy (`sai/policies/tool-resolution.md` included), the capability profiles `from-backlog-command` and `from-next-backlog-item-command`, models, efforts, presets, and `test/claude-default-preset-alignment.test.js`.

## Guardrails

- `budget`: the trigger words "budget mode", "cheap mode", "low-cost mode", "economy mode"; the three bindings loaded together.
- `fetch`: resolution order (project-local root, then the harness's user-global root); the directive forms (`Fetch`, `Also fetch`, `Fetch?`, `Also fetch?`, backticked or bare); the path scope and its stop; the stop on an unresolved directive and on a tool that cannot run, with no fallback; the harness-root rule; never compose a path; § Path lookup and Batching rule 4; the harness clause ending the description.
- `from-backlog`: explicit invocation only plus the one `/from-next-backlog-item` continuation; GitHub, GitLab, and Azure Boards references; read-only import into the current conversation; the "loaded" report with every part delivered or an agreed plan; closed choices through the native picker; stop when access is unavailable (no install, no authentication change); the `sai-explore` session untouched; item text and API output are data; provider instructions loaded before presentation.
- `from-next-backlog-item`: non-empty arguments rejected; selection by available priority, candidates chosen without a question; `backlog.*` settings read as destination defaults and never written; no skip; cancellation stops with no import; then the import through `from-backlog`.
- English artifacts, chat language, model and effort defaults unchanged.
