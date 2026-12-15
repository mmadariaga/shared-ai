# {{phase}} worker binding — {{harness}}

{{harness}} calls for creating and continuing {{workerName}}. The coordinator
that fetches this binding owns the worker's lifecycle: when to create it, when
to replace it, and what each message carries.

## Create

Resolve `sai/policies/opencode-dispatch.md` with the fetch tool in path mode and read only its § Route.

Before every creation of the worker, a replacement included, run the route query of that policy (§ Route). The query reads the agent file, so never decide the route yourself. When it answers `opencode`, Fetch? `@sai/policies/opencode-dispatch.md` and create, continue, and dispose the worker as that policy says, with the same ready prompt and the same messages, instead of the `Agent` and `SendMessage` calls below; when it answers `claude`, use those calls.

Create the worker with the ready prompt alone. The returned agent ID is its
handle for the whole run. A replacement worker is created with the same call.

```
Agent(
  subagent_type: "{{workerName}}",
  name: "{{workerName}}",
  run_in_background: true,
  prompt: "{{dispatchPrompt}}"
)
```

## Continue

Send every later message (each step's brief, a fix round, or a corrected
instruction) to the captured handle, when to send it as
`@sai/policies/worker-lifecycle.md` § Continuation timing says:

```
SendMessage(to: "<captured agent ID>", message: "<message>")
```

## Warm and dispose

Resolve `sai/policies/cache-warming.md` with the fetch tool in path mode. Read the opening Terms paragraph, § Begin, § The switch, § Warming diagnostic, § Dispose, and the **Wake acknowledgement** paragraph of § Arm, wake, and window; read § Arm, wake, and window and § Retire at terminal output too only when `begin` returns a chain.
Fetch `@sai/policies/worker-lifecycle.md`

The worker keeps its prompt cache warm between messages when it receives the
warming switch. End every task message and continuation to it with the switch,
as the policy says: the coordinator sends it because it disposes the worker.
Every real message from the worker carries the diagnostic line `warming: true|false`, beside the report path when it returns only a path (`cache-warming.md` § Warming diagnostic).
The coordinator disposes the worker whatever the warming setting, at the
points and with the stop call that `@sai/policies/worker-lifecycle.md` defines:
at its last use, when it replaces the worker, on abandon or stop, and at run
close. The `warming` diagnostic gates no dispose, and a worker with a pending
`needs_input` question stays alive until the answer arrives.
