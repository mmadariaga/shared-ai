# Stage Machine — Common Operational Policy

Fetch `@sai/policies/tool-call-notes.md`

How every consumer drives the `sai-state` store. The tool describes itself:
`node <sai-state-path> --help` gives the verbs, their responses, and their error
codes, and `node <sai-state-path> --help <machineId>` gives one machine's intents,
events, and rejections. Run it when you need a form this file and your command
do not spell out.

## The store

`bin/sai-state.js` is a local per-chat store: one session id hosts several
machines, and the session file lives under the SAI temp root, never in the
project. A session file takes one writer at a time: run `emit` and `reset`
calls against the same session id one after another, even while workers run in
parallel.

## Verbs

Resolve the CLI path per `@sai/policies/tool-resolution.md` § `bin/sai-state.js`
copy. Below, `sai-state <verb>` is shorthand for the spelled invocation
`node <sai-state-path> <verb> --note "<short action label>"` of
`@sai/policies/tool-call-notes.md`; the verbs take neither `--json` nor `--cwd`.

- **Spawn** (`spawn --key <stable-key> [--reset <machineId> ...]`) opens or finds
  the session. Derive the key from the harness session identifier; the same key
  always yields the same id.
- **Emit** (`emit <id> <machineId> …`) sends one event to one machine (§ Event
  delivery) and returns its `stage` and `next`.
- **Reset** (`reset <id> <machineId>`) returns one machine to its initial state.
- **Close** (`close <id>`) deletes the session. Close it when the run closes.

`machineId` is exactly `<name>@<version>` (for example `explore-idea@1`).

## Responses

A `rejected` field (exit 0) means the machine did not advance: fetch nothing
and give the acknowledgement the owning command defines. A machine error
(exit 1, `{error, next}`) and a store failure (`STORE_WRITE_FAILED`,
`STORE_CONFLICT`) follow § Corrective retry, § next.follow, and § Degraded mode.
Never retry `STORE_CONFLICT`: re-sending an event after another writer's event
could advance two stages. A `warnings` array that starts with
`SESSION_FILE_CORRUPT` means the session file was unreadable and the verb
continued from the initial state: treat the returned `stage` as authoritative
and surface the regression against the presentation hint.

## Event delivery

An identifier event, one whose values are all identifiers or paths with no free
text, travels as flags in one call: `--set <field>=<id>`, repeatable
`--add <field>=<id>` (`--add <field>=` for an empty list), and
`--set-path <field>="<path>"`. The line is identical in Bash and PowerShell 7 on
both Claude Code and opencode.

An event that holds free text, or a path the flags reject, travels as an input
file, never as an argument, a stdin pipe, or a heredoc:

1. Run `node <transfer-path> open --note "open the event directory" --harness <claude|opencode>`
   once per session and reuse the `dir` it returns for every later event.
2. Write the event JSON as UTF-8 to a unique file in `<dir>` (for example
   `event-<n>.json`) with the harness-native file-write tool (`Write` on Claude
   Code, `write` on opencode), outside the repository.
3. Run the emit line with `--input-file <dir>/<file>` in place of the flags.

The same procedure delivers the progress emit payload (`--progress --input-file <path>`).
Events carry identifiers, never free text.

## Corrective retry

A delivery failure — `reason: "EVENT_UNPARSEABLE"`,
`reason: "DOCUMENT_READ_FAILED"`, or an `emit` usage error (exit 2) — gets
up to 2 retries of that same emit without asking the user, before any store
failure is declared. Each retry corrects the delivery form to
§ Event delivery; repeating the same command is not a retry. When both
retries fail, stop and show the error per § next.follow. The counter belongs
to that one emit, not to the session, and the rule binds every emitter,
coordinators that declare a `step_machine` included. Every other emit error (a
logic failure, `UNKNOWN_MACHINE`, `VERSION_MISMATCH`, an unreachable or
degraded store) gets no retry.

## next.follow

`next.follow` is the step-loading contract. There is no file whitelist: after
a successful emit, fetch whatever `next.follow` names. If this chat's
conversation loaded-set already contains that path from a successful prior
load, skip the fetch and follow the already-loaded instructions; the store
does not track the loaded-set. Never parse `next.hint` to decide whether to
fetch. Consume the returned `stage` as the current stage; the response always
wins over any disposable presentation hint.

The literal `none` is a no-file sentinel, not a path: do not fetch it. The
owning command defines the no-follow behavior; a `none` pointer does not by
itself authorize a route, dispatch, or turn close.

A follow-load failure or an emit error stops the run, after § Corrective
retry for a delivery failure:
show the error and wait for the user. Guess no other file and
never route the failure through worker Bounded Recovery. An emit error here is
`INVALID_EVENT` or `UNKNOWN_MACHINE`; an unreachable store, `STORE_WRITE_FAILED`,
`STORE_CONFLICT`, `VERSION_MISMATCH`, and a closed session follow § Degraded
mode instead.

## Degraded mode

When the store is unreachable or degraded (`STORE_WRITE_FAILED` and
`STORE_CONFLICT` included), hold the current stage without
auto-advancing and ask the user for an explicit next step; the progression
continues in degraded mode without re-deriving the transition table in prose.
Version-mismatch and closed-session outcomes fall to this degraded path
rather than continuing against a mismatched machine. A command that declares
its own store-failure fallback follows it instead. The goal-driven
coordinators that drive a linear step machine never run degraded: their
fallback is their static step order (see
`@sai/policies/stage-machine-steps.md` § Step machines).
