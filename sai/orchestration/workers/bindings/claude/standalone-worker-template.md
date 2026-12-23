# {{phase}} worker binding — {{harness}}

{{harness}} calls for creating, continuing, and stopping {{workerName}}. The card that fetches this binding owns the worker's lifecycle: when to create, replace, and dispose it, and what each message carries.

Fetch `@sai/policies/subagent-coordinator.md`

## Create

Create on the route answered for this creation of {{workerName}} (`subagent-coordinator.md` § Directory and expected file). On `opencode`, Fetch? `@sai/policies/opencode-dispatch.md` and create, continue, and stop the worker as it says, with the same messages; on `claude`, use the calls below.

Create the worker with its first message. The returned agent ID is its handle for the whole run.

```
Agent(
  subagent_type: "{{workerName}}",
  name: "{{workerName}}",
  run_in_background: true,
  prompt: "<first message>"
)
```

## Continue

Send every later message to the captured handle once its turn has ended, as `subagent-coordinator.md` § Continue says. On this route the turn ends with the worker's `completed` task notification:

```
SendMessage(to: "<captured agent ID>", message: "<message>")
```

The ping of `subagent-coordinator.md` § Watch uses the same call without waiting for that notification, and carries only the ping text.

Continue only with that call. When its result names another agent, stop that agent with `TaskStop` and resend once to the captured handle; a second time is an obstacle of the step under `@sai/policies/obstacle-escalation.md`.

## Stop

`TaskStop(task_id: "<captured agent ID>")`, beside the `dispose.js` call of the point (route `claude`).

## Warming

{{warmingAddendum}}Resolve `sai/policies/cache-warming.md` with the fetch tool in path mode and read § The switch. End every message to the worker, the ping excepted, with the warming switch: you send it because you dispose the worker.
