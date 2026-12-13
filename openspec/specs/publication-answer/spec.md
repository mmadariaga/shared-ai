# publication-answer Specification

## Purpose

Define how Plan and Build resolve an optional publication choice before the first worker.

## Requirements

### Requirement: Plan and Build resolve the first valid publication answer

Plan and Build SHALL follow `sai/policies/publication-answer.md`: use the first available explicit parsed `--publish` value, valid recorded answer, `pr.publishAfterRun` value (`yes` or `no`), or native question. Print the setting's warnings verbatim when read. `ask`, absent, invalid, or unreadable settings SHALL leave the question pending. Each caller SHALL supply its allowed values and question, and validate and record at its own points.

#### Scenario: An explicit answer replaces a recorded choice

- **WHEN** Plan or Build has a valid recorded answer and the explicit parsed answer differs
- **THEN** the coordinator uses and records the explicit answer, asks nothing, and reports the replacement at close

### Requirement: The publication question names the target

When a question is needed, use `to-pr.js target` to name the branch and remote. The policy SHALL use Claude Code's `AskUserQuestion` or opencode's `question` with the same caller-supplied wording and options. Cancellation SHALL count as `no`. On a detached HEAD or unreadable target, the coordinator SHALL skip the question, record no answer, and report the cause.

#### Scenario: An attached branch has no remote

- **WHEN** Plan or Build reaches the publication question and target lookup identifies a branch without a remote
- **THEN** the question names that branch and says there is no remote

### Requirement: Publication stays on the authorized target

The answer SHALL authorize only the caller's named operations for the exact target. Before the native question, or when an affirmative flag or setting answers, capture the provider, repository identity, source and base branches, remote, and its sole push URL. Each publication write SHALL require a matching destination. A stored choice alone SHALL NOT authorize a different target. A run with `no`, no answer, a failure, a stop, or an unanswered escalation SHALL publish nothing.

#### Scenario: A recorded answer does not cover a different target

- **WHEN** a resumed Plan or Build run holds an affirmative publication answer and the proposed operations target a different branch or request
- **THEN** the stored answer alone authorizes none of the operations for the different target
