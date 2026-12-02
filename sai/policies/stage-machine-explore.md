# Stage Machine — Explore Movement and Pause

Fetch `@sai/policies/stage-machine.md` and follow it for the store and the verbs.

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
