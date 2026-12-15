# {{phase}} worker binding — {{harness}}

{{harness}} calls for creating and continuing {{workerName}}. The coordinator
that fetches this binding owns the worker's lifecycle: when to create it, when
to replace it, and what each message carries.

## Create

Fetch? `@sai/policies/worker-report-receiver.md` before you create the first worker of this binding, when it is not already loaded.

Before the first creation, resolve `sai/policies/claude-dispatch.md` with the
fetch tool in path mode and read only § Route. Before every creation of the
worker, a replacement included, run that route query. The query reads the
agent file, so never decide the route yourself. Take the branch it answers:

- `opencode`: Create the worker with its first message (the `--report-dir`
  line, any other envelope line the card names, then the task), through the
  call below. It runs in the background, and the `sessionID` the call returns
  is its handle for the whole run, held from launch. A replacement worker is
  created with the same call.
- `claude`: Fetch? `@sai/policies/claude-dispatch.md` and create the worker as
  § Create says, with the same first message. Keep the UUID it chose as the
  handle. A first turn that never reached Claude Code falls back to the call
  below, with the one notice that policy prints.

```
subagent(agent: "{{workerName}}", description: "{{phase}} worker", prompt: "<first message>", background: true)
```

The worker's completion notification reaches the coordinator's conversation
when it finishes; the coordinator matches it to the worker by `sessionID`. A
worker whose last status is `running` is mid-turn, and the coordinator sends it
no message, with one exception: a `running` notification whose background-work
list holds only `wait.js warm` commands (every entry is the worker's own
cache-warm wait) marks an idle worker. The coordinator processes that worker's
message (a report reference, or a reply without one under
`@sai/policies/worker-report-receiver.md` § Undelivered reports) and may
continue it. A `running` worker with any other background work keeps the rule:
wait for its completion.

## Coordinator cycle


The card adds only its own data (report `--command`, envelope lines, writable paths, report names, run-state records, hand-overs, dispose points, exceptions) to this cycle:

1. Take the guard `snapshot` first when the card runs a no-commit guard window.
2. Create the worker with its first task (§ Create) and launch its report watch with that message.
3. `receive` every response before reading any field; act on `validation.payload`.
4. Keep the watch and recover invalid and undelivered reports as the receiver says.
5. Dispose the worker as `@sai/policies/worker-lifecycle.md` says.

## Continue

Send every later message (each step's brief, a fix round, or a corrected
instruction) to the captured handle, with the same `agent` the worker was
created with (a continuation without `agent` is invalid), only after the
worker's completion notification has arrived, or its `running` notification
shows only its own `wait.js warm`:

```
subagent(agent: "{{workerName}}", description: "{{phase}} worker", sessionID: "<captured sessionID>", prompt: "<message>", background: true)
```

A worker created on the `claude` route is continued as
`@sai/policies/claude-dispatch.md` § Continue says, never with that call, and
its completion notification is the end of the dispatch shell's task.

When the harness refuses a continuation of a worker that still reports
`running`, the refusal is one attempt of the step's obstacle under
`@sai/policies/obstacle-escalation.md`: stop the worker's shells with
`dispose-shells.js`, per `@sai/policies/worker-lifecycle.md` § Stop call (which
also ends its cache warming), and send the continuation again. A further
failure follows that policy's replacement and escalation.

## Warm and dispose

Resolve `sai/policies/cache-warming.md` with the fetch tool in path mode. Read the opening Terms paragraph, § Begin, § The switch, § Warming diagnostic, § Dispose, and the **Wake acknowledgement** paragraph of § Arm, wake, and window; read § Arm, wake, and window and § Retire at terminal output too only when `begin` returns a chain.
Fetch `@sai/policies/worker-lifecycle.md`

A worker created on the `opencode` route keeps its prompt cache warm between
messages when it receives the warming switch. End every task message and continuation to it with the switch,
as the policy says: the coordinator sends it because it disposes the worker.
Every real message from the worker carries
the diagnostic line `warming: true|false`, beside the report path when it
returns only a path (`cache-warming.md` § Warming diagnostic). A worker created
on the `claude` route receives no switch and declares `warming: false`.
The coordinator disposes the worker whatever the warming setting, at the
points and with the stop call that `@sai/policies/worker-lifecycle.md` defines:
at its last use, when it replaces the worker, on abandon or stop, and at run
close. The `warming` diagnostic gates no dispose, and a worker with a pending
`needs_input` question stays alive until the answer arrives.
