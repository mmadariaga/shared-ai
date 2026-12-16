> **POST-HOC RECORD** — This proposal records the approved prompt-standard pass over the agent ↔ subagent protocol, decisions P.26–P.34 and editorial notes E.1–E.9, applied on top of `agent-subagent-protocol` (P.1–P.8) and `agent-subagent-protocol-redesign` (P.9–P.25). Specs were edited in place; ADRs 0305–0307 record the qualifying decisions.

## Why

The redesigned protocol still carried text that every agent paid for on every run and that the prompt-writing standard rejects: tool behavior restated in policies instead of each tool's `--help`, a second load of the worker policy from eight cards, a notes policy loaded by every worker and budget agent for a display-only flag, a full cache-warming policy loaded by every budget-helper dispatcher (workers included, which never send the switch), a separate route query beside the directory call of the same moment, a per-run message directory beside the per-worker directory, and a `session` call to learn a handle the tool could publish itself. The standard itself still described the retired `{path, sha256}` transport, so a migrated prompt would reintroduce it.

## What Changes

**Standard (P.26)**

- `skills/internal/writing-prompts/SKILL.md` points to the two subagent policies for the transport (named file, closing line, `receive` before any field) and keeps the trust rule without hashes.

**Tools (P.27, P.31, P.32, P.33)**

- `subagent-reports.js open --agent <name> --cwd <project-root>` answers `route`, `cause`, and `notice?` beside `dir`, from the `route` function of the other harness's dispatch module, imported; `--parent` takes `--agent` only beside `--harness`.
- `put` refuses the reserved `message-*` names, and `watch` and `status` do not count a coordinator's message file or its `.session` sidecar as worker activity.
- `claude-dispatch.js start` chooses the session UUID and writes it to `<input-file>.session` before it launches `claude -p`; `session` and `start --session` are retired. `writeSessionFile` moves to `dispatch-common.js` for both tools.
- Both dispatch tools state per subcommand, in `--help`, the output object and exit codes, the turn lock and `busy`, the sidecar, the flags passed to the other CLI, and the `stop` statuses; help-drift tests pass every example.
- A test pins that a watch on a directory `dispose.js` renames ends `closed`.

**Policies, bindings, skills, cards (P.27–P.32, P.34, E.3–E.8)**

- `subagent-coordinator.md`: the `open … --agent --cwd` call with its route rules stated once, and `route --agent` for a worker directory another tool opened (Plan's `plan-open`, Implement's opening verdict); the Plan, Implement, and Direct Build cards add `--agent` to the `open` calls they spell; `message-*` reserved beside `heartbeat` and `*.draft.*`; the wait-message role rule without a role list; one cancelled-call rule; the dispatcher's single wake rule with the legacy `ok`, also in § Budget helpers; a dispose batch without watch stops; an opening paragraph without its own section list.
- `subagent-worker.md`: no `tool-call-notes.md` fetch, one sentence on `--note` placement; § Budget agents without the `warming:` clause. `tool-call-notes.md` drops it from its fetcher list.
- Both binding templates create on the route `open --agent` answered and read no § Route. Both dispatch policies keep only the coordinator's decisions, with a symmetric § Create (message file in the worker's directory, background `start`, handle in `<file>.session`).
- `cache-warming.md`: dispatchers read § The switch alone; the duplicate worker rule and § Dispose go. Four coordinator cards stop reading the Wake acknowledgement paragraph.
- The six budget skills: Claude ones route through `open --agent` (a handed directory asks `route`), the full cache-warming fetch goes (a disposing dispatcher reads § The switch in path mode, a worker reads nothing, the executor nothing), and the envelope restatement goes.
- The eight worker cards drop their `subagent-worker.md` fetch; the worker template stays its single load.

**Docs (E.1, E.2, E.9)**

- The protocol page is redrawn (tools pointer, one closing-line term, `open --agent`, sidecar on both cross routes, dispose without watch stops, warming through § The switch); flow pages are regenerated.

**Measured loads** (`test/build-load-cap.test.js`, Claude Code / opencode)

- Workers: GREEN 36,670 → 33,901 / 36,811 → 34,042; RED 35,906 → 33,137; review 38,224 → 35,631; Direct Build implementer 51,464 → 48,695; backfill 103,822 → 100,737 (the 2.8k notes policy leaves every routed worker and budget agent).
- Coordinators: Build 41,360 → 40,254; Implement 137,509 → 136,670 / 138,451 → 137,161; Review 68,272 → 67,540 / 68,854 → 68,124; Direct Build 83,054 → 83,307 / 84,232 → 84,489 (its route rules now sit in the always-loaded coordinator policy), plus the § Route read (0.8k / 0.9k) that no binding makes any more, which these figures do not count.
- A budget-helper dispatcher no longer loads the 19.2k cache-warming policy: a worker reads nothing of it, a disposing dispatcher reads § The switch (1.8k). A cross-route coordinator loads a dispatch policy about 1.5k smaller.
- Tool calls, not model turns: one route query per creation, one `open` and one `close` per run per cross route, one `session` call per Claude-routed creation, and the watch stops of abandon, stop, and close points.

## Shared callers

- Every coordinator that creates a routed worker through the binding templates and `subagent-coordinator.md`: `/sai-plan`, `/sai-build`, `/sai-deep-review` and its audits, `/sai-commit`, `/sai-archive`, `/sai-backfill`, `/sai-merge`, `/sai-explore` Direct Build, and the expert callers.
- Every routed worker (materialized from `agents/{claude,opencode}/worker-template.md`) and the eight worker cards.
- Budget agents and their dispatchers on both harnesses, including spec and design workers that dispatch explorers.
- Cross-harness routing in both directions, `dispose.js`, and cache warming (main-session warming unchanged).

## Guardrails

- Receive before any field is read; validation at `put --command` and at `receive`; exclusive write-once save.
- The invalid-report ladder with its budget of 3 and the expert's single re-ask; `needs_input` keeps the worker alive.
- Hang detection on every route (20-minute window, ping on native routes, 5-minute grace, heartbeat wrapper, nested helper directories).
- The route never decided by the model and asked for every creation, a replacement included; the handle held from launch on every route and never parsed from worker text; the handle check in each binding; the turn lock with a single resend on `busy`; the first-turn fallback of cross routes.
- Unconditional dispose at the four points; containment of revived opencode turns; a wake or stop literal (or `ok`) is never a result; only a disposing dispatcher sends the warming switch.
- The harness-native picker wherever a question reaches the user; gated publication.
