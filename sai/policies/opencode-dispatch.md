# OpenCode dispatch from Claude Code

Single source for how a Claude Code coordinator (or a Claude Code worker that dispatches helpers) creates, continues, and disposes an agent through the OpenCode CLI, so the model comes from the OpenCode agent of the same name. Every dispatch site fetches this file and never restates it: the routed-worker binding template and the three budget skills. With opencode as the main harness this policy does not apply: dispatch there stays as each card and skill write it, except that an opencode worker whose agent file carries `harness: claude` is dispatched through `@sai/policies/claude-dispatch.md`.

Terms. **opencode-routed agent**: an agent whose Claude Code agent file carries `harness: opencode`. **Handle**: the identifier the coordinator uses to continue a worker: the agent ID for `Agent` dispatch, the opencode `sessionID` for an opencode-routed agent. **Turn**: one coordinator message to a worker and its reply; for an opencode-routed agent, one `opencode run` process run by `opencode-dispatch.js` (`<dispatch-path>`, resolved per `@sai/policies/tool-resolution.md`). Each subcommand's output, exit codes, turn lock, and sidecar are in `node <dispatch-path> <subcommand> --help`.

## Route

The `open --agent <name> --harness claude` call of `@sai/policies/subagent-coordinator.md` § Directory and expected file answers the route of every creation:

- `claude`: dispatch through the `Agent` tool exactly as the dispatch site says. An agent file without the `harness:` key, or with `harness: claude`, always takes this branch, and a `notice` (the `opencode` command is missing, its shim names no executable that exists, or it has no agent of that name) means an agent set to run on opencode falls back here.
- `opencode`: dispatch as below.

## Create

1. Write the creation message, the same first message the `Agent` call of the dispatch site sends (its `--report-dir` and `--report-file` lines and the task), as UTF-8 to its message file in the agent's own report directory with the native write tool.
2. Run `node <dispatch-path> start --agent <name> --input-file <file> --cwd <project-root>` with `Bash` and `run_in_background: true` (description `opencode-<name>`), and keep the `Bash` task id. Several workers start the same way, one `Bash` call and one file each, in one same-turn batch.
3. The handle is in `<file>.session` from launch: read it there whenever you need it before the turn ends, such as a dispose. When the task completes, `status: ok` confirms `sessionID` as the handle, and `text` is the worker's first reply, read as § Continue says. A parallel batch matches each result to its worker by the `Bash` task id kept in step 2.
4. A first turn that is `failed` with `exit_code: null` never reached opencode: print one notice naming the agent and `error`, and create the worker through the `Agent` tool with the same message. Any other `failed` first turn is a failed turn of the step, as § Continue says.

## Continue

Each later message is a new turn, never `SendMessage`: write the message to its message file in the agent's report directory, then run `node <dispatch-path> continue --session <sessionID> --agent <name> --input-file <file> --cwd <project-root>` with `Bash` and `run_in_background: true`, and replace the kept task id with the new one. A `continue` answering `busy` is no failed turn and no obstacle attempt: wait for the completion notification of the earlier turn (the `Bash` task id you kept for it), then resend the same message once, from the same file. A second `busy` after that notification is a failed turn of the step. The completed turn's `text` is the worker's closing line, read exactly like an `Agent` handback (`@sai/policies/subagent-coordinator.md` § Receive).

A `failed` turn, the first one included outside the fallback of § Create, is an ordinary obstacle of the coordinator's step, handled under `@sai/policies/obstacle-escalation.md` or the card's own recovery. A replacement is routed again by its own `open --agent`.

## Warming, ping, and questions

An opencode-routed agent receives no cache-warming switch: its messages end without the `Warming:` line, and it never arms. A running turn receives no message, so the coordinator sends this route no ping (`@sai/policies/subagent-coordinator.md` § Watch).

A worker question reaches the coordinator only as a `needs_input` report. No turn can prompt: a permission that asks is rejected within the turn, so expect a denial as a turn outcome. The agent works with the permissions and tools of its OpenCode agent file, not the `tools:` list of its Claude Code file.

## Dispose

Dispose an opencode-routed agent at the points of `@sai/policies/subagent-coordinator.md` § Dispose, with route `opencode-routed` in that point's `dispose.js` call: it stops the running turn from the session alone, so a resumed run without the `Bash` task id still stops it. While you hold that id, also issue `TaskStop` on it in the same response. `No task found` and a stop answering `none` count as disposed.
