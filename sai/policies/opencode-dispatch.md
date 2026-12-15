# OpenCode dispatch from Claude Code

Single source for how a Claude Code coordinator (or a Claude Code worker that dispatches helpers) creates, continues, and disposes an agent through the OpenCode CLI, so the model comes from the OpenCode agent of the same name. Every dispatch site fetches this file and never restates it: the routed-worker binding template and the three budget skills. With opencode as the main harness this policy does not apply: dispatch there stays as each card and skill write it, except that an opencode worker whose agent file carries `harness: claude` is dispatched through `@sai/policies/claude-dispatch.md`.

Terms. **opencode-routed agent**: an agent whose Claude Code agent file carries `harness: opencode`. **Handle**: the identifier the coordinator uses to continue a worker: the agent ID for `Agent` dispatch, the opencode `sessionID` for an opencode-routed agent. **Turn**: one coordinator message to a worker and its reply; for an opencode-routed agent, one `opencode run` process run by `opencode-dispatch.js`. **Message directory**: a private directory the coordinator opens once per run for the files that carry its messages to opencode-routed agents.

## Route

Before creating an agent, every time and with no check of the agent file first, resolve `sai/tools/opencode-dispatch.js` (`<dispatch-path>`) per `@sai/policies/tool-resolution.md` and run `node <dispatch-path> route --agent <name> --cwd <project-root>`. It prints `{route, cause, agent, notice?}`:

- `claude`: dispatch through the `Agent` tool exactly as the dispatch site says. An agent file without the `harness:` key, or with `harness: claude`, always takes this branch. When the answer carries a `notice` (the `opencode` command is missing, its shim names no executable that exists, or it has no agent of that name), print it once as one visible message.
- `opencode`: dispatch as below.

The route is asked again for every created worker, a replacement included. A continuation follows the route its worker was created with.

## Create

1. Open the message directory once per run with `subagent-reports.js`, resolved per the same policy: `node <transfer-path> open --note "open the message directory" --harness claude`. Keep its `dir` with the handles, and close it with the run's other directories at close.
2. Write the creation message, the same first message the `Agent` call of the dispatch site sends (its `--report-dir` line, this route's `--harness claude` line, and the task), as UTF-8 to a unique file in that directory with the native write tool.
3. Run `node <dispatch-path> start --agent <name> --input-file <file> --cwd <project-root>` with `Bash` and `run_in_background: true` (description `opencode-<name>`), and keep the `Bash` task id. Several workers start the same way, one `Bash` call and one file each, in one same-turn batch.
4. The handle is the `sessionID` that `start` writes to `<file>.session`, beside the message file, as soon as the first streamed event names it, while the turn still runs (`node <dispatch-path> start --help`). Read it there whenever you need the handle before the turn ends, such as the `retire-handle` record of a dispose; the `Bash` task id stops the running turn.
5. When the task completes, read its one JSON object: `{status, sessionID, text, tokens, cost, exit_code, error}`. `status: ok` confirms `sessionID` as the handle, and `text` is the worker's first reply, read as § Continue says. A first turn that is `failed` with `exit_code: null` never reached opencode (the CLI could not start, or the message was too large): print one notice naming the agent and `error`, and create the worker through the `Agent` tool with the same message. Any other `failed` first turn is a failed turn of the step, as § Continue says. A parallel batch matches each result to its worker by the `Bash` task id kept in step 3.

## Continue

Each later message is a new turn, never `SendMessage`: write the message to a new file in the message directory, then run `node <dispatch-path> continue --session <sessionID> --agent <name> --input-file <file> --cwd <project-root>` with `Bash` and `run_in_background: true`, and replace the kept task id with the new one. The tool holds a turn lock per `sessionID` while a turn runs, so a turn never starts while an earlier turn of the same worker still runs. A `continue` that finds the lock of a live process sends nothing and prints `status: busy` (with `busy_pid`) at exit code 3: it is no failed turn and no obstacle attempt. Wait for the completion notification of that earlier turn (the `Bash` task id you kept for it), then resend the same message once, from the same file. A second `busy` after that notification is a failed turn of the step, handled as the next paragraph says. A lock whose process no longer exists is ignored, so a turn that was killed leaves nothing to clear. The lock covers the turns this tool runs, so it guards the Claude Code dispatch of an opencode-routed agent only. The completed turn's `text` is the worker's message, read exactly like an `Agent` reply: a worker that reports through `@sai/policies/worker-report-transport.md` returns only its `{path, sha256}` reference, and the coordinator validates it as that policy says.

A `failed` turn, the first one included outside the fallback of § Create, is an ordinary obstacle of the coordinator's step, handled under `@sai/policies/obstacle-escalation.md` or the card's own recovery. The replacement worker is routed again from § Route.

## Warming

An opencode-routed agent receives no cache-warming switch: its messages end without the `Warming:` line, and its messages declare `warming: false`. It is never armed, so the coordinator's `warming` bookkeeping holds `false` for it.

## Reports and questions

The report directory is the one the coordinator opened under the Claude Code SAI temp root. The worker runs from the OpenCode install, so its tools would infer the OpenCode temp root. For that reason a task message to an opencode-routed worker or budget agent that carries `--report-dir` has `--harness claude` as its second line, right after it, the envelope line that `@sai/policies/worker-report-author.md` and `@sai/policies/worker-report-budget.md` § Agent side define. A message without `--report-dir` carries no such line, and the tool adds nothing to any message: it passes the file's text unchanged.

A worker question reaches the coordinator only as a `needs_input` report. No turn opens an interactive opencode prompt: the process has no input, and the tool never passes `--auto`, so a permission that asks is rejected and the turn continues or fails without blocking. The agent works with the permissions and tools of its OpenCode agent file, not the `tools:` list of its Claude Code file.

## Dispose

Dispose an opencode-routed agent at the points `@sai/policies/worker-lifecycle.md` lists. The stop is `TaskStop(task_id: "<kept Bash task id>")` on the shell of its running turn, issued in the same same-turn batch as the other stops of the point. With no turn running there is nothing to stop, and the worker counts as disposed; a `TaskStop` answered with `No task found` is a result. No `dispose` message and no `dispose-shells.js` call apply on Claude Code.
