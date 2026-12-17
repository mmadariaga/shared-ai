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

The worker SHALL map git stages to branches by method: for `merge`, stage 2 (`--ours`) is the current branch and stage 3 (`--theirs`) the selected branch; for `rebase`, stage 2 is the selected branch and stage 3 the current branch's replayed commit. Decision values `ours` / `theirs` and payload sources `git-ours` / `git-theirs` SHALL always denote the git stage, and alternatives SHALL be described to the human by branch and behavior.

#### Scenario: Rebase keeps the user's chosen branch

- **WHEN** during a rebase the confirmed strategy keeps the current branch's version of a file
- **THEN** the payload records `git-theirs` for that file and `git checkout --theirs` materializes the current branch's version

### Requirement: Region-scoped alternatives

When every region of a file resolves to the same stage, the alternative SHALL come from git unchanged (`git-ours` or `git-theirs`) only when the captured stage-checkout check establishes that this preserves Git-combined content outside the regions. Otherwise the file SHALL be `authored` with region splices preserving the captured working content, even when every region selects the same side. When regions resolve to different stages or need new text, the file SHALL be `authored`, with a region-scoped combination that keeps one owner per responsibility and one source per fact and is never built by concatenating fragments. A file the conflict bundle marks `whole-side-only` — a conflict without markers, such as a binary file, a deletion on one side, or a rename, or a file whose encoding the tool cannot determine — SHALL resolve to a git side or be escalated. Any changed representation SHALL appear in the complete strategy before application.

#### Scenario: Mixed-side file is authored

- **WHEN** a file's regions resolve to different stages
- **THEN** the git shortcut is not used and the worker authors each region's replacement text

#### Scenario: Same-side resolution preserves automatic combinations

- **WHEN** all conflict regions choose one stage but whole-stage checkout would discard Git-combined content outside those regions
- **THEN** the strategy uses authored region splices with the same intended decisions and preserves the captured outside-region content

#### Scenario: Safe whole-stage alternative remains available

- **WHEN** the captured stage-checkout check establishes that a same-stage alternative preserves the combined content
- **THEN** the strategy may use the unchanged Git-sourced alternative for coordinator materialization

### Requirement: Runtime resolution scope gate

Resolution scope SHALL always include every affected conflicted file in every mode. The worker and coordinator SHALL NOT offer partial-scope choices, derive eligible scope options, ask a scope-selection question, or defer files because of a selected scope.

#### Scenario: Absent conflict categories are omitted

- **WHEN** a conflicted integration contains only code conflicts
- **THEN** every affected code file is included in resolution without a scope question or artifacts-only choice

#### Scenario: Mixed categories use full scope

- **WHEN** the affected conflict set includes specs, ADR/DDR records, and code
- **THEN** the strategy and complete resolution payload cover every affected file without partial-scope options or deferred-scope entries

### Requirement: Incremental ADR/DDR collision pass

The system SHALL run the ADR/DDR collision pass on the final integration state using only source-introduced records that survive in it. The coordinator SHALL capture `target_sha`, `source_sha`, `merge_base`, and the added-only source record inventory before the launch and forward them unchanged. The source inventory SHALL include bare and alphabetically suffixed ADR/DDR record filenames while excluding indexes, renames, and copies. Candidate keys SHALL be `(family, numeric prefix)`, compared only against final-state bare and suffixed records; references SHALL be repaired only for affected family-aware identifiers. A mechanically verified empty introduced-record inventory SHALL yield `not-applicable` without grouping or reference searches. `merge.js collision` SHALL compute the whole repair plan: it SHALL reconcile each source-introduced record (kept at its path, renamed by the resolution as git's rename detection pairs it, or dropped), date each record of a colliding group from the captured shas, and return the renames with their new filename, H1, and index label and every reference update; `merge.js renumber` SHALL apply that plan's text updates to the working tree only and print the `git mv` lines, which the coordinator runs and stages. A reference or record the plan cannot settle (an ambiguous or orphan reference, a delete/modify record, an undated record) SHALL be an escalation that is reported and never modified, rather than an approximate repair.

#### Scenario: Numeric collision repaired

- **WHEN** two `0010-*.md` records coexist in the final state and the key is in the source frontier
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

The merge workflow SHALL obtain mechanical preflight, provenance, conflict, suite, verification, collision, and closing status facts through `sai/tools/merge.js`, and the coordinator SHALL collect them. Fact receipts SHALL identify their version, action, outcome, dependencies, captured state, and data. Results SHALL distinguish successful collection, failed assertions, and explicit non-applicability. Mechanical evidence SHALL NOT select semantic intentions, authorize mutations, replace independent review, or alter existing gates and correction budgets. The containment indicators of a conflict snapshot are evidence for the coordinator's stop shortcut decision and SHALL NOT decide it. A tool whose output is large SHALL write it to a record file and print a JSON summary with the record's path and hash: `conflicts`, `correction`, and `verify` through `--record`, and `bundle` through `--out`. The preflight data SHALL include `worktree_id`: the first 16 hexadecimal characters of the sha256 of the worktree's top-level path from `git rev-parse --show-toplevel`, resolved to its native real path, with `/` separators and, on Windows, lowercased, so the same folder yields the same `worktree_id` whatever its letter case or separators and two worktrees yield different values.

#### Scenario: Preflight facts are collected together

- **WHEN** the coordinator enters the preflight stage
- **THEN** one engine call returns the `worktree_id`, dirty paths, merge and rebase guards, the current branch, and the authoritative candidates not merged into `HEAD` (local branches, the current branch's upstream, and each remote's default branch, each with name and full `ref`) sorted by full committer timestamp descending and exact branch name ascending

#### Scenario: Captured launch provenance remains historical

- **WHEN** the coordinator validates the selected exact source ref and prepares to launch integration
- **THEN** it captures and validates provenance before launch or squash, recollects stale launch facts, and forwards the original captured SHAs and receipt unchanged after launch

#### Scenario: Mechanical evidence does not authorize a resolution

- **WHEN** an engine result establishes a repository fact
- **THEN** semantic decisions remain worker responsibilities, except the stop shortcut that the coordinator decides from the containment indicators, and approval, lifecycle validation, independent review, unrelated-change protection, HEAD checks, and Git mutations remain coordinator responsibilities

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

The coordinator SHALL capture the actual conflicted working file before resolution writes, including Git-combined content, ordered marker byte ranges, file modes, stage blob identifiers, and unrelated-content inventory. Snapshot and receipt records SHALL use unique external paths outside the target repository, SHALL NOT overwrite existing records, and SHALL remain available by exact reference and checksum through continuation, replacement, and closure. These records and validation inputs SHALL NOT enter the repository changed-files union or staging set. An authorized correction with new boundaries SHALL receive a separate snapshot of the exact current preimage and explicitly authorized ordered disjoint byte ranges; capturing a correction SHALL NOT broaden scope or replace the original protection evidence.

#### Scenario: Snapshot captures automatic combinations

- **WHEN** Git combines non-conflicting content from both branches around conflict regions
- **THEN** the pre-write snapshot retains that combined working content as the reference for resolution checks

#### Scenario: External evidence cannot silently change

- **WHEN** a referenced snapshot is missing or its bytes do not match the retained checksum
- **THEN** the workflow stops before writing, staging, or finalizing instead of overwriting or reconstructing the record

#### Scenario: Validation inputs stay outside the repository

- **WHEN** the coordinator stores the original worker result and confirmed semantic decisions for resolution checking
- **THEN** it uses unique external files, retains their exact references and hashes, and excludes them from unrelated-content changes and staging candidates

#### Scenario: Verification correction has explicit boundaries

- **WHEN** an authorized fix requires different replacement ranges after staging
- **THEN** the coordinator independently confirms boundaries within the affected path set, captures the exact preimage and ranges, and validates and reviews the correction before re-staging

#### Scenario: Incorrect writes do not redefine protection

- **WHEN** review rejects an initial resolution write
- **THEN** correction retains the original protected snapshot rather than capturing the incorrect write as a new unrestricted baseline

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

When the test command line fails to start, the merge tool SHALL return `verification_result: unavailable` with `unavailable_reason: not-runnable` and the reason in `detail`, as a non-applicable outcome rather than a failed test run. A not-runnable result SHALL NOT use a correction round of `new-failure` and SHALL NOT start a test correction. A command that started and exited non-zero SHALL remain `failed`. The coordinator SHALL treat a not-runnable result as the obstacle `test-command` under `sai/policies/test-execution.md`, with a budget of 3 attempts, each a different approach, and then escalation, and SHALL NOT finalize as if tests had run.

#### Scenario: Unknown command is not runnable

- **WHEN** the test command line names a tool that is not installed or a command that is unknown
- **THEN** `verify` exits 0 with `verification_result: unavailable`, `unavailable_reason: not-runnable`, and a non-empty `detail`

#### Scenario: Started command that fails stays a test failure

- **WHEN** the test command line starts and exits with a non-zero code
- **THEN** the result is `failed` and its failing tests go through the classification of the test-execution policy

#### Scenario: Not-runnable result uses no round

- **WHEN** verification returns `unavailable` with `unavailable_reason: not-runnable`
- **THEN** the coordinator starts no test correction and works the `test-command` obstacle instead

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

Before the launch, the coordinator SHALL run `merge.js preflight` and SHALL resume an in-progress merge or rebase only when the invocation names the same branch and the run store holds a `running` or `escalated` `merge-run@1` run under `merge-{worktree_id}-{branch}`, with the `worktree_id` of this preflight; any other in-progress operation SHALL be left untouched and the run SHALL end with the reason and, when a recorded run owns it, that run's branch. To find the run that owns an operation in progress, `sai-state merge-open` SHALL look up `merge-{worktree_id}-{branch}` with this preflight's `worktree_id` for each branch that points at the integrated commit, creating nothing. Without a branch argument, the coordinator SHALL ask which branch to integrate through the native picker with the newest preflight candidates up to the picker capacity, each picked candidate naming its full `ref`, and the picker's free text, or in plain text when there are none, mapping an `origin/<rest>` answer to `refs/remotes/origin/<rest>` and any other name to `refs/heads/<name>` and fetching nothing. Staged content before the launch SHALL end the run naming those paths. Unstaged changes SHALL NOT stop a merge, and for a rebase or squash the refusal on tracked unstaged changes SHALL apply only when the autostash question was declined or no native picker exists, before the first mutation. A provenance failure, such as a branch that does not exist, SHALL end the run with the cause and nothing launched, and a branch whose head is already an ancestor of `HEAD` SHALL close the run with no changes.

#### Scenario: Foreign operation is never touched

- **WHEN** a merge or rebase is in progress that no recorded `/sai-merge` run of the named branch owns
- **THEN** the run explains why it stops, names the branch of the recorded run when one owns it, and changes nothing

#### Scenario: Staged content stops the run

- **WHEN** the preflight reports a staged path before the launch
- **THEN** the run ends naming the staged paths and launches nothing

#### Scenario: Already integrated branch closes with no changes

- **WHEN** the named branch's head is already an ancestor of `HEAD`
- **THEN** the run closes with no changes and says so

#### Scenario: Run under another worktree's key is not resumed

- **WHEN** a rebase is in progress in a worktree and the only stored run for the branch is under a key with a different `worktree_id`, or under the earlier `merge-{branch}` key
- **THEN** no recorded run owns the operation, so the run stops with its existing message and changes nothing

### Requirement: Conflict stop cycle

Each conflict stop SHALL be closed only when its conflicts are resolved by commit intent, checked, reviewed, and staged. The coordinator SHALL capture the stop with `merge.js conflicts --record` before any worker write and SHALL then apply the stop shortcut, so that only the files left after it reach the worker, and then the saved-procedure reuse, so that only the files left after it take the `resolve` step. For those files it SHALL send the worker `Active step: resolve — follow sai/commands/merge/steps/resolve.md` with the files it resolves, and the worker SHALL decide every conflict by commit intent and write the resolution through `merge.js write` in that one step, with no pause for approval of a strategy. The coordinator SHALL check the accepted report with `merge.js resolution --phase authored`, whose confirmed decisions default to the report's `decisions` and whose payload is the resolution record the report names, returning a rejection to the worker as a corrected instruction. For each whole-side file the coordinator SHALL run `git checkout --ours` or `--theirs` and check with `--phase materialized`. It SHALL review the worker's resolution, the decisions together with the written text, as a separate session for at most three fix rounds under `incremental-review.md`, using `review-delta.js` snapshots and reading both sides from `merge.js bundle`, against fidelity to both sides' intent, changes outside the conflict regions, and leftover markers. Findings still open after round three SHALL be written to `findings.md`, listed in the closing report, and SHALL NOT stop the run. The stop SHALL then be staged with `git add` of the resolved paths and SHALL NOT run `git diff --cached --check`, because `write` and `resolution` already reject conflict markers and whitespace that either side carried passes unchanged. A stop with no file left after the shortcut SHALL go straight to continuation. A rebase SHALL continue with `GIT_EDITOR=true git rebase --continue`, starting a new stop with the same worker, once one exists, when another conflict appears. A clean launch SHALL create no worker until the final-tree review needs a correction and SHALL go straight to the final-tree review, verification, and the collision check.

#### Scenario: Clean launch needs no worker

- **WHEN** the launch leaves no unmerged path and the final-tree review finds nothing to correct
- **THEN** no worker is created and the run proceeds to the final-tree review, final-tree verification, and the ADR/DDR collision check

#### Scenario: Findings open after round three are pending

- **WHEN** review findings on a stop's resolution remain open after the third fix round
- **THEN** they are recorded as pending in `findings.md`, appear in the closing report, and the run continues

#### Scenario: Later rebase stop reuses the worker

- **WHEN** `git rebase --continue` stops at another conflicted commit after a worker was created
- **THEN** the coordinator starts a new stop with the same worker and its own obstacle budgets

#### Scenario: Inherited whitespace does not block staging

- **WHEN** a rebase stop's resolved file keeps trailing whitespace that the replayed commit already carried
- **THEN** the coordinator stages the resolved paths with `git add` and continues the rebase without a whitespace check

#### Scenario: A stop that needs no escalation takes one worker step

- **WHEN** a stop has files left after the shortcut and reuse, and commit intent decides every conflict
- **THEN** the worker decides and writes them in one `resolve` step, and the coordinator checks and reviews that single report

### Requirement: Escalation when commit intent cannot decide

When the worker's report lists an escalation because commit intent cannot decide between two sides, that report SHALL be the escalation report of `sai/commands/merge/steps/resolve.md` § Decide, with nothing written, and the coordinator SHALL decide nothing by itself and SHALL escalate at once, without spending an attempt, through the native picker with options it writes: at least resolving for the current branch's behavior, resolving for the selected branch's behavior, leaving the operation in progress without finalizing, and aborting it with `git merge --abort` or `git rebase --abort`. The run SHALL abort only when the user chose that option. A chosen resolution SHALL be sent to the worker's `resolve` step as the decision for those conflicts, and the coordinator SHALL accept no `recipe` from that stop. A whole-side-only conflict that commit intent cannot decide SHALL follow the same escalation.

#### Scenario: Abort happens only on explicit choice

- **WHEN** an escalation is answered with the option that leaves the operation in progress
- **THEN** the merge or rebase stays in progress, nothing is aborted, and the run closes with its report

#### Scenario: The user's answer is written by the resolve step

- **WHEN** the user chooses a side for an escalated conflict
- **THEN** the coordinator sends the `resolve` step with that decision, and the worker writes it as given

### Requirement: Merge obstacles and escalation

An obstacle SHALL be anything that prevents closing a stop or the run, including a rejected or unreviewable resolution, a new failure, a worker report that cannot be read, does not validate with `--command merge`, or is `failed`, a silent or drifting worker, a git refusal, or a tool error. A `failed` report's summary SHALL name the blocker and the affected path. The first invalid report SHALL go back to the same worker as a corrected instruction, and a second consecutive invalid report SHALL replace it. Each named obstacle SHALL have a budget of three attempts, each a different approach, and the coordinator SHALL emit `attempt` before each one and escalate at once when the budget is exhausted. Escalation SHALL state what happened, what is done, and what was tried, and SHALL ask through the native picker with options the coordinator writes, including one that accepts the new failure and finalizes when the obstacle is `new-failure`, one that leaves everything as it is, and, while a merge or rebase is in progress, one that aborts it. A dismissed question SHALL close the run `escalated` with the operation left in progress.

#### Scenario: Exhausted budget escalates

- **WHEN** the third attempt on an obstacle fails
- **THEN** the coordinator escalates through the native picker instead of making a fourth attempt

#### Scenario: A failed worker report is an obstacle of its step

- **WHEN** the merge worker returns a validated `failed` report for a `resolve` step
- **THEN** the coordinator handles it as an obstacle of that stop, spending one attempt, instead of treating it as a planned stop

### Requirement: Command-local authority of a merge run

Invoking `/sai-merge` SHALL authorize exactly these local operations: the launch (including the squash and, when the user accepted it, `git rebase --autostash`), `git checkout --ours` or `--theirs` for a whole-side choice, staging, the ADR/DDR repair edits and `git mv`, the merge commit, the squash commit, each `git rebase --continue`, the correction commit of the final tree, and the repair commit. The run SHALL never push, amend, force, bypass a hook, drop or pop a stash, change `git config`, or abort an operation unless the user chose it, SHALL leave unrelated working-tree changes as they are, and SHALL stop if unrelated staged content would enter a commit. Each commit message SHALL be sent with `git commit -F <file>`, the file in the run directory. A finished rebase with nothing staged SHALL create no extra commit.

#### Scenario: Nothing is pushed

- **WHEN** a run finalizes a merge or rebase
- **THEN** every commit and `rebase --continue` stays local and no push is run

### Requirement: Merge closing report

The run SHALL close when the integration is finalized, when the branch was already integrated, when the user chose to leave the operation in progress or abort it, or when an escalation was dismissed. The closing report, in the chat language, SHALL state the method, target and source branches, the operation with the resulting `HEAD` and the subject of each commit the run made, the prediction of the pre-launch simulation (the method it simulated, its predicted stops, and its repeated files) beside the stops that happened or that the prediction was unavailable, the conflicts resolved per stop with how each file was decided, a shortcut file with the reason recorded in `stop-{n}-shortcuts.md`, the final-tree review with each introduced duplicate block, its `path:line` occurrences, and what was done about it, the verification against the baseline naming every `new`, `flaky`, `preexisting`, and `not-comparable` test or that it was unavailable and why, the pending findings, the collision repairs and reported escalations, the assumptions, and the escalations with their answers. For every run that changed the branch, it SHALL name the `HEAD` recorded before the launch and the command `git reset --hard <sha>` that restores it, and when the provenance's `upstream.force_push_needed` is true it SHALL say that the next push needs a force push. When autostash could not reapply the changes, it SHALL name the stash entry that stays and the command `git stash pop` that restores it. A run that did not complete SHALL add the blocker, the options offered, and the answer. A run that finalized the integration SHALL end with exactly `Merge done.`, and every other run SHALL end with its report and no closing line.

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

- **WHEN** a stop resolved files through the stop shortcut
- **THEN** the closing report lists each shortcut file with the reason recorded in `stop-{n}-shortcuts.md`

#### Scenario: Introduced duplicate blocks are reported

- **WHEN** the final-tree review judged one or more introduced duplicate blocks
- **THEN** the closing report lists each block with its `path:line` occurrences and whether it was kept as intentional, with the reason, or corrected

#### Scenario: Prediction is shown beside the real stops

- **WHEN** a run finalizes after a simulation that predicted stops
- **THEN** the closing report shows the simulated method, the predicted stops, and the repeated files beside the stops that happened

### Requirement: Merge coordinator loads only its own contracts

Both `/sai-merge` wrappers SHALL load the harness fetch skill and `sai/commands/merge/coordinator.md` directly, with no boot adapter and no command bootstrap. The coordinator SHALL load only `public-chat`, `chat-language`, `remember`, `safe-operations`, `tool-resolution`, and `obstacle-escalation` at the start, `incremental-review` at the first stop review, and `test-execution` when Final verifies conflicted or corrected files, and SHALL follow `subagent-coordinator` (loaded through the merge worker binding) for every merge worker report, SHALL resolve `merge.js`, `test-select.js`, `temp-root.js`, `review-delta.js`, and the `sai-state` CLI per `tool-resolution`, SHALL load no budget binding, and SHALL load none of `command-runner`, `worker-core`, `bounded-recovery`, `stop-options`, `unattended-runtime-recovery`, or `no-commit-guard`. The only subagent of a run SHALL be the merge worker; lookups that shared policies delegate to a `budget-explorer` SHALL be done by the coordinator itself.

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

`sai/tools/merge.js` SHALL offer only its fact and write actions (`preflight`, `provenance`, `simulate`, `conflicts`, `shortcut`, `correction`, `bundle`, `write`, `valid`, `resolution`, `verify`, `collision`, `renumber`, `duplicates`, and `status`) and SHALL NOT offer `enter --stage`, `instructions --stage`, `--reconstruct`, or `suite`. Worker instructions SHALL travel by pointer to the step files under `sai/commands/merge/steps/`, and replacement state SHALL travel by hand-over file.

#### Scenario: Retired entry point is unknown

- **WHEN** the merge tool's usage text is printed
- **THEN** it lists neither `enter`, `instructions`, nor `suite`

### Requirement: Harness-parity goal-driven merge

Claude Code and opencode SHALL run `/sai-merge` from the same coordinator, worker contract, step files, and `merge.js` engine, with the same arguments, authority, escalation options, and closing report; only the native picker, the standalone worker binding, and the continuation mechanics of each harness SHALL differ.

#### Scenario: Both harnesses render the same standalone binding

- **WHEN** the worker matrix materializes the merge worker binding for Claude Code and opencode
- **THEN** both render from their harness's standalone worker template and fetch the same `sai/commands/merge/worker.md`

### Requirement: Start questions precede the baseline

When the invocation leaves the branch or the method open, or the autostash question applies, the coordinator SHALL settle what is open in one question step right after the preflight, before it runs the pre-launch simulation, opens the run state, resolves the test command, and records the dirty git state. The open questions, in this order, SHALL be: the branch, when no branch argument is given, with the newest preflight `candidates` as options up to the picker capacity and the picker's free text for any other branch; the method (merge, rebase, or squash), when neither `--rebase` nor `--squash` is given, with no option marked as recommended; and the autostash question, when it applies. The coordinator SHALL ask every open question in one native picker call, answered in one turn: one `AskUserQuestion` call with one entry of `questions` per open question on Claude Code, and one `question` call with several questions on opencode. With no open question, the coordinator SHALL open no picker. On Claude Code, when the branch is open and the preflight returns fewer than 2 candidates, the coordinator SHALL ask the branch first in plain text and then the remaining open questions in one picker call; opencode SHALL keep one picker. When the native picker is unavailable, the coordinator SHALL ask a missing branch in plain text, the method SHALL be a merge, no autostash question SHALL be asked, and the run SHALL go on. Cancelling or dismissing the picker SHALL end the run with nothing launched and nothing written. A run that resumes an interrupted integration SHALL take the method from the `merge-run@1` store and SHALL ask nothing.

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

### Requirement: Coordinator stop shortcut

The `/sai-merge` coordinator SHALL decide once per conflict stop, after the capture and before any worker step, which files take a whole-side checkout without the worker. A file SHALL take the shortcut only when the safety check holds for stage 2 and the commit evidence and line indicators agree that the replayed change is already contained in the other side, allowing for an upstream version that evolved after the replayed commit; the decision SHALL come from the indicators, not from a fixed mechanical rule. A file whose safety check fails, or whose indicators are weak or contradict each other, SHALL go to the worker. In a merge the decision SHALL be made per file from the indicators of the source branch's commits. The coordinator SHALL route every file of the stop with its reason through `merge.js shortcut`, which SHALL run `git checkout --ours` for each shortcut path in the working tree only, check it in the materialized phase, give a rejected file its captured bytes back, and write every file's decision and reason to `stop-{n}-shortcuts.md` in the run directory; the coordinator SHALL send a rejected file to the worker, emit `record` with `ref` `shortcut`, and stage the passed paths. A shortcut file SHALL have no stop review. When files remain, the coordinator SHALL capture them again with `merge.js conflicts --record <run>/stop-{n}-rest.json` and the following steps SHALL use that latest capture. The shortcut SHALL use only the already authorized whole-side checkout and the existing resolution check, SHALL never touch the index, and the coordinator SHALL write no repository file directly. The behavior SHALL be the same on Claude Code and opencode.

#### Scenario: Contained change skips the worker

- **WHEN** a file's safety check holds and its indicators agree that the replayed change is already on the other side
- **THEN** `merge.js shortcut` resolves it with `git checkout --ours`, checks it in the materialized phase, and records the decision and reason in `stop-{n}-shortcuts.md`, and the coordinator stages it without sending it to the worker

#### Scenario: Failed safety check goes to the worker

- **WHEN** the safety check of a file fails for stage 2
- **THEN** the file takes no shortcut and goes to the worker

#### Scenario: Contradicting indicators go to the worker

- **WHEN** the replayed commit adds lines that the other side lacks
- **THEN** the coordinator takes no shortcut for that file and sends it to the worker

#### Scenario: Mixed stop is split

- **WHEN** a stop has both shortcut files and files that need judgment
- **THEN** the shortcut files are resolved and staged first, the remaining files are captured again in `stop-{n}-rest.json`, and the worker receives only those files

### Requirement: Partial materialized resolution check

`merge.js resolution` SHALL accept `--partial`, which checks only the files the resolution source names instead of requiring the complete affected file inventory, and SHALL still fail when the source names no affected file. `merge.js shortcut` SHALL check each shortcut file this way, as a `git-ours` resolution with no decisions.

#### Scenario: Shortcut files of a mixed stop pass alone

- **WHEN** a stop has several conflicted files and the resolution names only the shortcut files, each checked out from its captured stage
- **THEN** `merge.js resolution --phase materialized --partial` succeeds and lists only those files as checked

#### Scenario: Without partial the inventory stays complete

- **WHEN** the same resolution is checked without `--partial`
- **THEN** the check fails with an incomplete affected file inventory

### Requirement: Merge worker created at the first judgment

The `/sai-merge` coordinator SHALL create the merge worker only when a step needs judgment: the `resolve` or `reuse` step of a stop with files left after the shortcut, a final-tree correction, or a test correction of a new failure. A clean launch, and a run whose stops all take the shortcut and that needs no final-tree correction or test correction, SHALL create no worker. Once created, one worker SHALL serve the rest of the run, and Finalize SHALL dispose it only when one was created.

#### Scenario: All stops resolved by shortcut

- **WHEN** every file of every stop takes the shortcut and the final tree needs no correction
- **THEN** the run finalizes without creating a worker

#### Scenario: First correction creates the worker

- **WHEN** no worker exists and final verification finds a `new` failure
- **THEN** the coordinator creates the worker before it sends the test-correction step

#### Scenario: Final-tree correction creates the worker

- **WHEN** no worker exists and the final-tree review confirms a defect to correct
- **THEN** the coordinator creates the worker before it sends the final-correction step

### Requirement: Final-tree review of the integration result

Once the integration is whole (a merge with its resolution staged, a rebase after its last stop) and before the suite runs, the `/sai-merge` coordinator SHALL review the integration result as a whole: the diff of the final tree against the source branch over every file the run's commits touched, including commits replayed without conflicts and a launch without conflicts. It SHALL judge that diff against the commit intent of both sides, run `merge.js duplicates`, and write each finding and each judgment to `final-review.md` in the run directory. Each introduced duplicate block SHALL be judged: an intentional repetition SHALL stay with its reason, and a defect SHALL be corrected, never removed by a rule. A finding still open after 3 attempts SHALL be the obstacle `final-review`. Corrections SHALL follow the test-correction commit rule: on a merge they SHALL join the merge commit, and on a rebase they SHALL go in one additional local commit on top of the rebased branch.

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

### Requirement: Final-tree correction through the worker

The coordinator SHALL write no repository file to correct a final-tree finding. It SHALL send the worker `Active step: final-correction — follow sai/commands/merge/steps/final-correction.md` with each finding, its paths, lines, and occurrence ranges, capture the ranges the worker proposes with `merge.js correction --record <file> --source <accepted report>`, send the `resolve` step with that snapshot so the worker writes through `merge.js write`, review the diff, stage it, and run the duplicates check again. The final-correction report SHALL carry `analysis` and `corrections` as byte ranges with each file's `before_hash`, and SHALL report a correction that would change a conflict strategy's decision instead of making it.

#### Scenario: Defect is corrected through the existing correction path

- **WHEN** the final-tree review confirms an introduced duplicate block as a defect
- **THEN** the worker proposes the ranges in a `final-correction` report, the coordinator captures them with `merge.js correction`, and the worker writes the corrected text through `merge.js write` in its `resolve` step

### Requirement: Conflict signature in the stop snapshot

`merge.js conflicts` SHALL give every conflicted file a `signature` in the stop record and in its stdout summary, holding `path`, `category`, `regions` (the number of conflict regions), `region_lines` (per region, `[ours_lines, theirs_lines]`, the line counts of the two sides between the markers, with the base version left out), and `id`, the sha256 of the JSON array `[path, category, region_lines]`. The region text SHALL NOT be part of the signature. A file with no conflict region SHALL have `regions: 0`. Two files SHALL have the same signature exactly when their `id` values are equal, and that comparison SHALL decide reuse, never a worker's or the coordinator's reading.

#### Scenario: Changed region text keeps the signature

- **WHEN** two stops conflict on the same file with the same category and the same per-region line counts but different region text
- **THEN** `merge.js conflicts` reports the same signature `id` for that file at both stops

#### Scenario: A different conflict shape changes the signature

- **WHEN** a later stop conflicts on the same file with a different number of regions or different per-region line counts
- **THEN** the file's signature `id` differs from the earlier one

#### Scenario: File without regions

- **WHEN** a conflicted file has no conflict region, such as a binary file or a deletion on one side
- **THEN** its signature has `regions: 0` and an empty `region_lines`

### Requirement: Saved procedure reuse at a later stop

A completed `resolve` report MAY carry `recipe`, a list of `{path, signature}` entries naming a saved procedure the worker wrote as a Markdown file in `<run directory>/recipes/` and the signature `id` of the file it was saved from. The coordinator SHALL accept an entry only when that `id` belongs to a file the same stop record resolved by the worker's own decision, and SHALL keep each accepted entry as one line of `recipes.md` in the run directory, so a replacement worker and a resumed run still reuse it. A recipe SHALL hold no resolution text to paste: reuse SHALL write through `merge.js write`, and its result SHALL pass `merge.js resolution`. At a later stop, each file left after the shortcut whose signature `id` equals a `recipes.md` line SHALL go to the worker with `Active step: reuse — follow sai/commands/merge/steps/reuse.md` and its recipe path, and the files without a matching line SHALL take the `resolve` step. The coordinator SHALL check the reuse report with `merge.js resolution --partial`, whose confirmed decisions default to the report's `decisions`, and review the written files once under the stop review criteria with no fix rounds. A failed reuse report, a file the worker left untouched, a rejected check, or a review finding SHALL send those files to the `resolve` step with the same record and the findings, and SHALL remove their recipe line from `recipes.md`. A stop that went through an escalation SHALL save no recipe.

#### Scenario: Matching file reuses its recipe

- **WHEN** a later rebase stop holds a file whose signature `id` equals a line of `recipes.md`
- **THEN** the coordinator sends that file to the `reuse` step with the recipe path, checks the written result with `merge.js resolution --partial`, and reviews it in one pass with no fix rounds

#### Scenario: Only part of a stop matches

- **WHEN** a stop holds some files whose signature matches a saved recipe and other files that match none
- **THEN** the matching files take the `reuse` step and the remaining files take the `resolve` step

#### Scenario: Failed reuse returns to the normal step

- **WHEN** the reused procedure's result fails the `merge.js resolution` check or the single review pass finds a defect
- **THEN** the coordinator sends those files to the `resolve` step with the same record and the findings and removes their recipe line from `recipes.md`

#### Scenario: Escalated stop saves no recipe

- **WHEN** a stop is resolved after an escalation answered by the user
- **THEN** the coordinator accepts no `recipe` from that stop, so a later stop with the same signature gets its own decision

### Requirement: Merge recipe role field

`recipe` SHALL be one of the closed merge role fields in `sai/tools/worker-report-validator.js` (listed in its `validate --help`): a list of `{path, signature}` records, accepted only on a `completed` report. A merge report that carries `recipe` with any other status or shape SHALL be invalid.

#### Scenario: Recipe on a completed report validates

- **WHEN** a completed merge report carries `recipe` as a list of `{path, signature}` records
- **THEN** `worker-report-validator.js validate --kind terminal --command merge` accepts it

#### Scenario: Recipe on a failed report is rejected

- **WHEN** a failed merge report carries `recipe`
- **THEN** the validator rejects the report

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

When Start produced a simulation file, the coordinator SHALL emit `record` (`simulation`) to `merge-run@1` with its path once the run state opens. A completed run SHALL remove the simulation directory through `sai-state merge-close`, together with the run directory; a stopped, escalated, or unanswered run SHALL keep it. A run that ends before the simulation is recorded, including one that ends while the run state opens (a tool error, or a stored run that ended outside this command), SHALL remove the simulation directory. A run that ends at the start questions SHALL leave no simulation directory, because the simulation runs only after the answers.

#### Scenario: Simulation file is recorded when the run state opens

- **WHEN** a fresh run opens its run state after a simulation wrote its file
- **THEN** the coordinator emits `record` with ref `simulation` and that file's path

#### Scenario: Run that ends while the run state opens removes the simulation directory

- **WHEN** Start produced a simulation file and the run ends in the step that opens the run state, before `record` (`simulation`) is emitted
- **THEN** the simulation directory is removed

#### Scenario: Cancelled method question removes the simulation directory

- **WHEN** the user cancels the start picker that holds the method question
- **THEN** the run ends with nothing launched and no simulation directory exists, because the simulation has not run

### Requirement: Merge resolves its test command through the shared resolver

The merge coordinator SHALL resolve the test command once, before the launch, with `test-select.js command --cwd <project-root>` under `sai/policies/test-execution.md`, and SHALL keep the answer in `assumptions.md`. `merge.js` SHALL NOT discover a test command or a suite itself. A `none` answer SHALL make the verification unavailable, and the closing report SHALL say so; an `ambiguous` answer SHALL be the obstacle `test-command`. No test SHALL run before the launch: `sai-state merge-open` SHALL record only the dirty git state (`git status --porcelain` to `baseline-dirty.txt` in the run directory), and the coordinator SHALL pass its path as the `baseline` of the `launch` event of `merge-run@1`.

#### Scenario: No test runs before the launch

- **WHEN** a run with a resolved test command reaches its launch
- **THEN** no test has run, and `baseline-dirty.txt` holds the dirty git state recorded before the launch

#### Scenario: An ambiguous command is an obstacle

- **WHEN** the resolver answers `ambiguous`
- **THEN** the coordinator works the `test-command` obstacle with its budget of 3 attempts

### Requirement: Merge verification runs related tests on the final tree

The tests SHALL run once on the final tree, after the resolution is staged for a merge and after the last stop for a rebase, never per stop, and after the final-tree review. The test set SHALL be the tests related to the conflicted files and to the files that the final-tree review or a test correction changed, selected with `test-select.js select` on a list of only those conflicted and corrected files, with the conflicted test files as indicated tests; a merge with no conflict and no correction SHALL run no test. An untrusted selection SHALL run the degraded set: the `build_command` line when it is not `null`, the conflicted test files, and the related tests of the resolved files, with no regression guards and never the full suite. The coordinator SHALL build one exact command line per group of the selection from that group's `command`, its `scoping_idiom`, and the group's `tests`, prefixing `cd <dir> && ` for a group whose `dir` is not `.`, and SHALL run them with `merge.js verify --command '<line>' --record <file>`, repeating `--command` once per group: every line runs and the verification fails when any line fails. An `unavailable` verify result SHALL be the obstacle `test-command`. Each failing test SHALL be classified under `sai/policies/test-execution.md` against the pre-launch `HEAD`: rerun once with `merge.js verify`, then run at the pre-launch `HEAD` through `test-select.js swap --base <pre-launch HEAD> --paths-file <the files that differ between the pre-launch HEAD and the final tree, deletions included>` and `restore`, leaving the index that holds the resolution unchanged; a `restore` that answers `failed` SHALL block the run. Flaky and pre-existing failures SHALL be reported and SHALL NOT block. Only a new failure SHALL block: it SHALL be the obstacle `new-failure`, corrected through the worker's test-correction and `resolve` steps and verified again with the selection computed again; on a merge the correction SHALL join the merge commit, and on a rebase it SHALL be one additional local commit on top of the rebased branch.

#### Scenario: Only tests related to the integration run

- **WHEN** the conflicted and corrected files together touch two source files and `select` reports three related test files
- **THEN** `merge.js verify` runs the command line of each group over that group's files on the final tree

#### Scenario: A failure the pre-launch HEAD already had does not block

- **WHEN** a failing test fails again on its rerun and also fails with the changed paths swapped to the pre-launch `HEAD`
- **THEN** `restore` brings the final tree back, the test is reported as pre-existing, and finalization goes on

#### Scenario: A confirmed new failure blocks

- **WHEN** a failing test fails again on its rerun and passes at the pre-launch `HEAD`
- **THEN** the coordinator works the `new-failure` obstacle before finalizing

#### Scenario: Classification never runs at a conflict stop

- **WHEN** a rebase stops on a conflict
- **THEN** no test runs and no `swap` happens until the rebase has finished

#### Scenario: One line per group runs from its own directory

- **WHEN** the selection holds tests in a workspace package whose `dir` is not `.`
- **THEN** that group's `--command` line carries the `cd <dir> && ` prefix and its test paths are relative to the package, and the verification adds no cache-bypass option

### Requirement: Merge verify takes only an explicit command line

`merge.js verify` SHALL require `--command <test-command-line>`, the exact line the coordinator built from the resolver and the selection, and SHALL accept that option repeated once per group of the selection. It SHALL run every line in order and SHALL fail when any line fails; a single line SHALL keep the previous output shape, and several SHALL report `commands` with the evidence of each run, beside `failing` naming the failing tests when the output allows it. It SHALL NOT accept `--baseline`, `--baseline-record`, `--suite`, or `--suite-hash`, and SHALL NOT compare its result with a baseline. Its `verification_result` SHALL be `passed`, `failed`, or `unavailable`.

#### Scenario: Verify without a command is refused

- **WHEN** `merge.js verify` is called without `--command`
- **THEN** it exits with a usage error and runs no test

#### Scenario: Every line runs and any failure fails the verification

- **WHEN** `merge.js verify` receives `--command` twice and the second line fails
- **THEN** both lines run once, `verification_result` is `failed`, `commands` lists both lines, and `failing` names the failing test of the second line

### Requirement: Merge runs one final full suite only after a production or build conflict

After the test set of the merge verification has run, `test-select.js classify` SHALL decide whether the final tree runs the full suite. The classifier SHALL assign each conflicted file one class in this order: `build` for a build or dependency file of the closed list (`package.json`, `package-lock.json`, `pnpm-lock.yaml`, `yarn.lock`, `*.lock`, `*.csproj`, `*.sln`, `Directory.Build.props`, `Directory.Packages.props`, `global.json`, `NuGet.config`), `test` for a test file, `other` for a file of a type in `NEVER_CODE`, and `production` for the rest. A `production` or `build` verdict SHALL run the full suite once on the final tree, unless the final tree's hash (`git write-tree` of the staged resolution for a merge, the tree of `HEAD` for a finished rebase) equals the `full_suite_tree` of `merge-run@1`, and a green run SHALL record that hash with the `full-suite` event; a correction round SHALL NOT repeat the full suite. A `test` or `other` verdict, or no conflicted file, SHALL run no full suite. The closing report SHALL state the full-suite result or why none ran, and SHALL NOT refer the full suite to CI.

#### Scenario: A production conflict runs the full suite once

- **WHEN** a conflicted file is production code
- **THEN** `classify` answers `production` and the final tree runs the full suite once

#### Scenario: A test-only conflict runs no full suite

- **WHEN** every conflicted file is a test, documentation, or `openspec/` file
- **THEN** `classify` answers `test` or `other` and no full suite runs

#### Scenario: A clean merge runs no test

- **WHEN** the merge has no conflict and no correction
- **THEN** no test and no full suite run
