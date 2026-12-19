## MODIFIED Requirements

### Requirement: Implementation start applies the set-level assignment answer through one tool verb

Only the Direct Build overlay of `/sai-explore` SHALL load `sai/commands/explore/steps/backlog-assignment.md`, conditionally at Step 1 of each slice before implementer dispatch. The step SHALL resolve the slice's issue with `to-backlog.js inspect-assignment-set` on the slice's exported document only, using its tool-written `Backlog origin:` line, never its title. An unlinked slice or an applicable Skip SHALL require no remote operation.

The round's set-level answer SHALL remain in conversation state until a new crystallization replaces it. On restart or resumption the slice's own answer SHALL take precedence: honor Skip or recheck Keep, Replace or Assign against the context shown for that answer. Otherwise use the set-level answer. Before the first non-`verify_only` apply the step SHALL load `safe-operations` if not already loaded.

For a linked issue, every applicable non-Skip answer SHALL run `to-backlog.js apply-assignment` with the row's `provider` and `reference`, the displayed actor as `expected_actor` and that issue's displayed set as `expected_assignees` (`[]` for `assign`). Send `omit-keep` as `keep` with the observed sole-self set. Intent SHALL send `assign` without `expected_actor` until `started`, then use the returned actor for later slices. A matching answer SHALL need no new question. A parent SHALL never be assigned. The step SHALL change only assignees and record assigned, kept, no linked issue, Stop or the Skip details for close.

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

- **WHEN** the normal recheck finds a changed actor or assignee set, except an `assign` whose approved actor is already the sole assignee
- **THEN** `apply-assignment` returns `ask` with no write and the step asks the assignment question for that slice only

#### Scenario: Intent answer binds at the first start

- **WHEN** the set-level answer is an intent answer and the first apply returns `started` after the issue was created
- **THEN** `apply-assignment` binds the inspected authenticated user, returns it, and later slices use it as the expected user

#### Scenario: Unlinked slice

- **WHEN** the slice's document has no `Backlog origin:` line
- **THEN** the step runs no remote operation

### Requirement: One assignment question decides a slice whose context changed

On `ask` the step SHALL use the returned state; if no answer survives compaction or resumption for a linked slice, it SHALL use the resolved row. Show the issue URL, authenticated user, every current assignee, “no parent” for a null parent, and the assignees each option leaves. The step SHALL ask once through `AskUserQuestion` on Claude Code or `question` on opencode and wait: with assignees **Keep** / **Replace with {actor}** / **Skip** / **Stop**; without assignees **Assign {actor}** / **Skip** / **Stop**. Keep, Replace, and Assign SHALL run `apply-assignment` with that answer and the shown user and assignees as the expected values, and another `ask` SHALL ask again with the new state. The answer SHALL apply to that slice only and SHALL NOT replace the set-level answer. Skip SHALL come only from a user answer, perform no remote operation, and the closing report SHALL state that the work item stayed unassigned by user choice with the assignees last verified. Stop, or a declined, absent, cancelled, or ambiguous answer, SHALL start nothing and end the chain. Selecting Direct Build, its unattended run, a continuation `yes`, and `publication.autoApprove` SHALL never approve an assignment or choose Skip.

#### Scenario: Later issue has other assignees

- **WHEN** the set-level answer is `assign` and a later slice's issue already has other assignees
- **THEN** the step asks Keep, Replace with the user, Skip, or Stop before that slice's implementation and continues only after verification or Skip

#### Scenario: Replace needs one question

- **WHEN** the user answers Replace with the user and the shown context still matches a required mutation
- **THEN** `apply-assignment` replaces the shown assignees with no second approval question

### Requirement: A failed or unverified assignment is retried read-only

On failure the step SHALL report the verified state and ask **Retry** / **Skip** / **Stop**. After `uncertain` or an otherwise unverified write, Retry SHALL rerun `apply-assignment` with `verify_only: true`, which never writes. After `rejected`, nothing changed: recommend Skip and retry normally if requested. A `failed` inspection row or failed `inspect-assignment-set` run SHALL write nothing; Retry SHALL restart resolution. Retry keeps the chain open without authorizing dispatch.

#### Scenario: Failed assignment in the chain

- **WHEN** an assignment for a later slice fails
- **THEN** the step asks Retry, Skip, or Stop, and Retry or Skip continues the chain while Stop ends it

#### Scenario: Uncertain write is verified, never replayed

- **WHEN** `apply-assignment` returns `uncertain` and the user answers Retry
- **THEN** the step reruns it with `verify_only: true` and no assignment write is sent
