# Subagent coordinator

Single source for how a coordinator runs the workers and budget helpers it creates: their report directories, the file each message expects, the watch, receipt, invalid reports and hung workers, continuation, and dispose. Its binding holds the harness calls; `node sai/tools/worker-report-validator.js validate --help` holds the report schema; each tool's `--help` holds its flags and outputs. Claude Code and opencode follow it alike.

Fetch `@sai/policies/tool-call-notes.md`
Fetch? `@sai/policies/stage-machine-steps.md` before passing a progress report to the stage machine.

`<transfer-path>` is `sai/tools/subagent-reports.js` and `<dispose-path>` is `sai/tools/dispose.js`, resolved per `@sai/policies/tool-resolution.md`.

## Directory and expected file

- Before creating a worker, a replacement included, open its own directory: `node <transfer-path> open --note "open the <role> report directory" --harness <claude|opencode>`. Record its `dir` with the worker's handle wherever the card keeps run state, so a resumed run disposes the right one. When it cannot be opened, stop before the dispatch with the verbatim error.
- Every message to a worker, the ping excepted, opens with two lines, `--report-dir <dir>` and `--report-file <role>-<n>.json`, then the card's envelope lines and the task. `<n>` counts the messages sent into that directory from 1, so the name needs no bookkeeping. After a context compaction, when the count is lost, name the next files `<role>-<HHmmss>-<n>.json`, with the current time and a new count from 1, so no earlier name is reused. `heartbeat` and `*.draft.*` are reserved names.
- The expected file holds whatever the worker answers to that message: a progress report or a terminal one.

## Watch

With each message, launch its watch in the background (Claude Code `Bash` with `run_in_background: true` and the description `watch-<role>`; opencode shell with `background: true`): `node <transfer-path> watch --note "watch the <role> worker" --dir <dir>`. Stop it (Claude Code `TaskStop`, opencode shell removal) as § Receive says. A watch never delivers a report: the handback is the completion trigger, and a worker waiting on its own helper or a long command still writes into its directory.

- `ended: timeout` (a 20-minute window with no file activity in the directory): on a native route, send the ping `Write alive to <dir>/heartbeat, then go on with your work.` and launch `watch --grace` in the same response; on a cross route (`opencode-dispatch.md`, `claude-dispatch.md`), whose running turn no message reaches, launch `watch --grace` alone.
- `--grace` ends `active`: the worker is alive, so launch a fresh watch. When the worker's closing message arrives instead, it is the handback: stop the grace watch and receive.
- `--grace` ends `timeout`: the worker is dead. Dispose it and replace it under § Invalid reports and hung workers.
- `ended: closed`: the directory was disposed; nothing follows.
- A watch that cannot be launched (no shell, a refused permission) prints one notice, and the run goes on without it.

Every message you print about a wait names the role it waits on (spec, design, plan RED, fix RED, GREEN, review, security, performance, accessibility, commit, archive, backfill, merge, Direct Build implementer, expert), so a user who sees several workers can tell which one is meant.

## Receive

On the worker's handback, stop its running watch (the grace watch included) in the same response and, before reading any field, run `node <transfer-path> receive --note "receive the <role> report" --dir <dir> --path <expected file> --command <command>`. `<command>` is the one the card names for that worker (the validator's `--help` lists them). When the tool cannot be resolved, stop on that obstacle: a report is never interpreted by reading it.

- `accepted` with `kind: terminal`: act on `validation.payload`, never on the file again. Never correct or rewrite a report yourself: corrections come from its author.
- A `receive` or `watch` call that comes back cancelled is re-issued alone in the next response and spends no attempt.
- `accepted` with `kind: progress`: run `node <sai-state-path> emit --note "advance the step machine" <id> <machine> --progress --report-dir <dir> --report-file <expected file>`, then send the next `Active step` pointer.
- `report-invalid`, a missing file included: § Invalid reports and hung workers.
- A `needs_input` report keeps the worker alive: its answer reaches it as a continuation.
- A wake literal of `@sai/policies/cache-warming.md` is neither a handback nor a result: keep waiting.

## Invalid reports and hung workers

An invalid report or a dead worker is an obstacle of the step under `@sai/policies/obstacle-escalation.md`, with its budget of 3 attempts and no new budget:

- The first invalid report goes back to the same worker with the validator's errors, as a request for the report of the work already done that repeats no work.
- A second consecutive invalid report, or a dead worker, is replaced (§ Dispose) by a new worker in a new directory, with a hand-over you write.
- Each counts as one attempt, and an exhausted budget escalates as that policy says. The expert keeps the rule of `@sai/policies/expert.md` § Worker pass.

## Continue

Send the next message to a worker or helper only after its turn has ended (Claude Code: its `completed` task notification; opencode and both cross routes: as the binding says). The ping is the one exception. A stop call never waits.

## Dispose

Dispose every worker and helper you create, whatever the warming setting, at each point:

- **Last use**: after its last expected report is handled, with no continuation planned.
- **Replacement**: before the replacement receives its first message. A later message of the old worker is not a result.
- **Abandon or stop**: when the user stops the run, abandons the route, or dismisses a question the worker waited on, before any state is reset.
- **Close**: before the closing report, in every outcome. A segment that ends inside a chain of segments disposes its workers before the next segment, unless their last use comes later.

At each point, issue in one response: one `node <dispose-path> --worker <route>,<handle>,<dir> [--worker ...] [--cwd <project-root>]` naming every worker of the point (route `claude`, `opencode`, `claude-routed`, or `opencode-routed`), the native stops (Claude Code `TaskStop` on each worker's agent ID, or on the `Bash` task of an opencode-routed turn while you hold its id), and the stop of every watch of the point. `TaskStop` answering `No task found` counts as disposed. A call that comes back cancelled is re-issued alone in the next response and spends no attempt. Any failure prints one notice naming the role and the error, and the run keeps its outcome. A handle that neither the conversation nor the run state holds is skipped. Report directories close at run close (`node <transfer-path> close --note "close the report directory" --dir <dir>`, which also removes the `.retired` copy).

## Budget helpers

A dispatcher of `budget-explorer`, `budget-subagent`, or `budget-executor` gives each helper a directory: a worker opens it inside its own with `open --parent <worker dir>`, so the coordinator's watch on the worker counts the helper's writes; a coordinator or a main session opens a plain one. Every message to the helper opens with `--report-dir <dir>` and `--report-file <name>`. On its handback, read that file directly: no `receive`, no watch, no ping. A missing file is asked for once, as the result of the work already done; a second miss is a failed helper dispatch. A helper directory is not renamed at the helper's dispose: its owner closes it at its own end, and a directory whose files pass to a later phase (Plan's research directory) closes with the run. Dispose a one-shot helper after its result; keep one live explorer for sequential searches and dispose it at the route end, on abandon or stop, and at close.
