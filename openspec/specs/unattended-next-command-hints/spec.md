# unattended-next-command-hints Specification

## Purpose

TBD - created by archiving change unattended-next-command-hints. Update Purpose after archive.

## Requirements

### Requirement: The explore hand-off offers the unattended variant of each target

The `/sai-explore` hand-off and its publish-and-stop close SHALL show `/sai-plan` and `/sai-direct-build`, each with its unattended variant beside the attended command. The unattended variant SHALL be added beside the attended command and SHALL NOT replace it. Each unattended example SHALL state its publication effect.

#### Scenario: A URL hand-off shows both targets in both variants

- **WHEN** `/sai-explore` ends with a hand-off for an eligible issue URL
- **THEN** it prints both blocks verbatim per target with the effect beside them: by default each can push and publish a draft (Plan) or ready request (Direct Build), subject to overrides and guards

#### Scenario: Published slices

- **WHEN** publish-and-stop completes with eligible child URLs
- **THEN** both targets use the first pending child's URL and the chosen variant applies to each subsequent child with its own URL

### Requirement: A placeholder hand-off does not repeat the block

A placeholder hand-off SHALL NOT repeat its block for the unattended variant. It SHALL state once that `--unattended` goes right after the command, on the first line.

#### Scenario: A placeholder hand-off states the flag position once

- **WHEN** `/sai-explore` ends with a placeholder hand-off
- **THEN** the hand-off prints its block once and one sentence that places `--unattended` right after the command on the first line, with the target's publication effect beside it

### Requirement: A successful plan close offers the unattended build

A successful close of `/sai-plan` SHALL show `/sai-build {name}` with and without `--unattended`, and SHALL explain that unattended Build can push and publish a ready request by default, subject to overrides and guards.

#### Scenario: A successful plan close shows both build commands

- **WHEN** `/sai-plan` finishes successfully for a change named `{name}`
- **THEN** the close shows `/sai-build {name}` and `/sai-build {name} --unattended` in a new chat

### Requirement: A successful build close offers the unattended archive with the same push value

A successful close of `/sai-build` SHALL show `/sai-archive {name}` with and without `--unattended`, using `--push yes` for both only after a confirmed publication push and `--push no` otherwise. It SHALL explain that yes permits a push, no stays local, and Archive never creates or updates a request.

#### Scenario: Both archive variants carry the computed push value

- **WHEN** `/sai-build` finishes successfully and computes `--push no` for the change `{name}`
- **THEN** the close shows `/sai-archive {name} --push no` and `/sai-archive {name} --push no --unattended`

### Requirement: Stop and retry hints keep their form

Hints for a stop or a retry, and the close of the explore review loop, SHALL keep their current form and SHALL NOT gain an unattended variant.

#### Scenario: A stop hint has no unattended variant

- **WHEN** a SAI command stops on a problem that needs a user decision
- **THEN** the stop hint names the same command without `--unattended` as the recovery, and no unattended variant is shown
