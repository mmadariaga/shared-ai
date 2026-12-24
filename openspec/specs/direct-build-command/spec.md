# direct-build-command Specification

## Purpose
TBD - created by archiving change sai-direct-build-command. Update Purpose after archive.

## Requirements

### Requirement: Mirrored non-interactive Direct Build command

SAI SHALL ship a `/sai-direct-build` command on Claude Code and opencode whose wrappers fetch the harness fetch skill and `sai/commands/direct-build/coordinator.md`, and forward an invocation envelope with `command_name: direct-build` and `arguments_value: $ARGUMENTS`. The two wrappers SHALL stay mirrored. The Claude Code wrapper SHALL declare an argument hint that lists the `/sai-plan` input forms without the change name: a pasted change document, `--document-file <path> --document-hash <sha256>`, or one `https://` issue URL, followed by `--publish yes|no` and `--expert no|auto|ask`. The wrapper description SHALL state that the input is a change document crystallized by `/sai-explore`, or its published issue, and that a change name alone is not an input. The command SHALL run the Direct Build route with no route picker and SHALL NOT be `/sai-build`: it plans nothing and does not use the RED and GREEN workers.

#### Scenario: Both wrappers fetch the same coordinator card

- **WHEN** the Claude Code and opencode wrappers of `/sai-direct-build` are read
- **THEN** each fetches its harness fetch skill and then `sai/commands/direct-build/coordinator.md`, forwarding `command_name: direct-build`

### Requirement: Block verification before any work

Before any dispatch or write, the command SHALL verify the document file against the hash in the same tool call that parses its arguments: `invocation.js direct-build` verifies the file and reads its change name, returning `{ok: true, document_file, hash, change_name, expert}`. A file that is missing, unreadable, unsafe, is a retired `Ready to Propose` block, or does not match the hash SHALL end the run with `Cannot start /sai-direct-build: the document file does not verify against --document-hash ({problem}).`, naming the tool's problem, writing nothing and dispatching nothing. The command SHALL never rebuild the document from chat. A verified document without exactly one kebab-case `Change name:` line in its `## Change` section SHALL end the run with `Cannot start /sai-direct-build: the change document needs exactly one kebab-case "Change name:" line in "## Change" (line {n}: {detail}).`. The verified document file SHALL be the only substantive input of the run.

#### Scenario: Mismatched hash writes nothing

- **WHEN** `/sai-direct-build` receives a `--document-file` whose content does not match `--document-hash`
- **THEN** it prints the verification stop line with the problem, writes nothing, and starts no worker

#### Scenario: A change name that is not kebab-case stops at Start

- **WHEN** `/sai-direct-build` receives a verified document whose `Change name:` is not kebab-case
- **THEN** `invocation.js direct-build` refuses it with the change-name stop line, and the run writes nothing and starts no worker

### Requirement: Explore Direct Build card as the run

After verification the command SHALL follow `sai/commands/direct-build/coordinator.md` as its run, acting as that card's document provider: the verified pair SHALL serve every dispatch, including backfill preparation and replacement workers. It SHALL leave caller-owned files intact and release its own paste or import directory after the last consumer. The command SHALL keep its run state in the conversation only: a new invocation starts from the beginning, and the active change is the document's change name. Issue import and independently authorized assignment SHALL NOT require publication approval. The command SHALL keep the document's `Backlog origin:` line as provenance for the backfill and the archive. The Direct Build route of `/sai-explore` SHALL NOT run this card: it prints the `/sai-direct-build` hand-off for a new chat.

#### Scenario: Restart with a change directory

- **WHEN** a verified document names an existing `openspec/changes/<name>/` directory
- **THEN** the command starts a fresh attempt rather than refusing the document because the directory exists

#### Scenario: Explore route unchanged

- **WHEN** the Direct Build route is chosen in `/sai-explore`
- **THEN** Explore prints the `/sai-direct-build` command for a new chat and loads no Direct Build card

### Requirement: Single local commit authorization

Invoking the command SHALL consent to the delegated writes of the Direct Build route and SHALL pre-authorize one local temporary commit per stage and exactly one final local commit, which carries the archived change and the squashed temporary commits of the run. The command SHALL record no change telemetry and SHALL make no commit beyond its temporary commits and that one final commit. It SHALL push nothing unless the publication answer is `yes`; then it SHALL make one non-force push and one PR/MR creation or update at the approved destination after the final commit. A stopped or failed run SHALL publish nothing.

#### Scenario: No telemetry commit

- **WHEN** a `/sai-direct-build` run archives its change and makes its final commit
- **THEN** no change telemetry is recorded, no commit beyond the temporary commits and the final commit is made, and the report says that no telemetry was recorded

### Requirement: Closing literal only on completion

The card's run SHALL dispose every worker and helper still alive before its closing report, in every outcome, and close with the card's terminal report. It SHALL print `Direct build done.` as the last line of the output, alone on its line, only when the archive worker returned a clean `completed` result, the archive commit is confirmed, and the closing-footer check left the archive plan's `closing_line` as the last non-empty line of that commit. An escalation SHALL go through the native picker; a stopped, cancelled, or unanswered run, or one whose escalation was dismissed, or a run whose closing-footer amendment failed, SHALL print its report and end without the closing literal, so a headless caller reads the missing line as an escalation.

#### Scenario: Unanswered escalation omits the literal

- **WHEN** a `/sai-direct-build` run escalates and no user answers
- **THEN** the stop report is printed and `Direct build done.` is not

#### Scenario: A present footer allows the closing literal

- **WHEN** the archive worker's result is clean, the archive commit is confirmed, and the plan's `closing_line` is its last non-empty line
- **THEN** the report ends with `Direct build done.` alone on its last line

### Requirement: Direct Build command capability profile

`sai/install-manifest.json` SHALL assign `sai-direct-build` the `direct-build-command` capability profile: a mutation coordinator with temp-only native writes, task stop, the `safe-operations` and `fetch` skills, shell access including `subagent-reports.js` and `issue-import.js`, and delegation limited to the executor, the explorer, `sai-direct-build-worker`, `sai-backfill-worker`, `sai-archive-worker`, and `sai-expert-worker`, translated for both Claude Code and opencode. The profile SHALL also cover the backlog issue import, the branch creation, the assignment, and the publication that the URL form and a `yes` publication answer require.

#### Scenario: Delegation limited to the Direct Build workers

- **WHEN** the `direct-build-command` profile is resolved
- **THEN** its delegates are exactly the executor, the explorer, `sai-direct-build-worker`, `sai-backfill-worker`, `sai-archive-worker`, and `sai-expert-worker`

### Requirement: Model customization for the command

The model customization menu SHALL list `command:sai-direct-build` with context `Large` and difficulty `↑↑↑`, ordered after `sai-build` in the implementation group, and every default preset under `sai/presets/` SHALL carry a `command:sai-direct-build` entry equal to its `command:sai-build` entry.

#### Scenario: Default preset entry matches sai-build

- **WHEN** a default preset is read
- **THEN** its `command:sai-direct-build` entry equals its `command:sai-build` entry

### Requirement: The closing-footer amendment SHALL keep one commit

After the archive worker's clean `completed` result and before its closing report, `/sai-direct-build` SHALL run the card's closing-footer check against the archive plan's `closing_line` with `archive-plan.js footer --amend`, which amends the final commit's message itself when the line is missing, moved, or beside another `Closes` line and answers `present`, `amended`, or `failed`. The amendment SHALL create no second commit, record no telemetry, and push nothing; a plan without a `closing_line` SHALL run no check.

#### Scenario: A missing footer is amended on the one commit

- **WHEN** the final commit message lacks the plan's `closing_line`
- **THEN** the footer tool appends the line, amends that same commit and answers `amended`, and the run still holds exactly one local commit with no telemetry commit

#### Scenario: A failed amendment ends the run without the literal

- **WHEN** the footer tool answers `failed` for the final commit's message
- **THEN** the report names the affected commit and `Direct build done.` does not print

### Requirement: Expert agent answer resolved at Start

`/sai-direct-build` SHALL resolve its expert agent answer once at Start, after the document hash and `Change name:` checks and before any write or worker dispatch, from the `--expert` value it kept, then the `expert.build` setting, then the Start question. It SHALL keep the answer in the conversation because the command has no store, and Step 6c SHALL read only that held answer and SHALL never read the setting again.

#### Scenario: Answer resolved before the first write

- **WHEN** the invocation carries no `--expert` and `expert.build` is absent, invalid, or unreadable
- **THEN** the command asks the Start question after the document hash and `Change name:` checks and before any write or worker dispatch, and keeps the answer in the conversation.

#### Scenario: Argument answers without a question

- **WHEN** the invocation carries `--expert no`
- **THEN** no Start question is asked, the held answer is `no`, and Step 6c records `expert_checkpoint: skipped`.

#### Scenario: A setting edited mid-run never changes the answer

- **WHEN** the setting is edited after Start resolved the answer
- **THEN** Step 6c uses the answer held from Start and the run is unchanged.

### Requirement: Undeliverable expert agent question stops the command

An absent, invalid, or unreadable `expert.build` SHALL reach the Start question and SHALL never resolve to `no`, and a dismissed question SHALL be `no`. Without the harness question tool (`AskUserQuestion` on Claude Code, `question` on opencode) in the live tool catalog, the command SHALL print `Cannot start /sai-direct-build: no expert agent answer; pass --expert no, auto or ask, or set expert.build.` and end the run, writing nothing and dispatching nothing.

#### Scenario: Unpresentable question stops before any write

- **WHEN** the live tool catalog holds no harness question tool and neither the argument nor the setting answers
- **THEN** the command prints `Cannot start /sai-direct-build: no expert agent answer; pass --expert no, auto or ask, or set expert.build.`, writes nothing, and dispatches nothing.

#### Scenario: Dismissed question is no

- **WHEN** the user dismisses the Start question
- **THEN** the held answer is `no` and the run continues without the checkpoint.

### Requirement: Direct Build input forms

`/sai-direct-build` SHALL accept exactly one input: a pasted change document, one `--document-file <path>` and `--document-hash <sha256>` pair, or one `https://` issue URL, classified and validated by the same rules as `/sai-plan`. It SHALL accept `--publish yes|no` and `--expert no|auto|ask`, each answering its question in advance, and it SHALL run one change per invocation. It SHALL refuse, writing nothing, a change name alone, a change name with free text, free text with no document, and the retired `--block-file` and `--block-hash` flags. The `--expert` argument SHALL keep its values: a bare `--expert` means `auto`, and any other value ends the run before anything is written.

#### Scenario: Change name alone is refused

- **WHEN** `/sai-direct-build` receives a change name with no document and no issue URL
- **THEN** it ends the run without writing anything and points to `/sai-explore` to crystallize the change or to `/sai-build` for a change already planned

#### Scenario: A retired block flag is refused as retired

- **WHEN** `/sai-direct-build` receives a `--block-file` or `--block-hash` argument
- **THEN** it ends the run before any other check, names the retired format, and writes nothing

### Requirement: Direct Build publishes its pull request

When the publication answer is `yes` and its authorized target is held, `/sai-direct-build` SHALL publish the pull request or merge request of the change after the final commit and its closing footer are confirmed, by following `sai/commands/build/publication.md`. The publication SHALL receive the archived change name as `closing_change` and the archive plan's `closing_line`; a plan without a `closing_line` SHALL pass the change name alone and send no closing line. The request SHALL be published ready for review and SHALL NEVER be published as a draft. The closing report SHALL give the request URL and its state, or, when the publication was skipped, refused, or left incomplete, the reason together with any push that was confirmed. A failed or skipped publication SHALL leave the run completed.

#### Scenario: Ready request with the closing line

- **WHEN** the publication answer is `yes`, its authorized target is held, the final commit and its closing footer are confirmed, and the archive plan carries a `closing_line`
- **THEN** the request is published ready for review, the publication receives the archived change name and that `closing_line`, and the closing report gives the request URL and its state

#### Scenario: Plan without a closing line

- **WHEN** the archive plan of the published change carries no `closing_line`
- **THEN** the publication receives the archived change name alone and sends no closing line

#### Scenario: Failed publication leaves the run completed

- **WHEN** the publication of the change is skipped or fails after the final commit and its closing footer are confirmed
- **THEN** the closing report gives the reason, together with any confirmed push, and the run stays completed
