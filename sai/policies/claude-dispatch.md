# Claude Code dispatch from opencode

Single source for how an opencode coordinator creates, continues, and disposes a worker through the Claude Code CLI, so the model, effort, tools, and permission mode come from the Claude Code agent of the same name. The opencode routed-worker binding template fetches this file and never restates it; budget agents and the helpers a worker dispatches keep their opencode dispatch. With Claude Code as the main harness this policy does not apply: dispatch there stays as each card and skill write it, and only an opencode agent file is read for the route key.

Terms. **Claude-routed worker**: an opencode worker whose agent file carries `harness: claude`. **Handle**: the session UUID that `start` chooses and writes to `<file>.session` before it launches the turn, which every later turn and the stop name. **Turn**: one coordinator message to a worker and its reply, run as one `claude -p` process by `claude-dispatch.js` (`<dispatch-path>`, resolved per `@sai/policies/tool-resolution.md`). Each subcommand's output, exit codes, turn lock, sidecar, and the flags it passes to `claude -p` are in `node <dispatch-path> <subcommand> --help`.

## Route

The `open --agent <name> --harness opencode` call of `@sai/policies/subagent-coordinator.md` § Directory and expected file answers the route of every creation:

- `opencode`: create the worker with the native `subagent` call of the dispatch site. An agent file without the `harness:` key, or with any value other than `claude`, always takes this branch, and a `notice` (the `claude` command is missing, its shim names no executable that exists, `claude auth status` reports no signed-in session, or Claude Code has no agent file of that name) means a worker set to run on Claude Code falls back here.
- `claude`: dispatch as below. This branch carries no `notice`.

## Create

1. Write the creation message, the same first message the `subagent` call of the dispatch site sends (its `--report-dir` and `--report-file` lines and the task), as UTF-8 to its message file in the worker's own report directory with the native write tool.
2. Run `node <dispatch-path> start --agent <name> --input-file <file> --cwd <project-root>` with the shell and `background: true` (description `claude-<name>`), and keep the shell's task id. Several workers start the same way, one shell call and one file each, in one same-turn batch.
3. The handle is in `<file>.session` from launch: read it there whenever you need it before the turn ends, such as a dispose. When the task completes, `status: ok` confirms `sessionID` as the handle, and `text` is the worker's first reply, read as § Continue says. A parallel batch matches each result to its worker by the kept task id or handle.
4. A first turn that is `failed` with `exit_code: null` never reached Claude Code: print one notice naming the agent and `error`, and create the worker through the native `subagent` call with the same message. Any other `failed` first turn is a failed turn of the step, as § Continue says.

## Continue

Each later message is a new turn, never a continuation of the native handle: write the message to its message file in the worker's report directory, then run `node <dispatch-path> continue --session <sessionID> --agent <name> --input-file <file> --cwd <project-root>` with the shell and `background: true`, and replace the kept task id with the new one. A `continue` answering `busy` is no failed turn and no obstacle attempt: wait for the completion notification of the earlier turn (the shell task id you kept for it), then resend the same message once, from the same file. A second `busy` after that notification is a failed turn of the step. The completed turn's `text` is the worker's closing line, read exactly like a `subagent` handback (`@sai/policies/subagent-coordinator.md` § Receive).

A `failed` turn, the first one included outside the fallback of § Create, is an ordinary obstacle of the coordinator's step, handled under `@sai/policies/obstacle-escalation.md` or the card's own recovery. A replacement is routed again by its own `open --agent`.

## Warming, ping, and questions

A Claude-routed worker receives no cache-warming switch: its messages end without the `Warming:` line, and it never arms. A running turn receives no message, so the coordinator sends this route no ping (`@sai/policies/subagent-coordinator.md` § Watch).

A worker question reaches the coordinator only as a `needs_input` report. No turn can prompt: a tool call outside the agent file's pre-approved set is denied within the turn, so expect a denial as a turn outcome.

**Helpers.** Inside the child, the worker is a Claude Code dispatcher: it dispatches its helpers by Claude Code's own rules, `@sai/policies/opencode-dispatch.md` included, and only an opencode dispatcher reads the route key. Those helpers end with the turn that stops the worker.

## Dispose

Dispose a Claude-routed worker at the points of `@sai/policies/subagent-coordinator.md` § Dispose, with route `claude-routed` and the handle in that point's `dispose.js` call, which runs this tool's `stop`, so a worker whose first turn still runs is stopped the same way as one between turns. `stopped` and `none` count as disposed.
