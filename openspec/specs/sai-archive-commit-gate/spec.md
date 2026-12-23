# sai-archive-commit-gate Specification

## Purpose

Defines the post-archive commit gate of `/sai-archive`: the three-option selector, archive-path staging, the empty-index and pushed-HEAD guards, fast-track auto-selection, and retired-capability body lines.

## Requirements

### Requirement: sai-archive presents a three-option commit gate after the CLI archive succeeds

After `openspec archive <name> --yes --json` succeeds — the delta-spec sync, the archive move, and the archive summary — `/sai-archive` SHALL present a closed-choice action-selector gate through the harness-native option-picker with exactly three options, in this order:

1. Create a new commit — stages exactly the archive paths and creates a new commit whose message the `sai-archive-worker` authors under `sai/policies/commit-rules.md`, plus the archived change's closing lines.
2. Amend the latest commit — stages exactly the archive paths and amends the latest commit, adding any of the archived change's closing lines that its message lacks.
3. Do nothing — leaves the index untouched; no staging and no commit.

The new-commit option SHALL carry the `Recommended` marker, and no other option SHALL carry it. Options 1 and 2 SHALL run their commit action only when the shared empty-index guard passes (see the empty-index guard requirement).

#### Scenario: Gate fires after the CLI archive succeeds

- **WHEN** `/sai-archive` completes the archive move and any delta-spec sync and prints the archive summary
- **THEN** the agent presents the three-option action-selector gate through the native option-picker, with the new-commit, amend, and do-nothing options in that order

#### Scenario: The new-commit option carries the Recommended marker

- **WHEN** the gate is presented
- **THEN** the new-commit option is labelled or marked as Recommended and no other option carries the marker

### Requirement: The gate asks first and stages only the archive paths

The gate SHALL be presented before any staging. `git add` SHALL run only after the user selects an option, only for options 1 and 2, and SHALL stage exactly the **archive paths** through `archive-plan.js stage`: the `owned_staging_paths` of the archive plan the run computed and wrote with `plan --output` before the CLI archive moved the change. They are the archived copies of the change files, the originals the move removed from the index (so the commit records the moved directory's removal instead of leaving the original change tracked beside its archived copy), and the main specs the archive wrote, created, or deleted. The plan's `omitted_ignored_paths` SHALL stay out, each reported as `[sai-archive] warning: omitted ignored untracked path: <path>`. Staging SHALL be pathspec-scoped and deletion-aware; the agent SHALL NOT use an unscoped `git add -A`, `-f`, or any broader sweep and SHALL NOT stage any other path. The do-nothing option SHALL stage nothing and SHALL leave the index untouched. Options 1 and 2 SHALL run their commit action only when the shared empty-index guard passes: when the archive-path staging leaves the index with no staged changes, the agent SHALL stage but SHALL NOT run the commit action.

#### Scenario: No staging before selection

- **WHEN** the gate is presented and no option has been selected yet
- **THEN** no `git add` has run and the index is exactly as it was when the gate was reached

#### Scenario: Amend stages exactly the archive paths

- **WHEN** the user selects the amend option and the archive-path staging leaves a non-empty staged diff
- **THEN** the agent stages only the plan's owned staging paths and runs `git commit --amend --no-edit`

#### Scenario: New commit stages exactly the archive paths

- **WHEN** the user selects the new-commit option and the archive-path staging leaves a non-empty staged diff
- **THEN** the agent stages only the plan's owned staging paths and creates a new commit with the authored message

#### Scenario: A tracked change directory's removal is committed

- **WHEN** the change directory was tracked before the CLI moved it and the user selects a commit option
- **THEN** the plan's owned staging paths include the removed originals, so after the commit neither the original path is tracked nor an unstaged deletion remains

#### Scenario: Do nothing leaves the index untouched

- **WHEN** the user selects the do-nothing option
- **THEN** the agent runs no `git add` and no `git commit`, and the index is exactly as it was when the gate was reached

### Requirement: The gate is skipped when git status shows no changes

When the CLI archive completes and `git status` shows no changes, `/sai-archive` SHALL skip the gate entirely — no prompt, no staging, and no commit.

#### Scenario: No working-tree changes skips the gate

- **WHEN** the CLI archive completes and `git status` reports no changes
- **THEN** the agent does not present the gate and runs no `git add` and no `git commit`

### Requirement: The amend path applies the pushed-HEAD guard per commit-rules

For the amend option, the agent SHALL run the pushed-HEAD check before staging with `git log '@{push}..HEAD' --oneline` as one quoted Git argument. When `@{push}` does not resolve, it SHALL treat HEAD as unpushed; when the output is empty with HEAD matching the push target, it SHALL warn and require secondary confirmation before amending. On decline, it SHALL leave the index unchanged. After the check, it SHALL stage only archive paths and run the shared empty-index guard. When staged changes remain, it SHALL read the latest commit message with `git log -1 --format=%B` and determine which of the archived change's closing lines from `sai/policies/commit-rules.md` § Closing Lines that message lacks. With no missing line, it SHALL run `git commit --amend --no-edit`. Otherwise it SHALL run `git commit --amend -F -` with the current message plus the missing lines passed literally on standard input under `@sai/policies/command-execution.md`.

#### Scenario: Unpushed HEAD amends without extra confirmation

- **WHEN** the user selects amend, HEAD is not already pushed, and staging leaves a non-empty staged diff
- **THEN** the agent stages archive paths and runs the amend without secondary confirmation

#### Scenario: No configured upstream treats HEAD as unpushed

- **WHEN** the user selects amend, HEAD has no configured upstream so `@{push}` does not resolve, and staging leaves a non-empty staged diff
- **THEN** the agent treats HEAD as unpushed and runs the amend without secondary confirmation

#### Scenario: Pushed HEAD warns and requires secondary confirmation

- **WHEN** the user selects amend and HEAD is already pushed
- **THEN** the agent prints a warning and asks for secondary confirmation before amending

#### Scenario: Declined secondary confirmation aborts the amend with the index untouched

- **WHEN** the pushed-HEAD guard fires and the user declines secondary confirmation
- **THEN** the agent performs no amend or commit and leaves the index as it was at the gate

#### Scenario: Amend adds a missing closing line

- **WHEN** the user selects amend, staging leaves a non-empty staged diff, and the latest commit message lacks the archived change's `Closes` line
- **THEN** the agent runs `git commit --amend -F -` with the current message plus that line

#### Scenario: Amend keeps a message that already closes the issue

- **WHEN** the user selects amend and the latest commit message already contains every closing line of the archived change
- **THEN** the agent runs `git commit --amend --no-edit`

### Requirement: Fast-track auto-selects the new-commit option

When `--fast-track` is active for `/sai-archive`, the agent SHALL NOT present the three-option gate; it SHALL auto-select the new-commit option. Because a new commit is never destructive, the pushed-HEAD guard SHALL NOT apply to the fast-track path: there is no pushed-HEAD check, no do-nothing fallback, and no pushed-HEAD explanatory line. The shared empty-index guard SHALL still apply: when staging exactly the archive paths leaves the index with no staged changes, the agent SHALL NOT create a commit and SHALL print the guard's single explanatory line. The empty-index guard SHALL run before the archive worker authors the message. The gate never applies `/sai-commit`'s steps, so no secret-file confirmation stop exists on this path: the staging scope is fixed to exactly the archive paths under `openspec/`. When `git status` shows no changes, the gate and its fast-track auto-selection SHALL be skipped, per the skip rule. No other gate SHALL be affected.

#### Scenario: Fast-track auto-commits via a new commit

- **WHEN** `/sai-archive {name} --fast-track` completes the CLI archive and staging the archive paths leaves a non-empty staged diff
- **THEN** the agent presents no gate prompt, stages exactly the archive paths, has the archive worker author the message under `sai/policies/commit-rules.md`, and creates a new commit

#### Scenario: Fast-track commits nothing when staging leaves the index empty

- **WHEN** `/sai-archive {name} --fast-track` completes the CLI archive and staging the archive paths leaves the index with no staged changes
- **THEN** the agent does not create a commit, prints the guard's explanatory line, and runs no further git mutation

### Requirement: The gate applies a shared empty-index guard after staging

After `git add` of the archive paths for the amend option, the new-commit option, or the fast-track auto-selection, and BEFORE executing `git commit --amend` or creating the new commit, the agent SHALL check whether the index contains staged changes (the `empty` verdict of `archive-plan.js stage`). When the staged diff is empty (the archive-path staging staged nothing), the agent SHALL NOT amend and SHALL NOT create a commit, SHALL print exactly the single line `[sai-archive] no commit: staging left the index empty`, and SHALL leave the index exactly as it was after staging. The guard is shared between the two commit options and between the interactive and fast-track paths: it prevents the amend option from rewriting HEAD with an identical tree (a pointless SHA) and prevents the new-commit option from committing nothing. The guard does not alter the amend path's ordering: the pushed-HEAD guard SHALL still run BEFORE any staging, exactly as the amend requirement specifies, so the sequence remains pushed-HEAD check, then `git add`, then the empty-index check.

#### Scenario: Empty index after staging skips both commit options

- **WHEN** the user selects the amend or new-commit option and staging the archive paths leaves the index with no staged changes
- **THEN** the agent neither amends nor creates a commit and prints exactly the line `[sai-archive] no commit: staging left the index empty`

#### Scenario: The guard runs before the commit action

- **WHEN** the amend option, the new-commit option, or the fast-track auto-selection has staged the archive paths
- **THEN** the empty-index check runs before `git commit --amend` or the new commit executes, and for the amend option the pushed-HEAD guard has already run before any staging

### Requirement: The archive commit gate does not adopt the commit-auth-gate option set

The archive commit gate SHALL NOT use the `yes` / `no` / `Allow on this session` option set of the `commit-auth-gate` capability, SHALL NOT set or read the session-scoped commit-authorization flag, and SHALL NOT offer any session grant. The gate's options SHALL be exactly the amend / new commit / do nothing selector defined by this capability, and the `commit-auth-gate` requirements SHALL NOT govern this gate.

#### Scenario: The gate presents its own three options, not the commit-auth-gate set

- **WHEN** the archive commit gate is presented
- **THEN** its options are amend, new commit, and do nothing, and no `yes` / `no` / `Allow on this session` option is offered

#### Scenario: The session commit-authorization flag is neither set nor read

- **WHEN** any option of the archive commit gate is selected
- **THEN** the session-scoped commit-authorization flag of the `commit-auth-gate` capability is neither set nor read

### Requirement: The authored commit message body SHALL name every retired capability id

Whenever the archive invocation retired one or more capabilities — the capability-emptying delta
retirement declared through `retire_capabilities: true` — and a commit is actually created on this
gate, the authored message SHALL name every retired capability id on its own line in the message
**body**, not only the first. The two conditions SHALL be independent: a retirement with no commit
SHALL produce no body line, whether the gate ended through the skip rule, the shared empty-index
guard, a declined secondary confirmation, or the do-nothing option; and a commit with no
retirement SHALL produce none either. The line SHALL live in the body only and SHALL NOT enter the
subject, so the subject remains exactly what the archive worker derives under `commit-rules.md`
from the staged state and the Conventional Commits format of `sai/policies/commit-rules.md`
is unchanged. The rule SHALL apply wherever this gate authors a message — the new-commit path and
the fast-track path alike — and SHALL NOT apply to `git commit --amend --no-edit`, which authors
no message. It SHALL add no gate, no prompt, and no extra commit, and SHALL change neither the
skip rule, the staged paths, the empty-index guard, nor the pushed-HEAD guard.

#### Scenario: A retirement that reaches a commit names its ids in the body

- **WHEN** the invocation retired two capabilities and the gate creates a commit on the new-commit or fast-track path
- **THEN** the authored message body carries one line per retired capability id and the subject is unchanged

#### Scenario: A retirement with no commit produces no body line

- **WHEN** the invocation retired a capability but the gate ends without creating a commit, through the skip rule, the empty-index guard, or the do-nothing option
- **THEN** no message is authored and no retired-capability line exists anywhere

#### Scenario: The amend --no-edit path is untouched

- **WHEN** the gate takes the `git commit --amend --no-edit` path after a retirement
- **THEN** no message is authored and no retired-capability line is added

### Requirement: The archive worker authors the new-commit message with the plan's fixed lines

For the new-commit option, the coordinator SHALL create the `sai-archive-worker` when none is alive and SHALL send it the `--archive-commit-message` envelope with the plan's `commit_body_lines` and `closing_line`. The worker SHALL author the subject and body from the staged diff under `sai/policies/commit-rules.md`, the single source of message rules, SHALL put each given body line in the body and the given closing line as the last footer line, and SHALL add no other fixed line and no closing line of its own. After the shared empty-index guard passes, the coordinator SHALL pass the worker's complete message literally on standard input to `git commit -F -` under `@sai/policies/command-execution.md`. The picker selection remains the per-invocation authorization, and no additional authorization question is presented. An amend asks the worker for nothing.

#### Scenario: Message is composed from the staged diff

- **WHEN** the user selects the new-commit option and archive-path staging leaves a non-empty staged diff
- **THEN** the archive worker authors the message from the staged diff and the coordinator commits with it

#### Scenario: Commit rules are referenced, not duplicated

- **WHEN** the archive contract describes new-commit message composition
- **THEN** it names `commit-rules.md` as the source and does not restate its message rules

#### Scenario: The picker selection is the per-invocation authorization

- **WHEN** the user selects the new-commit option and archive-path staging leaves a non-empty staged diff
- **THEN** the coordinator stages and commits without asking a second authorization question

#### Scenario: The new-commit message is delivered literally

- **WHEN** the authorized archive message contains multiline, Unicode, or shell-sensitive characters
- **THEN** the available Bash or PowerShell 7 transport passes it unchanged to `git commit -F -`

#### Scenario: The new commit carries the plan's closing line

- **WHEN** the user selects the new-commit option and the plan's `closing_line` is `Closes owner/repo#N`
- **THEN** the committed message carries that line, taken from the plan and not authored by the worker

### Requirement: An unattended archive commit takes the new-commit path

Under `--unattended` the archive commit gate SHALL skip the three-option selector, SHALL run the **Create a new commit** option directly, and SHALL never amend.

#### Scenario: Unattended archive creates a new commit

- **WHEN** `/sai-archive --unattended` reaches the commit gate with changes
- **THEN** the gate creates a new commit without showing the selector and does not amend
