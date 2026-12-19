## MODIFIED Requirements

### Requirement: Round 1 assignment question is conditional on a linked issue

The assignment question SHALL be a conditional question under `sai/policies/question-rounds.md` whose condition includes that the backlog answer is `publish-continue` or `skip-continue`; under `publish-stop` its answer SHALL be recorded as not applicable and nothing SHALL be assigned. When a linked issue exists (the originating issue, the selected `Backlog origin`, or an issue published earlier in this conversation), Explore SHALL resolve read-only before round 1, through one `sai/tools/to-backlog.js inspect-assignment-set` call over every stored document of the set (each linked reference derived from the document's `Backlog origin:` line, never hand-listed, plus the originating issue when one exists) and the provider's `propose-assignment` capability, the concrete assignee, every current assignee, and every affected issue; the shared batch SHALL NOT open without that result, whose `form` (`concrete`, `intent`, or `omit-keep`) selects the question form below, and Explore SHALL ask the assignment question in round 1 naming them and stating that nothing is assigned until implementation starts. The options SHALL be, in this order, `assign`, `keep` and `replace` (the latter two only when the issue already has assignees), and `skip`. The question SHALL be asked once for the whole crystallized set, and its answer SHALL be the set-level assignment answer, which applies to the issue of every slice in the set so that later slices start without asking it again. When no issue is linked and the backlog answer can be `publish-continue`, Explore SHALL ask the question in its intent form, and the intent form SHALL apply only when the backlog answer is `publish-continue`: it SHALL name no user, SHALL state that the authenticated user of the backlog provider will be assigned once the issue exists, and SHALL offer only `assign` and `skip`. When no issue is linked and the backlog answer is `skip-continue`, the assignment question SHALL be left out of round 1. When every document of the set has an existing linked issue, `inspect-assignment` completes for each (a parent fails it), and its `actor` is the only assignee of each, Explore SHALL leave the question out and SHALL record the observed set as the set-level `keep` answer with nothing mutated; that recorded answer SHALL be the sole-self-assignee no-op keep of `sai/commands/explore/steps/backlog-assignment.md` § Set-level answer, it SHALL store the observed assignee set, and no `assign` SHALL run now or at implementation start. If any document has no linked issue, or any issue has another assignee, is a parent, or fails inspection, the question SHALL be presented and SHALL name every affected issue. A compaction that loses the recorded keep SHALL ask the question again, and a recorded `keep` SHALL never be turned into `skip`. When the condition ends up unmet, the answer SHALL be recorded as not applicable and SHALL authorize nothing. The answer SHALL be recorded in conversation state as the set-level assignment answer, scoped to the current set: an approved answer bound to the concrete user, the approved previous assignees, and the issue; an intent answer bound to the issue that will be created, with its user resolved at the first implementation start; `skip` bound to the set.

#### Scenario: Linked issue gets the assignment question

- **WHEN** the crystallized change has a linked backlog origin issue
- **THEN** round 1 includes the assignment question naming the authenticated user and the affected issue, and nothing is assigned before implementation starts

#### Scenario: One answer for the whole slice set

- **WHEN** a linked issue exists before round 1 for a set of more than one slice
- **THEN** round 1 asks the assignment question once and its answer applies to the issue of every slice in the set

#### Scenario: Issue that will be created

- **WHEN** no issue is linked before round 1 and the backlog answer is `publish-continue`
- **THEN** round 1 asks the assignment question in its intent form with only `assign` and `skip`, naming no user

#### Scenario: No linked issue

- **WHEN** no issue is linked before round 1
- **THEN** round 1 asks the assignment question in its intent form when the backlog answer can be `publish-continue`, and asks no assignment question when the backlog answer is `skip-continue`

#### Scenario: Publication cancelled after an intent answer

- **WHEN** an intent answer was recorded and the backlog publication is cancelled or fails
- **THEN** the intent answer lapses; implementation start asks again only for a linked slice without another applicable answer

#### Scenario: New crystallization resets the answer

- **WHEN** a new crystallization replaces the crystallized set
- **THEN** the set-level assignment answer is reset

#### Scenario: Publish and stop makes the assignment answer not applicable

- **WHEN** the user answers `assign` to the assignment question and `publish-stop` to the backlog question
- **THEN** the assignment answer is recorded as not applicable and nothing is assigned

#### Scenario: A sole-self-assignee set records keep without a question

- **WHEN** `inspect-assignment-set` returns `form: omit-keep`, because every document of the set has an existing linked issue, each inspection completes, and its `actor` is the only assignee of each
- **THEN** Explore leaves the assignment question out, records the observed set as the set-level `keep` answer, and mutates nothing

#### Scenario: Another assignee or a parent issue asks the assignment question

- **WHEN** any document has no linked issue, or any affected issue has another assignee, is a parent, or fails inspection
- **THEN** the assignment question is presented and names every affected issue

#### Scenario: A compaction that loses a recorded keep asks again

- **WHEN** a compaction removes the recorded sole-self-assignee keep from the conversation
- **THEN** the assignment question is asked again and the recorded keep is never assumed or turned into `skip`
