# backlog-implementation-assignment Specification

## Purpose
TBD - created by archiving change group-post-crystallization-question-rounds. Update Purpose after archive.

## Requirements

### Requirement: Implementation start applies the set-level assignment answer through one tool verb

The Direct Build route of `/sai-explore` SHALL run `sai/commands/explore/steps/backlog-assignment.md` at Step 1 of each slice, before the implementer dispatch. The step SHALL resolve the slice's issue with `to-backlog.js inspect-assignment-set` on the slice's exported document only: a document listed in `unlinked` SHALL run no remote operation, and the issue SHALL come only from the document's tool-written `Backlog origin:` line, never from a title. The set-level answer SHALL be the answer to the round's assignment question, held for every slice of the set until a new crystallization replaces it; a Direct Build continuation `yes` SHALL authorize no assignment. Its forms SHALL be `skip`; `assign`, or its intent form, which names no user before the issue exists; `keep` and `replace`, each with the assignees the round showed for that issue; and the `omit-keep` record, a `keep` of the observed set with no explicit choice that mutates nothing. `skip` SHALL run no remote operation. Every other form SHALL run `to-backlog.js apply-assignment` with the answer, the row's provider and reference, the user the round named as `expected_actor` (none for an intent, whose returned `actor` the coordinator keeps for later slices), and the shown assignees as `expected_assignees`. `apply-assignment` SHALL write only when the inspected issue, actor, and assignees match the approved context; `assign` with the actor already the sole assignee, and every `keep`, SHALL be verified read-only with no write; a mismatch SHALL return `ask` and write nothing; a parent issue SHALL never be assigned. Without a held set-level answer, after a compaction or a resumption, the step SHALL ask the assignment question for that slice.

#### Scenario: Later slice reuses the set-level answer

- **WHEN** a later slice of the same set starts with a set-level `assign` answer and its issue has no assignees
- **THEN** `apply-assignment` assigns the approved user and verifies it without an assignment question

#### Scenario: Set-level skip

- **WHEN** the set-level assignment answer is `skip`
- **THEN** every slice of the set starts with no remote assignment operation

#### Scenario: Sole-self-assignee keep needs no explicit choice

- **WHEN** the round recorded `omit-keep` and the slice's issue still has the authenticated user as its only assignee
- **THEN** `apply-assignment` verifies the keep read-only, asks no question, and executes no assignment

#### Scenario: Assignees changed after the answer

- **WHEN** the current assignees or the authenticated user differ from the context the round showed
- **THEN** `apply-assignment` returns `ask` with no write and the step asks the assignment question for that slice only

#### Scenario: Intent answer binds at the first start

- **WHEN** the set-level answer is an intent answer and the first slice starts after the issue was created
- **THEN** `apply-assignment` binds the inspected authenticated user, returns it, and later slices use it as the expected user

#### Scenario: Unlinked slice

- **WHEN** the slice's document has no `Backlog origin:` line
- **THEN** the step runs no remote operation

### Requirement: One assignment question decides a slice whose context changed

When `apply-assignment` returns `ask`, or no set-level answer is held, the step SHALL show the issue URL, the authenticated user, every current assignee, and the assignees each option leaves, and SHALL ask one native closed-choice question for that slice: with assignees **Keep** / **Replace with {actor}** / **Skip** / **Stop**; without assignees **Assign {actor}** / **Skip** / **Stop**. Keep, Replace, and Assign SHALL run `apply-assignment` with that answer and the shown user and assignees as the expected values, and another `ask` SHALL ask again with the new state. The answer SHALL apply to that slice only, including a restart or a resumption, and SHALL NOT replace the set-level answer. Skip SHALL come only from a user answer, perform no remote operation, and the closing report SHALL state that the work item stayed unassigned by user choice with the assignees last verified. Stop, or a declined, absent, cancelled, or ambiguous answer, SHALL start nothing. Selecting Direct Build, its unattended run, a continuation `yes`, and `publication.autoApprove` SHALL never approve an assignment or choose Skip.

#### Scenario: Later issue has other assignees

- **WHEN** the set-level answer is `assign` and a later slice's issue already has other assignees
- **THEN** the step asks Keep, Replace with the user, Skip, or Stop before that slice's implementation, applies the choice, and the chain continues

#### Scenario: Replace needs one question

- **WHEN** the user answers Replace with the user
- **THEN** `apply-assignment` replaces the shown assignees with no second approval question

### Requirement: A failed or unverified assignment is retried read-only

After `uncertain` or a result that is not verified, the step SHALL report the verified state and ask **Retry** / **Skip** / **Stop**; Retry SHALL rerun `apply-assignment` with `verify_only: true`, which never writes. After `rejected`, nothing changed: the step SHALL ask the same question with Skip as the recommended option, and Retry SHALL rerun `apply-assignment` normally. A `failed` inspection row SHALL write nothing and ask the same question. Retry and Skip SHALL continue the chain from that slice, and Stop SHALL end it.

#### Scenario: Failed assignment in the chain

- **WHEN** an assignment for a later slice fails
- **THEN** the step asks Retry, Skip, or Stop, and Retry or Skip continues the chain while Stop ends it

#### Scenario: Uncertain write is verified, never replayed

- **WHEN** `apply-assignment` returns `uncertain` and the user answers Retry
- **THEN** the step reruns it with `verify_only: true` and no assignment write is sent

### Requirement: Direct Build issue-URL start-up questions

On the `/sai-direct-build` issue URL form, eligible branch and assignment questions SHALL join the same Start round as pending expert and publication questions after validation, outside the `/sai-explore` slice step. The document forms (pasted document and file-and-hash pair) SHALL offer a branch when eligible but never assignment.

#### Scenario: Issue URL asks both questions before publication

- **WHEN** `/sai-direct-build` receives an issue URL
- **THEN** it asks eligible branch and assignment questions in the same round as any publication question

#### Scenario: Document form asks neither question

- **WHEN** `/sai-direct-build` receives a pasted document or the file-and-hash pair for an existing change
- **THEN** it asks neither the branch question nor the assignment question
