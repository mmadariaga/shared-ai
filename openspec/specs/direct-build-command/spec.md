# direct-build-command Specification

## Purpose
TBD - created by archiving change sai-direct-build-command. Update Purpose after archive.

## Requirements

### Requirement: Mirrored non-interactive Direct Build command

SAI SHALL ship a `/sai-direct-build` command on Claude Code and opencode whose wrappers fetch the harness fetch skill and `sai/commands/direct-build/coordinator.md`, and forward an invocation envelope with `command_name: direct-build` and `arguments_value: $ARGUMENTS`. The two wrappers SHALL stay mirrored, and the Claude Code wrapper SHALL declare the argument hint `--document-file <path> --document-hash <sha256>`. The command SHALL run the Direct Build route with no route picker and SHALL NOT be `/sai-build`: it plans nothing and does not use the RED and GREEN workers.

#### Scenario: Both wrappers fetch the same coordinator card

- **WHEN** the Claude Code and opencode wrappers of `/sai-direct-build` are read
- **THEN** each fetches its harness fetch skill and then `sai/commands/direct-build/coordinator.md`, forwarding `command_name: direct-build`

### Requirement: Block reference arguments

The command SHALL take `--expert [no|auto|ask]` out, in the separate or the attached `--expert=<value>` form, where a bare flag at the end of the arguments or before another option is `auto`, any other next word is an invalid value, and the argument wins over the `expert.build` setting; a value other than `no`, `auto`, or `ask`, or a second `--expert`, SHALL end the run before anything is written with `Cannot start /sai-direct-build: --expert takes no, auto or ask.` It SHALL then require exactly one `--document-file <path>` and exactly one `--document-hash <sha256>`, on separate lines or in either order, and nothing else. When either is missing or repeated, or the arguments hold anything else (a pasted document, a change name, or any other option including `--fast-track` and `--supervised`), the command SHALL print `Cannot start /sai-direct-build: pass --document-file <path> and --document-hash <sha256> (the pair that sai-state block --export returns).` and end the run, writing nothing. A retired `--block-file` or `--block-hash` argument, bare or attached, SHALL instead end the run before any other check with `Cannot start /sai-direct-build: ` followed by the retired-format detail of `change-document.js`, writing nothing.

#### Scenario: Pasted block instead of a reference

- **WHEN** `/sai-direct-build` receives a pasted document or a change name instead of the `--document-file` and `--document-hash` pair
- **THEN** it prints the usage stop line and ends the run without writing anything

#### Scenario: A retired block flag is refused as retired

- **WHEN** `/sai-direct-build` receives a `--block-file` or `--block-hash` argument
- **THEN** it prints that the `Ready to Propose` block is a retired format and ends the run without writing anything

### Requirement: Block verification before any work

Before any dispatch or write, the command SHALL verify the document file against the hash in the same tool call that parses its arguments: `invocation.js direct-build` verifies the file and reads its change name, returning `{ok: true, document_file, hash, change_name, expert}`. A file that is missing, unreadable, unsafe, is a retired `Ready to Propose` block, or does not match the hash SHALL end the run with `Cannot start /sai-direct-build: the document file does not verify against --document-hash ({problem}).`, naming the tool's problem, writing nothing and dispatching nothing. The command SHALL never rebuild the document from chat. A verified document without exactly one kebab-case `Change name:` line in its `## Change` section SHALL end the run with `Cannot start /sai-direct-build: the change document needs exactly one kebab-case "Change name:" line in "## Change" (line {n}: {detail}).`. The verified document file SHALL be the only substantive input of the run.

#### Scenario: Mismatched hash writes nothing

- **WHEN** `/sai-direct-build` receives a `--document-file` whose content does not match `--document-hash`
- **THEN** it prints the verification stop line with the problem, writes nothing, and starts no worker

#### Scenario: A change name that is not kebab-case stops at Start

- **WHEN** `/sai-direct-build` receives a verified document whose `Change name:` is not kebab-case
- **THEN** `invocation.js direct-build` refuses it with the change-name stop line, and the run writes nothing and starts no worker

### Requirement: Explore Direct Build card as the run

After verification the command SHALL follow `sai/commands/explore/direct-build-coordinator.md` as its run, acting as that card's document provider: the verified pair SHALL serve every dispatch of the card, the backfill preparation and any replacement worker included, and the command SHALL neither export a document nor close or remove the document file. The command SHALL NOT load the explore route's additions (`sai/commands/explore/direct-build-explore.md`: the `sai-state` store, its resume, the document export, the backlog implementation start, the change telemetry, the publication, and the slice transition); a new invocation starts from the beginning, the run state stays in the conversation, and the active change is the document's change name. The command SHALL perform no remote operation, keeping the document's `Backlog origin:` line as provenance for the backfill and the archive. The Direct Build route of `/sai-explore` SHALL keep its behavior.

#### Scenario: Explore route unchanged

- **WHEN** the Direct Build route runs from `/sai-explore`
- **THEN** it loads `direct-build-explore.md` beside the card, still exports the change document from the `sai-state` store, and keeps its grant of one temporary commit per stage and one final commit

### Requirement: Single local commit authorization

Invoking the command SHALL consent to the delegated writes of the Direct Build route and SHALL pre-authorize one local temporary commit per stage and exactly one final local commit, which carries the archived change and the squashed temporary commits of the run. The command SHALL record no change telemetry, SHALL make no commit beyond its temporary commits and that one final commit, and SHALL never push.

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

`sai/install-manifest.json` SHALL assign `sai-direct-build` the `direct-build-command` capability profile: a mutation coordinator with temp-only native writes, task stop, the `safe-operations` and `fetch` skills, shell access including `subagent-reports.js`, and delegation limited to the executor, the explorer, `sai-direct-build-worker`, `sai-backfill-worker`, `sai-archive-worker`, and `sai-expert-worker`, translated for both Claude Code and opencode.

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
