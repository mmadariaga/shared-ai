# plan-terminal-close Specification

## Purpose
Close a successful `/sai-plan` run with one bare recommendation to run `/sai-build` in a new chat, and with no Build-specific setting read.

## Requirements

### Requirement: Build hint names the command alone

On completion only, Plan SHALL recommend reviewing `openspec/changes/{name}/` and running `/sai-build {name} (--unattended)` in a new chat, as one command whose marker's effect is stated beside it. Plan SHALL read no Build setting, derive no Build flag from its answers, print no `--publish` value, transfer no publication authorization and never dispatch Build.

#### Scenario: A completed plan prints the bare recommendation

- **WHEN** Plan succeeds without a publication setting
- **THEN** the single command `/sai-build {name} (--unattended)` appears with its unattended publication effect

#### Scenario: A setting changes nothing

- **WHEN** Plan succeeds with `pr.publishAfterRun: no`
- **THEN** the hint still offers the same single command without passing the setting

#### Scenario: A failed run prints no hint

- **WHEN** Plan fails, stops or ends on an unanswered escalation
- **THEN** no Build hint is printed and Build is not dispatched
