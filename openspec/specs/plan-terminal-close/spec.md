# plan-terminal-close Specification

## Purpose
Close a successful `/sai-plan` run with one bare recommendation to run `/sai-build` in a new chat, and with no Build-specific setting read.

## Requirements

### Requirement: Build hint names the command alone

The plan coordinator SHALL end a completed run with the literal ``Plan done in openspec/changes/{name}/. Review it and run `/sai-build {name}` in a new chat when ready.`` It SHALL read no Build setting, derive no Build flag, and print no `--publish` value in that line. It SHALL print the hint only for a successful plan, SHALL never run `/sai-build`, and SHALL never take Build's publication authorization from the plan's own answer. A failed, stopped, or unanswered run SHALL print no hint.

#### Scenario: A completed plan prints the bare recommendation

- **WHEN** a plan completes and the project has no `pr.publishAfterRun` setting
- **THEN** the closing line names `/sai-build {name}` with no flag, and no Build setting is read

#### Scenario: A setting changes nothing

- **WHEN** a plan completes in a project whose `pr.publishAfterRun` is `no`
- **THEN** the closing line still names only `/sai-build {name}`

#### Scenario: A failed run prints no hint

- **WHEN** a plan run fails, is stopped, or ends on an unanswered escalation
- **THEN** no Build hint is printed and Build is not dispatched
