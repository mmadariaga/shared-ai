> **POST-HOC RECORD** — This proposal records the approved prompt-standard pass over the `safe-operations`, `token-efficient-languages`, `sai-cache-warmer`, and `sai-context-cache-ttl-benchmark` skills, decisions SO.1–SO.2, TL.1, CW.1–CW.5, CB.1–CB.5 and editorial notes E.1–E.6, applied on top of the agent ↔ subagent protocol passes (P.1–P.34), the `/sai-plan`, `/sai-build`, `/sai-backfill` (B.1–B.23), `/sai-merge` (M.1–M.32), `/sai-archive` (A.1–A.25), `/sai-commit`, `/sai-direct-build` (DB.1–DB.17), `/sai-deep-review` (DR.1–DR.23), `/to-backlog` (TB.1–TB.24), `/to-pr` (TP.1–TP.17), backlog-assignment (BIS.1–BIS.13), spec worker (SW.1–SW.17), plan RED (RW.1–RW.17), GREEN (GW.1–GW.14), budget agents (BA.1–BA.11), `/sai-retrospective` (RT.1–RT.9), skills (BU.1, FE.1–FE.6, FB.1–FB.6, FN.1–FN.4), and `/sai-retire-docs` (RD.1–RD.7) passes. Specs were edited in place; ADR 0355 records the qualifying decisions.

## Why

The `safe-operations` description, which sits in every session's skill list on both harnesses, restated the body in a 192-character sentence; SAI callers load the skill by name, so only the auto-trigger outside SAI reads it, and its `TRIGGER when:` line carries every branch. Its spec still named Direct Build's two local commits, which DB.* reduced to one. The two language specs described a load path that `budget-ro` changed: `remember.md` carries no copy of the rules, and one Purpose still read "TBD".

Three skill tools had no help: `wait.js --help` read stdin (exit 1, or a hang on a TTY), `cache_ttl.js --help` failed with "Unknown option" (exit 2), and `warming_override.js --help` printed its usage as an error (exit 1). Their contracts lived in prose. The cache warmer used `<transfer-path>` without defining it (only `tool-resolution.md`, which it does not load, does), wrote a new state file for every wait, and restated tool behavior. The benchmark read `measurement.md` (11.9k) on every run: the agent acted on one line of it, and four of its statements contradict the code (main-mode `record` can answer `pending` twice, not once; the 30-second sanity probe runs only after a bracket; on Claude Code `results.jsonl` is written at `finish`; the Claude Code interval is request to request). It also loaded the whole `cache-warming.md` (18.3k) and the `fetch` skill (10.4k) before its permission question, even when the user declined, and used only § Stop your own wait.

## What Changes

**`safe-operations` (`skills/universal/safe-operations/SKILL.md`)**

- SO.1: the description's first sentence reads "Confirmation rules for destructive, hard-to-reverse, or shared-system actions."; the `TRIGGER when:` line and the body are byte-identical.
- SO.2: `openspec/specs/safe-operations-skill/spec.md` names "Direct Build's one final local commit", and its scenario "reaches its pre-authorized final local commit".

**`token-efficient-languages`**

- TL.1: the skill file is unchanged. `openspec/specs/token-efficient-languages-skill/spec.md` § Purpose reads "Hold the three-rule language contract once: `sai/policies/remember.md`, `sai/commands/implement/worker-common.md`, and `budget-ro` load it inside SAI, and the cost-mode phrases trigger it outside SAI."; `openspec/specs/language-contract-single-source/spec.md` § Purpose reads "Keep the language rules in the `token-efficient-languages` skill and out of `remember.md`."

**`sai-cache-warmer` (`skills/universal/sai-cache-warmer/`)**

- CW.1: `wait.js --help` / `-h`, in any position and before stdin or any file is read, prints one JSON object and exits 0: the `prepare` and `wait` usage, the `prepare` input fields and accepted forms, the `needs_input`, `confirm_date`, and `ready` results, the `wait` input and its `continue` / `finished` results with `waited_ms`, the failure shape and exit codes, and one line naming `begin`, `arm`, `warm`, `close`, and `retire` as the self-warming verbs owned by `sai/policies/cache-warming.md`. Its `prepare` examples name the status each returns at a fixed local clock. Every other call keeps its stdout, exit codes, and module exports (the module also exports `HELP`).
- CW.2: § Resolve values runs `prepare` with `{"arguments":"<the invocation input, unchanged>"}` and states the transfer tool's location itself: `sai/tools/subagent-reports.js` of the install root that holds the skill, run in the same form as `wait.js`. The accepted-forms and override sentences, "An explicit date needs no confirmation.", and the `tool-resolution.md` citation leave.
- CW.3: at `ready` the state is written once to its own input file, which every `wait` of the cycle and of any recovery reads.
- CW.4: the per-wait behavior sentence, the clock-recheck tail, and "Exceptional recovery belongs to the agent, not a prescribed retry policy in the script." leave (tool behavior now in the help; the design note stays in `cache-warmer-cycle/spec.md`); "with the same state" leaves. Every string `test/cache-warmer.test.js` pins stays.
- CW.5: `docs/commands/sai-cache-warmer.md` reads "Cancellation stops the cycle. A failed or interrupted wait does not: the agent recovers toward the same closing time, and reports an interruption it cannot recover from without claiming completion."

**`sai-context-cache-ttl-benchmark` (`skills/universal/sai-context-cache-ttl-benchmark/`)**

- CB.1: `cache_ttl.js --help` / `-h`, in any position and before any parsing, file, or network access, prints one JSON object and exits 0: the run form and every flag, the parameters with defaults rendered from `engine.js` `DEFAULTS`, the search, the `--inspect`, `--dry-run`, opencode, and Claude Code outputs, the step subcommands, the run files, and the exit codes. It is written from the code, not from `measurement.md`. `<subcommand> --help` prints that subcommand only (`next`, `wait`, `record`, `finish`). The module also exports `HELP`, `STEP_HELP`, `STEP_DEFAULTS`, `runDefaults`, and `stepArgs`; the accepted options are unchanged.
- CB.2: `warming_override.js --help` / `-h` prints one JSON object and exits 0 before any file is read: the usage, every action's results, the restore guarantee, the cutoff mark, and the exit codes. A usage error stays exit 1 (O.9).
- CB.3: `measurement.md` is deleted. `SKILL.md` no longer reads it. Prepare step 1 states the Claude Code capability check before any session creation. A gap found there is reported and stops the measurement with no runner call, because `finish --unavailable` needs the run state that only Start creates (`loadState`, `cache_ttl.js:104-106`; the user's correction of CB.3, recorded in the decisions log). § Claude Code keeps the `<runner>` definition and one sentence: a gap found after Start runs `<runner> finish --out DIR --unavailable "<what is missing>"`, reports it, and stops. Step 4 asks for "a new private `--out` directory with an existing parent, chosen for the platform; the runner refuses an existing one at Start". The opencode mechanism validation and its sources become a maintainer comment at the top of `adapters.js`. `docs/commands/sai-context-cache-ttl-benchmark.md` points at `cache_ttl.js --help`. In the manifest, `context-cache-benchmark-resources` includes `*.js` only, and the retirement `retired-context-cache-benchmark-measurement` removes the installed copy on both harnesses, recognized by the SHA-256 of each of its three committed versions.
- CB.4: `SKILL.md` drops the `engine.js` / `adapters.js` / historical-installation sentence, "Both tools share one decision path in `engine.js`.", the reader and helper exposition of § Warming override, the restore-bytes sentence of step 5, "Restore the warming override first" from § Close (step 5 is the single source and orders `restore` last), and "Claude Code may ask you to approve the `Agent` call."
- CB.5: § Warming override step 2 no longer fetches `cache-warming.md`. Step 4: when this session armed a wait, keeps an agent armed, or cannot tell, load the `fetch` skill if it is not loaded, resolve `sai/policies/cache-warming.md` with the fetch tool in path mode and follow its § Stop your own wait (which also disposes the armed agents); then `verify`. The policy reference in the section's opening is plain text.

**Specs (only sentences a decision made false)**

- `safe-operations-skill` (SO.2), `token-efficient-languages-skill` and `language-contract-single-source` (TL.1).
- `context-cache-ttl-benchmark` § "Missing Claude Code capability is reported by name": `finish --out DIR --unavailable` records the report once the run has started; a gap found before any session creation is reported and stops the measurement with no runner call.
- Rechecked and unchanged: `cache-warmer-cycle` (its "Exceptional recovery" sentence is the maintainer statement CW.4 keeps there), `cache-warmer-invocation`, `cache-warmer-pickers`, `benchmark-warming-override` ("stop the wait its own session armed, dispose every agent that session keeps armed" still holds through § Stop your own wait). No spec names `measurement.md`.

**Tests**

- `test/cache-warmer.test.js`: `--help` / `-h` in any position exits 0 with no stdin and no input file; each `prepare` example returns its status at the stated clock; every status, field, and self-warming verb appears in the help; the statuses `prepare` and `wait` return equal the help's.
- `test/context-cache-ttl-benchmark.test.js`: the projection lists `warming_override.js` and asserts `measurement.md` absent; the retirement is declared for both harnesses; `cache_ttl.js` help (general and per subcommand) creates nothing; its flags equal the accepted ones, its defaults equal `DEFAULTS`, and its `--inspect` example parses; `warming_override.js --help` leaves a fixture untouched, and every status the actions return in fixtures appears in its help.
- `test/helpers/prompt-references.js`: the two `measurement.md` rows leave, and so do the `SKILL.md` rows for `adapters.js` and `engine.js`, which CB.4 removed from the skill.
- `test/build-load-cap.test.js`: the exact initial loads of the implement, deep-review, and Direct Build coordinators drop by 114 characters on both harnesses (SO.1).

**Docs**

- E.1–E.4: the flow pages of the four skills (callers grouped by loader file with on-demand loads marked; the language skill's loaders and its box size; the cache warmer's transfer-tool call, single state file, and help pointer; the benchmark's capability check, permission without the policy, the on-demand § Stop your own wait box, `restore` last, the helps, no `measurement.md`). E.6: `node test/helpers/flow-diagrams.js --write`; the benchmark Load tree no longer lists `cache-warming.md`.
- E.5: `docs/skills.md` rows of `safe-operations` (SO.1 wording) and `token-efficient-languages` (all seven triggers).
- `README.md`, `docs/on-demand-commands.md`, and `docs/benchmark.md` hold unchanged.

## Load before and after

Characters (`wc -c`).

| Moment | Before | After | Tool calls |
|---|---|---|---|
| `safe-operations`, per load | 1,982 | 1,866 | unchanged |
| `safe-operations` description, every turn of every session | 403 | 287 | — |
| `token-efficient-languages`, per load | 874 | 874 | unchanged |
| `/sai-cache-warmer` start (wrapper + skill) | 467 + 5,359 = 5,826 (opencode 451 + 5,359) | 467 + 4,919 = 5,386 (opencode 451 + 4,919) | 1 Read |
| `/sai-cache-warmer` `ready` | — | — | +1 Write (the state file, once) |
| `/sai-cache-warmer` each wait cycle | — | — | 1 Write + 1 background Bash, sequential (one extra model round trip) → 1 background Bash |
| `/sai-context-cache-ttl-benchmark` start (wrapper + skill + `measurement.md`) | 469 + 11,074 + 11,864 = 23,407 (opencode 23,358) | 469 + 10,695 = 11,164 (opencode 11,115) | 2 Reads → 1 Read |
| Through § Warming override, no chain and no armed agent | + `fetch` 10,354 + `cache-warming.md` 18,319 = 52,080 (opencode 52,088) | 11,164 (opencode 11,115) | − `Skill` and fetch call |
| Through § Warming override, session holds a chain or an armed agent | 52,080 | 11,164 + `cache-warming.md` 18,319 = 29,483, + `fetch` 10,354 when not yet loaded = 39,837 | fetch path-mode call + Read at step 4 |
| A declined permission | 52,080 | 11,164 | — |
| Tool help, read only when needed | none (`wait.js` exit 1, `cache_ttl.js` exit 2, `warming_override.js` exit 1) | `wait.js` 2,916; `cache_ttl.js` 4,648 (`record` 663); `warming_override.js` 2,390 | +1 when read |

## Shared callers

- `safe-operations`: the 14 loaders (11 `Fetch`, 3 `Fetch?`) and the three skills that "Load `safe-operations`" are unchanged and load the same body; every profile `skills` list is unchanged.
- `token-efficient-languages`: its three loaders and the skill file are unchanged.
- `wait.js`: only the `--help` branch is new, ahead of the stdin read. `prepare`, `wait`, `warm`, `begin`, `arm`, `close`, and `retire` keep their stdout, exit codes, `CONTINUATION_REMINDER`, and exports; `cache-warming.md`, the `research` and `explore-command` profiles, `tool-resolution.md`, and every warmed agent are unaffected.
- Unchanged: every shared policy (`cache-warming.md`, `subagent-coordinator.md`, `tool-resolution.md`, `remember.md`, `chat-language.md`, `public-chat.md`, `obstacle-escalation.md`, `no-commit-guard.md`), both `fetch` skills, the four wrappers, the `cache-warmer-command` and `context-cache-benchmark-command` profiles, models, efforts, and presets.

## Guardrails

- `safe-operations`: every confirmation rule and held-confirmation rule; the trigger words.
- `sai-cache-warmer`: explicit invocation; the user's arguments only through a file, never shell interpolation, a stdin pipe, or a heredoc; exactly three presets plus native free text; no chat-rendered menu; no subagent, scheduler, session API, or sleep loop; a new tool call by the main agent per wait; the state and its fixed closing time kept through recovery; completion only at the closing time or cancellation; previous task paused; no cache-retention promise.
- `sai-context-cache-ttl-benchmark`: explicit invocation; identity from native metadata, never the closest match; never fall back to the other mode; no model override for the child; seed only with consent; permission before the override write, and a decline writes nothing; own wait stopped and armed agents disposed before `verify`; `verify` must show both roles `off`; any failure restores and stops; `restore` the last tool call before the final report on every exit, its `changed` warning repeated; the plan consent; never set the environment variable, another setting, or the model; never combine main and subagent observations.

## Observations left open

- O.1 capability profiles with no command; O.2 the two slash-command profiles do not pre-approve the stop they prescribe; O.3 when the warmer tells the user about completion delays; O.4 reply-language precedence inside SAI; O.5 uppercase normative keywords in the language rules; O.6 the language and budget skills missing from explicit `skills` lists; O.7 `${CLAUDE_SESSION_ID}` in the universal benchmark skill; O.8 picker text of the two slash-command skills; O.9 `warming_override.js` exits 1 on a usage error; O.10 validity rules the Claude Code adapter does not enforce while the user page states them; O.11 arm checks during a Claude Code main-mode sample.
