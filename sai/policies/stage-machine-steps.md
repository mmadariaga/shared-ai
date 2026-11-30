# Stage Machine — Step Machines

Fetch `@sai/policies/stage-machine.md` and follow it for the store, the verbs it
keeps, the responses, and the degraded mode; this file holds what a goal-driven
coordinator uses: the progress emit and the linear step-machine rules.

## Verbs

- **Progress emit**: `node <sai-state-path> emit --note "advance the step machine" <id> <machineId> --progress --report-dir <dir> --report-file <path> --report-hash <sha256>`
  takes the worker's progress report as a reference: it verifies the reference
  once (directory, containment, symbolic links, sha256), validates those same
  bytes, and advances the machine from them, so a report outside the directory
  or with a different hash is refused (`validation.outcome` `delivery-failed`)
  and the machine does not advance; the coordinator runs no separate
  `validate`. `node <sai-state-path> emit --note "advance the step machine" <id> <machineId> --progress --input-file <path>`
  reads one worker progress payload
  (`{event: "progress", step_ids, changed_files}`) as JSON from the input file
  (or from stdin with `-`) instead
  of a hand-composed event. It validates the raw input text, unnormalized,
  through the worker-report validator module before any session, machine, or
  registry read,
  then derives the machine event `{"step_ids": [...]}` from the valid payload
  and advances the machine. It always returns an object carrying
  `received_at` and `validation: {ok, action, kind, errors}` (the reference mode
  adds `outcome`) — the same timeless verdict
  `worker-report-validator.js validate --kind progress` prints
  without its `received_at` — and, only on a
  valid verdict, the ordinary emit fields of `@sai/policies/stage-machine.md`
  § Verbs. An invalid verdict never
  reaches the machine; non-JSON input is an invalid verdict, not
  `EVENT_UNPARSEABLE`. Exit 1 covers both an invalid verdict and a machine
  error: discriminate by `validation.ok`. A validator module found in
  neither location relative to the CLI exits 2 naming the tried paths and
  emits nothing. Only the progress emit and the document emit load that module;
  `spawn`, `reset`, `close`, `block`, and an identifier-event `emit` run without
  it. Every verb takes `received_at` from its own clock module
  (`sai/tools/received-at.js`, the single source the validator also uses), and a
  clock module found in neither location exits 2 naming the tried paths. Every
  stdout JSON response, machine errors (exit 1) included, carries `received_at`
  as its first key; stderr carries no time.

## Step machines

A linear step machine is advance-only, routing-only, one happy-path sequence
of step files. The machine definition (step ids, step files, stage table,
initial state) is a data module in `sai-state/machines/`. No card declares a
`step_machine` adapter field any more: the goal-driven coordinators (for
example `red-steps@1`, `green-steps@1`, `review-steps@1`, the audit
`{audit}-steps@1`, `spec-steps@1`, and `design-steps@1`) drive their machines
from their own card, which names the events it emits and its static step order.
The rules below hold for every one of them.

1. **Segment start**: `spawn`, then immediately `reset <id> <machineId>`.
   `reset` returns `{stage, next: {follow, hint}}` for its first filed step.
   Retain the returned `stage` and `next`. The first step of every step
   machine is fileless (`follow: none`), so its report would only relay that
   pointer. Instead, send the pointer line `Active step: <stage> — follow
   <next.follow>` as the first line of the task message, before the task. The
   worker runs the fileless first step inline, follows that pointer, and
   reports both ids in its first step report. The first emit after reset
   therefore normally carries two ids; when it carries only the first, the
   machine returns the same pointer again, with no error. This rule is
   phase-neutral: it applies to every card that drives a step machine, with no
   per-phase exception.
2. **Each step report**: emit `{"step_ids":[...]}` with the ids the worker
   reported, in order, as its card says. The machine advances on declared new
   ids. A report that names an id the machine does not declare changes nothing:
   the response is `rejected: "UNKNOWN_STEP_ID"` (exit 0) with the unknown ids
   in `unknown_ids` and `next` carrying the unchanged active pointer, and the
   declared ids of that report are not applied, so the worker reports the whole
   step again. Send the returned `next.follow` as
   `Active step: <id> — follow <path>`; `next.follow: none` is terminal.
3. **Questions and replacements** do not invoke emit and do not consult the
   machine: the active step file persists across them, and the machine stays
   parked until the next step report. A replacement worker re-resolves its
   active step from the surviving session's machine state without re-emitting.
   Before the first progress event, that active step is the first filed step
   from the `reset` response, so the replacement's first message carries its
   pointer line, never the fileless first step's `none`.
4. **Run close**: `reset <id> <machineId>` again, so a later run starts at
   step zero.

The store never gates these runs. When the store is unreachable, answers
`STORE_WRITE_FAILED` or `STORE_CONFLICT`, or an emit still fails after
`@sai/policies/stage-machine.md` § Corrective retry, the card sends the next pointer from the static step order
it lists and carries on. An `UNKNOWN_STEP_ID` rejection is not a store failure:
re-steer the worker with the returned pointer instead of falling back to the
static order.
