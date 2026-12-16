# {{phase}} worker binding — {{harness}}

{{harness}} calls for creating, continuing, and stopping {{workerName}}. The card that fetches this binding owns the worker's lifecycle: when to create, replace, and dispose it, and what each message carries.

Fetch `@sai/policies/subagent-coordinator.md`

## Create

Resolve `sai/policies/claude-dispatch.md` with the fetch tool in path mode and read only § Route. Before every creation, a replacement included, run that route query: it reads the agent file, so never decide the route yourself.

- `opencode`: create the worker with its first message through the call below. It runs in the background, and the returned `sessionID` is its handle for the whole run.
- `claude`: Fetch? `@sai/policies/claude-dispatch.md` and create, continue, and stop the worker as it says, with the same messages. A first turn that never reached Claude Code falls back to the call below, with the one notice that policy prints.

```
subagent(agent: "{{workerName}}", description: "{{phase}} worker", prompt: "<first message>", background: true)
```

The worker's completion notification reaches you when its turn ends; match it to the worker by `sessionID`. A `running` notification whose background work is only its own `wait.js warm` marks an ended turn too.

## Continue

Send every later message to the captured handle, with the same `agent`, after its turn has ended:

```
subagent(agent: "{{workerName}}", description: "{{phase}} worker", sessionID: "<captured sessionID>", prompt: "<message>", background: true)
```

The ping of `subagent-coordinator.md` § Watch uses the same call without waiting for the turn to end, and carries only the ping text.

Continue only with that call. When its result names another session, stop that session (`dispose.js --worker opencode,<that session> --cwd <project-root>`) and resend once to the captured handle; a second time is an obstacle of the step under `@sai/policies/obstacle-escalation.md`.

## Stop

No native call: the `dispose.js` call of the point (route `opencode`, with `--cwd <project-root>`) removes the worker's shells and its helpers'.

## Warming

Resolve `sai/policies/cache-warming.md` with the fetch tool in path mode and read § The switch. End every message to a worker created on the `opencode` route, the ping excepted, with the warming switch: you send it because you dispose the worker. A worker on the `claude` route receives none.
