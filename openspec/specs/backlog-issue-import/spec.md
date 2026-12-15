# backlog-issue-import Specification

## Purpose

TBD - created by archiving change issue-import-script. Update Purpose after archive.

## Requirements

### Requirement: One deterministic script imports a backlog issue per command

`/sai-explore` and `/sai-plan` SHALL import a backlog issue URL through the single script `sai/tools/issue-import.js`. The script SHALL run `detect` on the URL first and SHALL print one JSON result on stdout. The model SHALL NOT import the issue content through its own read or write calls.

#### Scenario: Explore import takes one script call

- **WHEN** `/sai-explore` imports an issue URL whose `detect` verdict is `issue`
- **THEN** the script resolves the provider, reads the issue, writes its title and description to the transfer directory, and prints the result in one call

### Requirement: Explore mode keeps non-issue URLs and failed detection as ordinary input

In explore mode a `detect` verdict of `none` SHALL return a status under which `/sai-explore` enters the URL as ordinary idea content. A `detect` that cannot run SHALL keep the `retry` and `continue without import` choice.

#### Scenario: Non-issue URL in explore mode

- **WHEN** the URL's `detect` verdict is `none` in explore mode
- **THEN** the script returns a status that makes the URL ordinary idea content and imports nothing

### Requirement: Explore mode takes the reference directly and opens its own directory

`issue-import.js explore` SHALL accept `--reference <url> --harness <claude|opencode> [--cwd <project-root>]`. In that form, without `--dir`, the script SHALL open its own transfer directory with `subagent-reports.js open` for the named harness only after an issue was read, and SHALL return it as `dir`, so a `not-issue`, `detect-failed`, or `read-failed` outcome leaves no directory behind. Without a registry argument it SHALL use the `from-backlog` provider registry installed beside it. Every failure of the script itself in explore mode, usage errors included, SHALL print `status: detect-failed`. An imported closed issue SHALL add `Issue <url> is closed.` to `notices`, and an imported issue without a description SHALL add `**Description missing**` to `notices`. The `explore [<registry.json>] --input-file <path> --dir <transfer-dir>` form SHALL keep working, and `plan` mode SHALL be unchanged.

#### Scenario: Explore import with a reference

- **WHEN** `issue-import.js explore --reference <issue url> --harness claude` reads an issue
- **THEN** the script opens one transfer directory for Claude Code, writes the issue parts there, and returns that directory as `dir`

#### Scenario: Non-issue reference leaves no directory

- **WHEN** `issue-import.js explore --reference <url> --harness opencode` is given a URL that is not an issue
- **THEN** it returns `status: not-issue` and opens no transfer directory

#### Scenario: Usage error in explore mode

- **WHEN** `issue-import.js explore` is run with both `--reference` and `--input-file`, or with `--reference` and neither `--harness` nor `--dir`
- **THEN** it prints `status: detect-failed` with `reason: usage`

#### Scenario: Closed issue notice

- **WHEN** the imported issue is closed
- **THEN** `notices` holds the line `Issue <url> is closed.`

### Requirement: Plan mode refuses an issue that is not ready before composing a document

In plan mode the script SHALL refuse a closed issue, a parent issue, a non-issue URL, an issue that names no change, and an issue whose Maturity is not `Ready to propose`, each with its current message. A refused import SHALL yield no partial text. For an accepted issue the script SHALL require `ready_to_propose_form`, run the precheck, compose the change document, run `check`, and print the hash, the change name, and the transfer directory.

#### Scenario: Plan refuses a parent issue

- **WHEN** `/sai-plan` is given the URL of a parent issue
- **THEN** the script refuses with the current message and composes no document

#### Scenario: Plan refuses an issue that is not ready

- **WHEN** the issue's Maturity is not `Ready to propose`
- **THEN** the script refuses with the current message and composes no document

### Requirement: Issue text is delivered complete in its stored format

The script SHALL deliver the issue text in its stored HTML or Markdown format, without conversion, with the title, the description, and every comment with its author. It SHALL NOT summarize, reword, or truncate the text. When the text does not fit one tool response, the result SHALL name the part files in the transfer directory in order, and the model SHALL read every part. An incomplete read, missing credentials, or a missing issue SHALL be refused with the current message and SHALL yield no partial text.

#### Scenario: Issue text exceeds one tool response

- **WHEN** the issue text does not fit one tool response
- **THEN** the result names every part file in order, and the model reads all of them before using the text

#### Scenario: Read is incomplete

- **WHEN** the read returns only part of the issue
- **THEN** the script refuses with the current message and yields no partial text
