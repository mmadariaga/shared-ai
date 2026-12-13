# explore-slice-machine Specification

## Purpose
TBD - created by archiving change explore-slice-machine. Update Purpose after archive.

## Requirements

### Requirement: Combined slice inventory and Direct Build TODO

The store CLI tool SHALL host `explore-slice@1` as the post-crystallization machine. The machine SHALL keep slice inventory readiness (`inventoryReady`, `set`, `active`, `done`), inventory version, block-emission closure, parked steps, and the Direct Build TODO in CLI-owned state. A successful `recordedList` event SHALL replace `set`, mark the new inventory ready, increment its version, and preserve a running route cursor. It SHALL keep in `done`, and keep the parked step of, only the slices the event names in `unchanged` (the names whose stored block hash equals the new one, computed by the CLI), clearing every other completion and discarding every other parked step; an event without `unchanged` keeps none. It SHALL keep the publication answer with its withheld flag, the branch strategy, the Direct Build continuation answer, and a pending route request when the set of change names is unchanged and clear them otherwise. When no slice is active, it SHALL return `next.follow: sai/commands/explore/steps/route-selector.md` so the selector can deliver its shared batch. The selector SHALL present the route question inside that batch and shall not start a route from presentation. `blockEmissionTurnClosed` SHALL remain true until the coordinator receives one valid picker answer and emits `route-choice`; Direct Build intents SHALL reject while that gate is true. Done, parked steps, mode, and the existing control fields SHALL not appear on the wire, except that the `run` view SHALL return the ordered full inventory as `set`, the running slice name or `null` as `active`, and the names of the pending slices, in inventory order, as `pending`. The `run` view SHALL be the single source of the slice inventory, the publication answer, the branch strategy, and the continuation state; Explore SHALL keep no conversation copy of them.

#### Scenario: Recording inventory does not move the cursor

- **WHEN** the caller invokes `emit` with `recordedList` while `explore-slice@1` is at `idle` with no active slice
- **THEN** `set` is replaced with the supplied list, the machine enters `waiting`, and the response returns the selector pointer for the shared batch while route intents remain rejected until picker answer activation

#### Scenario: Re-crystallization discards parked steps

- **WHEN** the caller emits `recordedList` while a slice whose block changed is parked at a Direct Build step
- **THEN** that parked step no longer remains, the new inventory starts in waiting with the selector pointer available when no route is active, and a later valid picker answer applies only to the first pending slice

#### Scenario: Unchanged slices keep completion and parked cursor

- **WHEN** the caller re-registers the same change names and one completed slice and one parked slice have unchanged block hashes
- **THEN** the completed slice stays done, the parked slice keeps its cursor, and the publication answer, the branch strategy, and the continuation answer are kept

### Requirement: Direct Build cursor travels in stage

Selecting Direct Build SHALL require a complete inventory and a later `route-choice` activation. The machine SHALL set active to the first pending inventory name, set mode to direct-build, and set stage to build-implement. Completing each route item SHALL emit intent complete and advance stage build-implement to backfill to archive. The wire SHALL keep stage as the cursor and SHALL not add response fields beyond stage, next, rejected, warnings, the `run` view (`set`, `pending`, `active`, `publication`, `withheld`, `branch_strategy`, `continuation`, `route_requested`, the derived `pending_other` count of pending slices other than the active one and `publish_pr_as_draft` (`true` only when `branch_strategy` is `shared` or `none` and `pending_other` is above zero), and the accepted `goto` `moves`), on an amendment response `amend_kind`, and on the Archive `complete` response `continuation`.

#### Scenario: Direct Build walks build-implement then backfill then archive

- **WHEN** the caller emits `direct-build` after route-choice activation and then two complete intents against explore-slice
- **THEN** stage is build-implement, then backfill, then archive, and each response stays pointer-only plus the `run` view and optional rejected and warnings

#### Scenario: Direct Build starts first pending without pick

- **WHEN** the caller emits direct-build after route-choice activation with a legacy pick value against a non-empty pending set
- **THEN** active is the first pending name regardless of that pick value

#### Scenario: The run view derives the draft request state

- **WHEN** the branch strategy is `shared` and the `pending` list holds a slice other than the active one
- **THEN** the `run` view carries `pending_other` above zero and `publish_pr_as_draft: true`, and with `per-slice`, no recorded strategy, or no other pending slice it carries `publish_pr_as_draft: false`

### Requirement: Archive completion marks the slice done

Completing Archive SHALL mark the active slice done, clear `active`, clear `mode`, and return `stage` to `waiting`. No token completes a slice; Archive completion is the only done signal.

The Archive `complete` response SHALL carry a top-level `continuation` resolved in this order: no pending slice → `set_complete`; a recorded route request → `route_choice`; a recorded continuation answer `yes` → `auto_continue`; a `no` or unanswered continuation → `route_choice`. The resolution SHALL consume the route request, and only an `auto_continue` resolution SHALL set `autoContinueReady`.

#### Scenario: Completing Archive clears active and records done

- **WHEN** the caller emits `complete` while `explore-slice@1` is at `archive` with an active slice
- **THEN** `stage` is `waiting`, `active` is null, `mode` is null, and the former active name is in `done`

#### Scenario: Archive completion resolves the continuation

- **WHEN** the caller emits `complete` at `archive` with another slice pending, continuation `yes` recorded, and no route request
- **THEN** the response carries `continuation: auto_continue` and a later `auto-continue` starts the first pending slice

#### Scenario: A route request wins over a yes continuation

- **WHEN** the caller emitted `route-request` during the slice and then emits `complete` at `archive` with another slice pending and continuation `yes`
- **THEN** the response carries `continuation: route_choice`, the route request is cleared, and `auto-continue` rejects `ROUTE_CHOICE_REQUIRED`

### Requirement: Set-wide continuation, route request, and publication withhold

`explore-slice@1` SHALL accept, each only after a complete inventory (`INVENTORY_NOT_READY` otherwise): `continuation` with an optional `value` of `yes` or `no`, which records the set's Direct Build continuation answer, lets a later explicit answer replace an earlier one, records nothing without a value, and rejects any other value with `INVALID_CONTINUATION`; `route-request`, which records that the user asked to choose another route until an Archive `complete` consumes it; and `publication-withhold`, which sets the publication answer to `no` whatever it was, never raises it, and sets `withheld: true` in the `run` view, while a later `publication` answer still rejects `PUBLICATION_ALREADY_RECORDED`.

#### Scenario: Withholding publication after a recorded yes

- **WHEN** the set's publication answer is `yes` and the caller emits `publication-withhold`
- **THEN** the `run` view shows `publication: no` and `withheld: true`, and a later `publication --set value=yes` rejects `PUBLICATION_ALREADY_RECORDED`

#### Scenario: Invalid continuation value

- **WHEN** the caller emits `continuation` with a value other than `yes` or `no`
- **THEN** the machine rejects `INVALID_CONTINUATION` and records nothing

### Requirement: Fail, cancel, already-running, and next-slice do not mark done

A `fail` or `cancel` intent SHALL park the active slice at its current Direct Build step, clear active and mode, return stage to `waiting`, and SHALL not mark the slice done. The parked first slice SHALL block later slices. A parked Direct Build slice SHALL resume only through `resume-direct-build`; initial selection SHALL reject with `RESUMPTION_REQUIRED`. A second Direct Build while active is set, a route-choice activation while active is set, or resumption while active is set SHALL reject with `ALREADY_RUNNING`. A `next-slice` intent SHALL reject with `READINESS_IS_NOT_INTENT`, because the token is not part of the machine.

#### Scenario: Already-running rejects a second Direct Build

- **WHEN** the caller emits `direct-build` while explore-slice already has active set
- **THEN** the response carries rejected `ALREADY_RUNNING`, stage stays on the pending Direct Build step, and done is unchanged

#### Scenario: Already-running rejects Plan while Direct Build is active

- **WHEN** the route answer is `Plan` while explore-slice already has active set in direct-build mode
- **THEN** Explore emits no Plan slice intent, dispatches nothing, and the active Direct Build keeps its mode, stage, and done set

#### Scenario: Fail leaves the active step pending

- **WHEN** the caller emits `fail` during an active Direct Build
- **THEN** stage returns to waiting, active is null, the slice is parked at its current step, and the slice is not appended to done

#### Scenario: A parked slice resumes at its parked step

- **WHEN** a Direct Build slice parked at `sai-2` is no longer possible, so the caller emits `resume-direct-build` for a slice parked at its saved Direct Build step
- **THEN** active is that slice, stage is the saved step, and no parked step remains for it

#### Scenario: A parked slice rejects the other mode

- **WHEN** a Direct Build slice is parked and the caller emits `direct-build` as an initial selection after route-choice activation
- **THEN** the response carries rejected `RESUMPTION_REQUIRED`, stage stays waiting, and the slice keeps its parked step

#### Scenario: next-slice does not complete Direct Build Archive

- **WHEN** the caller emits `next-slice` while explore-slice is at archive
- **THEN** the response carries rejected `READINESS_IS_NOT_INTENT`, stage stays archive, and active is not cleared

#### Scenario: Parked first slice blocks a later slice

- **WHEN** a first slice is parked and an incompatible route start is emitted while it remains first pending
- **THEN** the response carries `RESUMPTION_REQUIRED` and no later pending slice starts

### Requirement: Every slice close re-locks the route gate

Completing a slice (Archive for Direct Build) and parking a slice (`fail` or `cancel`) SHALL set `blockEmissionTurnClosed` back to true. For ordinary fresh selection, Direct Build intents SHALL reject with `ROUTE_CHOICE_REQUIRED` until a fresh `route-choice`. When the first pending slice is parked as Direct Build, initial `route-choice` and `direct-build` intents SHALL instead reject with `RESUMPTION_REQUIRED`, preserving the parked state.

The machine SHALL keep an `autoContinueReady` flag that only a clean Direct Build finish sets. An `auto-continue` intent SHALL start the first pending slice as Direct Build only while that flag is set; otherwise it SHALL reject with `ROUTE_CHOICE_REQUIRED`, or `ALREADY_RUNNING` while a slice is active, or `NO_PENDING_SLICE` on an exhausted set. Starting any slice, parking, `route-choice`, and `recordedList` SHALL clear the flag.

#### Scenario: A finished slice needs a fresh picker answer

- **WHEN** a slice finishes or is parked and the caller emits `direct-build` without a new `route-choice`
- **THEN** the response carries rejected `ROUTE_CHOICE_REQUIRED` and no slice starts

#### Scenario: Auto-continue follows only a clean Direct Build finish

- **WHEN** a Direct Build slice completes Archive and the caller emits `auto-continue` with pending slices remaining
- **THEN** the first pending slice starts in direct-build mode at build-implement

#### Scenario: Auto-continue after Plan is refused

- **WHEN** the route answer is `Plan` and the caller emits `auto-continue`
- **THEN** the response carries rejected `ROUTE_CHOICE_REQUIRED`, because the Plan hand-off starts no slice and sets no flag

#### Scenario: Initial selection cannot replace parked Direct Build

- **WHEN** the first pending slice is parked as Direct Build and the caller emits `route-choice` or `direct-build`
- **THEN** the machine rejects with `RESUMPTION_REQUIRED` and leaves the parked stage and completed set unchanged

### Requirement: Anonymous active slice when inventory is empty

Before a complete inventory exists, Direct Build SHALL reject with INVENTORY_NOT_READY. After an explicitly recorded empty inventory, the machine SHALL reject with NO_PENDING_SLICE. An exhausted set SHALL reject like the empty case. A non-empty pending set SHALL start with its first pending name, and an active run SHALL keep ALREADY_RUNNING precedence.

#### Scenario: Empty inventory uses current as active

- **WHEN** the caller emits direct-build before inventory recording or after recording an empty or exhausted inventory
- **THEN** the machine returns INVENTORY_NOT_READY before recording and NO_PENDING_SLICE afterward, with stage and active unchanged

#### Scenario: Empty inventory rejects without dispatch

- **WHEN** the caller emits direct-build after recording an empty inventory or after every name is done
- **THEN** the response carries rejected NO_PENDING_SLICE with stage waiting, active null, and unchanged set and done

### Requirement: Required machineId with no first-machine fallback

Every `/emit` and `/restore` targeting `explore-slice@1` SHALL name `machineId: "explore-slice@1"`. An omitted `machineId` SHALL be `INVALID_EVENT`. A mistyped or unknown id SHALL be `UNKNOWN_MACHINE`. Nothing SHALL fall back to the first persisted machine.

#### Scenario: Restore without machineId is INVALID_EVENT

- **WHEN** the caller POSTs `/restore` with no `machineId`
- **THEN** the response is `INVALID_EVENT` and does not restore the first persisted machine

### Requirement: Slice inventory is derived from validated Ready to Propose blocks

The explore crystallization close SHALL record the `explore-slice@1` inventory only through the block emit, which derives the `recordedList` from the `**Change name**` values extracted from the validated block set, in display order. The close SHALL never compose a `recordedList` by hand. The derived event SHALL keep the existing `recordedList` semantics: it replaces `set` atomically, preserves a running cursor, keeps the completion and parked cursor of every slice whose block hash is unchanged and discards the other parked steps, and a later block emit replaces the inventory and the pending route choice. The block emit SHALL hand the machine the names whose stored hash equals the new one as `unchanged`. When a slice is active, the block emit SHALL return that slice's pointer rather than the route-selector pointer.

#### Scenario: Multi-slice set records names in display order

- **WHEN** the block emit receives a valid set of several blocks with header text between them
- **THEN** the inventory records every change name in display order and ignores the header text

#### Scenario: Later block emit replaces the inventory

- **WHEN** a second valid block emit arrives in the same session
- **THEN** its names replace the earlier inventory and the pending route choice, and only slices whose block hash is unchanged keep their completion and parked cursor

#### Scenario: Active slice keeps its pointer

- **WHEN** a valid block emit arrives while a slice route is active
- **THEN** the inventory is replaced and the response returns the active slice's pointer instead of `route-selector.md`

### Requirement: Direct Build resumption consumes the first pending parked cursor

With no active slice, `resume-direct-build` SHALL resume only when the first pending inventory entry has a Direct Build parked cursor. It SHALL set that entry active, restore its saved stage and Direct Build mode, consume its parked cursor, preserve done, and return `next.follow` to `sai/commands/explore/steps/pipeline-direct-build.md`. It SHALL ignore any legacy `pick` and require no fresh route-choice activation. With active set it SHALL reject `ALREADY_RUNNING`; without a first-pending Direct Build parked cursor it SHALL reject `NO_PENDING_DIRECT_BUILD`. Rejections SHALL preserve state. A parked Direct Build cursor SHALL be resumable only inside the `/sai-explore` invocation that parked it: the `explore-slice@1` reset that a new invocation runs SHALL discard the parked cursors together with the rest of the slice state.

#### Scenario: Each Direct Build stage resumes after fail or cancel

- **WHEN** a Direct Build slice is parked by `fail` or `cancel` at build-implement, backfill, or archive and receives `resume-direct-build`
- **THEN** the same first pending slice becomes active at its saved stage, its parked cursor is consumed, and done remains unchanged

#### Scenario: Repeated interruption does not advance work

- **WHEN** a resumed Direct Build slice stops again before completion
- **THEN** it is parked at the same stage without completing the slice or starting a later slice

#### Scenario: Resumption cannot create or replay an execution

- **WHEN** `resume-direct-build` is emitted before inventory, for fresh inventory, for parked Plan, after Direct Build completion, or after `recordedList` discarded the old parked cursor
- **THEN** the machine rejects `NO_PENDING_DIRECT_BUILD` without creating an execution, bypassing Plan, or replaying completed work

#### Scenario: Active execution rejects duplicate resumption

- **WHEN** `resume-direct-build` is emitted while a slice is active
- **THEN** the machine rejects `ALREADY_RUNNING` without another execution

#### Scenario: A new invocation discards a parked Direct Build

- **WHEN** a Direct Build slice was parked in an earlier `/sai-explore` invocation and the user runs `/sai-explore` again in the same chat
- **THEN** the invocation reset of `explore-slice@1` discards the parked cursor, and `resume-direct-build` in the new invocation rejects `NO_PENDING_DIRECT_BUILD` without resuming that slice

### Requirement: Slice goto moves a slice back without passing the route selector

`explore-slice@1` SHALL accept `goto` with a `target`, a required `reason` of `user-request` or `correction`, an optional `slice` (default: the active slice, else the first pending slice), and an optional `reopen`. The target `pending` SHALL discard the slice's parked cursor, release it when it is running, and close the route gate so the route selector is presented again, keeping the inventory, the other slices' state, the completed slices, and the publication answer. A step target SHALL rewind a running or parked slice to an earlier step of its own route. A Direct Build slice SHALL reach its first step, and a later step only when the Direct Build run state that `bin/sai-state.js` reads from `direct-build-run@1` and passes in the `goto` event holds that step's checkpoint for that slice; otherwise the machine SHALL answer `MISSING_PRECONDITIONS` with `missing: ["run-state"]` and `resume_at: "build-implement"`. A Direct Build step rewind SHALL answer `GOTO_ORDER_CONSUMED` when the stored run state of the slice records a consumed archive order or commit grant, and `GOTO_ORDER_UNCERTAIN` while it records an execute order in flight or with an uncertain effect. A route start, a later step, or a step target for a pending slice with no cursor SHALL answer `GOTO_PAST_CEILING`. A completed slice SHALL answer `SLICE_COMPLETED` unless `reopen` is true with reason `user-request` and target `pending`, in which case it SHALL leave `done` and return to pending. A missing or other reason SHALL answer `GOTO_REASON_INVALID`, and a goto before inventory `INVENTORY_NOT_READY`. A rejection SHALL change nothing and record nothing.

#### Scenario: Parked Direct Build cursor moves to pending

- **WHEN** a Direct Build slice parked at `backfill` receives `goto` with target `pending`
- **THEN** its parked cursor is discarded, the route gate closes, and the inventory, completed slices, and publication answer stay

#### Scenario: Parked Direct Build cursor moves to the first step

- **WHEN** a Direct Build slice parked at `archive`, whose stored run state records no consumed order or grant and no order in flight, receives `goto` with target `build-implement`
- **THEN** its parked cursor becomes `build-implement`

#### Scenario: Direct Build rewind to a later step is unsupported

- **WHEN** a Direct Build slice parked at `archive` receives `goto` with target `backfill` and the store holds no `backfill` checkpoint for that slice
- **THEN** the machine answers `MISSING_PRECONDITIONS` with `missing: ["run-state"]` and `resume_at: "build-implement"`, and nothing changes

#### Scenario: Direct Build rewind to a checkpointed later step

- **WHEN** a Direct Build slice parked at `archive` receives `goto` with target `backfill` and the stored run state of that slice holds the `backfill` checkpoint with no hold
- **THEN** its parked cursor becomes `backfill`

#### Scenario: A consumed grant holds a Direct Build rewind

- **WHEN** a Direct Build slice whose stored run state records a consumed archive order or commit grant receives `goto` with a step target
- **THEN** the machine answers `GOTO_ORDER_CONSUMED` and nothing changes, while `goto` with target `pending` stays available

#### Scenario: An uncertain order holds a Direct Build rewind

- **WHEN** a Direct Build slice whose stored run state records an execute order in flight or with an uncertain effect receives `goto` with a step target
- **THEN** the machine answers `GOTO_ORDER_UNCERTAIN` and nothing changes

#### Scenario: Completed slice needs an explicit reopen

- **WHEN** a completed slice receives `goto` without `reopen`
- **THEN** the machine answers `SLICE_COMPLETED`, and with `reopen=true`, reason `user-request`, and target `pending` the slice leaves `done` and is pending again

### Requirement: Stale blocks lock the route intents

When an accepted backward `goto` of `explore-idea@1` leaves `crystallize` after blocks were registered, the CLI SHALL list every stored change name in a `staleBlocks` list of the session file. While any name is listed, the route intents of `explore-slice@1` (`route-choice`, `direct-build`, `auto-continue`, `resume-direct-build`) SHALL answer `rejected: "BLOCKS_STALE"` and change nothing. An accepted amendment SHALL remove only its own name, and a block emit (re-registration) SHALL empty the list.

#### Scenario: Backward move after crystallization locks routes

- **WHEN** blocks were registered and `explore-idea@1` accepts a `goto` from `crystallize` to `review-edge-cases`
- **THEN** a later `route-choice` answers `BLOCKS_STALE` and the slice machine is unchanged

#### Scenario: Amending every stale block unlocks routes

- **WHEN** every stored block of the stale list has been amended, or the set has been registered again
- **THEN** route intents are evaluated as usual
