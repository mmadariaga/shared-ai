# plan-issue-url-entry Specification

## Purpose

TBD - created by archiving change sai-plan-issue-url-entry. Update Purpose after archive.

## Requirements

### Requirement: /sai-plan takes one backlog issue URL as its input

`/sai-plan` SHALL treat its primary input as a backlog issue only when it is one `https://` URL that `from-backlog.js detect` classifies with `verdict: issue`; the words the user writes after it, inline or on the following lines, SHALL be feedback kept verbatim for both segments, and a flag that feedback only mentions SHALL answer nothing. A URL SHALL NOT be used as a change name: a primary input that holds `://` and is not one `https://` URL, or a URL that `from-backlog.js detect` does not classify as an issue, SHALL end the run with `Cannot start /sai-plan: pass a backlog issue URL, a pasted change document, --document-file with --document-hash, or a change name.` A document SHALL follow the existing document path whatever URLs its text contains.

#### Scenario: Backlog issue URL as the whole input

- **WHEN** the user runs `/sai-plan https://github.com/owner/repo/issues/123` and `from-backlog.js detect` returns `verdict: issue` for that URL
- **THEN** `/sai-plan` runs the issue import and continues with the composed document as its input

#### Scenario: Pull request URL as the whole input

- **WHEN** the user runs `/sai-plan` with a pull request URL and `from-backlog.js detect` returns `verdict: none`
- **THEN** `/sai-plan` ends with the `Cannot start /sai-plan` message and writes no file

#### Scenario: Issue URL with feedback on the following lines

- **WHEN** the user runs `/sai-plan https://github.com/owner/repo/issues/123` followed by a line of feedback that mentions `--publish`
- **THEN** `/sai-plan` imports the issue, keeps the feedback verbatim for both segments, never uses a word of it as a change name, and takes no publication answer from it

#### Scenario: A non-https URL

- **WHEN** the user runs `/sai-plan http://example.com/issues/7`
- **THEN** `/sai-plan` ends with the `Cannot start /sai-plan` message and writes no file

### Requirement: The import plans only an issue whose Maturity is Ready to propose

The import SHALL decide maturity only from the `ready_to_propose_form` value that `change-document.js sections` reports, never from a reading of the issue by the model. When that value is not `true`, the import SHALL refuse, name the maturity it read, and point to `/sai-explore <url>`.

#### Scenario: Issue not yet ready

- **WHEN** `change-document.js sections` reports `ready_to_propose_form: false`
- **THEN** `/sai-plan` ends with a message naming the maturity it read and pointing to `/sai-explore <url>`, and writes no file

### Requirement: The import refuses before any repository write

The import SHALL refuse without writing any repository file, without changing anything at the provider, and without asking the user anything when the issue is closed, is the parent of a slice set, has no change name, cannot be read, cites references absent from the working tree, or has references the precheck cannot check. The import SHALL refuse a composed document that fails `change-document.js check`, and SHALL have no model composition fallback.

#### Scenario: Closed issue

- **WHEN** the provider read reports the issue as closed
- **THEN** `/sai-plan` ends with a message naming the closed issue and writes no file

#### Scenario: Cited reference absent from the working tree

- **WHEN** `issue-precheck.js` reports one or more missing references
- **THEN** `/sai-plan` lists each missing reference and writes no file

#### Scenario: Parent of a slice set

- **WHEN** the provider read reports the issue with correspondence role `parent`
- **THEN** `/sai-plan` ends listing each child issue and writes no file

#### Scenario: A deterministic tool cannot run

- **WHEN** `from-backlog.js detect`, `change-document.js sections`, or `issue-precheck.js` cannot run or prints unreadable output, or the precheck reports `unchecked` above zero
- **THEN** `/sai-plan` ends showing the cause and writes no file

### Requirement: The composed document enters the existing plan path

After a successful import, `/sai-plan` SHALL continue with the `change_name`, `document_file`, and `hash` that `issue-import.js plan --reference <url>` returns, as if it had received `--document-file` and `--document-hash` for the composed document, carrying the imported issue URL as the document's `Backlog origin:` line; when the issue already names a different origin, the existing origin SHALL be kept and a warning shown. The composed document SHALL be the only write of the import, and it SHALL go to a transfer directory outside the repository that the tool opens, removes on every outcome other than `composed`, and that `/sai-plan` releases once the last consumer of the document has finished, including when the run ends before it opens. Only a directory the import reports as its own SHALL be released, and a document reference the user or another command supplied SHALL never be removed. A run that opened no session SHALL release only that import and SHALL never close a session it did not open.

#### Scenario: Ready issue planned

- **WHEN** the issue is ready, passes the precheck, and the composed document passes `change-document.js check`
- **THEN** `/sai-plan` starts the spec segment with the composed document and the imported URL as its backlog origin

#### Scenario: Issue names a different origin

- **WHEN** the issue's `## Change` section already names a `Backlog origin:` different from the imported URL
- **THEN** the composed document keeps the existing origin and `/sai-plan` shows a warning

### Requirement: The URL path asks the branch and assignment questions before planning

After a successful URL import and full spec document validation, `/sai-plan` SHALL include eligible branch and assignment choices in the same Start round as pending expert and publication questions before any worker dispatch. The URL origin SHALL remain eligible when followed by feedback. Only the assignment offer requires a URL; the branch offer follows `start-branch-offer`. Recovery SHALL reuse recorded answers. Each question SHALL use Claude Code's `AskUserQuestion` or opencode's `question` with the same text and options on both.

On an attached branch, a `yes` branch answer with a valid base and type SHALL create and switch to a local change branch through the installed `new-change-branch` skill. On success, the skill SHALL return the verified `sha` from `create`, which Plan SHALL write to `base.txt` without querying Git again. The plan stage SHALL use that base and publication SHALL bind to the resulting branch. A detached HEAD SHALL skip the branch question. A `no`, cancelled, or missing answer SHALL keep the current branch and recorded base. A branch creation failure SHALL be reported and planning SHALL stop before assignment, dispatch or publication.

Plan SHALL use single-issue `inspect-assignment` and ask one contextual yes/no assignment question naming the issue, authenticated actor, and current assignees. A `yes` SHALL authorize assigning the actor when the issue is unassigned or explicitly replacing the displayed assignees otherwise. A `no`, cancelled, or missing answer SHALL skip assignment. Yes SHALL run `to-backlog.js apply-assignment` with `assign` (no assignees) or `replace` (the displayed assignees) and the displayed actor as the expected values, which rechecks the issue, actor, and assignees, writes only on a match, and verifies; Plan SHALL load no assignment policy. An `ask` outcome, a change to the identity or assignee set, SHALL re-ask Plan's own question with the current assignees before any write. When the actor is already the sole assignee, Plan SHALL silently keep the assignment without asking or writing remotely. An inspection failure SHALL omit the assignment question, report the cause in one line, and make no assignment. An assignment failure SHALL be reported in one line, and Plan SHALL continue with the assignment left as the provider reports it.

#### Scenario: Direct URL run asks both questions

- **WHEN** the user runs `/sai-plan <url>` and the new change is eligible for a branch, validation succeeds, and the issue is assigned to another user
- **THEN** the branch question and the assignment question are asked in one round after validation, and any publication question names both possible branches

#### Scenario: Issue already assigned only to the authenticated user

- **WHEN** the import succeeds and the issue is assigned only to the authenticated user
- **THEN** no assignment question is asked, `keep` is recorded, and an eligible branch question is still asked

#### Scenario: A document or change name does not ask URL start-up questions

- **WHEN** the user starts `/sai-plan` with a `--document-file` and `--document-hash`, or with a change name, including when following the Plan hand-off from `/sai-explore`
- **THEN** no assignment question is asked; only the document can trigger a branch offer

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

### Requirement: The issue start-up source is shared with Direct Build

The branch and assignment start-up questions of the URL path SHALL come from one source, `sai/policies/start-round.md`, which `/sai-direct-build` also uses. The Plan-specific parts SHALL be parameterized, and the caller-specific wording SHALL be supplied by each caller.

#### Scenario: Plan keeps its questions for an issue URL

- **WHEN** `/sai-plan` receives an issue URL
- **THEN** it asks eligible questions in one Start round, with the `/sai-plan` wording

### Requirement: The issue URL start-up resolves its questions under unattended

Under `--unattended` on `/sai-plan`, the issue URL start-up SHALL ask no branch or assignment question. An undelivered blocker SHALL stop the run before branch creation. Otherwise a change branch whose name carries the issue id SHALL be kept; if not, the change branch SHALL be created with the `new-change-branch` skill from the base that `unattended-start-upstream-check` returns for the current branch: its upstream commit when the branch is only behind and the update is not blocked, and the local HEAD otherwise. The issue SHALL never be assigned. Direct Build follows `direct-build-unattended`.

#### Scenario: A non-matching branch creates the change branch

- **WHEN** `/sai-plan --unattended` is started from an issue URL with no undelivered blocker on a branch that does not carry the issue id
- **THEN** the change branch is created from the checked base of the current branch and the issue is not assigned

#### Scenario: An unreadable blocker prevents branch creation

- **WHEN** `/sai-plan --unattended` imports an issue with an unreadable blocker on a non-matching branch
- **THEN** the run reports the unreadable blocker and stops without creating a branch
