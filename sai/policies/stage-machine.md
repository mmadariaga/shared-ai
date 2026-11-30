# Stage Machine — Common Operational Policy

Fetch `@sai/policies/tool-call-notes.md`

Single source for the `sai-state` store and the verbs every consumer runs —
`spawn`, `emit` with flags or an input file, `reset`, and `close` — with the
Explore movement, the responses, event delivery, corrective retry,
`next.follow` loading, and degraded mode.
Three section files hold what only some consumers need:
`@sai/policies/stage-machine-documents.md` (Document emit, Document amend,
Block, and document-emit delivery), `@sai/policies/stage-machine-steps.md`
(Progress emit and Step machines), and
`@sai/policies/stage-machine-direct-build.md` (Direct Build run state).
Per-machine definitions (intents, stages, step files, seeding shapes, routing
modes) stay with the owning command, which keeps its own event table and a
fetch line to this file.

## The store

`bin/sai-state.js` is a local per-chat CLI store. One session id hosts several
machines (a `stateByMachine` map), each with its own stages, routing, and
progression. The session persists as a durable store in one file under the
SAI temp root of the harness and reloads on every invocation; state never enters the
project and never travels in a request or a response.

A session file takes one writer at a time: run `emit` and `reset` calls against
the same session id one after another, even while workers run in parallel. The
deep-review audit batch emits in fixed order security → performance →
accessibility. The file carries an integer `revision` that every write raises
by one (a file without one counts as 0). Each verb remembers the revision it
read, reads the file's revision again just before it replaces the file, and
writes nothing when the two differ (`STORE_CONFLICT`, § Responses): a crossed
write is reported, never silently lost. The check detects a crossed write and
does not lock; a very small window between the second read and the replacement
remains. An unparseable session file is never overwritten: the verb that reads
it renames it to `<session-file>.corrupt` (a numeric suffix, `.corrupt.1`,
`.corrupt.2`, keeps an earlier copy when that name is taken) and continues from
the initial state.

## Verbs

Resolve the CLI path per `@sai/policies/tool-resolution.md` § `bin/sai-state.js`
copy. Below, `sai-state <verb>` is shorthand for the spelled invocation
`node <sai-state-path> <verb> --note "<short action label>"` of
`@sai/policies/tool-call-notes.md`; the verbs take neither `--json` nor `--cwd`.
A missing argument is a usage error (exit 2).

- **Spawn**: `node <sai-state-path> spawn --note "open the session" --key <stable-key>` initializes or locates the
  session for that key and returns `{received_at, id}`. Derive the key from the harness
  session identifier; the same key always yields the same id.
- **Emit**: `node <sai-state-path> emit --note "record the event" <id> <machineId> --set <field>=<id> ...` builds one
  identifier event from flags (§ Event delivery), sends it to one machine, and
  returns
  `{received_at, stage, next: {follow, hint}, rejected?, warnings?}`. The flags:
  `--set <field>=<id>` sets one value, repeatable `--add <field>=<id>` appends to
  a list, `--add <field>=` records an empty list, and `--set-path <field>="<path>"`
  sets a path. A field name starts with a letter followed by letters, digits, or
  `_`; a `--set` or `--add` value matches the `ID_PATTERN` of
  `sai-state/machines/run-core.js`; a `--set-path` value holds no `"`, `$`,
  backtick, or control character. A violation, a field named twice by `--set`
  or by both `--set` and `--add`, or a flag combined with `--input-file`, stdin
  `-`, `--progress`, or `--document-file` is a usage error (exit 2) that
  changes no state; a rejected path names `--input-file` as the alternative.
  `node <sai-state-path> emit --note "read the event" <id> <machineId> --input-file <path>` reads one event as JSON
  from the input file instead, for an event that holds free text or a path the
  flags reject. The stdin form `emit <id> <machineId> -` stays accepted, so
  older instructions keep working; event JSON passed as an argument is a usage
  error (exit 2). A missing, unreadable, or empty input file exits 2 naming the
  path and changes no state.
- **Reset**: `node <sai-state-path> reset --note "reset the machine" <id> <machineId>` clears that one machine's state
  and returns `{received_at, reset: <machineId>}`; other machines in the session keep theirs.
  A linear step machine (`@sai/policies/stage-machine-steps.md` § Step machines)
  also returns
  `{stage, next: {follow, hint}}` for its first filed step, the first step
  whose `follow` is a file. Other machines return only `{received_at, reset}`.
- **Close**: `node <sai-state-path> close --note "close the session" <id>` deletes the session file and returns
  `{received_at, closed: id}`; the same id then starts from the initial state. Close the
  session when the run closes.

`machineId` is exactly `<name>@<version>` (for example `explore-idea@1`).

Canonical example (the only full spelling; consuming commands name intents
without re-spelling the verbs):

```text
node <sai-state-path> spawn --note "open the session" --key <stable-key>
node <sai-state-path> reset --note "reset the step machine" <id> security-steps@1
node <sai-state-path> emit --note "record the intent" <id> explore-idea@1 --set intent=next-step
node <sai-state-path> close --note "close the session" <id>
```

## Explore movement

The explore machines guard invariants, not paths: the stage order is a default
path, and one `goto` intent moves a machine to any stage or step whose
preconditions hold. Both machines record every accepted move as
`{target, reason, received_at}` in a `moves` list of their state, exposed as
`run.moves` on every response, which the closing report lists; a rejected `goto`
changes nothing and records nothing. `received_at` is the CLI's reception time of
the response.

- **`explore-idea@1` `goto`**: `--set intent=goto --set target=<stage> --set reason=<user-request|correction>`
  with the target `explore-change`, `review-edge-cases`, `implementation-details`, or
  `crystallize`. Each machine declares its per-stage preconditions as data (the
  sections that must be `agreed`). A backward move is always accepted and keeps
  every section's state; a forward move stops at `crystallize`, the ceiling, and
  fails with `rejected: "MISSING_PRECONDITIONS"`, `missing` (each absent section)
  and `resume_at` (the earliest stage that owns one), the state unchanged. Other
  rejections: `GOTO_PAST_CEILING` (a route start or route step), `GOTO_UNKNOWN_TARGET`,
  `GOTO_ALREADY_AT_TARGET`, `GOTO_REASON_INVALID`.
- **Sections**: the machine stores, per stage section (`explore-change`,
  `review-edge-cases`, `implementation-details`), its state `agreed` or `open` and its
  source `issue` or `conversation`, next to the identifier lists; free text never
  enters the store. The section event `{"sections": {"<stage>": {"state", "source"?, "list"?}}}`
  records them without moving the stage (an input file, § Event delivery): `list`
  holds identifiers only and becomes the stage's starting list. An invalid event
  answers `rejected: "SECTIONS_INVALID"` and changes nothing. `next-step` and an
  accepted `recordedList` confirmation agree the section of the stage they close;
  recording a list that differs from the stored one reopens its section, and a
  changed `explore-change` list reopens every later section keeping its content;
  `next-step` skips every stage whose section is still `agreed`, except when it
  leaves the POC lane. The retired `issue-shortcut` intent is an unknown intent.
- **`explore-slice@1` `goto`**: `--set intent=goto --set target=<pending|step> --set reason=<user-request|correction>`
  with an optional `--set slice=<name>` (default: the active, else the first
  pending slice) and `--set reopen=true`. The target `pending` discards the slice's
  cursor (releasing it when running) and closes the route gate; a step target
  rewinds a running or parked slice to an earlier step of its own route. A Direct
  Build slice reaches its first step, and a later step only when the store holds its
  run state (`@sai/policies/stage-machine-direct-build.md` § Direct Build run state): otherwise `rejected: "MISSING_PRECONDITIONS"`
  with `missing: ["run-state"]` and `resume_at: "build-implement"`, and
  `GOTO_ORDER_UNCERTAIN` or `GOTO_ORDER_CONSUMED` while the rewind would replay an
  execute order whose effect is uncertain or renew a consumed archive order or
  commit grant. A Plan slice reaches any earlier step. A route start or a later step is
  `GOTO_PAST_CEILING`. A completed slice is `SLICE_COMPLETED` unless the user asked
  to reopen it (`reopen=true`, reason `user-request`, target `pending`).
- **Stale blocks**: an accepted backward `goto` of `explore-idea@1` from
  `crystallize` after blocks were registered lists every stored change name in
  `staleBlocks` in the session file. While any name is listed the route intents of
  `explore-slice@1` (`route-choice`, `direct-build`, `plan`, `auto-continue`,
  `resume-direct-build`) answer `rejected: "BLOCKS_STALE"` and change nothing. An
  accepted amendment removes only its own name; a document emit (re-registration)
  empties the list. The lock opens only when every stored document was amended or
  the set was registered again.

## Explore pause and close

`explore-idea@1` also records the life of the exploration, apart from its stage, as
`exploration`: `active`, `paused`, or `closed`. Every response carries it as
`run.exploration`. The leave rule that decides when to emit these intents lives in
`sai/commands/explore/instructions.md` (rule 4); the machine only guards them.

- **`pause`** (`--set intent=pause`): `exploration` becomes `paused`. Every stage,
  section, list, and move stays as it is, and so do the stored documents and the slice
  inventory of `explore-slice@1`.
- **`resume`** (`--set intent=resume`): a paused exploration becomes `active` at the
  stage it was paused in. Any other exploration answers `rejected: "NOT_PAUSED"` (an
  active one) or `rejected: "EXPLORATION_CLOSED"` and changes nothing.
- **`close-explore`** (`--set intent=close-explore`): `exploration` becomes `closed`
  and the stage, sections, lists, and moves return to their initial values. The
  session file stays, so the mark survives a context compaction. Only
  `node <sai-state-path> reset --note "reset the idea machine" <id> explore-idea@1`, which every new `/sai-explore` invocation
  runs, leaves `closed`. Close concerns `explore-idea@1` alone; the command card
  that closes an exploration also runs `node <sai-state-path> reset --note "reset the slice machine" <id> explore-slice@1` and
  `node <sai-state-path> reset --note "reset the Direct Build run" <id> direct-build-run@1` (no route is running then), which drop
  the slice inventory, the cursors, the publication answer, the branch strategy, and the Direct Build
  run state, so no stored document can start a route afterwards.
- **`status`** (`--set intent=status`): reads the exploration and changes nothing,
  in any exploration. The turn check of `sai/commands/explore/body.md` uses it.
- **While `paused`**, every intent other than `resume` (and `status`) answers
  `rejected: "EXPLORATION_PAUSED"`, including the section and list events, and
  changes nothing. **While `closed`**, every intent other than `status` answers
  `rejected: "EXPLORATION_CLOSED"`. The `next` pointer of both names the common step
  and says no explore step is in force.

## Responses

A machine error exits 1 with `{error, next}` and one closed literal:

- `INVALID_EVENT`: a missing `@version` or a transition the machine rejects as
  non-conforming (a logic failure, no `reason`). When the event JSON read from
  the input cannot be parsed (empty, truncated, trailing text, broken quotes), the
  response also carries `reason: "EVENT_UNPARSEABLE"` (a delivery failure) and
  no transition occurs.
- `UNKNOWN_MACHINE`: an unknown base name.
- `VERSION_MISMATCH`: a known base name with the wrong version.

The `block` verb alone answers a missing block with `{error: "BLOCK_NOT_FOUND"}`
(exit 1), without `next`.

A store write that does not complete is reported, never swallowed, and exits 1
with no `stage` and no `next`:

- `STORE_WRITE_FAILED`: the session file could not be written; it keeps its
  previous state and the machine did not advance. The response carries the
  error text as `detail`.
- `STORE_CONFLICT`: another writer changed the session file between this verb's
  read and its write (the `revision` counter differs); nothing was written. The
  emitter does not retry it: re-sending an Explore intent after another
  writer's event could advance two stages.

Both follow § Degraded mode. `spawn` and `reset` report them the same way.

A `rejected` field (exit 0) means the machine did not advance, for example an
intent-less advance or `ALREADY_RUNNING`: fetch nothing and give the
acknowledgement the owning command defines. A step machine rejects a step
report that names an id it does not declare with
`rejected: "UNKNOWN_STEP_ID"`, the unknown ids in `unknown_ids`, and `next`
carrying the unchanged active pointer (`@sai/policies/stage-machine-steps.md` §
Step machines).

A `warnings` array (first value `SESSION_FILE_CORRUPT`) reports store
degradation inside that same response: the unparseable session file was renamed
aside, the path of the preserved copy is in `corrupt_file`, and the verb
continued from the initial state. Treat the returned `stage` as authoritative
and surface the regression against the presentation hint.

## Event delivery

An identifier event, one whose values are all identifiers or paths with no free
text, travels as flags in one call, the canonical example's emit line with
`--set <field>=<id>`, repeatable `--add <field>=<id>`, and
`--set-path <field>="<path>"` (§ Verbs, Emit). Identifiers need no quoting, so
the line is identical in Bash and PowerShell 7 (the shells
`@sai/policies/command-execution.md` supports) on both Claude Code and opencode.
A `--set-path` value holds no `"`, `$`, backtick, or control character; the
paths run events carry come from `temp-root.js mkdtemp` and `transfer.js open`,
so a rejected path is rare.

An event that holds free text, or a path the flags reject, travels as an input
file, never as an argument, a stdin pipe, or a heredoc. Prepare it in this order
on both Claude Code and opencode:

1. Run `transfer.js` as `node <transfer-path> open --note "open the event directory" --harness <claude|opencode>` once
   per session. It creates one private directory under the SAI temp root and
   returns its absolute `dir`; reuse it for every later event.
2. Write the event JSON as UTF-8 to a unique file in `<dir>` (for example
   `event-<n>.json`) with the harness-native file-write tool (`Write` on Claude
   Code, `write` on opencode). Each call uses its own file, so parallel calls
   never share one. The write goes outside the repository.
3. Run the emit line with `--input-file <dir>/<file>` in place of the flags.
   Nothing is quoted or escaped and the tool receives the bytes exactly.

`--input-file` wins over stdin. The `-` stdin form stays accepted only so
instructions installed before the input file keep working. The same procedure
delivers the progress emit payload (`--progress --input-file <path>`).

The store strips a leading BOM and surrounding whitespace or line breaks
before parsing. A shell pipe may re-encode non-ASCII characters and the store
accepts them as received, so events carry identifiers,
never free text: a `recordedList` holds only list ids (`"E1"`, `"E2"`, …,
`"I1"`, …, or the Step ids), because the machine reads only whether the list
is recorded or empty. `explore-slice@1` is the one exception: its
`recordedList` carries `Change name:` values, which are kebab-case ASCII
identifiers, because that machine tracks slices by name. Route events carry no
slice name; the machine always chooses the first pending entry in that ordered
inventory.


## Corrective retry

A delivery failure — `reason: "EVENT_UNPARSEABLE"`,
`reason: "DOCUMENT_READ_FAILED"`, or an `emit` usage error (exit 2) — gets
up to 2 retries of that same emit without asking the user, before any store
failure is declared. Each retry corrects the delivery form to
the canonical example; repeating the same command is not a retry. When both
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

