# explore-pipeline-selector Specification

## Purpose

Define the crystallization-close selector that explicitly authorizes supervised pipeline execution.

## Requirements

### Requirement: Crystallization-close selector presents stable route titles

The deferred route choice SHALL present exactly three options in the existing order through one native single-select picker with the fixed English titles `Plan - Unattended`, `Direct Build - Unattended`, and `Manual`. Their machine-readable route identities MUST remain `plan-unattended`, `direct-build-unattended`, and `manual`. Claude Code SHALL use `AskUserQuestion` and opencode SHALL use the `question` tool. Only an exact returned picker label SHALL select a route; typed text outside the picker, cancellation, an absent response, `Other` or free-text, and answers that map to zero or multiple options SHALL select no route.

#### Scenario: Selector presents the three continuation routes

- **WHEN** the native picker returns exactly one of the three fixed route titles
- **THEN** the matching route identity is selected without adding aliases or changing downstream dispatch behavior

### Requirement: Preserve Plan (unattended) behavior

Selecting Plan - Unattended SHALL dispatch only the existing supervised sai-1 and sai-2 workers, preserve their worker-owned scopes and review lifecycle, and stop before sai-3 or code implementation.

#### Scenario: Plan stops before implementation

- **WHEN** Plan - Unattended completes its supervised sai-1 and sai-2 lifecycle
- **THEN** it emits the existing `/sai-build` handoff without dispatching an implementation phase.

### Requirement: Preserve Direct Build (unattended) behavior

Selecting Direct Build - Unattended SHALL preserve the direct implementation, functional-fix, suite-gate, backfill, expert-review, archive, and exactly-one-local-commit order. Its route identity SHALL be `direct-build-unattended`, and its panel projection SHALL contain only Build/Implement, Backfill, and Archive.

#### Scenario: Build uses the existing closed flow

- **WHEN** Direct Build - Unattended is selected for an eligible slice
- **THEN** the existing Direct Build flow, now including the Step 6c expert review checkpoint after the backfill, remains authoritative without re-entering `/sai-build`.

### Requirement: Preserve Manual and fast-track gates

Selecting Manual SHALL use route identity `manual`, SHALL dispatch no worker, SHALL change no supervision state, and SHALL emit the closing path handoff plus keep-window-open recommendation exactly once only after the native picker returns the exact `Manual` label. A cancelled, absent, free-text, or unmapped response SHALL not be treated as Manual and SHALL preserve the pending route choice. Fast-track SHALL not auto-select or suppress the native route choice.

#### Scenario: Manual remains non-dispatching

- **WHEN** the native picker explicitly returns `Manual`
- **THEN** no worker dispatches and the handoff plus recommendation emits once with no second route choice

### Requirement: Preserve slice selection and retry behavior

Plan and Direct Build SHALL select only the first pending slice from `last_crystallization_set` in crystallization order and SHALL NOT present a slice-name picker. Empty-set, completed-set, and single-change handling is preserved with no repository discovery or re-sorting. After a clean Direct Build slice completion with pending slices, the flow SHALL resolve the authoritative continuation state to `auto_continue` or `route_choice`; `route_choice` SHALL present a fresh native picker and SHALL wait for its valid answer. Failed, cancelled, STOP-bearing, coordinator-disproved, or unrecovered results SHALL leave the active route pending and retryable without starting a later route step.

#### Scenario: Build re-enters for a pending slice
- **WHEN** a Direct Build slice completes cleanly while another crystallized slice remains pending
- **THEN** the authoritative continuation state resolves before any new dispatch begins and route-choice waits for a valid picker answer

#### Scenario: First pending runs without a name picker

- **WHEN** multiple uncompleted slices remain pending in crystallization order
- **THEN** the first pending slice runs and no slice-name picker is presented

### Requirement: Emit the crystallization-close selector

`sai-explore` SHALL display the complete `Ready to Propose` block or blocks, successfully record `recordedList`, and then follow the returned selector pointer so the native picker can be presented at the end of that assistant turn. It SHALL not emit `route-choice`, select a route, or dispatch in that turn. On a later turn, after a valid picker answer, Explore SHALL emit `{intent: route-choice}` to `explore-slice@1`, follow the returned pointer, and interpret only the recorded picker identity.

#### Scenario: the split selector closes crystallization

- **WHEN** a single-change or sliced crystallization turn reaches its close with same-turn blocks
- **THEN** the turn records inventory before picker presentation, and a later valid picker answer activates the route-selector step without dispatching before validation

### Requirement: Route selected pipeline options through deferred contracts

`sai-explore` SHALL preserve exclusive dispatch for initial route choices: only a valid native picker answer for Plan or Direct Build dispatches from the route selector, and Manual, cancelled, absent, free-text, and ambiguous answers dispatch nothing. The selector presentation SHALL not fetch `pipeline-plan-unattended.md` or `pipeline-direct-build.md`. After a valid picker answer, Explore SHALL emit `plan` or `direct-build` intent to `explore-slice` with no slice name and no pick, then consume `next.follow` and load the named file only when not already loaded. `ALREADY_RUNNING` SHALL acknowledge an active route with no dispatch. `PARKED_IN_OTHER_MODE` SHALL acknowledge that the first pending slice must resume in its parked mode, with no later slice bypass or dispatch. `NO_PENDING_SLICE` SHALL distinguish empty from exhausted inventory with no dispatch; an empty inventory SHALL prompt block-first before any route dispatch. Plan loads `pipeline-plan-unattended.md` at `sai-1`; Direct Build loads `pipeline-direct-build.md` at `build-implement`.

#### Scenario: deferred route fetches preserve dispatch boundaries

- **WHEN** the native picker returns Plan, Direct Build, or Manual
- **THEN** route contracts are not fetched before route interpretation, only Plan or Direct Build dispatches, and Manual performs no dispatch

#### Scenario: selector presentation does not fetch route contracts

- **WHEN** the route-selector step is exposed after successful inventory recording and presents the native picker
- **THEN** pipeline-plan-unattended.md and pipeline-direct-build.md are not fetched at that presentation

#### Scenario: Plan selection emits plan and loads at sai-1

- **WHEN** the native picker returns `Plan - Unattended` and explore-slice@1 has no active slice
- **THEN** Explore invokes the machine with Plan intent and no slice name, and loads pipeline-plan-unattended.md only through `next.follow` at `sai-1`

#### Scenario: Missing inventory prompts block-first

- **WHEN** a valid Direct Build picker answer is received but there is no pending crystallized slice and the machine returns rejected `NO_PENDING_SLICE`
- **THEN** Explore acknowledges missing inventory, dispatches nothing, and prompts block-first

#### Scenario: Route emits carry intent only

- **WHEN** the native picker returns Plan or Direct Build with no active slice
- **THEN** the emit carries only the route intent with no slice name and no pick

### Requirement: Preserve deterministic Direct Build continuation

After a clean Direct Build slice completion, Explore SHALL preserve crystallization order, exclude completed changes, and resolve the authoritative continuation state to `auto_continue` or `route_choice`. `auto_continue` SHALL start the first pending slice as Direct Build by emitting `intent: auto-continue` with no pick. With the `per-slice` branch strategy, `auto_continue` SHALL first prepare that slice's chained branch without a further prompt, before `intent: auto-continue` is emitted and before any worker dispatch; when that preparation stops on uncommitted changes, Explore SHALL emit nothing, start nothing, and present the native route picker for that slice instead. `route_choice` SHALL present a fresh native picker and SHALL start no later slice until a valid picker answer arrives. Failed, cancelled, incomplete-recovery, coordinator-disproved, or STOP-bearing results SHALL not start a later slice. An automatically started slice SHALL push only by the set's recorded publication answer.

#### Scenario: pending slices retain explicit authorization
- **WHEN** a Direct Build slice completes cleanly while another crystallized slice remains pending
- **THEN** the continuation state resolves before another dispatch, and `route_choice` presents a fresh picker whose answer is required before dispatch

#### Scenario: Authorized continuation starts next slice in order

- **WHEN** the continuation state resolves to `auto_continue` with pending slices remaining
- **THEN** the first pending slice starts as Direct Build with two local commits authorized — the archived change and its change telemetry — and no push other than the publication the set's recorded publication answer authorizes

#### Scenario: Chained branch stop falls back to the route picker

- **WHEN** the continuation resolves to `auto_continue` under the `per-slice` strategy and the chained branch creation stops on uncommitted changes
- **THEN** Explore emits no `intent: auto-continue`, dispatches no worker, and presents the native route picker for that slice

### Requirement: Authorize Auto dispatch

A valid native picker answer for `Plan - Unattended` SHALL authorize the existing supervised `sai-1` and `sai-2` lifecycle using `last_crystallization_set` while preserving worker-owned writes, review rounds, chaining, retries, and existing worker boundaries. Successful Plan completion SHALL emit the existing `/sai-build {name}` handoff and SHALL not dispatch an implementation phase.

#### Scenario: Auto is selected

- **WHEN** the native picker returns `Plan - Unattended` for an eligible first-pending change
- **THEN** the supervisor selects at most one eligible latest-set change and dispatches the existing phase machinery without expanding write scope

#### Scenario: Auto reaches a successful terminal state

- **WHEN** the selected Plan run completes its applicable supervised sai-1 and sai-2 lifecycle successfully
- **THEN** Explore reports the completed supervised run, emits exactly one `Next step: run /sai-build {name}.` line, emits no `sai-3 was not run.` text, and does not dispatch a later implementation phase

#### Scenario: Auto fails or is cancelled

- **WHEN** the selected Plan run returns `failed` or `cancelled`
- **THEN** Explore does not facilitate a later implementation phase, emits exactly one localized guidance line naming the applicable stopped phase, and leaves the change retryable under the existing Plan state rules

### Requirement: Define Manual behavior

Selecting Manual through the native picker SHALL dispatch nothing and SHALL not change supervision state. A cancelled, absent, free-text, or unmapped picker response SHALL not be treated as Manual. Manual SHALL emit exactly once the closing path handoff plus the keep-window-open recommendation naming `review-loop` exactly once, with no second route choice in that turn.

#### Scenario: Manual is selected

- **WHEN** the native picker returns exactly `Manual`
- **THEN** no worker is dispatched and the closing path handoff plus recommendation emits once with no second route choice

#### Scenario: Ambiguous picker response selects no route

- **WHEN** the picker is cancelled or the returned value maps to neither route option
- **THEN** it is treated as no route selection, the picker is re-presented, and no handoff or worker dispatch occurs

#### Scenario: Manual is requested again later

- **WHEN** the user later asks to see or run the supervised pipeline route choice
- **THEN** Explore presents the native route picker again without a prior handoff, and a subsequent exact Manual answer emits the handoff plus recommendation once

### Requirement: Preserve explicit gating

Fast-track SHALL not auto-select Plan or Direct Build and SHALL not suppress route-choice neutrality after block emission or picker presentation. Route context and descriptions SHALL follow language localization while `Plan - Unattended`, `Direct Build - Unattended`, `Manual`, `review-loop`, `/sai-1-spec`, and `/sai-2-design` remain English literals.

#### Scenario: fast-track does not bypass route selection

- **WHEN** fast-track is active at crystallization close
- **THEN** the native picker remains required with no auto-selection, no emission-turn handoff, and unchanged command literals

### Requirement: Direct Build continuation requests authorization for each pending slice
The system SHALL ask the one-time Direct Build continuation question once per crystallization set as a conditional question of round 3, beside the route question, when more than one pending slice remains and the question has not been prompted for the set, even if earlier slices used Manual or Plan. The answer SHALL take effect only when the same round's route answer is Direct Build; then the system SHALL mark the question prompted and keep the yes or no answer for the whole set. When the route answer is Plan or Manual, or no valid route was answered, the continuation answer SHALL authorize nothing, the question SHALL stay unprompted, and a later Direct Build round SHALL ask it again. Despite the title wording for each pending slice, consent is once per set: later slices reuse the stored answer and are never re-asked for the same set. Continuation choices SHALL exclude completed slices and preserve crystallization order. Answer yes SHALL resolve to auto_continue, SHALL authorize only starting each later slice in order and that slice's two local commits — the archived change and its change telemetry — and SHALL authorize nothing else; switches between chained branches SHALL stay authorized by the `per-slice` answer of the branch question, assignment of each later slice's issue SHALL stay authorized only by the set-level assignment answer of round 1, and no continuation answer SHALL select another route; answer no or a queued route request SHALL resolve to route_choice. Selecting Manual on a continuation selector SHALL dispatch nothing and preserve pending and completed state.

#### Scenario: pending slices remain after clean completion
- **WHEN** a clean Direct Build slice completes and pending_slices is non-empty
- **THEN** the stored continuation answer resolves to auto_continue or route_choice before another slice starts.

#### Scenario: fast-track reaches selector presentation
- **WHEN** --fast-track is active or the crystallization turn is non-English
- **THEN** the selector is still explicitly asked with localized prose and unchanged command literals.

#### Scenario: One-time consent with queued change applies after current slice
- **WHEN** an explicit chat-stated yes, no, or route request arrives during an active slice
- **THEN** it queues without interrupting the slice and applies after the clean terminal result.

#### Scenario: Continuation answer ignored for a Plan route
- **WHEN** round 3 returns `Plan - Unattended` together with a continuation answer of yes
- **THEN** the continuation answer authorizes nothing and a later Direct Build round asks the question again.

#### Scenario: Continuation yes keeps its own authorization scope
- **WHEN** round 3 returns Direct Build with a continuation answer of yes under the `per-slice` branch strategy
- **THEN** yes authorizes starting each later slice in order with its two local commits — the archived change and its change telemetry — and nothing else, while the chained branch switches rest on the `per-slice` branch answer.

#### Scenario: Continuation yes does not authorize assignment
- **WHEN** round 3 returns Direct Build with a continuation answer of yes and later slices start automatically
- **THEN** assignment of each later slice's issue rests only on the set-level assignment answer of round 1.

### Requirement: Obsolete token forms dispatch nothing

No token or dominant-intent form SHALL dispatch supervision. When a user sends or discusses the retired `start-pipeline` token, explore SHALL perform no token-based dispatch; supervised execution remains reachable only through selector re-emission or manual continuation.

#### Scenario: obsolete token is sent

- **WHEN** a user sends or discusses `start-pipeline` after crystallization
- **THEN** explore performs no token-based dispatch and requires selector re-emission or manual continuation.

### Requirement: Auto dispatch source is the last crystallization set

A valid Plan or Direct Build picker answer SHALL operate only on uncompleted change names in `last_crystallization_set` in emission order and SHALL route only the first pending entry. It SHALL use `completed_changes` to skip completed changes; the Plan route leaves the choice between the spec and design segments to the `/sai-plan` coordinator, which decides from the artifacts on disk. It SHALL NOT discover repository changes, add an uncrystallized change, present a multi-change picker with Cancel, or re-sort names. Each valid selection SHALL select and dispatch at most one change.

#### Scenario: multiple uncompleted changes remain

- **WHEN** `last_crystallization_set` contains multiple uncompleted changes and the native picker returns `Plan - Unattended`
- **THEN** Explore routes only the first pending change in emission order with no name picker

#### Scenario: one uncompleted change remains

- **WHEN** exactly one entry of `last_crystallization_set` is uncompleted and the native picker returns `Plan - Unattended`
- **THEN** Explore identifies that change and dispatches it without a redundant selection picker

#### Scenario: user cancels selection

- **WHEN** multiple uncompleted changes remain and the native picker is cancelled, absent, or returns an unmapped value
- **THEN** no slice-name picker is presented, no slice is routed, no worker dispatches, and no Manual route or Manual handoff is recorded

#### Scenario: failed Auto remains retryable from existing state

- **WHEN** a Plan run fails or is stopped before its design segment completes
- **THEN** the name remains absent from `completed_changes`, and a later valid Plan picker answer reuses `last_crystallization_set` and lets `/sai-plan` resume from the artifacts on disk, with no new state key or repository discovery

### Requirement: Empty or completed selection set receives an explicit acknowledgement

When Plan - Unattended is selected while `last_crystallization_set` is empty or contains no uncompleted change, explore SHALL perform no dispatch and SHALL explicitly report the applicable reason. Silence is not an acceptable response.

#### Scenario: Auto is selected in a chat that crystallized nothing

- **WHEN** the user selects Plan - Unattended before any change name was crystallized in the current chat
- **THEN** explore acknowledges that there is no crystallized change and dispatches no worker.

#### Scenario: every change of the last crystallization turn completed

- **WHEN** the user selects Plan - Unattended after every change of the last crystallization turn completed supervised execution
- **THEN** explore acknowledges that every change is already completed and dispatches no duplicate worker.

### Requirement: Active supervision rejects duplicate starts

An active supervised run SHALL begin only after a valid native Plan picker answer, or after the existing authorized continuation path. It SHALL remain active through the existing phase lifecycle. While active, another valid Plan picker answer SHALL receive an explicit already-running acknowledgement and SHALL create no concurrent or queued duplicate run.

#### Scenario: Auto is selected during an active run

- **WHEN** the native picker returns `Plan - Unattended` while supervision is already active
- **THEN** Explore reports that the pipeline is already running and creates no additional dispatch or queue entry

#### Scenario: Auto is selected during the chained design phase

- **WHEN** the native picker returns `Plan - Unattended` while the chained design phase of an active run is executing
- **THEN** Explore reports that the pipeline is already running and creates no additional dispatch or queue entry

#### Scenario: interval ends after the design phase terminates

- **WHEN** the spec phase converged or ended by cap exhaustion and the chained design phase reaches its terminal outcome
- **THEN** the active-supervision interval ends and a later valid Plan picker answer is eligible to begin a new run

#### Scenario: active interval includes supervised gate application, not a user-facing picker

- **WHEN** a supervised spec or design review round resolves the deferred-gate condition while a run is active
- **THEN** the active-supervision interval remains active across the supervised gate application point and no user-facing artifact feedback picker is presented

### Requirement: Authorize Direct Build - Unattended dispatch

A valid native picker answer for `Direct Build - Unattended` SHALL authorize the delegated-write exception for the Direct Build workers and pre-authorize exactly two local commits within the route's closed orders: the archived change, executed by the archive worker inside its order, and its change telemetry, committed after that order. It SHALL remain consent to selection and dispatch only.

#### Scenario: Consent scope of the fast-lane selection

- **WHEN** the native picker returns `Direct Build - Unattended`
- **THEN** delegated writes are consented for the Direct Build workers and exactly two local commits are pre-authorized, with no other command surface affected

### Requirement: Selector fires once at end only with same-turn block

The pipeline selector SHALL be presented only after same-turn block emission and successful ordered inventory recording. It SHALL present the native picker at the end of that assistant turn, but SHALL not emit `route-choice`, interpret a route, or dispatch before a later valid picker answer. It SHALL not fire when no complete same-turn block exists.

#### Scenario: Selector gated on same-turn block

- **WHEN** a crystallization turn ends with same-turn blocks and no emission-turn handoff
- **THEN** the native route picker is presented only after inventory recording, and a later valid picker answer is required before route interpretation

### Requirement: Direct Build enters only via stage-machine emit and follow

Initial Direct Build selection SHALL enter only after a later valid `Direct Build - Unattended` picker answer, an emit of intent `direct-build` to `explore-slice@1`, and `next.follow` to `pipeline-direct-build.md`. A pending Direct Build execution in the same conversation SHALL instead enter through `resume-direct-build` and the returned parked-stage pointer, without a new `route-choice` activation. Both entry paths SHALL use their applicable machine emit and `next.follow`, never an ad-hoc Temp script or another helper path.

#### Scenario: Direct Build uses stage-machine route

- **WHEN** the native picker returns `Direct Build - Unattended` for an initial selection
- **THEN** the flow emits `direct-build` intent and follows to the Direct Build contract without loading an ad-hoc helper path

#### Scenario: Pending Direct Build resumes through its saved stage

- **WHEN** an executable same-conversation resume choice or explicit resume request is accepted for pending Direct Build work
- **THEN** Explore emits `resume-direct-build` without `route-choice` or a slice name and follows the returned parked-stage pointer without granting additional attempts or commit authorization

### Requirement: Pending Direct Build decisions precede initial route selection

Before presenting the initial native route picker, Explore SHALL distinguish a pending Direct Build execution using retained run state and the first pending slice's parked mode. For that execution, Explore SHALL apply existing unattended recovery before requesting a decision. When intervention is required, the native picker SHALL present only executable actions to resolve the actual blocker, `Back to pending`, `Restart from the first step`, a rewind to a later route item that the stored run state offers, or remain stopped. `Resume Direct Build` SHALL be offered only when retained state and existing recovery rules permit the pending operation. `Back to pending` SHALL emit `goto` with target `pending` on `explore-slice@1`, discarding the parked cursor while the completed slices, the inventory, and the publication answer stay, and SHALL present the route picker again. `Restart from the first step` SHALL emit `goto` with target `build-implement` and then `resume-direct-build`, and the Direct Build card SHALL initialize fresh run state for that step, with every counter at zero and `base_sha` taken from the current working tree, keeping files an earlier run wrote and reverting nothing. A later route item (`backfill` or `archive`) SHALL be a target only when `status` of `direct-build-run@1` lists it among the slice's checkpointed items; its move SHALL emit `goto` with that target and then `resume-direct-build`, re-entering the item with the stored run state. No move SHALL authorize anything the first selection did not, and Explore SHALL NOT reset `explore-slice@1` for this. Plan and Manual SHALL not replace the pending execution. Initial selection, Plan retries, and selection for later slices SHALL retain their existing behavior on Claude Code and opencode.

#### Scenario: Pending work needs intervention

- **WHEN** a parked Direct Build execution requires user intervention
- **THEN** Explore names the change, accepted work, pending operation, blocking cause, and remaining budget and offers only applicable actions, including `Back to pending`, `Restart from the first step`, and remaining stopped, instead of the initial three-route selector

#### Scenario: Recovery can continue without a new decision

- **WHEN** an interrupted Direct Build operation can be corrected within the existing unattended recovery rules
- **THEN** Explore applies that recovery before presenting a user decision and retains the original execution identity, scope, and authorization

#### Scenario: Response does not authorize executable resumption

- **WHEN** the pending-execution decision is invalid, cancelled, or selects `Remain stopped`
- **THEN** Explore dispatches nothing and preserves the pending execution state

#### Scenario: Initial selection remains unchanged

- **WHEN** the first pending slice has no pending Direct Build execution
- **THEN** Explore retains the existing initial route picker and its authorization rules

#### Scenario: Exhaustion or uncertainty restricts choices

- **WHEN** recovery attempts are exhausted or an execute operation has uncertain effects
- **THEN** Explore offers no automatic retry for exhaustion and offers verification rather than replay for uncertainty

#### Scenario: A parked slice with no run state has an exit

- **WHEN** a Direct Build slice parked before any dispatch has no run state to resume
- **THEN** Explore offers `Back to pending` and `Restart from the first step`, and choosing `Back to pending` presents the route picker again with the completed slices and publication answer kept

#### Scenario: A checkpointed later item is offered as a rewind

- **WHEN** a parked Direct Build slice needs intervention and `status` of `direct-build-run@1` lists `backfill` among its checkpointed items
- **THEN** Explore also offers the rewind to `backfill`, and choosing it emits `goto` with target `backfill` and then `resume-direct-build`

### Requirement: Direct Build automatic chain stays open across an assignment question

For the full Direct Build route, Step 1 SHALL complete `sai/policies/backlog-implementation-start.md` for each slice before technical dispatch. For a slice started by `auto_continue`, it SHALL apply the set's assignment answer from the route selector without a question. A question that the policy raises for that slice (other assignees, or a failed assignment) SHALL be asked in Step 1 and waited on, and SHALL keep the chain open: the answer, or Retry or Skip after a failed assignment, SHALL continue that slice and the chain, and only Stop SHALL end the chain.

#### Scenario: Automatic slice with a matching set-level answer
- **WHEN** a slice starts through `auto_continue` and the set-level assignment answer applies without conflict
- **THEN** Step 1 applies it without a question and dispatches the implementer

#### Scenario: Assignment question during the chain
- **WHEN** the policy asks keep, replace, or skip for a slice started through `auto_continue`
- **THEN** Step 1 waits for the answer and then continues that slice and the remaining chain

#### Scenario: Stop after a failed assignment
- **WHEN** an assignment fails for a chained slice and the user answers Stop
- **THEN** the chain ends

### Requirement: Re-crystallization clears completed state

A crystallization turn that re-emits an already-routed change name SHALL, when replacing `last_crystallization_set`, remove every name in the new set from `completed_changes`, so a later Plan - Unattended selection follows `/sai-plan` with the newly emitted block instead of acknowledging the change as completed. Whether the spec segment runs SHALL be decided by `/sai-plan` from the disk: existing `proposal.md` and specs count as a done spec segment and are not rewritten by the block.

#### Scenario: a completed change is re-crystallized

- **WHEN** a change name in `completed_changes` is re-emitted by a later crystallization turn and the user selects Plan - Unattended
- **THEN** explore follows `/sai-plan` with the newly emitted block reference and does not acknowledge the change as already completed

#### Scenario: a change with specs on disk is re-crystallized

- **WHEN** a re-emitted change already has `proposal.md` and specs on disk and the user selects Plan - Unattended
- **THEN** `/sai-plan` counts the spec segment as done and runs the design segment without rewriting the specs
