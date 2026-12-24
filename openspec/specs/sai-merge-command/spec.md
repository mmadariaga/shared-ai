# sai-merge-command Specification

## Purpose

Defines the `/sai-merge` routed command: pre-merge environment guards, the method and recency-ordered branch selection, the coordinator-only git mutation surface with a worker limited to resolution content writes, the method-aware side mapping, contextual conflict analysis inside one confirmed global strategy, the fast-track-gated runtime resolution scope, the bounded three-round verification loop, the incremental ADR/DDR collision pass, and explicit finalization authorization.

## Requirements

### Requirement: Every merge stops before its commit

The coordinator SHALL launch the `merge` method with `git merge --no-ff --no-commit <source_ref>` where `source_ref` is the full `ref` of a picked preflight candidate, `refs/heads/<name>` for an unprefixed free-text or argument entry, and `refs/remotes/origin/<name>` for an `origin/<name>` entry. Clean and conflicted merges SHALL stop before committing so the existing collision, review, verification, and staging checks applicable to the route precede automatic local finalization under command-local authorization. A fast-forward SHALL never occur.

#### Scenario: Clean merge waits for authorization

- **WHEN** a merge completes without conflicts
- **THEN** the merge remains in progress with its result staged, the collision pass runs, and the coordinator commits automatically under invocation authorization without asking a finalization question

#### Scenario: Free-text source launches via exact ref

- **WHEN** a validated free-text entry resolves to its exact `source_ref`
- **THEN** the merge launches with that ref and stops before commit for the applicable checks and automatic coordinator finalization

### Requirement: Method-aware side mapping

The worker SHALL map git stages to branches by method: for `merge`, stage 2 (`--ours`) is the current branch and stage 3 the selected branch; for `rebase` and `rebase-squash`, stage 2 is the selected branch and stage 3 the current branch's replayed commit. A whole-side choice SHALL use `git checkout --ours|--theirs -- <path>` for an existing side and `git rm -- <path>` for deletion. Alternatives SHALL be described by branch and behavior, never by stage token.

#### Scenario: Rebase keeps the user's chosen branch

- **WHEN** during a rebase the chosen resolution keeps the current branch's version of a whole file
- **THEN** the worker runs `git checkout --theirs -- <path>`, which materializes the current branch's version

### Requirement: Runtime resolution scope gate

Resolution scope SHALL always include every affected conflicted file in every mode. The worker and coordinator SHALL NOT offer partial-scope choices, derive eligible scope options, ask a scope-selection question, or defer files because of a selected scope.

#### Scenario: Absent conflict categories are omitted

- **WHEN** a conflicted integration contains only code conflicts
- **THEN** every affected code file is included in resolution without a scope question or artifacts-only choice

#### Scenario: Mixed categories use full scope

- **WHEN** the affected conflict set includes specs, ADR/DDR records, and code
- **THEN** the strategy and complete resolution payload cover every affected file without partial-scope options or deferred-scope entries

### Requirement: Incremental ADR/DDR collision pass

The system SHALL run the ADR/DDR collision pass on the final integration state using only source-introduced records that survive in it. The coordinator SHALL capture `target_sha`, `source_sha`, `merge_base`, and the added-only source record inventory before the launch (`merge.js provenance`) and forward them unchanged. The source inventory SHALL include bare and alphabetically suffixed ADR/DDR record filenames while excluding indexes, renames, and copies. Candidate keys SHALL be `(family, numeric prefix)`, compared only against final-state bare and suffixed records; references SHALL be repaired only for affected family-aware identifiers. `merge.js collision` SHALL compute the whole repair plan: it SHALL reconcile each source-introduced record (kept at its path, renamed as git's rename detection pairs it, or dropped), repair only a group that the current branch contributes one of its records to, date each record of a colliding group from the captured shas, and return the renames with their new filename, H1, and index label and every reference update. It SHALL return `not-applicable` while a rebase is in progress and when the source introduces no surviving record. The integrator SHALL apply that plan with `git mv` and by editing the reference lines it lists, before the review, and SHALL report the plan's escalations without changing them. A reference or record the plan cannot settle (an ambiguous or orphan reference, a delete/modify record, an undated record) SHALL be an escalation that is reported and never modified, rather than an approximate repair.

#### Scenario: Numeric collision repaired

- **WHEN** two `0010-*.md` records coexist in the final state, one added on each side since the merge base
- **THEN** the older becomes `0010a-…md`, the newer `0010b-…md` by introduction date, and links, relationship tokens, index metadata, and OpenSpec mentions follow the suffixed identifiers

#### Scenario: Empty frontier skips the pass

- **WHEN** no source-introduced record survives, or neither ADR nor DDR directory exists
- **THEN** the applicability is `not-applicable` and no collision work is rendered

#### Scenario: Unrelated historical collisions remain untouched

- **WHEN** a final-state collision key is absent from the source frontier
- **THEN** the plan does not inspect, rename, or search references for that group

#### Scenario: Orphan reference is reported, never invented

- **WHEN** an affected reference matches no file after renaming
- **THEN** it is reported as an orphan and left unmodified

#### Scenario: Suffixed introductions remain applicable

- **WHEN** the source introduces `docs/adr/0011a-new.md` or `docs/ddr/0011aa-new.md`
- **THEN** that record remains in the source frontier and is compared against final-state records of the same family and numeric prefix

#### Scenario: A renamed record survives at its resolved path

- **WHEN** an introduced record is missing at its captured path in the final state and git's rename detection pairs it with a record at another path
- **THEN** the plan keeps that record at its resolved path, and a record with no such pairing is dropped from the frontier

#### Scenario: Undated record escalates

- **WHEN** a record of a colliding group has no introduction in the captured history
- **THEN** the plan reports an `undated` escalation and leaves that group unchanged

#### Scenario: Rebase in progress defers the pass

- **WHEN** `merge.js collision` runs while a rebase is in progress
- **THEN** it answers `not-applicable` and the pass runs once the rebase has finished

### Requirement: Informative merge finalization message
The system SHALL compose the merge finalization commit with the subject as today within 50 characters followed by a body listing every contained commit in `merge_base..source_sha`, enumerated with `git log --reverse --format=%s` in chronological order, one `- <first line>` body line per commit, literal with no reformat, translation, or hash, all commits with no truncation, with a blank line between subject and list and each bullet kept on one line even past 72 characters with no rewrap or trim.

#### Scenario: Multiple contained commits listed
- **WHEN** the merge range contains more than one commit
- **THEN** the body lists every first line as its own bullet in chronological order with no truncation

#### Scenario: Empty range yields subject alone
- **WHEN** the merge range contains no new commit
- **THEN** the commit carries the subject alone with no list

#### Scenario: Single commit still yields one bullet
- **WHEN** the merge range contains exactly one commit
- **THEN** the body carries one bullet and the line is never folded into the subject

#### Scenario: Resolution changes no bullets
- **WHEN** conflict resolution completes before finalization
- **THEN** the list still reflects only the contained commits

### Requirement: Informative squash creation message
The system SHALL compose the `rebase-squash` squash commit with the same informative format, listing every squashed commit in `merge_base..HEAD` with the identical subject, enumeration, literal, ordering, no-truncation, blank-line, and one-line bullet rules, while plain rebase and a finished rebase with nothing staged SHALL carry no list.

#### Scenario: Squash lists current-branch uniques
- **WHEN** `rebase-squash` unifies the current-branch uniques before rebasing
- **THEN** the squash commit body lists every unique first line in chronological order

#### Scenario: Plain rebase carries no list
- **WHEN** the method is plain rebase or a finished rebase has nothing staged
- **THEN** no inventory list applies

### Requirement: Deterministic merge mechanical evidence

The merge workflow SHALL obtain mechanical preflight, provenance, conflict, verification, collision, duplicate, and closing status facts through `sai/tools/merge.js`, and the coordinator and the worker SHALL collect them. Fact receipts SHALL identify their version, action, outcome, dependencies, captured state, and data. Results SHALL distinguish successful collection, failed assertions, and explicit non-applicability. Mechanical evidence SHALL NOT select semantic intentions, authorize mutations, replace independent review, or alter existing gates and correction budgets. The containment indicators of a conflict snapshot are evidence for the integrator's commit-intent decisions and SHALL NOT decide them. A tool whose output is large SHALL write it to a record file and print a JSON summary with the record's path and hash: `conflicts` and `verify` through `--record`, and `bundle` through `--out`. The preflight data SHALL include `worktree_id`: the first 16 hexadecimal characters of the sha256 of the worktree's top-level path from `git rev-parse --show-toplevel`, resolved to its native real path, with `/` separators and, on Windows, lowercased, so the same folder yields the same `worktree_id` whatever its letter case or separators and two worktrees yield different values.

#### Scenario: Preflight facts are collected together

- **WHEN** the coordinator enters the preflight stage
- **THEN** one engine call returns the `worktree_id`, dirty paths, merge and rebase guards, the current branch, and the authoritative candidates not merged into `HEAD` (local branches, the current branch's upstream, and each remote's default branch, each with name and full `ref`) sorted by full committer timestamp descending and exact branch name ascending

#### Scenario: Captured launch provenance remains historical

- **WHEN** the coordinator validates the selected exact source ref and prepares to launch integration
- **THEN** it captures and validates provenance before launch or squash, recollects stale launch facts, and forwards the original captured SHAs and receipt unchanged after launch

#### Scenario: Mechanical evidence does not authorize a resolution

- **WHEN** an engine result establishes a repository fact
- **THEN** semantic decisions remain worker responsibilities, and approval, lifecycle validation, independent review, unrelated-change protection, HEAD checks, and Git mutations remain coordinator or worker responsibilities under the command's authority

#### Scenario: Collection errors remain failures

- **WHEN** mechanical evidence is missing, malformed, incomplete, or cannot be collected
- **THEN** the workflow reports the failure rather than inferring success or treating non-applicability as a passed test

#### Scenario: Worktree identity ignores path spelling

- **WHEN** the preflight runs on Windows for one worktree whose path is written with different letter case or with `\` instead of `/` separators
- **THEN** every run returns the same 16-character hexadecimal `worktree_id`

#### Scenario: Two worktrees get different identities

- **WHEN** the preflight runs in two worktrees of the same repository
- **THEN** the two `worktree_id` values differ

### Requirement: Protected merge snapshots and external records

The integrator SHALL capture the conflict record of each stop with `merge.js conflicts --record` before its first write to a conflicted file, including Git-combined content, ordered marker byte ranges, file modes, stage blob identifiers, and unrelated-content inventory. Snapshot and receipt records SHALL use unique external paths outside the target repository, SHALL NOT overwrite existing records, and SHALL remain available by exact reference and checksum through continuation, replacement, and closure. These records SHALL NOT enter the repository changed-files union or staging set, and a record of a later stop SHALL NOT replace the protection evidence of an earlier one.

#### Scenario: Snapshot captures automatic combinations

- **WHEN** Git combines non-conflicting content from both branches around conflict regions
- **THEN** the pre-write conflict record retains that combined working content as the reference for the stop

#### Scenario: External evidence cannot silently change

- **WHEN** a referenced record is missing or its bytes do not match the retained checksum
- **THEN** the workflow stops before writing, staging, or finalizing instead of overwriting or reconstructing the record

#### Scenario: Validation inputs stay outside the repository

- **WHEN** the coordinator stores the receipts and the worker's reports of a stop
- **THEN** it uses unique external files, retains their exact references and hashes, and excludes them from the changed-files union and the staging set

#### Scenario: Verification correction has explicit boundaries

- **WHEN** the integrator corrects a finding after the stop was staged
- **THEN** it stages only the corrected files, lists each of them in its report, and the conflict record of the stop still bounds the regions it may change

#### Scenario: Incorrect writes do not redefine protection

- **WHEN** the reviewer finds a defect in an earlier write of the integrator
- **THEN** the correction keeps the original conflict record as the reference and does not capture the incorrect write as a new baseline

### Requirement: Reproducible merge efficiency evidence

The mechanical comparison SHALL compare equivalent preflight facts against the same unchanged fixture, report model-facing collection calls separately from internal subprocesses, and identify the retained instruction-volume baseline by exact revision, source path, checksum, and byte count. Measurement documentation SHALL distinguish observed mechanical and instruction-volume results from unmeasured full-runtime latency and SHALL provide a paired runtime protocol for Claude Code and opencode that keeps models and configuration constant, separates automatic time from human waiting and test time, and checks correct resolution and preserved guarantees. No sub-five-minute threshold or attribution of all time outside tools to the model SHALL be inferred from the mechanical comparison.

#### Scenario: Committing does not move the measurement baseline

- **WHEN** the comparison runs after committing the implementation or in a shallow checkout
- **THEN** its before-side instruction volume comes from the retained revision-identified fixture rather than moving HEAD or unavailable historical objects

#### Scenario: Boundary reductions do not imply latency gains

- **WHEN** fewer collection calls or smaller initial instruction disclosure are measured
- **THEN** the report limits its conclusion to those observed metrics and identifies full-runtime latency as unmeasured until equivalent paired traces exist

#### Scenario: Runtime comparison preserves configuration

- **WHEN** a full-runtime comparison follows the documented protocol
- **THEN** paired cases retain equivalent repository and model configuration, record human waiting and tool and test intervals separately, and verify correct resolution and preserved guarantees on both harnesses

### Requirement: Provenance capture validates the exact source ref

The merge tool's `provenance` action SHALL check the source ref's format, its existence, and its commit before capturing the merge provenance, in one call. The accepted format SHALL be a full branch ref, `refs/heads/<name>` or `refs/remotes/<remote>/<name>` under any remote. A ref that fails any check SHALL produce no provenance receipt.

#### Scenario: Missing ref produces no receipt

- **WHEN** `provenance` receives a well-formed ref that does not exist
- **THEN** the call fails and the coordinator closes the run with the branch-failure text without launching

#### Scenario: Remote default branch is accepted

- **WHEN** `provenance` receives an existing `refs/remotes/origin/main` for a merge
- **THEN** the call captures the provenance without a format error

### Requirement: Role-split efficiency comparison

The merge efficiency documentation SHALL compare the same scenario before and after the role split in model turns, tool calls, and tokens per run, and SHALL treat minutes as context only. It SHALL label the after column as derived from the contract and SHALL mark every figure without an observed after-run as unmeasured.

#### Scenario: Contract-derived figures are not presented as observed

- **WHEN** the comparison reports the after-side worker stretches and merge-tool calls with no traced after-run
- **THEN** it identifies them as contract-derived and reports the after-side token counts as unmeasured

### Requirement: Not-runnable test command outcome

When a command fails to start `verify` SHALL return a non-applicable `verification_result: unavailable` with `unavailable_reason: not-runnable` and a reason in `detail`. The coordinator SHALL finalize without asking, reporting why verification was unavailable. A command that started and exited non-zero SHALL remain `failed`.

#### Scenario: Unknown command is not runnable

- **WHEN** the test command is missing
- **THEN** `verify` exits 0 with `verification_result: unavailable`, `unavailable_reason: not-runnable` and non-empty `detail`

#### Scenario: Started command that fails stays a test failure

- **WHEN** the command starts and tests fail
- **THEN** the result is `failed` and the failures enter classification

#### Scenario: Not-runnable result uses no round

- **WHEN** verification returns `not-runnable`
- **THEN** no correction or obstacle starts and finalization proceeds

### Requirement: Merge runs unattended from its arguments

`/sai-merge` SHALL run as one goal-driven coordinator, `sai/commands/merge/coordinator.md`, whose invocation is `/sai-merge [<branch>] [--rebase|--squash]`. It SHALL ask only at the start (the branch when no branch argument is given, the method when no method option is given, and autostash when a rebase or squash needs it) and on escalation, and SHALL run unattended otherwise. Without a method option the method SHALL be asked at the start, with a merge when no native picker is available; `--rebase` SHALL replay the current branch onto the named branch, and `--squash` SHALL first turn the current branch's own commits since the merge base into one local commit and then rebase it; `--squash` SHALL win when both options are given. A second branch or any other option, `--fast-track` included, SHALL end the run with `Cannot start /sai-merge: {the cause}. Usage: /sai-merge [<branch>] [--rebase|--squash]` before anything is written. The run SHALL ask no working-language or strategy question, its only start questions SHALL be the branch, method, and autostash questions, and its closing report SHALL use the language of the chat. The coordinator's Goal, `docs/commands/sai-merge.md`, the `/sai-merge` row of `docs/on-demand-commands.md`, the Claude Code and opencode `sai-merge.md` wrapper descriptions, and the merge section of `AGENTS.md` SHALL state this same rule and SHALL NOT describe the command as running with no human in the loop.

#### Scenario: Both method options select the squash

- **WHEN** `/sai-merge feature --rebase --squash` is invoked
- **THEN** the run squashes the current branch's own commits into one local commit and rebases it onto `feature`

#### Scenario: Unknown option ends the run before any write

- **WHEN** the arguments carry an option other than `--rebase` or `--squash`, `--fast-track` included
- **THEN** the run prints the usage line with the cause and writes nothing

#### Scenario: Every description states when the command asks

- **WHEN** the coordinator's Goal, the command documentation, the on-demand command table, either harness's wrapper description, or the merge section of `AGENTS.md` is read
- **THEN** it says the command asks only at the start (branch, method, autostash) and on escalation, and none of them claims no human in the loop

### Requirement: Merge start guards

After `merge.js preflight` the coordinator SHALL probe `merge-open` for an active operation or named branch before applying fresh-run guards. Only a matching live `merge-run@2` or its recovered run directory in this worktree SHALL resume, including pending work after rebase. Ownership lookup SHALL check `merge-{worktree_id}-{branch}` for branches pointing to the integrated commit without creating a run. Other operations including `legacy` (`merge-run@1`) SHALL remain untouched with the reason and known owner reported. For fresh runs use the picked full ref, mapping text `origin/<rest>` to `refs/remotes/origin/<rest>` and other names to `refs/heads/<name>` without fetching. Staged paths SHALL stop launch and be named. Unstaged changes SHALL NOT stop a merge; declining required autostash or lacking its picker SHALL stop a rebase or squash before mutation. A provenance error SHALL stop with its cause. Only without pending work SHALL an already integrated source close unchanged.

#### Scenario: Foreign operation is never touched

- **WHEN** a merge or rebase is in progress that no recorded `/sai-merge` run of the named branch owns
- **THEN** the run explains why it stops, names the branch of the recorded run when one owns it, and changes nothing

#### Scenario: Legacy run is not resumed

- **WHEN** a merge or rebase is in progress and its only stored run is a `merge-run@1` run of the previous version
- **THEN** `merge-open` answers `legacy`, the run states that the run is not resumed, and the operation stays in progress untouched

#### Scenario: Staged content stops the run

- **WHEN** the preflight reports a staged path before the launch
- **THEN** the run ends naming the staged paths and launches nothing

#### Scenario: Already integrated branch closes with no changes

- **WHEN** the named branch's head is already an ancestor of `HEAD` and no interrupted run is pending
- **THEN** the run closes with no changes and says so

#### Scenario: Run under another worktree's key is not resumed

- **WHEN** a rebase is in progress in a worktree and the only stored run for the branch is under a key with a different `worktree_id`, or under the earlier `merge-{branch}` key
- **THEN** no recorded run owns the operation, so the run stops with its existing message and changes nothing

### Requirement: Escalation when commit intent cannot decide

When the integrator's report lists an escalation because commit intent cannot decide between two sides, the coordinator SHALL decide nothing by itself and SHALL escalate at once, without spending an attempt, through the native picker with options it writes: at least resolving for the current branch's behavior, resolving for the selected branch's behavior, leaving the operation in progress without finalizing, and aborting it with `git merge --abort` or `git rebase --abort`. The run SHALL abort only when the user chose that option. A chosen resolution SHALL be sent to the integrator in one message as the decision for those conflicts. A whole-side-only conflict that commit intent cannot decide SHALL follow the same escalation.

#### Scenario: Abort happens only on explicit choice

- **WHEN** an escalation is answered with the option that leaves the operation in progress
- **THEN** the merge or rebase stays in progress, nothing is aborted, and the run closes with its report

#### Scenario: The user's answer is written by the resolve step

- **WHEN** the user chooses a side for an escalated conflict
- **THEN** the coordinator sends the integrator that decision in one message, and the integrator writes it as given

### Requirement: Merge obstacles and escalation

Obstacles SHALL include rejected resolutions, unreadable, invalid or failed reports, silent or drifting workers and blocking tool errors, but not failing tests or unavailable verification. A failed report SHALL name the blocker and path. The first invalid report SHALL get a corrected instruction and a second consecutive invalid report SHALL trigger replacement. The coordinator SHALL emit `attempt` before each of three different approaches, then escalate with progress, cause, attempts and options to leave untouched or abort an active operation. Dismissal SHALL close `escalated` without aborting.

#### Scenario: Exhausted budget escalates

- **WHEN** the third attempt on an obstacle fails
- **THEN** the coordinator escalates through the native picker instead of making a fourth attempt

#### Scenario: A failed worker report is an obstacle of its step

- **WHEN** the merge worker returns a validated `failed` report for a `resolve` step
- **THEN** the coordinator handles it as an obstacle of that stop, spending one attempt, instead of treating it as a planned stop

### Requirement: Command-local authority of a merge run

Invocation SHALL authorize only launch (including squash and accepted autostash), whole-side checkout or staging an owned deletion with `git rm`, staging owned changes, ADR/DDR repairs and `git mv`, merge or squash commit, rebase continuation and one additional post-rebase commit for all staged corrections and repairs. No staged corrections means no extra commit. The run SHALL never push, amend, force, bypass hooks, manipulate stashes, change git config or abort without user choice. It SHALL preserve unrelated changes and stop on unrelated staged content. Commit messages SHALL use `git commit -F <file>` in the run directory.

#### Scenario: Nothing is pushed

- **WHEN** a run finalizes a merge or rebase
- **THEN** every commit and `rebase --continue` stays local and no push is run

### Requirement: Merge closing report

The run SHALL close after finalization, an already integrated source without pending work, a user stop or abort, or dismissal. Report in chat language: method, branches, resulting `HEAD`, each commit subject, prediction versus stops or unavailability, per-file decisions, review judgments and pending findings, collisions and escalations, assumptions, options and answers, flaky and persistent failures without assigning origin or why verification was unavailable. Changed branches SHALL include the pre-launch `HEAD` and restore command. Warn when `upstream.force_push_needed` or stash recovery applies. Only finalized integrations SHALL end with `Merge done.`.

#### Scenario: Restore command for a changed branch

- **WHEN** a run created a merge commit on the current branch
- **THEN** the closing report names the pre-launch `HEAD` and `git reset --hard <that sha>`

#### Scenario: Force-push notice after rewriting published commits

- **WHEN** a rebase rewrote commits the current branch's upstream already holds
- **THEN** the closing report says that the next push needs a force push

#### Scenario: Kept stash is named with its restore command

- **WHEN** the stash reference after the rebase differs from the one recorded before the launch
- **THEN** the closing report names the stash entry that stays and `git stash pop`

#### Scenario: Shortcut decisions are reported

- **WHEN** a conflict was decided by an escalation answer the user gave
- **THEN** the closing report lists that decision with the answer the user chose

#### Scenario: Introduced duplicate blocks are reported

- **WHEN** the final-tree review judged one or more introduced duplicate blocks
- **THEN** the closing report lists each block with its `path:line` occurrences and whether it was kept as intentional, with the reason, or corrected

#### Scenario: Prediction is shown beside the real stops

- **WHEN** a run finalizes after a simulation that predicted stops
- **THEN** the closing report shows the simulated method, the predicted stops, and the repeated files beside the stops that happened

### Requirement: Merge coordinator loads only its own contracts

Both `/sai-merge` wrappers SHALL load the harness fetch skill and `sai/commands/merge/coordinator.md` directly, with no boot adapter and no command bootstrap. The coordinator SHALL load only `public-chat`, `chat-language`, `remember`, `safe-operations`, `tool-resolution`, `tool-results`, and `obstacle-escalation`, SHALL follow `subagent-coordinator` (loaded through the merge worker binding) for every merge worker report, SHALL resolve `merge.js`, `test-select.js`, `temp-root.js`, and the `sai-state` CLI per `tool-resolution`, SHALL load no budget binding, and SHALL load none of `command-runner`, `worker-core`, `bounded-recovery`, `stop-options`, `unattended-runtime-recovery`, or `no-commit-guard`. The merge worker loads `test-execution` for the verification it runs. The only subagent of a run SHALL be the merge worker in its integrator or reviewer mode; lookups that shared policies delegate to a `budget-explorer` SHALL be done by the coordinator itself.

#### Scenario: Wrapper reaches the coordinator directly

- **WHEN** either harness's `sai-merge.md` wrapper is read
- **THEN** it fetches the harness fetch skill and `sai/commands/merge/coordinator.md` and names no boot adapter or `command-bootstrap.md`

### Requirement: Provenance records upstream rewrite facts

The merge tool's `provenance` action SHALL also record the current branch's upstream facts: the upstream ref or none, the number of commits a rebase or squash rewrites, how many of them the upstream already holds, and `force_push_needed`, true only when that shared count is positive. A merge SHALL rewrite no commits, and a branch without an upstream SHALL need no force push.

#### Scenario: Rebase of published commits needs a force push

- **WHEN** provenance is captured for a rebase whose rewritten commits include commits the upstream already holds
- **THEN** `upstream.shared_with_upstream` is positive and `upstream.force_push_needed` is true

#### Scenario: No upstream needs no force push

- **WHEN** the current branch has no upstream
- **THEN** `upstream.ref` is null and `upstream.force_push_needed` is false

### Requirement: Merge tool has no stage entry points

`sai/tools/merge.js` SHALL offer only its fact and check actions (`preflight`, `provenance`, `simulate`, `conflicts`, `bundle`, `valid`, `verify`, `collision`, `duplicates`, and `status`) and SHALL NOT offer `enter --stage`, `instructions --stage`, `--reconstruct`, `suite`, `shortcut`, `correction`, `write`, `resolution`, or `renumber`. Worker instructions SHALL travel by the worker contract `sai/commands/merge/worker.md` and each message's brief, and replacement state SHALL travel by hand-over file.

#### Scenario: Retired entry point is unknown

- **WHEN** the merge tool's usage text is printed
- **THEN** it lists none of `enter`, `instructions`, `suite`, `shortcut`, `correction`, `write`, `resolution`, or `renumber`

### Requirement: Harness-parity goal-driven merge

Claude Code and opencode SHALL run `/sai-merge` from the same coordinator, worker contract, and `merge.js` engine, with the same arguments, authority, escalation options, and closing report; only the native picker, the standalone worker binding, and the continuation mechanics of each harness SHALL differ.

#### Scenario: Both harnesses render the same standalone binding

- **WHEN** the worker matrix materializes the merge worker binding for Claude Code and opencode
- **THEN** both render from their harness's standalone worker template and fetch the same `sai/commands/merge/worker.md`

### Requirement: Start questions precede the baseline

When the invocation leaves the branch or the method open, or the autostash question applies, the coordinator SHALL settle what is open in one question step right after the preflight, before it runs the pre-launch simulation, opens the run state, resolves the test command, and records the dirty git state. The open questions, in this order, SHALL be: the branch, when no branch argument is given, with the newest preflight `candidates` as options up to the picker capacity and the picker's free text for any other branch; the method (merge, rebase, or squash), when neither `--rebase` nor `--squash` is given, with no option marked as recommended; and the autostash question, when it applies. The coordinator SHALL ask every open question in one native picker call, answered in one turn: one `AskUserQuestion` call with one entry of `questions` per open question on Claude Code, and one `question` call with several questions on opencode. With no open question, the coordinator SHALL open no picker. On Claude Code, when the branch is open and the preflight returns fewer than 2 candidates, the coordinator SHALL ask the branch first in plain text and then the remaining open questions in one picker call; opencode SHALL keep one picker. When the native picker is unavailable, the coordinator SHALL ask a missing branch in plain text, the method SHALL be a merge, no autostash question SHALL be asked, and the run SHALL go on. Cancelling or dismissing the picker SHALL end the run with nothing launched and nothing written. A run that resumes an interrupted integration SHALL take the method from the `merge-run@2` store and SHALL ask nothing.

#### Scenario: Method is asked with the branch before the baseline

- **WHEN** `/sai-merge` is invoked with no arguments on a harness with a native picker and the preflight returns at least 2 candidates
- **THEN** the branch and the method are asked in one picker call, answered in one turn, before the simulation runs, before the test command is resolved, and before the dirty git state is recorded

#### Scenario: No picker falls back to a merge

- **WHEN** the arguments carry no method option and the native picker is unavailable
- **THEN** the method is a merge and the run continues without asking

#### Scenario: Cancelled question launches nothing

- **WHEN** the user cancels or dismisses the start picker
- **THEN** the run ends before the simulation and the dirty git state record with nothing launched and nothing written

#### Scenario: Resumed run asks no method

- **WHEN** the invocation resumes an interrupted run of the same branch
- **THEN** the method comes from the store and no question is asked

#### Scenario: Arguments that fix branch and method open no picker

- **WHEN** `/sai-merge feature --rebase` is invoked and the autostash question does not apply
- **THEN** no picker opens and the run goes on to the simulation

#### Scenario: Claude Code with fewer than 2 candidates asks the branch in plain text first

- **WHEN** `/sai-merge` is invoked with no arguments on Claude Code and the preflight returns fewer than 2 candidates
- **THEN** the branch is asked in plain text first and the remaining open questions are asked in one `AskUserQuestion` call

### Requirement: Autostash question for a rebase or squash

The autostash question SHALL apply when the preflight reports a tracked file with unstaged modifications (a `dirty` entry that is not untracked `??`) and `git config rebase.autoStash` is not true. When it applies, the coordinator SHALL ask whether to launch with `--autostash` in the same picker call as the other open start questions, after the branch and the method questions, before the run state is opened, the provenance is captured, the test command is fixed, and the baseline is taken; its wording SHALL say that it applies only to a rebase or squash. Untracked files SHALL NOT trigger the question. When the method is a merge, the coordinator SHALL ignore the autostash answer and SHALL launch without `--autostash`. For a rebase or squash, on yes the coordinator SHALL record the stash reference before the launch in the run directory and SHALL pass `--autostash` on the `git rebase` command line; the squash commit SHALL never take unstaged changes. For a rebase or squash, on no, or when no native picker exists for an explicit `--rebase` or `--squash`, the run SHALL end with the cause before the first mutation, having run no suite and launched nothing. The coordinator SHALL never change `git config`. When git cannot reapply the stashed changes at the end of the rebase, the stash entry SHALL stay in place. A resumed run SHALL NOT ask the question.

#### Scenario: Tracked unstaged changes on a rebase ask for autostash

- **WHEN** a tracked file carries unstaged modifications, `rebase.autoStash` is not true, and the start questions are asked
- **THEN** the autostash question is asked in the same picker call as the other open start questions, before the provenance, the baseline, and any mutation

#### Scenario: Untracked files never ask

- **WHEN** the only working-tree changes are untracked files
- **THEN** no autostash question is asked

#### Scenario: Declined autostash ends the run unchanged

- **WHEN** the method is a rebase or squash and the user declines the autostash question, or no native picker exists under an explicit `--rebase` or `--squash`
- **THEN** the run ends with the cause before the first mutation, no suite has run, nothing is launched, and `git config` is unchanged

#### Scenario: Unreapplied stash stays in place

- **WHEN** autostash was used and git cannot reapply the changes at the end of the rebase
- **THEN** the stash entry stays and the run does not drop or pop it

#### Scenario: Merge ignores the autostash answer

- **WHEN** the user picks merge as the method in the same picker call that asked the autostash question
- **THEN** the autostash answer is ignored and the merge launches without `--autostash`

### Requirement: Rebase in progress is detected from the operation directories

`merge.js preflight` and `merge.js status` SHALL report `rebase_in_progress: true` only when git's `rebase-merge` or `rebase-apply` operation directory exists. A leftover `REBASE_HEAD` without either directory SHALL NOT report a rebase in progress.

#### Scenario: Leftover REBASE_HEAD after a finished rebase

- **WHEN** `REBASE_HEAD` exists and neither `rebase-merge` nor `rebase-apply` exists
- **THEN** `preflight` and `status` both report `rebase_in_progress: false`

#### Scenario: Rebase stopped at a conflict

- **WHEN** a rebase is stopped and its `rebase-merge` or `rebase-apply` directory exists
- **THEN** `status` reports `rebase_in_progress: true`

### Requirement: Run directory precedes the provenance receipt

On a fresh `/sai-merge` run, the coordinator SHALL open the run state with `sai-state merge-open`, which creates the run directory under the SAI temp root and records the dirty git state there, before it runs `merge.js provenance`, so that `provenance.json` is saved into a run directory that already exists. When the user accepted autostash, `merge-open` SHALL record the stash reference as `stash-base.txt` in that run directory before the launch. The provenance SHALL be captured before the test command is fixed. A run that resumes an interrupted integration SHALL skip the Start steps and SHALL ask nothing.

#### Scenario: Fresh run saves provenance into an existing run directory

- **WHEN** a fresh `/sai-merge` run reaches the provenance capture
- **THEN** its run directory has already been created and `provenance.json` is saved inside it

#### Scenario: Resumed run skips the start

- **WHEN** the invocation resumes an interrupted run of the same branch
- **THEN** the coordinator follows Resuming, skips the rest of Start, and asks no question

### Requirement: Conflict snapshot containment indicators

`merge.js conflicts` SHALL add containment indicators to the conflict snapshot as evidence about whether the change a stop replays (git's stage 3: the replayed commit, or the source branch in a merge) is already contained in the other side (stage 2); the indicators SHALL NOT decide it. For the stop they SHALL give the operation (`merge`, `rebase`, or `cherry-pick`), the incoming tip, the merge base, the upstream tip, how many commits were scanned on each side, and `truncated` when a side reached the scan limit of 500 commits. For each file they SHALL give the incoming commits that touch it, each with its `patch_id` matches (upstream commits whose `git patch-id --stable` equals its own), its `same_subject` matches, and its `range_diff` pairing (`=` identical, `!` modified, or `null`); the upstream commits that touch it; and, for a file with all three stages, line indicators: the non-blank lines the incoming change adds and removes against the common ancestor, how many added lines the other side already holds counted with multiplicity, the added lines it lacks (at most 50), and the removed lines it still holds. A file without all three stages SHALL carry `null` line indicators. The record file SHALL hold the complete indicators, and stdout SHALL carry a bounded summary of at most 5 incoming commits per file, with `patch_id` and `same_subject` as booleans, `range_diff` as its status, the count of upstream commits, and at most 3 missing lines. The existing safety check `stage_checkout_preserves_combined_content` SHALL stay beside the indicators. The upstream commits SHALL be those of `base..HEAD` during a merge or a cherry-pick. During a rebase they SHALL be those of `base..onto`, with `onto` read from the rebase state git keeps (`rebase-merge/onto`, or `rebase-apply/onto`), so the copies of the branch's own commits that the rebase already replayed are never upstream evidence; a rebase state that names no `onto` SHALL keep `base..HEAD`.

During a rebase, the history facts of the upstream range (its commits, their patch ids, and the upstream commits that touch each conflicted file) SHALL be computed once per rebase and kept in one cache file, `history-facts.json`, in the directory of the `--record` file (the merge run directory), keyed by the rebase's `onto` and original-head SHAs and the upstream range; the stop SHALL report `history_reused`. A missing, unreadable, or differently keyed cache SHALL recompute the facts, and a cache that cannot be read or written SHALL never fail the conflict capture.

#### Scenario: Contained replayed change shows its evidence

- **WHEN** a rebase stop replays a commit whose added lines all exist on the other side and upstream holds a commit with the same subject
- **THEN** the file's indicators name that upstream commit under `same_subject` and report every added line as present on the other side with no missing line

#### Scenario: Replayed copies are no upstream evidence during a rebase

- **WHEN** a rebase replays two branch commits with the same subject and stops on the second, against an upstream commit with another subject
- **THEN** the upstream tip is `onto`, only the upstream commit is scanned, and the stopped commit has no `same_subject` match

#### Scenario: History facts are reused within one rebase

- **WHEN** a later `conflicts --record` capture of the same rebase writes its record in the same run directory
- **THEN** it reports `history_reused: true` and the same indicators, and an unreadable or differently keyed cache recomputes them without failing the capture

#### Scenario: Lines the other side lacks are listed

- **WHEN** the replayed commit adds lines that the other side does not hold
- **THEN** the file's line indicators list those lines under `missing`

#### Scenario: Identical patch is paired

- **WHEN** upstream holds a commit with the same patch as the replayed commit
- **THEN** the incoming commit names that upstream commit under `patch_id` and its `range_diff` pairing has status `=`

#### Scenario: Record keeps the detail and stdout the summary

- **WHEN** `merge.js conflicts --record <file>` captures a stop
- **THEN** the record holds the complete indicators and stdout carries only their bounded summary

#### Scenario: File without three stages has no line indicators

- **WHEN** a conflicted file lacks one of the three stages
- **THEN** it carries commit evidence and its line indicators are `null`

### Requirement: Final-tree review of the integration result

Once the integration is whole (a merge with its resolution staged, a rebase after its last stop) and before the suite runs, the `/sai-merge` coordinator SHALL have a fresh read-only reviewer, an instance of the merge worker in reviewer mode with no history of the run that writes nothing in the repository, review the integration result as a whole: the diff of the final tree against the source branch over every file the run's commits touched, including commits replayed without conflicts and a launch without conflicts. The reviewer SHALL judge that diff against the commit intent of both sides, run `merge.js duplicates`, and return its findings. The coordinator SHALL write each finding and each judgment to `final-review.md` in the run directory. Each introduced duplicate block SHALL be judged: an intentional repetition SHALL stay with its reason, and a defect SHALL be corrected, never removed by a rule. The coordinator SHALL send the findings to the integrator as one ordered list in one message, once; the integrator SHALL correct each defect within the invariants and report, and the reviewer SHALL NOT run again. A finding the integrator does not correct SHALL be reported in `final-review.md` and the closing report. Corrections SHALL follow the test-correction commit rule: on a merge they SHALL join the merge commit, and on a rebase they SHALL go in one additional local commit on top of the rebased branch.

#### Scenario: Commit replayed without conflicts is reviewed

- **WHEN** a rebase replays a commit without conflicts that repeats a paragraph the other side already added
- **THEN** the final-tree review covers that commit's files and reports the repeated paragraph as a finding

#### Scenario: Intentional repetition stays

- **WHEN** an introduced duplicate block is judged an intentional repetition by the commit intent of both sides
- **THEN** the block stays unchanged and its reason is recorded in `final-review.md`

#### Scenario: Rebase correction is one extra commit

- **WHEN** the final-tree review corrects a defect after a finished rebase
- **THEN** the correction is made in one additional local commit on top of the rebased branch and nothing is pushed

### Requirement: Introduced duplicate block detection

`merge.js duplicates` SHALL take the captured provenance in `--input-file <path>` and SHALL refuse to run while the index holds an unmerged path. It SHALL examine only the files of the final tree (the index) that differ from both sides, SHALL ignore lines with no letter or digit after trimming, and SHALL list each block of 4 or more consecutive significant lines that appears at least twice in a file of the final tree and at most once in the same file on each side. A block already duplicated on one side SHALL NOT be listed. Each listed block SHALL carry every occurrence with its `path:line`, its byte range, and the file's `before_hash`. Binary, non-UTF-8, and too-large files SHALL be listed as skipped, and the result SHALL hold at most 100 blocks with `total_blocks` and `truncated` stating when more exist. The tool SHALL flag and SHALL NOT decide.

#### Scenario: Block duplicated by the integration is flagged

- **WHEN** a four-line paragraph appears once on each side and twice in the final tree of the same file
- **THEN** `duplicates` lists one block with the `path:line` and byte range of both occurrences

#### Scenario: Block already duplicated on one side is not flagged

- **WHEN** a block appears twice in the target side's file and twice in the final tree
- **THEN** `duplicates` does not list it

#### Scenario: Short and punctuation-only lines do not count

- **WHEN** a repeated block has fewer than four lines with a letter or digit, its other lines being blank or brace-only
- **THEN** `duplicates` does not list it

### Requirement: Conflict signature in the stop snapshot

`merge.js conflicts` SHALL give every conflicted file a `signature` in the stop record and in its stdout summary, holding `path`, `category`, `regions` (the number of conflict regions), `region_lines` (per region, `[ours_lines, theirs_lines]`, the line counts of the two sides between the markers, with the base version left out), and `id`, the sha256 of the JSON array `[path, category, region_lines]`. The region text SHALL NOT be part of the signature. A file with no conflict region SHALL have `regions: 0`. Two files SHALL have the same signature exactly when their `id` values are equal.

#### Scenario: Changed region text keeps the signature

- **WHEN** two stops conflict on the same file with the same category and the same per-region line counts but different region text
- **THEN** `merge.js conflicts` reports the same signature `id` for that file at both stops

#### Scenario: A different conflict shape changes the signature

- **WHEN** a later stop conflicts on the same file with a different number of regions or different per-region line counts
- **THEN** the file's signature `id` differs from the earlier one

#### Scenario: File without regions

- **WHEN** a conflicted file has no conflict region, such as a binary file or a deletion on one side
- **THEN** its signature has `regions: 0` and an empty `region_lines`

### Requirement: Pre-launch stop simulation

Before the launch, once the start questions are answered and the branch and the method are known (the method of the arguments, the answer, or a merge without a native picker), the `/sai-merge` coordinator SHALL run `merge.js simulate --source-ref <full-ref> --method merge|rebase|squash` for that method. No start question SHALL read the simulation, and the simulation SHALL recommend no method: its predicted stops and `repeated_files` SHALL go only to the `simulation` record and the closing report. The simulation SHALL use `git merge-tree --write-tree` and SHALL change no working tree, index, or ref. A merge SHALL be one step (`HEAD` with the source); a squash SHALL be one step (the current branch's own commits since the merge base as one change replayed on the source), and none when there is nothing to squash; a rebase SHALL be one step per commit `git rebase` would replay, oldest first, leaving out merges and commits whose patch the source already holds. After a predicted stop, the next step SHALL start from the merged tree with the current tip's version (`ours`, the upstream side) of each conflicted file, built in a temporary index and never the real one, so the prediction runs to the end of the range and later commits that change the same lines of that file are predicted to stop again. The tool SHALL write the detail as `simulation.json` (every predicted stop with its position, commit, subject, and conflicted files) in a private directory under the SAI temp root, because the run directory does not exist yet, and SHALL print a summary with `predicted_stops`, `repeated_files` (each file with 3 or more predicted stops and its count, most stops first), and the `record` path and `record_hash` of the detail file. A simulation that cannot run SHALL report `not-applicable` with `data.status: unavailable` and a `reason`, SHALL write no file, and SHALL NOT be a failed check: the run SHALL go on and the closing report SHALL note that the prediction was unavailable. The prediction SHALL be advisory: when the real stops differ from the predicted ones, the real stops govern.

#### Scenario: Rebase predicts one stop per conflicting replayed commit

- **WHEN** `simulate --method rebase` runs on a range where two replayed commits conflict with the source
- **THEN** it predicts two stops and the working tree, the index, and every ref are unchanged

#### Scenario: Repeated stops on one file are predicted

- **WHEN** several replayed commits change the same lines of a file that conflicted at an earlier predicted stop
- **THEN** the simulation continues from the current tip's version of that file and predicts a stop at each of those commits

#### Scenario: Detail stays outside the repository

- **WHEN** a simulation succeeds
- **THEN** its `simulation.json` sits in a private directory under the SAI temp root and stdout carries only the summary with the file's path and hash

#### Scenario: Unavailable simulation lets the run go on

- **WHEN** git has no `merge-tree --write-tree` or cannot read the source ref
- **THEN** `simulate` reports `not-applicable` with a reason, writes no file, and the run continues

#### Scenario: Simulation runs after the start answers for the chosen method

- **WHEN** no method option is given and the user picks squash in the start picker
- **THEN** `merge.js simulate` runs after the answers with `--method squash`, and its prediction appears only in the closing report

### Requirement: Simulation file in the merge run state

When Start produced a simulation file, the coordinator SHALL emit `record` (`simulation`) to `merge-run@2` with its path once the run state opens. A completed run SHALL remove the simulation directory through `sai-state merge-close`, together with the run directory; a stopped, escalated, or unanswered run SHALL keep it. A run that ends before the simulation is recorded, including one that ends while the run state opens (a tool error, or a stored run that ended outside this command), SHALL remove the simulation directory. A run that ends at the start questions SHALL leave no simulation directory, because the simulation runs only after the answers.

#### Scenario: Simulation file is recorded when the run state opens

- **WHEN** a fresh run opens its run state after a simulation wrote its file
- **THEN** the coordinator emits `record` with ref `simulation` and that file's path

#### Scenario: Run that ends while the run state opens removes the simulation directory

- **WHEN** Start produced a simulation file and the run ends in the step that opens the run state, before `record` (`simulation`) is emitted
- **THEN** the simulation directory is removed

#### Scenario: Cancelled method question removes the simulation directory

- **WHEN** the user cancels the start picker that holds the method question
- **THEN** the run ends with nothing launched and no simulation directory exists, because the simulation has not run

### Requirement: Merge verify takes only an explicit command line

`merge.js verify` SHALL require `--command <test-command-line>`, the exact line the coordinator built from the resolver and the selection, and SHALL accept that option repeated once per group of the selection. It SHALL run every line in order and SHALL fail when any line fails; a single line SHALL keep the previous output shape, and several SHALL report `commands` with the evidence of each run, beside `failing` naming the failing tests when the output allows it. It SHALL NOT accept `--baseline`, `--baseline-record`, `--suite`, or `--suite-hash`, and SHALL NOT compare its result with a baseline. Its `verification_result` SHALL be `passed`, `failed`, or `unavailable`.

#### Scenario: Verify without a command is refused

- **WHEN** `merge.js verify` is called without `--command`
- **THEN** it exits with a usage error and runs no test

#### Scenario: Every line runs and any failure fails the verification

- **WHEN** `merge.js verify` receives `--command` twice and the second line fails
- **THEN** both lines run once, `verification_result` is `failed`, `commands` lists both lines, and `failing` names the failing test of the second line

### Requirement: Merge runs one final full suite only after a production or build conflict

After related tests `test-select.js classify` SHALL classify conflicted files in order: `build` for a build or dependency file (`package.json`, `package-lock.json`, `pnpm-lock.yaml`, `yarn.lock`, `*.lock`, `*.csproj`, `*.sln`, `Directory.Build.props`, `Directory.Packages.props`, `global.json`, `NuGet.config`), `test` for tests, `other` for `NEVER_CODE`, `production` otherwise. Only `production` or `build` conflicts SHALL run the full suite once, never again in a correction round. A green run SHALL record `git write-tree` of the tested index (including staged rebase corrections) via `full-suite` only without unstaged or untracked changes. Reuse SHALL require those same clean conditions and a match with `full_suite_tree` in `merge-run@2`. Report the result or skip reason rather than referring to CI.

#### Scenario: A production conflict runs the full suite once

- **WHEN** a conflicted file is production code
- **THEN** `classify` answers `production` and the final tree runs the full suite once

#### Scenario: A test-only conflict runs no full suite

- **WHEN** every conflicted file is a test, documentation, or `openspec/` file
- **THEN** `classify` answers `test` or `other` and no full suite runs

#### Scenario: A clean merge runs no test

- **WHEN** the merge has no conflict and no correction
- **THEN** no test and no full suite run

### Requirement: Goal-driven merge objective

The `/sai-merge` coordinator SHALL state the integration to the merge worker as an objective, its invariants, and its tools instead of a numbered step-by-step procedure. The coordinator SHALL keep the start questions, the launch, the launch of the worker and the reviewer, the escalations, and the closing report, and the worker SHALL decide how to reach the objective within its invariants.

#### Scenario: Worker receives an objective

- **WHEN** a merge run reaches its first conflict stop
- **THEN** the coordinator sends the integrator the objective, the invariants, and the tools of `sai/commands/merge/worker.md` with the brief of the run, and no numbered procedure

### Requirement: Invariants hold at run end

A merge run SHALL end with no unmerged path and no conflict marker, with the commit intent of both sides kept, with no ADR or DDR number duplicated by the integration, and with no reference to a renamed record broken, however the run gets there.

#### Scenario: Run ends with invariants met

- **WHEN** a merge run finalizes
- **THEN** the integrated tree has no conflict marker, no duplicated ADR or DDR number introduced by the branch, and no broken reference to a renamed record

### Requirement: Deleted or archived content stays gone

A file that one side deleted or archived SHALL stay deleted or archived after the merge, with or without a git conflict.

#### Scenario: Archived change does not come back

- **WHEN** one side archives a change and the other side still carries it
- **THEN** the merged tree keeps the change archived

### Requirement: Final-tree verification reruns and reports

The tests SHALL run once on the final tree, after the resolution is staged for a merge and after the last stop for a rebase, never per stop, and after the final-tree review. The test set SHALL be the tests related to the conflicted files and to the files that the final-tree review or a correction changed, selected with `test-select.js select` on a list of only those conflicted and corrected files, with the conflicted test files as indicated tests; a merge with no conflict and no correction SHALL run no test. An untrusted selection SHALL run the degraded set: the `build_command` line when it is not `null`, the conflicted test files, and the related tests of the resolved files, with no regression guards and never the full suite. The worker SHALL build one exact command line per group of the selection from that group's `command`, its `scoping_idiom`, and the group's `tests`, prefixing `cd <dir> && ` for a group whose `dir` is not `.`, and SHALL run them with `merge.js verify --command '<line>' --record <file>`, repeating `--command` once per group: every line runs and the verification fails when any line fails. A test that fails on the final tree is rerun once; a failure that still holds is a new failure. The integrator SHALL correct each new failure once, in one message, and the corrected run SHALL be verified again with the selection computed again; on a merge the correction SHALL join the merge commit, and on a rebase it SHALL be one additional local commit on top of the rebased branch. A new failure that remains after its correction SHALL be reported with its test, and the merge SHALL be finalized anyway, the closing report naming every failing test. No failing test is classified against the pre-launch `HEAD`.

#### Scenario: Only tests related to the integration run

- **WHEN** the conflicted and corrected files together touch two source files and `select` reports three related test files
- **THEN** `merge.js verify` runs the command line of each group over that group's files on the final tree

#### Scenario: A failure that survives its correction is reported

- **WHEN** a new failure remains after the integrator's one correction and its rerun
- **THEN** the merge is finalized and the closing report names the failing test

#### Scenario: Classification never runs at a conflict stop

- **WHEN** a rebase stops on a conflict
- **THEN** no test runs until the rebase has finished

#### Scenario: One line per group runs from its own directory

- **WHEN** the selection holds tests in a workspace package whose `dir` is not `.`
- **THEN** that group's `--command` line carries the `cd <dir> && ` prefix and its test paths are relative to the package, and the verification adds no cache-bypass option

### Requirement: Integrator and reviewer are created when a step needs them

The coordinator SHALL create one integrator after a clean or conflicted launch for integration, repairs, corrections, verification and finalization. A fresh reviewer SHALL review once. Finalize SHALL dispose every remaining worker.

#### Scenario: Clean launch needs an integrator

- **WHEN** the launch leaves no conflict and the final-tree review finds nothing to correct
- **THEN** the integrator checks archives and collisions before review and finalizes afterwards

#### Scenario: First conflict creates the integrator

- **WHEN** a launch leaves an unmerged path and no integrator exists
- **THEN** the coordinator creates the integrator before it sends the first integration message

#### Scenario: Final-tree correction reuses the integrator

- **WHEN** the final-tree review confirms a defect to correct
- **THEN** the coordinator sends the findings to the existing integrator

### Requirement: Integrator owns clean and conflicted launches

The integrator SHALL capture each stop with `merge.js conflicts --record` before writes, resolve every conflict by commit intent and stage the results without a strategy gate. Non-text conflicts SHALL use a whole side including deletion or escalate. The coordinator SHALL write no repository file. The same integrator SHALL continue with `GIT_EDITOR=true git rebase --continue` through all stops. Only after the merge is staged or rebase finished SHALL it check collisions before the single review and verification.

#### Scenario: Clean launch still checks collisions

- **WHEN** the launch leaves no unmerged path
- **THEN** the integrator checks ADR/DDR collisions before final-tree review and verification

#### Scenario: Findings open after round three are pending

- **WHEN** the integrator leaves a finding of the final-tree review uncorrected
- **THEN** it is recorded as pending in `final-review.md`, appears in the closing report, and the run continues

#### Scenario: Later rebase stop reuses the worker

- **WHEN** `git rebase --continue` stops at another conflicted commit after an integrator was created
- **THEN** the coordinator answers the new stop with the same integrator and its own obstacle budgets

#### Scenario: Inherited whitespace does not block staging

- **WHEN** a rebase stop's resolved file keeps trailing whitespace that the replayed commit already carried
- **THEN** the integrator stages the resolved paths with `git add` and continues the rebase without a whitespace check

#### Scenario: A stop that needs no escalation takes one worker step

- **WHEN** a stop has conflicts that commit intent decides all of
- **THEN** the integrator decides, writes, and stages every conflicted file of the stop in one integration phase, and the coordinator checks the report's status and escalations only

### Requirement: Merge resolves verification availability before launch

Before launch the coordinator SHALL resolve the command once with `test-select.js command --cwd <project-root>` and save it in `assumptions.md`. `merge.js` SHALL NOT discover a command or suite. `none` and `ambiguous` SHALL finalize without asking and report why verification was unavailable. No test SHALL run before launch: `merge-open` SHALL save `git status --porcelain` to `baseline-dirty.txt` for the `baseline` of `merge-run@2` launch.

#### Scenario: No test runs before the launch

- **WHEN** a run with a resolved test command reaches its launch
- **THEN** no test has run, and `baseline-dirty.txt` holds the dirty git state recorded before the launch

#### Scenario: An ambiguous command leaves verification unavailable

- **WHEN** the resolver answers `ambiguous`
- **THEN** the merge finalizes without asking and reports the ambiguity
