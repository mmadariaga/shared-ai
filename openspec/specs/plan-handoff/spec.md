# plan-handoff Specification

## Purpose

Hand a crystallized change to `/sai-plan` in another chat by printing one ready command for the first pending slice, without starting any work in the explore session.

## Requirements

### Requirement: The Plan answer prints one /sai-plan example command

When the route answer is `plan`, `/sai-explore` SHALL identify the first pending slice (the first entry of the `pending` list of the `explore-slice@1` run view) after the backlog origin transport, export its stored document, and print exactly one example command for that slice in a fenced code block, as `sai/tools/change-document.js plan-handoff` returns it from the export and the publication correspondence. When the slice's own `Backlog origin:` line holds an importable issue URL, the command SHALL be `/sai-plan <url> (--unattended)` with that slice's own URL, never the parent issue and never another slice. The marker `(--unattended)` SHALL end the first line of the block. The hand-off SHALL state that the command takes the first slice to a new chat and SHALL never reprint the document.

#### Scenario: A published slice prints its own URL

- **WHEN** the first pending slice carries an importable `Backlog origin:` URL
- **THEN** the hand-off prints `/sai-plan <that URL> (--unattended)` in one fenced code block

#### Scenario: The parent URL is never used

- **WHEN** the first pending slice is a child of a published parent issue
- **THEN** the example names the child's own URL and never the parent URL

### Requirement: A slice without a usable URL prints its intro placeholder

When the first pending slice has no usable URL, including after a partial publication, the hand-off SHALL print the command line `/sai-plan (--unattended)` followed by that slice's intro placeholder: the first two or three lines of its document ending in `...`. It SHALL state that the placeholder stands for the complete matching document from crystallization, that the placeholder alone is not valid input, and that the user must replace the entire placeholder with the complete document before running the command. It SHALL print no more of the document.

#### Scenario: A slice without a URL shows its opening lines

- **WHEN** the first pending slice has no usable `Backlog origin:` URL
- **THEN** the hand-off prints `/sai-plan (--unattended)` followed by the slice's first two or three lines and `...`, and explains that the whole placeholder must be replaced

### Requirement: Several slices repeat the same procedure

With more than one crystallized slice, the hand-off SHALL state that the printed command is the example for the first slice and that the user repeats the same procedure with the next slice after finishing the current one.

#### Scenario: A sliced set is handed off one slice at a time

- **WHEN** the crystallized set holds more than one pending slice
- **THEN** the hand-off prints the first slice's example and states that the user repeats the procedure for each later slice

### Requirement: The Plan hand-off starts no work and ends the invocation

A `plan` answer SHALL create no inventory, mark no slice, dispatch no worker or subagent, create no branch, ask no expert, publication, base, or continuation question, and arm no wait. The hand-off SHALL dispose the live explorers, close the helper report directory when no live helper uses it, retire the main-session cache-warming chain, and end the turn with the hand-off as the terminal output.

#### Scenario: Plan dispatches nothing and ends the invocation

- **WHEN** the route answer is `plan`
- **THEN** Explore prints the hand-off, releases its warm chain and live explorers, and starts no route, worker, branch, or wait
