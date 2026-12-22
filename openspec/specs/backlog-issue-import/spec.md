# backlog-issue-import Specification

## Purpose

TBD - created by archiving change issue-import-script. Update Purpose after archive.

## Requirements

### Requirement: One deterministic script imports a backlog issue per command

`/sai-explore`, `/sai-plan`, and `/sai-direct-build` SHALL import a backlog issue URL through the single script `sai/tools/issue-import.js`. The script SHALL run `detect` on the URL first and SHALL print one JSON result on stdout. The `--command direct-build` flag SHALL change only the refusal wording for `/sai-direct-build`. The model SHALL NOT import the issue content through its own read or write calls.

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

The script SHALL deliver the issue text with the title, the description, and every comment with its author. A Markdown description SHALL be delivered as stored. An HTML description SHALL be delivered as its Markdown conversion, and every comment SHALL be delivered unchanged. For a Bug whose Repro Steps has content, the description SHALL be the titled Markdown of both fields that the provider returns. When the intake reads a change document, it SHALL read the Description of a Bug alone when that Description holds the document's Maturity section. It SHALL NOT summarize, reword, or truncate the text. When the text does not fit one tool response, the result SHALL name the part files in the transfer directory in order, and the model SHALL read every part. An incomplete read, missing credentials, or a missing issue SHALL be refused with the current message and SHALL yield no partial text.

#### Scenario: Issue text exceeds one tool response

- **WHEN** the issue text does not fit one tool response
- **THEN** the result names every part file in order, and the model reads all of them before using the text

#### Scenario: Read is incomplete

- **WHEN** the read returns only part of the issue
- **THEN** the script refuses with the current message and yields no partial text

#### Scenario: HTML description is delivered as Markdown

- **WHEN** the issue description is HTML
- **THEN** the delivered text holds the title heading followed by the description converted to Markdown, and each comment is unchanged

#### Scenario: Bug with Repro Steps is delivered with both fields

- **WHEN** the imported issue is a Bug whose Repro Steps has content
- **THEN** the delivered text holds the title heading followed by the `## Description` and `## Repro Steps` sections, the first only when Description has content, and each comment is unchanged

#### Scenario: Change document next to Repro Steps

- **WHEN** the Description of a Bug holds a change document and its Repro Steps has content
- **THEN** the intake reads and composes the same document as without Repro Steps, and the text files that explore mode delivers hold both fields

#### Scenario: Bug without content

- **WHEN** neither Description nor Repro Steps of a Bug has content
- **THEN** the notices hold `**Description missing**`

### Requirement: HTML issue descriptions with a title are read like Markdown

The import SHALL convert an HTML issue description to Markdown before it adds the title heading, so that the heading does not hide the HTML from the detector. A Markdown description SHALL be used as stored, byte for byte, with its HTML comments and line endings; an HTML tag inside a code span or a fenced code block SHALL NOT make a description HTML. An empty description SHALL yield the title heading alone. For an HTML description with a title, `readIssue` SHALL read the Maturity and sections of the converted text, and `ready_to_propose_form` SHALL be true when the Maturity reads `Ready to propose`. `readIssue` on an HTML description without a title SHALL keep its current result.

#### Scenario: HTML description with a title reads Maturity

- **WHEN** an issue has a title and an HTML description whose Maturity reads "Ready to propose"
- **THEN** `ready_to_propose_form` is true and the plan path passes its not-ready gate

#### Scenario: Markdown description is unchanged

- **WHEN** an issue description is Markdown that contains an HTML comment
- **THEN** the description is used byte for byte as stored

#### Scenario: HTML tag inside code leaves Markdown unchanged

- **WHEN** a Markdown description holds an `<h2>` inside a code span or a fenced code block
- **THEN** the description is used byte for byte as stored

#### Scenario: Empty description yields the title alone

- **WHEN** an issue description is empty
- **THEN** the text is the title heading alone and the import reports no error

#### Scenario: HTML without a title keeps its result

- **WHEN** `readIssue` reads an HTML description with no title
- **THEN** the result is the same as before this change
