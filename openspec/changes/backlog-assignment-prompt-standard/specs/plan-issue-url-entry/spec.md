## MODIFIED Requirements

### Requirement: The URL path asks the branch and assignment questions before planning

After a successful URL import and opening in `fresh` mode, `/sai-plan` SHALL offer separate branch and assignment choices before the spec segment's full document validation, the publication answer, and any worker dispatch. The URL origin SHALL remain eligible when followed by feedback. An invocation with other input or opening in `recovered` mode SHALL ask neither question. Each question SHALL use Claude Code's `AskUserQuestion` or opencode's `question` with the same text and options on both.

On an attached branch, a `yes` branch answer SHALL create and switch to a local change branch through the installed `new-change-branch` skill. On success, the skill SHALL return the verified `sha` from `create`, which Plan SHALL write to `base.txt` without querying Git again. The plan stage SHALL use that base and the publication question SHALL name the new branch. A detached HEAD SHALL skip the branch question. A `no`, cancelled, or missing answer SHALL keep the current branch and recorded base. A branch creation failure SHALL be reported in one line and planning SHALL continue without changing the recorded base.

Plan SHALL use single-issue `inspect-assignment`. If the actor is already the sole assignee, Plan SHALL silently keep the assignment without asking or writing remotely. Otherwise Plan SHALL ask one contextual yes/no assignment question naming the issue, authenticated actor and current assignees. A `no`, cancelled or missing answer SHALL skip assignment. A `yes` SHALL run `to-backlog.js apply-assignment` with `assign` for an unassigned issue or `replace` for the displayed assignees, using the displayed actor as `expected_actor` and displayed set as `expected_assignees` (`[]` for `assign`). Plan SHALL load no assignment policy. On each `ask`, Plan SHALL repeat its own question with the returned actor and assignees before any write and use those values for a new `yes`. Inspection failure SHALL omit the question and make no assignment. On inspection failure or an apply outcome other than `started` or `ask`, Plan SHALL report the cause in one line and continue planning.

#### Scenario: Direct URL run asks both questions

- **WHEN** the user runs `/sai-plan <url>` and the import succeeds, and the issue is assigned to another user
- **THEN** the branch question and the assignment question are asked before the spec segment starts, and the publication question names the branch answered `yes`

#### Scenario: Issue already assigned only to the authenticated user

- **WHEN** the import succeeds and the issue is assigned only to the authenticated user
- **THEN** no assignment question is asked, `keep` is recorded, and the branch question is still asked

#### Scenario: A document or change name does not ask URL start-up questions

- **WHEN** the user starts `/sai-plan` with a `--document-file` and `--document-hash`, or with a change name, including when following the Plan hand-off from `/sai-explore`
- **THEN** neither the branch question nor the assignment question is asked

#### Scenario: Refused import asks nothing

- **WHEN** the import refuses the issue
- **THEN** neither the branch question nor the assignment question is asked, and the run ends before any worker starts

#### Scenario: A created branch becomes the plan base

- **WHEN** a fresh URL run answers `yes` to the branch question and the branch is created
- **THEN** the run's recorded base is the verified SHA returned by branch creation, and the plan stage consolidates its plan commits against that recorded base with no reset onto another commit

#### Scenario: Assignees change before the assignment runs

- **WHEN** the user answers yes on an unassigned issue and the issue gains another assignee before the assignment runs
- **THEN** nothing is assigned without a new yes to the question naming the current assignees and asking whether to replace them

#### Scenario: Assignment is declined

- **WHEN** the user answers no to replacing the named assignees or cancels the question
- **THEN** Plan makes no assignment write and continues
