# Stage Machine — Step Machines

Fetch `@sai/policies/stage-machine.md` and follow it for the store, the verbs it
keeps, the responses, and the degraded mode; this file holds what a goal-driven
coordinator uses: the progress emit and the linear step-machine rules.
`node <sai-state-path> --help <machineId>` describes a step machine's events and
rejections.

## Verbs

- **Progress emit**: when the worker saved a progress report, pass its file:
  `node <sai-state-path> emit --note "advance the step machine" <id> <machineId> --progress --report-dir <dir> --report-file <expected file>`.
  The CLI reads the kind from the content and validates the report itself, so
  run no separate `validate`. A progress payload in an input file travels as
  `node <sai-state-path> emit --note "advance the step machine" <id> <machineId> --progress --input-file <path>`.
  Exit 1 covers both an invalid report and a machine error: discriminate by
  `validation.ok`; `false` means the report was refused and the machine did not
  advance.

## Step machines

A linear step machine is advance-only and routing-only; each goal-driven
coordinator drives its own from its card, which names the events it emits and
its static step order. The rules below hold for every one of them.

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
   ids. A report that names an id the machine does not declare is rejected
   whole (`rejected: "UNKNOWN_STEP_ID"`): the worker reports the whole step
   again, steered by the returned `next`. Send the returned `next.follow` as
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
