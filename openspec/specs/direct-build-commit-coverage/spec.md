# direct-build-commit-coverage Specification

## Purpose
Defines how the Direct Build route ensures that an archive execute order's owned paths cover every slice path before the order is sent.

## Requirements

### Requirement: Direct Build takes the initial snapshot before the implementer dispatch

The Direct Build route SHALL take one initial snapshot per slice under `sai/policies/slice-path-scope.md` before the implementer dispatch and SHALL hold the returned reference as the run state `slice_snapshot`. The reference SHALL be invocation-scoped conversation state and SHALL NOT be persisted.

#### Scenario: Step 1 opens with the snapshot

- **WHEN** the Direct Build route reaches Step 1 for a slice
- **THEN** the coordinator takes the initial snapshot as `slice_snapshot` before it dispatches the `sai-direct-build-worker`

### Requirement: An archive execute order is sent only when it covers the slice

The Direct Build coordinator SHALL send the archive `--direct-build-execute` order only when `verify`, given the slice paths and the order's owned paths as the covering list, returns an empty `uncovered`. The slice paths SHALL be the implementer's and the Step 6c review's unioned changed paths, the backfill-written draft paths, and the prepared plan's archive destination and synced main specs. The order SHALL carry the prepared plan's owned staging paths unchanged, which include the paths of the implementer path set sent at Step 7. While `uncovered` holds a path, the coordinator SHALL keep the order unchanged, SHALL NOT send it, and SHALL return to Step 7 with a corrected-result request that names the uncovered path and spends one `step-7` attempt, because the order is a bound copy of the prepared plan and adding a path to it directly would break the archive worker's plan-consistency rule.

#### Scenario: Incomplete commit order

- **WHEN** the order's owned paths omit a path the implementer changed after a clean prepare-time coverage check
- **THEN** the coordinator does not send the order, keeps the order unchanged, and returns to Step 7 with a corrected-result request that names the uncovered path

#### Scenario: Complete commit order

- **WHEN** `verify` returns an empty `uncovered` for the order's owned paths
- **THEN** the coordinator continues the same archive worker with the `--direct-build-execute` order

### Requirement: An unavailable check does not block the order

When the coverage check returns verdict `n/a`, the coordinator SHALL print one conversation line naming the `reason` and SHALL send the order.

#### Scenario: Snapshot reference is n/a

- **WHEN** the coverage check returns verdict `n/a`
- **THEN** the coordinator prints one line naming the reason and sends the order

### Requirement: Both harnesses use the same coverage rule

The commit coverage rule SHALL live in harness-neutral route text and one shared tool, so that Claude Code and opencode apply the same check.

#### Scenario: Archive coordinator plan validation

- **WHEN** the archive coordinator validates a Direct Build plan on either harness
- **THEN** it continues the worker with the execute order only after the order covers the slice per `@sai/policies/slice-path-scope.md` § Commit coverage

### Requirement: Resumption retains slice references and original commit authorization

Same-conversation Direct Build resumption SHALL retain the initial `base_sha`, `slice_snapshot`, execute-order `order_snapshot`, the in-flight order with its state, and the consumed commit grants with their evidence. Opening a fresh no-commit-guard window SHALL replace only its window-local baseline, not immutable slice references. Resumption SHALL neither renew a consumed order nor authorize another commit.

#### Scenario: Human interruption opens a new guard window

- **WHEN** pending Direct Build work continues after a human turn
- **THEN** the coordinator uses a fresh window-local guard baseline while preserving the initial slice verification references and commit authorization state

### Requirement: Uncertain commit closure is verified before continuation

Before continuing an uncertain execute operation, the coordinator SHALL apply existing execute-order checks with the retained `order_snapshot` and verify the authorized commit against the retained order and repository evidence. A confirmed authorized commit SHALL have its reference and consumption recorded once; route closure SHALL still require acceptance of the archive result and remaining checks. A confirmed absent commit SHALL permit only pending work allowed by the existing no-effect check. Absence of a commit SHALL not authorize replay of a partially applied archive order. An inconclusive check SHALL leave execution stopped. The route SHALL never push.

#### Scenario: Authorized commit is confirmed

- **WHEN** repository evidence confirms that the retained authorized commit occurred
- **THEN** the coordinator records its reference and authorization consumption once and does not issue the consumed commit order again

#### Scenario: Commit is absent but archive effects exist

- **WHEN** the authorized commit is absent but the execute order has partial effects
- **THEN** the coordinator does not replay the order merely because no commit exists

#### Scenario: Execute outcome remains uncertain

- **WHEN** the existing checks cannot establish the execute operation's effects
- **THEN** execution remains stopped without a new order or renewed authorization

### Requirement: Direct Build checks commit coverage on the prepared plan before any execute order

After it reads the archive plan and before it sends any execute order, the Direct Build coordinator SHALL run the `verify` check of `sai/policies/slice-path-scope.md` § Commit coverage with `slice_snapshot`, the Step 8 slice paths, and the plan's `covering_paths` as the covering list. When `uncovered` is non-empty, the coordinator SHALL NOT send an execute order and SHALL NOT patch the plan by hand; it SHALL compute the plan again, SHALL spend one `step-7` attempt per repetition, and SHALL repeat the check on the new plan. An exhausted `step-7` budget SHALL escalate under `sai/policies/obstacle-escalation.md`.

#### Scenario: Prepared plan misses a slice path

- **WHEN** the prepare-time coverage check returns a non-empty `uncovered`
- **THEN** the coordinator sends no execute order, computes the plan again, and spends one `step-7` attempt

#### Scenario: Prepared plan covers the slice

- **WHEN** the prepare-time coverage check returns an empty `uncovered`
- **THEN** the coordinator continues to Step 8

### Requirement: Direct Build passes the implementer path set to the archive plan tool

At Step 7 the Direct Build coordinator SHALL run `sai/tools/archive-plan.js` itself, with no archive worker, passing the implementer path set as `--implementer-paths-file <path>`, a file in the run directory with one repository-relative path per line. The implementer path set SHALL be the first-seen union of the implementer's returned `changed_files` and the Step 6c review's kept created, edited, and deleted paths, deletions included. On the no-specs route the call SHALL add `--drafts-dir <transfer directory>`. A refusal SHALL stop the route with no dispatch and no mutation; a tool failure (exit 2) SHALL be an obstacle of `step-7`. When the implementer path set is missing from run state at Step 7 or at Step 8, the coordinator SHALL stop the route before the tool runs or before the continuation and SHALL escalate under `sai/policies/obstacle-escalation.md`; it MUST NOT rebuild the set from the git index.

#### Scenario: The plan receives the implementer path set

- **WHEN** the Direct Build coordinator reaches Step 7
- **THEN** it runs the plan tool with the implementer path file, including paths the implementer deleted and the Step 6c review's kept paths, and creates no archive worker

#### Scenario: Implementer path set lost from run state

- **WHEN** the implementer path set is missing from coordinator run state at Step 7 or Step 8, for example after a compaction
- **THEN** the coordinator stops the route before the tool run or the continuation and escalates under `obstacle-escalation.md` without reading the git index to rebuild the set

### Requirement: Each Direct Build stage ends with a temporary commit squashed into one final commit

Each Direct Build stage SHALL end with one local temporary commit made by the coordinator, once that stage's feedback rounds have closed. Stage one, the build and backfill stage, SHALL close with a temporary commit after its backfill execute order returns clean. Stage two, the expert stage, SHALL close with a temporary commit only when the expert changed at least one file. After archive, the coordinator SHALL squash the temporary commits and the archive result into one final commit. The archive worker SHALL NOT create any commit.

The coordinator SHALL make these commits through `sai/tools/direct-build-commit.js`, which treats every path as a literal pathspec and runs the project's commit hooks. `stage-commit` SHALL stage and commit exactly the stage's owned paths, pathspec-scoped and deletion-aware, never with an unscoped `-A`, `.`, or `-f`, and SHALL refuse, with nothing staged, a path the run's dirty baseline names. `squash-open` SHALL refuse, changing nothing, when HEAD differs from the expected head (the last temporary commit, or `base_sha` when none was made); otherwise it SHALL derive the owned paths from `git diff --name-only <base> <expect-head>` and the archive plan file (its archive destination, `owned_staging_paths`, and `already_staged_deletions`), set every other staged entry aside under `foreign-index-preservation.md`, and soft-reset to the base. `squash-commit` SHALL commit the message of the archive worker's accepted message report and give the foreign entries back; a failed commit SHALL leave the index and the open squash as they are and name `squash_from`.

#### Scenario: Build stage closes with a temporary commit

- **WHEN** the backfill execute order of a Direct Build run returns a clean result
- **THEN** the coordinator stages the run's owned paths and makes the stage-one temporary commit before it continues to the expert stage

#### Scenario: Expert stage that changes nothing makes no commit

- **WHEN** the expert agent of a Direct Build run changes no file
- **THEN** the coordinator makes no stage-two temporary commit

#### Scenario: Archive result is squashed into the final commit

- **WHEN** the archive worker returns a clean result for a Direct Build run
- **THEN** the coordinator squashes the temporary commits and the staged archive result into one final commit

#### Scenario: A moved HEAD stops the squash

- **WHEN** HEAD is not the last temporary commit when the final commit starts
- **THEN** `squash-open` refuses with `head-moved`, nothing changes, and the run reports the stop

#### Scenario: A dirty-baseline path refuses the temporary commit

- **WHEN** a stage's owned paths include a path that was dirty before the run started
- **THEN** `stage-commit` refuses with `dirty-baseline`, stages nothing, and the step's obstacle handles it
