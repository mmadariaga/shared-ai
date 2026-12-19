> **POST-HOC RECORD** — This proposal records the approved prompt-standard pass over the budget agents (`budget-executor`, `budget-explorer`, `budget-subagent`) and their bindings, decisions BA.1–BA.11 and editorial notes E.1–E.5, applied on top of the agent ↔ subagent protocol passes (P.1–P.34), the `/sai-plan`, `/sai-build`, `/sai-backfill` (B.1–B.23), `/sai-merge` (M.1–M.32), `/sai-archive` (A.1–A.25), `/sai-commit`, `/sai-direct-build` (DB.1–DB.17), `/sai-deep-review` (DR.1–DR.23), `/to-backlog` (TB.1–TB.24), `/to-pr` (TP.1–TP.17), backlog-assignment (BIS.1–BIS.13), spec worker (SW.1–SW.17), plan RED (RW.1–RW.17), and GREEN (GW.1–GW.14) passes. Specs were edited in place; ADRs 0349–0350 record the qualifying decisions.

## Why

Each budget agent loaded its save and closing-line rules twice: once in `subagent-worker.md`, which every agent loads at creation, and again in its contract policy ("follow it for every task", the executor's two save sentences, the explorer's § Saved report, the subagent's closing-line clause). The contract policies also restated what the capability profiles enforce (the one write in the SAI temp root; "It dispatches no helper of its own" in `subagent-worker.md`). The explorer loaded `tool-results.md` on demand for tools its shell allowlist never runs, and its § Shell restriction copied the fetch skill's run form. `budget-subagent.md` named `subagent-worker.md` beside `budget-agent.md`, which names it again, against the "exactly one established Fetch directive" of `canonical-opencode-agent-behavior`. `budget-agent.md` stated its call cap twice. On the dispatcher side, the bindings restated `subagent-coordinator.md` § Budget helpers and § Dispose and `cache-warming.md` § The switch, which they make the dispatcher read, and the Claude § Execution contract and § Task contract listed agent rules to a dispatcher that never applies them.

## What Changes

**Agent side (prompts)**

- `sai/policies/executor-agent.md` (BA.1): the role sentence drops the write clause; the worker-policy line is a bare `Fetch`; the duration bullets follow "Bring every command to its exit before you report:", replacing the "You report once" paragraph; § Report keeps "One report per task message" and the no-`pending` rule and drops its save sentences.
- `sai/policies/explore-agent.md`: the `Fetch? tool-results.md` line leaves (BA.3); § Shell restriction names the fetch tool "in the form the fetch skill gives", the `wait.js` commands after a warming switch (`begin`, the arm check, `warm`), the `live` check, and the `put` call of `subagent-worker.md` § Save and close, with its form rules unchanged (BA.4); the role sentence drops the write parenthetical, § Output contract ends with "The complete response, both fields included, is the report you save under `subagent-worker.md` § Save and close.", and § Saved report leaves (BA.5).
- `agents/{claude,opencode}/budget-subagent.md` (BA.7): the `subagent-worker.md` line leaves; the agent loads it through `budget-agent.md`.
- `sai/policies/budget-agent.md` (BA.8): the worker-policy line is a bare `Fetch`; the completion criterion carries "the call cap of about 30 tool calls", and the **Call cap** bullet leaves.
- `sai/policies/subagent-worker.md` § Budget agents (BA.10): "It dispatches no helper of its own." leaves.

**Dispatcher side (bindings)**

- Executor bindings, both harnesses (BA.2): § Warming and dispose keeps "The executor never arms, so it is never sent the warming switch."; Claude § Execution contract reads "The agent's own policy owns how it runs and reports; it has no tool-call cap."
- Explorer bindings, both harnesses (BA.6): the second paragraph of § Warming and dispose is "Sequential searches continue the one live explorer of `subagent-coordinator.md` § Budget helpers; parallel searches start additional explorers."
- Subagent bindings, both harnesses (BA.9): the one-shot / continuation paragraph of § Warming and dispose leaves; Claude § Task contract reads "The agent's own policy owns its single-task scope and result shape; it stops after about 30 tool calls and reports what remains."; `sai/policies/cache-warming.md` drops its citation of the removed paragraph, keeping its rule.

**Manifest, specs, docs, flow pages, tests, and records**

- `sai/install-manifest.json`: unchanged (BA.11): descriptions, profiles, models, and efforts as they were; no installed file is deleted, so no retirement.
- Specs: `helper-dispose` (the executor and subagent skills send the dispatcher to `subagent-coordinator.md` § Budget helpers and § Dispose instead of stating the dispose; the explorer's dispose points come from § Budget helpers and `explore/body.md`). `canonical-opencode-agent-behavior` is satisfied again (BA.7); `budget-explorer-saved-report`, `executor-claude-skill`, `executor-universal-behavior`, `budget-subagent-behavior`, `live-explorer`, `agent-self-warming`, and `tool-preference-ladder` stay true.
- User docs: no user-visible change.
- Flow pages: `workers/budget-explorer.md` (no `tool-results.md` node or on-demand frame, § Saved report merged into § Output contract, the dispatcher box of BA.6; E.1); `workers/budget-executor.md` (§ Callers limited to the cards that load a binding; E.2); `workers/budget-subagent.md` (the `Model` row, the agent → `budget-agent.md` → `subagent-worker.md` tree, § Callers with `/sai-retire-docs` and the `budget` loaders, no plan-coordinator dispatch; E.3); generated sizes of every page that draws a changed file. `skills/budget.md` and `architecture/agent-subagent-protocol.md` quote no removed passage (E.4). The opencode executor binding keeps its section order (E.5).
- Tests: `test/fetch-tool.test.js` (the `explore-agent.md` → `tool-results.md` entry leaves; 103 conditional directives), the load pins of `test/build-load-cap.test.js`, and the opencode projection snapshot hash of `test/claude-default-preset-alignment.test.js` (BA.7 changes `budget-subagent.md`).
- ADR 0349 (a budget agent loads each rule once; refs 0231, 0256), ADR 0350 (a budget binding keeps only what its dispatcher acts on; refs 0202, 0256).

**Measured loads (characters; Claude Code, opencode in parentheses)**

| Moment | Before | After | SAI tool calls | Research / task calls | Model turns |
|---|---|---|---|---|---|
| Executor creation (agent file, `fetch` skill, `executor-agent.md`, `subagent-worker.md`) | 18.5k (18.7k) | 18.1k (18.3k) | unchanged (`fetch.js`, `put`) | unchanged | unchanged |
| Explorer creation | 23.4k (23.6k); 26.4k with the on-demand `tool-results.md` | 22.6k (22.8k); no on-demand file | unchanged | unchanged | unchanged |
| Subagent creation | 17.2k (17.4k) | 16.8k (17.0k) | unchanged | unchanged | unchanged |
| Later explorer search, continuation after a scope escalation, continued subagent | 0 new (loaded copies) | 0 new | unchanged | unchanged (own 40 / ≈30) | unchanged |
| Continuation carrying the warming switch (explorer, continued subagent) | + `cache-warming.md` 18.4k | + 18.3k | unchanged (`begin`, arm check, `warm`) | unchanged | unchanged |
| Ping | none: § Budget helpers sends helpers no ping | none | — | — | — |
| Replacement after compaction | creation load | creation load (as above) | unchanged | unchanged | unchanged |
| Dispatcher: `budget` load (router + three bindings) | 12.4k (12.5k) | 10.9k (11.4k) | — | — | — |
| Dispatcher: `budget-ro` load (router + language + explorer binding) | 6.1k (6.1k) | 5.6k (5.5k) | — | — | — |
| Dispatcher: `subagent-coordinator.md` read (+ `tool-call-notes.md`) | 11.2k | 11.2k | unchanged | — | unchanged |
| Disposing dispatcher: `cache-warming.md` § The switch read (whole file) | 18.4k | 18.3k | unchanged | — | unchanged |

Changed files (characters): `executor-agent.md` 3188 → 2790, `explore-agent.md` 8195 → 7410, `budget-agent.md` 1960 → 1706, `subagent-worker.md` 3058 → 3022, `cache-warming.md` 18353 → 18277, `agents/claude/budget-subagent.md` 456 → 415, `agents/opencode/budget-subagent.md` 524 → 483; bindings, Claude / opencode: executor 3390 → 3097 / 3321 → 3210, explorer 4677 → 4105 / 4655 → 4083, subagent 3725 → 3065 / 3893 → 3452.

## Shared callers

- Every routed worker and budget agent loads `subagent-worker.md`: only the § Budget agents sentence changes.
- Executor dispatchers (`explore/body.md`, `implement/coordinator.md`, and the `budget` loaders `design/coordinator.md`, `design/steps/common.md`, `spec/coordinator.md`, plus budget-mode sessions): same dispatch, no switch, dispose after the report (§ Budget helpers).
- Explorer dispatchers (the above plus the `budget-ro` loaders `accessibility/steps/common.md`, `backfill/worker.md`, `performance/steps/common.md`, `review/steps/common.md`, `security/steps/common.md`, `spec/steps/common.md`): same switch rule, one live explorer per coordinator run, parallel searches start more, the route-start dispose in `explore/body.md`.
- Subagent dispatchers (`retire-docs/body.md` and the `budget` loaders): no switch on the one-shot message, the switch on continuations only from a disposing dispatcher (`cache-warming.md` § The switch), dispose after the result.
- Unchanged: `subagent-coordinator.md`, `opencode-dispatch.md`, `claude-dispatch.md`, `tool-results.md`, `tool-resolution.md`, the `fetch` skills, `budget` / `budget-ro`, every tool, and the manifest.

## Guardrails

- Explorer: read-only (`research` profile, `write: temp`); stays in the project root, directed out-of-root reads with tool, relation, and artifact recorded, `out_of_root_requests`; the ladder over caller prescriptions with `caller prescribed <tool>`; `ladder_discards` and `out_of_root_requests` always present in the saved report; 40 tool calls per segment; the shell allowlist, one command per call, no pipe, chaining, redirection, or substitution, output bounded by the command's own options; current vs superseded decision records; the drift check; self-warming after a switch.
- Executor: exact commands verbatim; narrowest low-output command for a goal; parallel independent commands; every command brought to its exit before the single report; no `pending` or `running` entries; no retry, workaround, or file edit; dependents skipped; Succeeded / Failed / Skipped with tallies and `file:line`; bounded raw output; never arms.
- Subagent: single task; the task's own result shape, else the completion report; bounded output; permission-block abort reported `failed`; done when the result is achieved or about 30 tool calls are reached, reporting what was tried and what remains; improvements left to the caller.
- Every agent saves with `put` without `--command` into the named file and ends with a closing line; no agent dispatches a helper (profiles); English artifacts; model and effort defaults unchanged.
- Dispatchers: the same dispatch calls, `--report-dir` / `--report-file` envelope, switch rules, one live explorer per coordinator run, and dispose points.
