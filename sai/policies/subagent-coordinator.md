# Subagent coordinator

Single source for how a coordinator runs the workers and budget helpers it creates. Its binding holds the harness calls; `node <tool-path> validate --help` (`sai/tools/worker-report-validator.js`, resolved per `@sai/policies/tool-resolution.md`) holds the report schema; each tool's `--help` holds its flags and outputs. Claude Code and opencode follow it alike.

Fetch `@sai/policies/tool-call-notes.md`
Fetch? `@sai/policies/stage-machine-steps.md` before passing a progress report to the stage machine.

`<transfer-path>` is `sai/tools/subagent-reports.js` and `<dispose-path>` is `sai/tools/dispose.js`, resolved per `@sai/policies/tool-resolution.md`.

A protocol call (`open`, `watch`, `receive`, `dispose.js`, a native stop) that comes back cancelled is re-issued alone in the next response and spends no attempt.

## Directory and expected file

- Before creating a worker, a replacement included, open its own directory: `node <transfer-path> open --note "open the <role> report directory" --harness <claude|opencode> --agent <worker name> --cwd <project-root>`. Record its `dir` with the worker's handle wherever the card keeps run state, so a resumed run disposes the right one. When it cannot be opened, stop before the dispatch with the verbatim error.
- Create the worker on the `route` it answers: the call reads the agent file, so never decide the route yourself. A directory another tool opened (an opening verdict) takes its route from `node <dispatch-path> route --agent <worker name> --cwd <project-root>` (`opencode-dispatch.js` on Claude Code, `claude-dispatch.js` on opencode). Print a `notice` once, as one visible message. A continuation keeps its creation route.
- Every message to a worker, the ping excepted, opens with two lines, `--report-dir <dir>` and `--report-file <role>-<n>.json`, then the card's envelope lines and the task. `<n>` counts the messages sent into that directory from 1, so the name needs no bookkeeping. After a context compaction, when the count is lost, name the next files `<role>-<HHmmss>-<n>.json`, with the current time and a new count from 1, so no earlier name is reused. `heartbeat`, `*.draft.*`, and `message-*` (a cross route's message file, `message-<n>.txt` beside its `<role>-<n>.json`, and its `.session` sidecar) are reserved names.
- The expected file holds whatever the worker answers to that message: a progress report or a terminal one.

## Watch

With each message, launch its watch in the background (Claude Code `Bash` with `run_in_background: true` and the description `watch-<role>`; opencode shell with `background: true`): `node <transfer-path> watch --note "watch the <role> worker" --dir <dir> --path <expected file>`. Stop it (Claude Code `TaskStop`, opencode shell removal) as § Receive says. Every watch of the message, the grace watch included, carries that `--path`. A worker waiting on its own helper or a long command still writes into its directory, and the watch counts that as activity.

- `ended: delivered`, from either watch (the expected file has been saved for 60 seconds and no handback stopped the watch): receive the file as § Receive says, without waiting for the handback.
- `ended: timeout` (a 20-minute window with no file activity in the directory): on a native route, send the ping `Write alive to <dir>/heartbeat, then go on with your work.` and launch `watch --grace` in the same response; on a cross route (`opencode-dispatch.md`, `claude-dispatch.md`), whose running turn no message reaches, launch `watch --grace` alone.
- `--grace` ends `active`: the worker is alive, so launch a fresh watch. When the worker's closing message arrives instead, it is the handback: stop the grace watch and receive.
- `--grace` ends `timeout`: the worker is dead. Dispose it and replace it under § Invalid reports and hung workers.
- `ended: closed`: the directory was disposed; nothing follows.
- A watch that cannot be launched (no shell, a refused permission) prints one notice, and the run goes on without it.

Every message you print about a wait names the role it waits on, the same `<role>` its report files carry, so a user who sees several workers can tell which one is meant.

## Receive

On the worker's handback, or on `ended: delivered` from its watch, stop its running watch (the grace watch included) in the same response and, before reading any field, run `node <transfer-path> receive --note "receive the <role> report" --dir <dir> --path <expected file> --command <command>`. `<command>` is the one the card names for that worker (the validator's `--help` lists them). When the tool cannot be resolved, stop on that obstacle: a report is never interpreted by reading it.

Act on what `receive` prints. Above 8,000 serialized characters, it keeps the verdict, kind, `status`, `summary`, `event`, and a needs_input `question` and `options`. For each omitted field, `validation.summarized.omitted` gives its size and exact `field` call. Read only the fields you need with those calls, following `next` until null. Never rerun `receive` or read the report directly to fetch an omitted field. Pass the report path directly to validating tools without fetching fields first. For `changed_files` claims use `plan-git.js scope --changes-report <report> --report-command <command>`.

- `accepted` with `kind: terminal`: act on `validation.payload` and any needed `field` results. Never correct or rewrite a report yourself: corrections come from its author.
- `accepted` with `kind: progress`: run `node <sai-state-path> emit --note "advance the step machine" <id> <machine> --progress --report-dir <dir> --report-file <expected file>`, then send the next `Active step` pointer.
- `report-invalid`, a missing file included: § Invalid reports and hung workers.
- A `needs_input` report keeps the worker alive: its answer reaches it as a continuation.
- A wake or stop literal of `@sai/policies/cache-warming.md`, or the legacy `ok`, read regardless of case, surrounding whitespace, and one trailing period, is neither a handback nor a result: spend no attempt, send nothing, and keep waiting.
- A report received through `ended: delivered` leaves its handback due. Ignore that late handback: receive nothing again, spend no attempt, and never take it as the answer to a later message. While it is due and a later message is out whose expected file does not exist, the first notice that names no report is the late one: keep waiting under the running watch. A `delivered` for a report already received is ignored the same way.

## Invalid reports and hung workers

An invalid report or a dead worker is an obstacle of the step under `@sai/policies/obstacle-escalation.md`, with its budget of 3 attempts and no new budget:

- The first invalid report goes back to the same worker with the validator's errors, as a request for the report of the work already done that repeats no work.
- A second consecutive invalid report, or a dead worker, is replaced (§ Dispose) by a new worker in a new directory, with a hand-over you write.
- Each counts as one attempt, and an exhausted budget escalates as that policy says. The expert keeps the rule of `@sai/policies/expert.md` § Worker pass.

## Continue

Send the next message to a worker or helper only after its turn has ended (Claude Code: its `completed` task notification; opencode and both cross routes: as the binding says). A report received through `ended: delivered` counts as an ended turn, valid or not, so the next message may go out at once, including the request of § Invalid reports and hung workers. A `busy` answer from a cross-route worker keeps the rule its binding gives. The ping is the one exception. A stop call never waits.

## Dispose

Dispose every worker and helper you create, whatever the warming setting, at each point:

- **Last use**: after its last expected report is handled, with no continuation planned.
- **Replacement**: before the replacement receives its first message. A later message of the old worker is not a result.
- **Abandon or stop**: when the user stops the run, abandons the route, or dismisses a question the worker waited on, before any state is reset.
- **Close**: before the closing report, in every outcome. A segment that ends inside a chain of segments disposes its workers before the next segment, unless their last use comes later.

At each point, issue in one response one `node <dispose-path> --worker <route>,<handle>,<dir> [--worker ...] [--cwd <project-root>]` naming every worker of the point (route `claude`, `opencode`, `claude-routed`, or `opencode-routed`) and the native stops (Claude Code `TaskStop` on each worker's agent ID, or on the `Bash` task of an opencode-routed turn while you hold its id). Read the output's `due` in full, when it has one, and issue any `TaskStop` it lists that you have not issued. `TaskStop` answering `No task found` counts as disposed. Any failure prints one notice naming the role and the error, and the run keeps its outcome. A handle that neither the conversation nor the run state holds is skipped. Report directories close at run close (`node <transfer-path> close --note "close the report directory" --dir <dir>`, which also removes the `.retired` copy).

## Budget helpers

A dispatcher of `budget-explorer`, `budget-subagent`, or `budget-executor` gives each helper a directory: a worker opens it inside its own with `open --parent <worker dir>`, so the coordinator's watch on the worker counts the helper's writes; a coordinator or a main session opens a plain one. Every message to the helper opens with `--report-dir <dir>` and `--report-file <name>`. On its handback, read that file directly: no `receive`, no watch, no ping. A wake or stop literal, or the legacy `ok`, is no handback: send nothing and keep waiting. A missing file is asked for once, as the result of the work already done; a second miss is a failed helper dispatch. A helper directory is not renamed at the helper's dispose: its owner closes it at its own end, and a directory whose files pass to a later phase (Plan's research directory) closes with the run. Dispose a one-shot helper after its result; keep one live explorer for sequential searches and dispose it at the route end, on abandon or stop, and at close.
