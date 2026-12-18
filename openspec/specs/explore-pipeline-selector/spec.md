# explore-pipeline-selector Specification

## Purpose

Define the crystallization-close selector that explicitly authorizes supervised pipeline execution.

## Requirements

### Requirement: Crystallization-close selector presents stable route titles

The deferred route choice SHALL present exactly three options in one native single-select picker with the fixed labels `Direct build`, `Plan`, and `Parar`, in that order. Their machine-readable route identities MUST remain `direct-build`, `plan`, and `stop`. Claude Code SHALL use `AskUserQuestion` and opencode SHALL use the `question` tool. Only an exact returned picker label SHALL select a route; typed text outside the picker, cancellation, an absent response, `Other` or free-text, and answers that map to zero or multiple options SHALL select no route.

#### Scenario: Selector presents the three continuation routes

- **WHEN** the native picker returns exactly one of the three fixed labels
- **THEN** the matching route identity is selected without adding aliases or changing downstream dispatch behavior

### Requirement: Preserve Direct Build (unattended) behavior

Selecting `Direct build` SHALL preserve the direct implementation, functional-fix, suite-gate, backfill, expert agent, archive, and exactly-one-local-commit order. Its route identity SHALL be `direct-build`, and its panel projection SHALL contain only Build/Implement, Backfill, and Archive.

#### Scenario: Build uses the existing closed flow

- **WHEN** `Direct build` is selected for an eligible slice
- **THEN** the existing Direct Build flow, including the Step 6c expert checkpoint after the backfill, remains authoritative without re-entering `/sai-build`.

### Requirement: Preserve slice selection and retry behavior

`Direct build` SHALL select only the first pending slice from the `pending` list of the `explore-slice@1` run view, in inventory order, and SHALL NOT present a slice-name picker. The Plan hand-off SHALL use the same first pending slice but SHALL record and mark none. Empty-set, completed-set, and single-change handling is preserved with no repository discovery or re-sorting. After a clean Direct Build slice completion with pending slices, the flow SHALL follow the `continuation` that the archive `complete` of `explore-slice@1` returns, `auto_continue` or `route_choice`; `route_choice` SHALL present a fresh native picker and SHALL wait for its valid answer. Failed, cancelled, STOP-bearing, coordinator-disproved, or unrecovered results SHALL leave the active route pending and retryable without starting a later route step.

#### Scenario: Build re-enters for a pending slice

- **WHEN** a Direct Build slice completes cleanly while another crystallized slice remains pending
- **THEN** the `continuation` returned by the archive `complete` resolves before any new dispatch begins and route-choice waits for a valid picker answer

#### Scenario: First pending runs without a name picker

- **WHEN** multiple uncompleted slices remain pending in crystallization order
- **THEN** the first pending slice runs and no slice-name picker is presented

### Requirement: Emit the crystallization-close selector

`sai-explore` SHALL display the complete change document or documents, successfully record `recordedList`, and then follow the returned selector pointer so the shared batch can start at the end of that assistant turn. It SHALL not emit `route-choice`, select a route, or dispatch in that turn. On a later turn, after a valid picker answer that maps to `Direct build`, Explore SHALL emit `{intent: route-choice}` to `explore-slice@1`, follow the returned pointer, and interpret only the recorded picker identity.

#### Scenario: the split selector closes crystallization

- **WHEN** a single-change or sliced crystallization turn reaches its close with same-turn documents
- **THEN** the turn records inventory before picker presentation, and a later valid picker answer activates the route-selector step without dispatching before validation

### Requirement: Route selected pipeline options through deferred contracts

`sai-explore` SHALL preserve exclusive dispatch for initial route choices: only a valid native picker answer for `Direct build` dispatches from the route selector, and `Plan`, `Parar`, cancelled, absent, free-text, and ambiguous answers dispatch nothing. The selector presentation SHALL not fetch `pipeline-direct-build.md`. After a valid picker answer, Explore SHALL emit `direct-build` intent to `explore-slice` with no slice name and no pick, then consume `next.follow` and load the named file only when not already loaded. `ALREADY_RUNNING` SHALL acknowledge an active route with no dispatch. `RESUMPTION_REQUIRED` SHALL acknowledge that the first pending slice must resume its parked Direct Build execution, with no later slice bypass or dispatch. `NO_PENDING_SLICE` SHALL distinguish empty from exhausted inventory with no dispatch; an empty inventory SHALL prompt document-first before any route dispatch. Direct Build loads `pipeline-direct-build.md` at `build-implement`.

#### Scenario: deferred route fetches preserve dispatch boundaries

- **WHEN** the native picker returns `Direct build`, `Plan`, or `Parar`
- **THEN** route contracts are not fetched before route interpretation, only `Direct build` dispatches, and `Plan` and `Parar` perform no dispatch

#### Scenario: selector presentation does not fetch route contracts

- **WHEN** the route-selector step is exposed after successful inventory recording and presents the native picker
- **THEN** `pipeline-direct-build.md` is not fetched at that presentation

#### Scenario: Plan selection emits plan and loads at sai-1

- **WHEN** the native picker returns `Plan`
- **THEN** Explore prints the Plan hand-off and loads no pipeline file, because no Plan route exists

#### Scenario: Missing inventory prompts block-first

- **WHEN** a valid `Direct build` picker answer is received but there is no pending crystallized slice and the machine returns rejected `NO_PENDING_SLICE`
- **THEN** Explore acknowledges missing inventory, dispatches nothing, and prompts document-first

#### Scenario: Route emits carry intent only

- **WHEN** the native picker returns `Direct build` with no active slice
- **THEN** the emit carries only the route intent with no slice name and no pick

### Requirement: Preserve deterministic Direct Build continuation

After a clean Direct Build slice completion, Explore SHALL preserve crystallization order, exclude completed changes, and resolve the authoritative continuation state to `auto_continue` or `route_choice`. `auto_continue` SHALL start the first pending slice as Direct Build by emitting `intent: auto-continue` with no pick. With the `per-slice` branch strategy, `auto_continue` SHALL first prepare that slice's chained branch without a further prompt, before `intent: auto-continue` is emitted and before any worker dispatch; when that preparation stops on uncommitted changes, Explore SHALL emit nothing, start nothing, and present the native route picker for that slice instead. `route_choice` SHALL present a fresh native picker and SHALL start no later slice until a valid picker answer arrives. Failed, cancelled, incomplete-recovery, coordinator-disproved, or STOP-bearing results SHALL not start a later slice. An automatically started slice SHALL push only by the set's recorded publication answer.

#### Scenario: pending slices retain explicit authorization
- **WHEN** a Direct Build slice completes cleanly while another crystallized slice remains pending
- **THEN** the continuation state resolves before another dispatch, and `route_choice` presents a fresh picker whose answer is required before dispatch

#### Scenario: Authorized continuation starts next slice in order

- **WHEN** the continuation state resolves to `auto_continue` with pending slices remaining
- **THEN** the first pending slice starts as Direct Build with its local commits authorized — one temporary commit per stage and the final commit that squashes them, carrying the archived change and its change telemetry — and no push other than the publication the set's recorded publication answer authorizes

#### Scenario: Chained branch stop falls back to the route picker

- **WHEN** the continuation resolves to `auto_continue` under the `per-slice` strategy and the chained branch creation stops on uncommitted changes
- **THEN** Explore emits no `intent: auto-continue`, dispatches no worker, and presents the native route picker for that slice

### Requirement: Preserve explicit gating

Fast-track SHALL not auto-select `Direct build` or `Plan` and SHALL not suppress route-choice neutrality after document emission or picker presentation. Route context and descriptions SHALL follow language localization while `Direct build`, `Plan`, `Parar`, `/sai-plan`, and `review-loop` remain English literals.

#### Scenario: fast-track does not bypass route selection

- **WHEN** fast-track is active at crystallization close
- **THEN** the native picker remains required with no auto-selection, no emission-turn hand-off, and unchanged command literals

### Requirement: Direct Build continuation requests authorization for each pending slice

The system SHALL ask the one-time Direct Build continuation question once per crystallization set as a conditional question of the Direct Build batch, when more than one pending slice remains and `explore-slice@1` records no continuation answer for the set, even if earlier slices took the Plan hand-off or Parar. The answer SHALL take effect only when the same batch's route answer is `Direct build`; then the system SHALL record the yes or no answer for the whole set with the `explore-slice@1` `continuation` intent, and SHALL keep no conversation copy of it. When the route answer is `Plan` or `Parar`, or no valid route was answered, the continuation answer SHALL authorize nothing and SHALL NOT be recorded, and a later Direct Build batch SHALL ask it again. Despite the title wording for each pending slice, consent is once per set: later slices reuse the stored answer and are never re-asked for the same set. Continuation choices SHALL exclude completed slices and preserve crystallization order. Answer yes SHALL resolve to auto_continue, SHALL authorize only starting each later slice in order and that slice's two local commits — the archived change and its change telemetry — and SHALL authorize nothing else; switches between chained branches SHALL stay authorized by the `per-slice` answer of the branch question, assignment of each later slice's issue SHALL stay authorized only by the set-level assignment answer of the shared batch, and no continuation answer SHALL select another route; answer no, no answer, or a route request recorded with the `route-request` intent SHALL resolve to route_choice. Choosing `Plan` at a later route selection SHALL dispatch nothing and preserve pending and completed state.

#### Scenario: pending slices remain after clean completion

- **WHEN** a clean Direct Build slice completes and the `pending` list of the `explore-slice@1` run view is not empty
- **THEN** the archive `complete` resolves the recorded continuation answer to auto_continue or route_choice before another slice starts.

#### Scenario: fast-track reaches selector presentation

- **WHEN** --fast-track is active or the crystallization turn is non-English
- **THEN** the selector is still explicitly asked with localized prose and unchanged command literals.

#### Scenario: One-time consent with queued change applies after current slice

- **WHEN** an explicit chat-stated yes, no, or route request arrives during an active slice
- **THEN** Explore records it at once without interrupting the slice, a yes or no through the `explore-slice@1` `continuation` intent (the latest explicit answer wins) and a route request through the `route-request` intent, and it applies when the archive `complete` resolves the slice's `continuation`.

#### Scenario: Continuation answer ignored for a Plan route

- **WHEN** the shared batch returns `Plan` together with a continuation answer of yes
- **THEN** the continuation answer authorizes nothing and a later Direct Build batch asks the question again.

#### Scenario: Continuation yes keeps its own authorization scope

- **WHEN** the Direct Build batch returns Direct build with a continuation answer of yes under the `per-slice` branch strategy
- **THEN** yes authorizes starting each later slice in order with its local commits — its stage commits and the final commit that squashes them — and nothing else, while the chained branch switches rest on the `per-slice` branch answer.

#### Scenario: Continuation yes does not authorize assignment

- **WHEN** the Direct Build batch returns Direct build with a continuation answer of yes and later slices start automatically
- **THEN** assignment of each later slice's issue rests only on the set-level assignment answer of the shared batch.

### Requirement: Obsolete token forms dispatch nothing

No token or dominant-intent form SHALL dispatch supervision. When a user sends or discusses the retired `start-pipeline` token, explore SHALL perform no token-based dispatch; supervised execution remains reachable only through selector re-emission or manual continuation.

#### Scenario: obsolete token is sent

- **WHEN** a user sends or discusses `start-pipeline` after crystallization
- **THEN** explore performs no token-based dispatch and requires selector re-emission or manual continuation.

### Requirement: Auto dispatch source is the last crystallization set

A valid `Direct build` picker answer SHALL operate only on the `pending` list of the `explore-slice@1` run view, in inventory order, and SHALL route only the first pending entry, so completed changes are skipped; the Plan hand-off SHALL identify the first pending slice but SHALL route no work. It SHALL NOT discover repository changes, add an uncrystallized change, present a multi-change picker with Cancel, or re-sort names. Each valid selection SHALL select and dispatch at most one change.

#### Scenario: multiple uncompleted changes remain

- **WHEN** the `pending` list holds multiple changes and the native picker returns `Direct build`
- **THEN** Explore routes only the first pending change in emission order with no name picker

#### Scenario: one uncompleted change remains

- **WHEN** the `pending` list holds exactly one change and the native picker returns `Direct build`
- **THEN** Explore identifies that change and dispatches it without a redundant selection picker

#### Scenario: user cancels selection

- **WHEN** multiple uncompleted changes remain and the native picker is cancelled, absent, or returns an unmapped value
- **THEN** no slice-name picker is presented, no slice is routed, no worker dispatches, and no route or hand-off is recorded

#### Scenario: failed Auto remains retryable from existing state

- **WHEN** a Direct Build slice fails or is stopped before its Archive completes
- **THEN** the name stays in the `pending` list, and a later valid `Direct build` picker answer reuses the recorded inventory and resumes the slice from its retained state, with no new state key or repository discovery

### Requirement: Authorize Direct Build - Unattended dispatch

A valid native picker answer for `Direct build` SHALL authorize the delegated-write exception for the Direct Build workers and pre-authorize the slice's local commits: one temporary commit per stage and the final commit that squashes them with the archive result and the change telemetry, all made by the coordinator.

#### Scenario: Consent scope of the fast-lane selection

- **WHEN** the native picker returns `Direct build`
- **THEN** delegated writes are consented for the Direct Build workers and the slice's stage commits and final commit are pre-authorized, with no other command surface affected

### Requirement: Selector fires once at end only with same-turn block

The pipeline selector SHALL be presented only after same-turn block emission and successful ordered inventory recording. It SHALL present the native picker at the end of that assistant turn, but SHALL not emit `route-choice`, interpret a route, or dispatch before a later valid picker answer. It SHALL not fire when no complete same-turn block exists.

#### Scenario: Selector gated on same-turn block

- **WHEN** a crystallization turn ends with same-turn blocks and no emission-turn handoff
- **THEN** the native route picker is presented only after inventory recording, and a later valid picker answer is required before route interpretation

### Requirement: Direct Build enters only via stage-machine emit and follow

Initial Direct Build selection SHALL enter only after a later valid `Direct build` picker answer, an emit of intent `direct-build` to `explore-slice@1`, and `next.follow` to `pipeline-direct-build.md`. A pending Direct Build execution in the same conversation SHALL instead enter through `resume-direct-build` and the returned parked-stage pointer, without a new `route-choice` activation. Both entry paths SHALL use their applicable machine emit and `next.follow`, never an ad-hoc Temp script or another helper path.

#### Scenario: Direct Build uses stage-machine route

- **WHEN** the native picker returns `Direct build` for an initial selection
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

For the full Direct Build route, Step 1 SHALL complete `sai/commands/explore/steps/backlog-assignment.md` for each slice before technical dispatch. For a slice started by `auto_continue`, it SHALL apply the set's assignment answer from the route selector without a question. A question that the step raises for that slice (other assignees, or a failed assignment) SHALL be asked in Step 1 and waited on, and SHALL keep the chain open: the answer, or Retry or Skip after a failed assignment, SHALL continue that slice and the chain, and only Stop SHALL end the chain.

#### Scenario: Automatic slice with a matching set-level answer
- **WHEN** a slice starts through `auto_continue` and the set-level assignment answer applies without conflict
- **THEN** Step 1 applies it without a question and dispatches the implementer

#### Scenario: Assignment question during the chain
- **WHEN** the step asks its assignment question for a slice started through `auto_continue`
- **THEN** Step 1 waits for the answer and then continues that slice and the remaining chain

#### Scenario: Stop after a failed assignment
- **WHEN** an assignment fails for a chained slice and the user answers Stop
- **THEN** the chain ends

### Requirement: Re-crystallization clears completed state

A crystallization turn that re-emits an already-routed change name with a changed block SHALL, through the block emit that replaces the `explore-slice@1` inventory, leave that name pending again, because the machine keeps completion only for slices whose stored hash is unchanged, so a later Plan - Unattended selection follows `/sai-plan` with the newly emitted block instead of acknowledging the change as completed. Whether the spec segment runs SHALL be decided by `/sai-plan` from the disk: existing `proposal.md` and specs count as a done spec segment and are not rewritten by the block.

#### Scenario: a completed change is re-crystallized

- **WHEN** a completed change name is re-emitted with a changed block by a later crystallization turn and the user selects Plan - Unattended
- **THEN** explore follows `/sai-plan` with the newly emitted block reference and does not acknowledge the change as already completed

#### Scenario: a change with specs on disk is re-crystallized

- **WHEN** a re-emitted change already has `proposal.md` and specs on disk and the user selects Plan - Unattended
- **THEN** `/sai-plan` counts the spec segment as done and runs the design segment without rewriting the specs
