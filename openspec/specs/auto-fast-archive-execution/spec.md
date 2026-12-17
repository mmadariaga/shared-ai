# auto-fast-archive-execution Specification

## Purpose
TBD - created by archiving change worker-owned-autofast-mutations. Update Purpose after archive.

## Requirements

### Requirement: Attribute archive execution to Direct Build

Direct Build (unattended) SHALL use the existing archive worker's read-only preparation followed by one validated CLI archive invocation, owned-path staging, and pre-authorized local commit continuation.

#### Scenario: Direct Build completes archive execution

- **WHEN** Direct Build reaches archive execution
- **THEN** the existing one-commit boundary remains unchanged and the archive worker uses the validated CLI archive order

### Requirement: Ordered archive mutations

When the order carries the no-specs draft section, authorized archive execution SHALL first materialize those drafts as the requirement "The archive execute order materializes the no-specs drafts before the archive move" states, before every step below; that materialization is the only way the worker creates `.openspec.yaml`. Authorized archive execution SHALL then, and only when the prepared plan recorded one or more `retired_capabilities`, re-check the declaration preconditions of the archive plan tool against the current files: the author veto, an unhonoured `retire_capabilities` value, unaccounted content in each emptied capability's published spec, and the metadata precondition that `.openspec.yaml` exists, parses, and carries `schema:`. If any of them blocks, the worker SHALL write nothing, SHALL NOT run the CLI archive, and SHALL return a closed `failed` result naming the blocking condition and its way forward; outside the draft materialization it MUST NEVER create `.openspec.yaml` and MUST NEVER author a `schema:` value. Otherwise it SHALL write the single key `retire_capabilities: true` into `openspec/changes/<name>/.openspec.yaml` by running `archive-plan.js declare` through the active command-execution tool using Bash or PowerShell 7, which writes it as a parse-verified replace-in-place, judging the skip, the veto, and the unhonoured value on the parsed YAML value rather than the literal text and never appending a second entry, and adding that file to `changed_files` when it was written; when the tool's re-parse finds that the file no longer parses or that `retire_capabilities` does not read back as the boolean `true`, the worker SHALL return a closed `failed` result that names the file it wrote and states the way forward: restore `openspec/changes/<name>/.openspec.yaml` with `git checkout HEAD -- openspec/changes/<name>/.openspec.yaml` when it is tracked or by hand when it is not before `sai-archive` is rerun, without running the CLI archive and without reverting the write itself. It SHALL then run exactly `openspec archive <name> --yes --json` as the sole synchronization-and-move primitive and SHALL parse its JSON result. After successful CLI completion, it SHALL stage exactly the prepared plan's `owned_staging_paths` with `archive-plan.js stage --plan-file <plan file>`, pathspec-scoped and deletion-aware (the plan already classified every approved path with deletion-aware trackedness and ignore checks), and create one local commit from staged state by passing the complete message on standard input to `git commit -F -` when eligible paths remain. Untracked ignored paths SHALL be omitted with a warning. Force-add and broad staging commands MUST NOT be used. With no recorded `retired_capabilities`, `.openspec.yaml` SHALL NOT be touched beyond the draft materialization, no retirement precondition re-check SHALL run, and a failure of the CLI invocation SHALL NOT revert a written declaration.

#### Scenario: A validated order executes once

- **WHEN** the coordinator forwards a validated order whose prepared plan recorded no retired capability and that carries no draft section
- **THEN** the worker does not touch `.openspec.yaml`, performs no retirement precondition re-check, runs the CLI archive first, then exact-path staging and at most one authorized local commit without pushing, amending, or staging unrelated files

#### Scenario: A validated order with a recorded retirement executes once

- **WHEN** the coordinator forwards a validated order whose prepared plan recorded one or more retired capabilities and every re-checked precondition passes
- **THEN** the worker writes the retirement declaration as a parse-verified replace-in-place, records the written path in `changed_files`, runs the CLI archive, then performs exact-path staging and at most one authorized local commit without pushing, amending, or staging unrelated files

#### Scenario: Mixed approved paths

- **WHEN** approved paths include tracked files, tracked deletions, untracked non-ignored files, and untracked ignored files
- **THEN** `archive-plan.js stage` stages the first three categories through the exact allowlist, the ignored files the plan omitted are reported with its `warning_lines`, and execution continues

#### Scenario: All approved paths are ignored

- **WHEN** every approved path is untracked and ignored
- **THEN** no path is force-added, the index remains empty, and no commit message or commit is created

### Requirement: Archive execution failure is explicit

The worker MUST stop after a failed CLI invocation, classification, staging operation, message-authoring operation, or commit operation, report the exact completed and uncompleted state with its failure class, and MUST NOT silently retry or continue to a later action. A CLI failure or invalid JSON MUST stop before staging and commit: the worker SHALL return `failed` with the exact error, verbatim, and end the order there, because recovery belongs to the coordinator. A failed order SHALL leave the state as it is for the coordinator to verify. A successful execution SHALL consume the order, and any later execute continuation or replacement SHALL be rejected without mutation. The worker SHALL accept a new execute order only after an order that failed before its first mutation; the coordinator issues one under the Execute orders rule of `sai/commands/explore/direct-build-coordinator.md`, and it SHALL be validated like the first.

#### Scenario: CLI archive failure stops the order

- **WHEN** the CLI exits unsuccessfully or emits invalid JSON
- **THEN** the worker returns a closed failure carrying the exact CLI error verbatim and performs no staging, message authoring, retry, or commit

#### Scenario: Non-ignore staging failure

- **WHEN** classification or exact-path staging fails for a reason other than an ignored untracked path
- **THEN** execution terminates without retrying, authoring a message, or creating a commit

#### Scenario: A new order follows a failure before the first mutation

- **WHEN** an execute order failed before its first mutation and the coordinator issues a new order under its Execute orders rule
- **THEN** the worker validates the new order like the first and executes it

### Requirement: The execute continuation verify carries allow_commit

The Direct Build (unattended) archive execute continuation is the only dispatch in the system that carries `allow_commit`: its guard window's verify SHALL run with `--allow-commit`, because the validated closed execution order contains the one pre-authorized local commit. The flag SHALL never be persisted, SHALL never travel as an envelope key, and SHALL be carried by no other dispatch.

#### Scenario: the pre-authorized local commit passes its window

- **WHEN** the execute continuation's validated closed order performs the one pre-authorized local commit inside its window
- **THEN** the window's verify runs with `--allow-commit` and resolves verdict `allowed`
- **AND** the flag is consumed for that window only and never persisted

### Requirement: The retirement declaration SHALL be a named member of the closed execution order

The closed Direct Build (unattended) archive execution order SHALL enumerate the conditional `retire_capabilities` retirement declaration and the capabilities it retires alongside the resolved change name, the exact date-prefixed archive destination, the exact owned staging paths, and the one pre-authorized local commit action. Because the declaration is a named member of that enumeration, the worker validating its own order SHALL accept step 0 as authorized content rather than rejecting the order as altered or writing without authorization. When the pre-flight refused the declaration, the worker SHALL return the refusal instead of a plan and no execution continuation SHALL be sent.

#### Scenario: An order carrying the declaration is not an altered order

- **WHEN** the worker validates a closed Direct Build archive order whose prepared plan recorded one or more retired capabilities
- **THEN** it accepts the retirement declaration as authorized content of the order and neither rejects the order as altered nor writes without authorization

### Requirement: The Direct Build commit body and terminal summary SHALL name every retired capability id

When the prepared plan recorded one or more `retired_capabilities` and a commit is actually
created under the already-consumed Direct Build (unattended) commit authorization, the authored
message SHALL name every retired capability id on its own line in the message **body** and never
in the subject: the subject SHALL stay exactly what the commit-message rules derive from the
staged state, so the Conventional Commits format is unchanged. The two conditions SHALL be
independent — a recorded retirement with no commit, whether because the empty-index guard fired or
because an earlier terminal stop occurred, SHALL produce no body line, and a commit with no
recorded retirement SHALL produce none either. The rule SHALL add no extra commit and no second
write, and the prohibition on amending, pushing, force-pushing, and asking for a second commit
SHALL remain in force. Whenever the prepared plan recorded one or more `retired_capabilities`, the
terminal summary of the execute continuation SHALL name every retired capability id, exactly as
the prepare stretch's summary does, as report text only: it SHALL carry no options, accept no
answer, and SHALL NOT block the run. With an empty `retired_capabilities` set, no such line SHALL
appear.

#### Scenario: An unattended commit records the retired ids

- **WHEN** an authorized Direct Build archive order whose prepared plan recorded retired capabilities passes the empty-index guard and creates its one local commit
- **THEN** the commit message body names every retired capability id on its own line, the subject is unchanged, and no amend or push occurs

#### Scenario: An empty index after a retirement emits no body line

- **WHEN** the prepared plan recorded a retirement but the empty-index guard prevents the commit
- **THEN** no message is authored and no retired-capability body line exists, while the terminal summary still names every retired capability id

#### Scenario: No recorded retirement leaves the report unchanged

- **WHEN** an authorized Direct Build archive order whose prepared plan recorded no retired capability completes
- **THEN** neither the commit message body nor the terminal summary carries a retired-capability line

### Requirement: Archive worker uses the active command-execution tool in Direct Build execution

In the Direct Build execution continuation, `sai/commands/archive/worker.md` SHALL state that the worker holds no Write or Edit tool and SHALL use the active command-execution tool with Bash or PowerShell 7. The worker SHALL perform the CLI archive invocation, exact-path staging, and one local commit by passing the complete message on standard input to `git commit -F -`. When no supported command-execution tool is available, it SHALL return a closed `failed` result before the first mutation rather than simulating a write through another channel.

#### Scenario: Direct Build execution uses the active supported shell

- **WHEN** the archive worker executes its validated Direct Build order with Bash or PowerShell 7 available
- **THEN** the CLI invocation, staging, and authorized local commit use that command-execution tool and no Write or Edit call is attempted

#### Scenario: No supported shell is available during Direct Build execution

- **WHEN** neither Bash nor PowerShell 7 is available in the Direct Build execution continuation
- **THEN** the worker returns a closed `failed` result and performs no mutation through another channel

### Requirement: The Direct Build archive commit SHALL carry the archived change's closing lines

When the Direct Build archive execution creates its one local commit, the worker SHALL add the closing lines that `sai/policies/commit-rules.md` § Closing Lines defines for the archived change. They SHALL follow the retired-capability body lines and come before the complete message is passed to `git commit -F -`. The worker's rule SHALL add no extra commit, no amend by the worker, and no push.

After the worker's clean `completed` result and the final commit, the coordinator SHALL run `archive-plan.js footer --amend` with the archive plan's `closing_line`, which compares the last non-empty line of the final commit's message with that line and amends the same local commit's message itself when the line is missing, appears earlier but not last, or sits beside another `Closes` line; an additional `Closes` line SHALL be kept above the plan's line. The coordinator SHALL accept `present` and `amended` and SHALL NOT run `git commit --amend` itself. The amendment SHALL stage nothing, SHALL never create a second commit, SHALL never push, and a `failed` answer SHALL stop the run before publication.

#### Scenario: Direct Build archive commit closes the backlog origin

- **WHEN** the Direct Build archive execution commits a change whose archived `.openspec.yaml` carries a GitHub `backlog_origin`
- **THEN** the single local commit message carries one `Closes owner/repo#N` line for that origin

#### Scenario: No origin adds no closing line

- **WHEN** the archived change has no `backlog_origin`
- **THEN** the Direct Build archive commit carries no closing line

#### Scenario: A missing footer is amended on the same commit

- **WHEN** the archive worker returned a clean `completed` result and the commit message lacks the plan's `closing_line`
- **THEN** the footer tool appends the line, amends that same local commit's message, and answers `amended`, and the coordinator reports the amended short SHA

#### Scenario: A moved or additional footer is corrected

- **WHEN** the plan's line appears earlier but not last, or the message also carries a `Closes` line for another issue
- **THEN** the footer tool keeps the other line, puts the plan's line last, and amends the same local commit, and the coordinator reports the corrected deviation

#### Scenario: A failed amendment stops the run before publication

- **WHEN** the footer tool answers `failed` for the final commit's message
- **THEN** the commit stays as it is, the run reports the affected commit, and it stops before publication

### Requirement: The Direct Build archive commit excludes foreign index entries

The archive worker SHALL follow `sai/policies/foreign-index-preservation.md` for the Direct Build (unattended) index. In an authorized execute order, before it stages the eligible paths, it SHALL first restore a pending foreign-index record left by an earlier order, ending the order when that restore stops, and SHALL then set aside the foreign entries, using the exact owned staging paths as the owned paths. The archive commit SHALL therefore contain only the slice's owned paths, including an owned path that was staged before the slice. After the commit step, whether a commit was created or staging left the index empty, the worker SHALL restore the foreign entries; a restore that stops SHALL be reported in the summary with its exact paths, and the record SHALL stay for recovery.

#### Scenario: Foreign entries are kept out of the archive commit

- **WHEN** the index holds foreign entries staged before the slice and the execute order reaches staging
- **THEN** the worker sets the foreign entries aside before staging, commits only the owned paths, and restores the foreign entries after the commit

#### Scenario: A pending record from an earlier order

- **WHEN** an execute order begins its staging and a foreign-index record from an earlier order exists
- **THEN** the worker restores that record first, and ends the order when that restore stops

#### Scenario: The restore after the commit stops

- **WHEN** a foreign entry no longer matches its record at the restore after the commit step
- **THEN** the worker restores nothing, reports the exact differing paths in the summary, and leaves the record for recovery

### Requirement: Direct Build preparation lists the implementer path set as owned staging paths

The archive plan's owned staging paths SHALL be only the archive's own `openspec/` paths and every path of the implementer path set. A path of that set whose deletion is already staged SHALL be listed in `already_staged_deletions`, SHALL NOT be added again at staging, and SHALL stay in the commit. Every other staged entry SHALL stay foreign under `sai/policies/foreign-index-preservation.md`.

#### Scenario: Implementer deleted a path

- **WHEN** the implementer path set holds a path whose deletion is already staged
- **THEN** the plan lists that path in `already_staged_deletions`, staging does not add it again, and the commit records the deletion

#### Scenario: Staged entry outside the implementer path set

- **WHEN** the index holds a staged entry that is neither an archive `openspec/` path nor a path of the implementer path set
- **THEN** the plan does not list it as owned and the entry stays foreign

### Requirement: The archive execute order materializes the no-specs drafts before the archive move

A Direct Build execute order that carries a draft section SHALL be valid only when the section has the shape and destinations of "The no-specs draft section travels in the execute order". Before any other mutation, the worker SHALL run `validate-backfill-drafts.js check --fingerprint` with the accepted fingerprint and, when it holds, SHALL run `subagent-reports.js materialize` for each reference and add both destinations to `changed_files`. A changed fingerprint SHALL write nothing and return `failed` naming the fingerprint check. A failed materialization SHALL stop the order before `openspec archive` and the commit and SHALL return `failed` naming each destination already written, which stays uncommitted. The commit paths SHALL be the archived copies of the drafts, never their pre-move destinations.

#### Scenario: Drafts materialize before archive

- **WHEN** the execute order carries the draft section and the fingerprint check holds
- **THEN** the worker materializes both drafts byte for byte, then runs `openspec archive` and the pre-authorized commit with the archived copies among the staged paths

#### Scenario: A changed fingerprint stops the order

- **WHEN** the fingerprint check reports changed inputs
- **THEN** the worker writes nothing, runs no archive or commit, and returns `failed` naming the fingerprint check

#### Scenario: A failed materialization stops before archive

- **WHEN** one materialization fails after another destination was written
- **THEN** the worker runs no archive and no commit and returns `failed` naming the destination already written

### Requirement: The archive worker validates a recomputed plan before any mutation

The Direct Build archive worker SHALL be created only at Step 8 and SHALL receive one `--direct-build-execute` closed order holding, in order, the change name, `plan_fingerprint: <fingerprint>`, the `--implementer-paths` section with one repository-relative path per line, and on the no-specs route the `--drafts` section. The order SHALL carry no path or action of its own. Before any mutation the worker SHALL validate that the order is complete, duplicate-free, still pending, and in that shape, SHALL run `sai/tools/archive-plan.js` read-only with the order's inputs, and SHALL accept the order only when that plan is not a refusal and its `plan_fingerprint` equals the order's. A refusal, a different fingerprint, or a reordered, foreign, already-executed, or otherwise altered order SHALL return a closed `failed` result, executing nothing. The worker SHALL keep the validated plan as worker state and take the destination, owned staging paths, already staged deletions, omitted ignored paths, retirement declaration, and commit message lines from it.

#### Scenario: A matching fingerprint authorizes the order

- **WHEN** the worker's recomputed plan is not refused and its fingerprint equals the order's
- **THEN** the worker executes the order with the paths and lines of that plan

#### Scenario: A changed fingerprint rejects the order

- **WHEN** the worker's recomputed plan has a different fingerprint, for example because the date or the index changed
- **THEN** the worker returns `failed` naming the mismatch and executes nothing

### Requirement: The no-specs draft section travels in the execute order

On the no-specs Direct Build route, the execute order SHALL carry a `--drafts` marker line after the implementer path set, followed by the draft section printed by `validate-backfill-drafts.js order --target archive`: the transfer directory, the accepted fingerprint, and one `{path, sha256, destination}` reference per draft. The section SHALL name exactly `openspec/changes/{name}/.openspec.yaml` and `openspec/changes/{name}/proposal.md`, each once; a section with any other destination SHALL be an altered envelope that returns `failed` and executes nothing. The plan tool SHALL read the drafts through `--drafts-dir` in place of the missing change files, and the plan's covering list SHALL include the change directory that holds both draft destinations.

#### Scenario: An execute order with a valid draft section

- **WHEN** the execute order carries a `--drafts` section naming the two allowed destinations
- **THEN** the worker recomputes the plan with the drafts directory and proceeds when its fingerprint matches

#### Scenario: A draft section with a foreign destination

- **WHEN** the `--drafts` section names a destination other than `.openspec.yaml` or `proposal.md` of the change
- **THEN** the worker returns `failed` and executes nothing
