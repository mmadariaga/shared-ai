# unattended-next-command-hints Specification

## Purpose

TBD - created by archiving change unattended-next-command-hints. Update Purpose after archive.

## Requirements

### Requirement: The explore hand-off offers the unattended variant of each target

The `/sai-explore` hand-off SHALL print only the command of the chosen route, as one command ending in the inert marker `(--unattended)`. Its publish-and-stop close SHALL print `/sai-plan` and `/sai-direct-build`, each once, each ending in the same marker. Removing both parentheses of the marker makes the run unattended. Each command SHALL state its publication effect.

#### Scenario: A URL hand-off shows both targets in both variants

- **WHEN** `/sai-explore` ends with a hand-off for an eligible issue URL
- **THEN** it prints the chosen route's command once, ending in `(--unattended)`, with the effect beside it: by default it can push and publish a draft (Plan) or ready request (Direct Build), subject to overrides and guards

#### Scenario: Published slices

- **WHEN** publish-and-stop completes with eligible child URLs
- **THEN** both targets use the first pending child's URL, each printed once with `(--unattended)`, and the chosen command applies to each subsequent child with its own URL

### Requirement: A placeholder hand-off does not repeat the block

A placeholder hand-off SHALL print its block once. The first line of the block SHALL end with `(--unattended)`, and the hand-off SHALL state once that removing both parentheses of the marker, which leaves `--unattended` on that line, makes the run unattended.

#### Scenario: A placeholder hand-off states the flag position once

- **WHEN** `/sai-explore` ends with a placeholder hand-off
- **THEN** the hand-off prints its block once, with `(--unattended)` on its first line, and one sentence that states the marker's effect with the target's publication effect beside it

### Requirement: A successful plan close offers the unattended build

A successful close of `/sai-plan` SHALL show one command, `/sai-build {name} (--unattended)`, in a new chat, and SHALL explain that unattended Build can push and publish a ready request by default, subject to overrides and guards.

#### Scenario: A successful plan close shows both build commands

- **WHEN** `/sai-plan` finishes successfully for a change named `{name}`
- **THEN** the close shows `/sai-build {name} (--unattended)` once, in a new chat

### Requirement: A successful build close offers the unattended archive with the same push value

A successful close of `/sai-build` SHALL show one command, `/sai-archive {name} (--unattended)` after a confirmed publication push, or `/sai-archive {name} --push no (--unattended)` otherwise. The text beside the first form SHALL explain that removing both parentheses runs the archive unattended, which pushes the branch unless `archive.pushAfterRun` is `no` or the branch has no upstream and is not a change branch, and that Archive never creates or updates a request. The text beside the second form SHALL explain that removing both parentheses runs the archive unattended, that `--push no` keeps the branch local, and that Archive never creates or updates a request.

#### Scenario: Both archive variants carry the computed push value

- **WHEN** `/sai-build` finishes successfully and computes `--push no` for the change `{name}`
- **THEN** the close shows `/sai-archive {name} --push no (--unattended)` once
- **AND** the text beside it states that `--push no` keeps the branch local

#### Scenario: A confirmed push shows the archive command without a push value

- **WHEN** `/sai-build` finishes successfully and its publication step confirmed the push of the change `{name}`
- **THEN** the close shows `/sai-archive {name} (--unattended)` once
- **AND** the text beside it states that the unattended run pushes the branch unless `archive.pushAfterRun` is `no` or the branch has no upstream and is not a change branch

### Requirement: Stop and retry hints keep their form

Hints for a stop or a retry, and the close of the explore review loop, SHALL keep their current form and SHALL NOT gain an unattended variant.

#### Scenario: A stop hint has no unattended variant

- **WHEN** a SAI command stops on a problem that needs a user decision
- **THEN** the stop hint names the same command without `--unattended` as the recovery, and no unattended variant is shown

### Requirement: The copyable marker is inert

The parsers of `/sai-plan`, `/sai-build`, `/sai-direct-build`, and `/sai-archive` SHALL drop the exact word `(--unattended)` before they read any other flag or value, so that a command carrying it runs as if the marker were absent. The half-removed forms `(--unattended` and `--unattended)` SHALL be refused, with a message that names both valid forms, `(--unattended)` and `--unattended`. The `/sai-plan` card SHALL pass the marker and its half-removed forms to the parser only from option position; the same text inside a feedback sentence or a pasted document SHALL stay unchanged there.

#### Scenario: The exact marker runs attended

- **WHEN** a command is copied unedited with `(--unattended)` at its end
- **THEN** the parser drops the marker and the run stays attended, with no error

#### Scenario: The marker beside the flag runs unattended

- **WHEN** a command carries both `(--unattended)` and `--unattended`
- **THEN** the run is unattended and no repeated flag is reported

#### Scenario: Feedback quotes the marker

- **WHEN** a `/sai-plan` feedback sentence mentions `(--unattended)`
- **THEN** the sentence reaches the segments verbatim, marker included, and the marker is not read as an option

#### Scenario: A half-removed parenthesis is refused

- **WHEN** a command carries `(--unattended` or `--unattended)`
- **THEN** the parser refuses the command and names both valid forms
