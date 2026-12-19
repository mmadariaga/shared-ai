## MODIFIED Requirements

### Requirement: Assignment has separate exact authorization and verification

Implementation start SHALL assign only through a matching slice or set-level answer for the issue, authenticated user and assignee context. Assignment SHALL change assignees only. `to-backlog.js apply-assignment` SHALL return `status: complete` with `outcome`, `verified`, `reason`, `issue`, `actor`, `assignees` and `parent` for completed requests. Only verified success SHALL return `started`.

On normal apply, recheck the referenced issue, match the supplied actor or bind the inspected actor, and compare assignee sets independent of order. A mismatch or an empty approved set for `keep` or `replace` SHALL return `ask` without writing, except that `assign` with the matched or bound actor already alone SHALL verify read-only. A matching `replace` with that actor already alone and every matching `keep` SHALL also verify the exact set read-only, including multiple assignees or another user for `keep`. A matching mutation SHALL pass the proposal's choice and confirmation to `assign` and use its verification.

A failed initial inspection (including a parent), a change caught by `assign` before writing or a refusal proving no change SHALL return `rejected`. A transport error, timeout or server error during the write or an unverified write SHALL return `uncertain`. Retry after `uncertain` SHALL use only `verify_only: true`. This mode SHALL inspect without writing and return `started` only when the supplied actor, if any, matches and the exact nonempty target holds: the approved set for `keep`, the actor alone for `assign` or `replace`. Otherwise, including inspection failure, it SHALL return `uncertain`.

On `ask` the coordinator SHALL ask one slice question: with assignees Keep, Replace with the user, Skip or Stop; without assignees Assign the user, Skip or Stop. On failure it SHALL report the verified state and ask Retry, Skip or Stop, recommending Skip after `rejected`. A linked slice SHALL require verification or explicit Skip before dispatch. Skip SHALL perform no remote operation and hold across restart or resumption of that slice. A different linked slice without a covering set answer SHALL ask again. Route consent, unattended mode and a continuation `yes` SHALL never approve an assignment or choose Skip.

#### Scenario: Keep multiple existing assignees

- **WHEN** the user approves keeping a child's existing multiple assignees
- **THEN** verification requires that exact set and implementation starts without an assignment mutation.

#### Scenario: Responsibility changes after approval

- **WHEN** the normal recheck for `replace` finds different assignees, even if the actor is now alone
- **THEN** `apply-assignment` returns `ask` with no write and a fresh user decision is required.

#### Scenario: Unassigned child

- **WHEN** the user answers Assign for an unassigned child
- **THEN** `apply-assignment` executes the separate assignment operation and requires verified responsibility before technical dispatch.

#### Scenario: Proposed choice round-trips to assign

- **WHEN** `assign` receives the `choice: "assign"` and `confirmation` that `propose-assignment` returned for an unassigned child
- **THEN** the assignment proceeds instead of failing with an invalid assignment choice.

#### Scenario: Skip at the assignment question

- **WHEN** the user answers Skip to the assignment question
- **THEN** implementation starts with no remote operation and the closing report states the work item stayed unassigned by user choice.

#### Scenario: Rejected assignment recommends Skip

- **WHEN** `apply-assignment` returns `rejected` because the provider proved no change was applied
- **THEN** the coordinator asks Retry, Skip or Stop with Skip as the recommended option.

#### Scenario: Skip survives a restart

- **WHEN** the user restarts or resumes the slice after Skip
- **THEN** implementation continues without assigning or asking the question again.

#### Scenario: Unattended consent does not choose Skip

- **WHEN** the question is reached under Direct Build's unattended route consent
- **THEN** the question is still asked and Skip comes only from the user's answer.

#### Scenario: Later slice covered by a set-level answer

- **WHEN** a later slice of the same crystallized set starts with a set-level assignment answer that matches its issue
- **THEN** it applies that answer without asking the assignment question again.

#### Scenario: Sole-self-assignee keep is verified read-only

- **WHEN** the selected non-parent issue's only assignee is the authenticated user and the held answer is that observed keep
- **THEN** `apply-assignment` verifies the keep read-only, applies no assignment mutation, and implementation starts without a question.
