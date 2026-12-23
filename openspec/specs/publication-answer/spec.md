# publication-answer Specification

## Purpose

Define how Plan and Build resolve an optional publication choice before the first worker.

## Requirements

### Requirement: Plan and Build resolve the first valid publication answer

Plan and Build SHALL follow `sai/policies/publication-answer.md`: use the first available explicit parsed `--publish` value, valid recorded answer, effective `pr.publishAfterRun` value (`yes` or `no`), or native question. `ask`, absent, invalid, or unreadable settings SHALL leave the question pending, and each read SHALL print its warnings verbatim once. Each caller SHALL supply its allowed values and question, and validate and record at its own points.

For `/sai-build`, the publication and expert answer sources SHALL be resolved together in the shared read-only Implement inspection after ownership and continuity permit, reading settings once only when needed. Only a valid same-run `retry` SHALL reuse a recorded answer; a `conflict` SHALL defer resolution, and a confirmed discard SHALL resolve against the fresh new state. The inspection SHALL return each resolved value with its source, differing-flag replacement notices, warnings, and outstanding questions. Plan SHALL keep its own run opening, storage, and timing.

#### Scenario: An explicit answer replaces a recorded choice

- **WHEN** Plan or Build has a valid recorded answer and the explicit parsed answer differs
- **THEN** the coordinator uses and records the explicit answer, asks nothing, and reports the replacement at close

#### Scenario: Build start-over does not reuse a recorded answer

- **WHEN** Build inspection classifies a recorded Implement run as start-over
- **THEN** the recorded publication answer is not reused and the question stays pending unless a flag or setting answers it

### Requirement: The publication question names the target

When a question is needed, gather current display context with one read-only `to-pr.js authorization-target --cwd <project-root>` call. It SHALL return `branch`, `remote`, `reason`, resolved `repository` and `base`, and the exact `authorized_target` or `null`, reusing target, collection, resolution, and destination logic internally. The policy SHALL use Claude Code's `AskUserQuestion` or opencode's `question` with the same caller-supplied wording and options; `/sai-build` uses its own question round and plain-text fallback. Cancellation SHALL count as `no`. The question SHALL name the branch and remote, the destination repository and base when resolved, and the reason when unavailable. When Plan or Direct Build offers a branch, the question SHALL also name the proposed branch, showing the type as pending if necessary, and label current details provisional. When `branch` is `null` (detached or unreadable HEAD), the coordinator SHALL skip the question, record no answer, and report the cause. A positive choice without a definite destination SHALL authorize no publication.

#### Scenario: An attached branch has no remote

- **WHEN** Plan or Build reaches the publication question and the target lookup identifies a branch without a remote
- **THEN** the question names that branch and says there is no remote, and no publication is authorized

#### Scenario: An unresolved destination is explained

- **WHEN** the target lookup returns no `authorized_target` with a `reason`
- **THEN** the question names the branch and remote and explains the reason no destination could be authorized

#### Scenario: A detached HEAD skips the question

- **WHEN** the target lookup returns `branch: null` for a detached HEAD
- **THEN** the coordinator asks nothing, records no answer, and reports at close that HEAD is detached

### Requirement: Publication stays on the authorized target

The answer SHALL authorize only the caller's named operations for the exact target. The `authorization-target` result SHALL carry `authorized_target` with `provider`, `host`, `repository_id`, `source`, `base`, `remote`, and `push_url`, keep `source` equal to the active branch, and require one push URL matching the destination. Capture the result once for a fresh positive flag or setting when the choice resolves, or before a needed question, and hold it through the reply; a prior negative decision needs no lookup. For Plan and Direct Build with a pending branch decision or creation, the initial display lookup SHALL NOT grant authorization: resolve the exact target for a fresh positive choice, including flags and settings, only after the branch step and before assignment. A recorded answer SHALL use only its matching saved evidence, never a freshly inferred target. Replace evidence with the new resolution, clearing old evidence for a new answer without a target or a negative answer.

Each caller SHALL keep `{choice, authorized_target}` in its own private run data and apply its own close-time checks. At close, pass the held `authorized_target` unchanged to `destination` and its subsequent queries and writes. The destination SHALL still resolve normally, require the single matching push URL, and refuse a changed target; a changed or unverifiable target SHALL skip publication and be reported without asking again. A run with `no`, no answer, a failure, a stop, or an unanswered escalation SHALL publish nothing.

#### Scenario: A recorded answer does not cover a different target

- **WHEN** a resumed Plan or Build run holds an affirmative publication answer and the proposed operations target a different branch or request
- **THEN** the stored answer alone authorizes none of the operations for the different target

#### Scenario: A fresh positive setting captures one target

- **WHEN** `pr.publishAfterRun` answers `yes` for Plan or Build and no flag overrides it
- **THEN** one authorization-target lookup is captured and held for publication at close

#### Scenario: A changed target skips publication

- **WHEN** the destination no longer matches the held target or its single push URL at close
- **THEN** publication is skipped with its reason and no operation is authorized

### Requirement: Direct Build resolves its publication answer at Start

`/sai-direct-build` SHALL follow `sai/policies/publication-answer.md` for its publication question, with the allowed values `yes` and `no` only. It SHALL resolve the answer once at Start, in the same round as other pending questions after document checks and before branch and assignment actions, before implementation, from the explicit `--publish` value, effective `pr.publishAfterRun` value, or native question, in that order. The answer SHALL govern only the publication after the final local commit.

#### Scenario: An explicit publish argument answers without a question

- **WHEN** `/sai-direct-build` receives `--publish no`
- **THEN** no publication question is asked and the run publishes nothing
