> **POST-HOC RECORD** — This proposal records the approved agent ↔ subagent protocol redesign, decisions P.9–P.25 and editorial notes E.1–E.8, applied on top of `agent-subagent-protocol` (P.1–P.8). Specs were edited in place; ADRs 0298–0304 record the qualifying decisions.

## Why

The protocol between a coordinator and its subagents was built while opencode lost subagent notifications. Every report travelled as a worker-chosen `{path, sha256}` reference, the coordinator recorded each one in a ledger, a background watch scanned for undelivered reports and walked project paths for activity, Claude Code sent continuations optimistically with rejection rules, a worker repeated its last result on cache-warm wakes, and every subagent message carried a `warming:` line. A coordinator loaded about 41k characters of protocol rules (lifecycle, receiver, binding) before its first worker.

The user set a new premise: no modern harness (opencode 2.5.1, Claude Code 2.1.347) loses messages. The protocol keeps no recovery path for lost notifications, handbacks, or tool results; hangs, which are not message loss, stay covered. Reports stay files because subagents share them and they are cheap to change.

## What Changes

**Transport (P.9, P.11, P.13, P.19, P.25)**

- One report directory per worker (one per replacement), recorded in run state where the card keeps it; a worker's helper directory nests inside it (`open --parent`).
- Every message opens with `--report-dir <dir>` and `--report-file <role>-<n>.json`; the worker saves its answer with `put --exclusive --command <cmd>` into that file and ends with a closing line.
- `receive --dir --path <expected> --command <cmd>`: no hash, no ledger, kind from the content (`event` → progress, `status` → terminal, both or neither invalid). A missing file is an invalid report under the unchanged ladder. `sai-state emit --progress` drops `--report-hash`.
- Budget agents save into the named file without `--command`; the dispatcher reads it directly. `accept` and the `.sai-accepted` ledger are gone.

**Hang detection (P.10, P.12, P.21, P.23, P.24)**

- One `watch` per message, stopped with the handback; any file activity under the worker's directory restarts a 20-minute window; `timeout` → a ping on native routes (`Write alive to <dir>/heartbeat…`), none on cross routes → a 5-minute `--grace` watch → alive, or dead and replaced.
- `run-logged.js -- <command>` logs long commands into the worker's directory and touches `heartbeat` at start and every 10 minutes.
- `--settle`, `--silent-after`, writable-paths input, the activity walk, `walk_limited`, `reports`, and `change-document.js watch-paths` are removed.

**Continuation and dispose (P.14–P.18, P.22, P.23)**

- Continue a subagent only after its turn ends, on every harness; the optimistic send goes. The handle check is one sentence in each binding's § Continue.
- `dispose.js` (absorbing `dispose-shells.js`): per worker of a dispose point, rename the report directory to `<dir>.retired`, run the route's non-native stop (opencode shells and descendants; `claude-dispatch.js stop`; an opencode-routed turn by session through the turn lock), and close its warming chains by session.
- `retire-handle`, `.sai-retired`, and the `--harness` envelope line go; only native opencode workers check `live` before a write after a shell command.

**Warming (P.17)**

- Kept, slimmed: no `warming:` line, no wake repeat, no duplicate signal, no `dispose` message; a wake literal is not a result.

**Files (P.20, E.1)**

- New `sai/policies/subagent-coordinator.md` and `sai/policies/subagent-worker.md`; the report schema and role fields live in `worker-report-validator.js validate --help`; bindings carry the harness calls only.
- `worker-lifecycle.md`, `worker-report-receiver.md`, `worker-report-transport.md`, `worker-report-author.md`, `worker-report-budget.md`, and `dispose-shells.js` are deleted and retired in the manifest on both harnesses.
- The protocol flow page is redrawn and the flow diagrams regenerated.

## Shared callers

- Every routed worker and its coordinator: spec, design, plan RED, fix RED and GREEN (implement under `/sai-build`, `/sai-deep-review`, and Direct Build), review (review segment and Build's patch stage), security, performance and accessibility, commit, archive, backfill, merge, the Direct Build implementer, and the expert.
- Budget agents and their skills on both harnesses; `executor-agent.md`, `explore-agent.md`, `budget-agent.md`.
- Cross-harness routing in both directions; the step machines and `sai-state emit --progress`; cache warming (`wait.js` closes chains by session).

## Guardrails

- Receive before any field is read; validation at `put --command` and at `receive`; exclusive write-once save.
- The invalid-report ladder with its budget of 3 and the expert's single re-ask; `needs_input` keeps the worker alive.
- Hang detection on every route (20 + 5 minutes, ping on native routes, heartbeat wrapper, nested helper directories).
- The handle check in each binding; unconditional dispose at the four points; containment of revived opencode turns by the rename and the opencode-native `live` check.
- The harness-native picker wherever a question reaches the user; gated publication; main-session warming unchanged.
