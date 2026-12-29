# explore-edge-case-review Specification

## Purpose

TBD

## Requirements

### Requirement: Stable ideas trigger one edge-case review

When the user advances to the `Review edge cases` stage of the pre-crystallization staged progression (`explore-pre-crystallization-stages`), `sai-explore` SHALL enter one edge-case review for the current stable idea. The review SHALL run at most once for that stable idea, retain its state (the ordered proposed list and its agreement state, with no pending crystallization request) in conversation only, and number each in-scope proposed behavior consecutively as `E1` through `En`. Only behaviors that define a scope boundary for the proposed change are eligible; edge cases unrelated to the change SHALL be excluded and remain Non-Goals. The review SHALL NOT be triggered by `sai-explore`'s own judgment that the idea is solid; the one-line readiness signal remains governed by `explore-crystallization-on-demand` and never starts the review.

#### Scenario: A stage advance starts the review

- **WHEN** the user advances to the `Review edge cases` stage
- **THEN** `sai-explore` presents the edge-case review before any later stage runs

#### Scenario: A premature crystallize request starts the review with no skip path

- **WHEN** the user asks to crystallize while the edge-case review has not reached agreement
- **THEN** the request is not a defined trigger for the review or for crystallization, no pending request is recorded, and no `Ready to Propose` block is emitted before agreement

#### Scenario: A stable idea does not repeat the review

- **WHEN** the same idea remains substantially unchanged after its edge-case review has started or completed
- **THEN** `sai-explore` does not start a second edge-case review for that stable idea

#### Scenario: No in-scope edge cases are found

- **WHEN** exploration identifies no behavior that bounds the proposed change
- **THEN** the review records an empty agreed edge-case list without inventing cases from unrelated Non-Goals

### Requirement: The edge-case review presents numbered behaviors and a semantic agreement question

The edge-case review SHALL present the candidate scope-boundary behaviors as numbered `E1` through `En` proposed behavior statements, then run the lightweight probes as defined by `lightweight-probe`, then ask one plain conversational question asking whether the list accurately captures the change's relevant edge cases or needs adjustment. The emission SHALL be one message: the formal list first, then the probes, then the question, with nothing between them. When fewer than 2 material probe scenarios exist, the review SHALL show what the probes produced and SHALL state explicitly that there are no more material scenarios, without padding the emission with non-material probes. The question SHALL name the `next-step` token as the advancement action to the next stage and SHALL state that a bare `next-step` turn confirms the list as written and advances in the same turn. The question SHALL be understandable in the conversation's ambient language and SHALL NOT depend on a fixed agreement phrase or a native yes/no option picker. Agreement in another language SHALL be valid when its intent is clearly affirmative.

The complete display and question SHALL follow **Display and question** in `sai/commands/explore/list-writing.md`, with no partial stage-local restatement. The question SHALL name the list and current change, explain that agreement preserves intended scope boundaries in the handoff, and offer confirmation as written or additions, removals, or changes.

#### Scenario: Proposed behaviors are numbered for discussion

- **WHEN** the review has one or more in-scope edge cases to discuss
- **THEN** each proposed behavior has a unique consecutive `E` identifier and the user is asked to confirm or adjust the complete list

#### Scenario: The question names the advancement action

- **WHEN** the edge-case review asks its agreement question
- **THEN** the question names the `next-step` token as the action that advances the progression

#### Scenario: The question states that a bare next-step confirms the list

- **WHEN** the edge-case review asks its agreement question for a non-empty list
- **THEN** the question states that a bare `next-step` confirms the list as written and advances in the same turn

#### Scenario: One-message emission order

- **WHEN** the review presents a non-empty proposed list
- **THEN** the emission is one message running the formal list, then the lightweight probes, then the single agreement question

#### Scenario: Fewer than 2 material scenarios are declared explicitly

- **WHEN** fewer than 2 material probe scenarios exist
- **THEN** the review shows what the probes produced and states explicitly that there are no more material scenarios, and does not pad the emission with non-material probes

#### Scenario: Agreement is not tied to a literal phrase

- **WHEN** the user responds to the review in natural language, including a language other than English
- **THEN** the response is evaluated for semantic agreement or discussion intent rather than exact matching of a prescribed phrase

### Requirement: The review converges through agreement or continued discussion

When the user semantically agrees that the proposed list is correct, `sai-explore` SHALL finalize that list for crystallization and advance the stage progression to the `Implementation details` stage within the same turn. A disagreement SHALL keep the review open, incorporate the requested changes, and ask the agreement question again. Explanations of side effects SHALL be owed only when user feedback drags changes into `E` items other than the one the feedback addressed (ripples); feedback aimed at a shown probe SHALL bind to the `E` item that probe illustrates. An ambiguous response SHALL be treated as discussion rather than agreement and SHALL cause the question to be clarified and re-asked.

For user-confirmed lists, agreement SHALL be accepted only when the latest complete displayed list, with current identifiers, incorporates every semantic change agreed since its presentation and includes the complete confirmation notice from **Display and question** in `sai/commands/explore/list-writing.md`. Otherwise the shared review, display, and question sequence SHALL run and wait for another confirmation; the earlier answer SHALL neither record agreement nor advance. The automatic empty-E recording remains exempt, while an I list containing `- None` remains subject to this check. A list is displayed only when the full text of every item, or `- None` for an empty list, stands in a chat message to the user; the path check file, tool inputs and results, a summary, an identifier range, and items condensed into the question do not display it.

#### Scenario: Semantic agreement closes the review and advances

- **WHEN** the user communicates that the proposed edge-case list accurately captures the relevant scope boundaries and the latest complete displayed list, with current identifiers, includes every agreed semantic change and the complete confirmation notice
- **THEN** the review records the list as agreed and the progression advances to the `Implementation details` stage within the same turn

#### Scenario: Disagreement iterates and re-asks

- **WHEN** the user rejects, removes, adds, or materially changes a proposed edge case
- **THEN** `sai-explore` updates the numbered proposals and re-asks for agreement instead of treating the disagreement as approval

#### Scenario: Ripples are explained and probe feedback binds to its illustrated item

- **WHEN** user feedback drags changes into `E` items other than the one the feedback addressed, or is aimed at a shown probe
- **THEN** `sai-explore` explains the dragged ripple effects, and feedback aimed at a shown probe binds to the `E` item that probe illustrates

#### Scenario: Ambiguity is clarified and re-asked

- **WHEN** the user's response does not clearly agree with or revise the proposed list
- **THEN** `sai-explore` treats it as ongoing discussion and asks again for unambiguous agreement

### Requirement: An empty in-scope edge-case list advances without the agreement question

When the user advances to the `Review edge cases` stage and no behavior bounds the proposed change, `sai-explore` SHALL emit exactly `- None` with no probes run, agree the empty list, and advance with `next-step` the stage progression to the `Implementation details` stage without running the agreement question — no iteration. This deterministic empty-set rule mirrors the implementation-details stage's rule (`explore-implementation-details`) and never fires any gate or questionnaire.

#### Scenario: An empty edge-case list completes the stage immediately

- **WHEN** the user advances into `Review edge cases` and no in-scope edge case was identified
- **THEN** `sai-explore` emits `- None` with no probes run, agrees the empty list with `next-step`, and the progression advances to `Implementation details` without a confirmation question

#### Scenario: A premature crystallize request resumes after the empty-list agreement

- **WHEN** the user advances into `Review edge cases` and no in-scope edge case bounds the proposed change
- **THEN** the empty list is agreed with `next-step`, no pending crystallization request exists to resume, and crystallization starts only when the progression enters `Crystallize`

#### Scenario: The empty-set rule never weakens the gate

- **WHEN** the user advances into `Review edge cases` with an empty in-scope list while `--fast-track` is active
- **THEN** the same deterministic empty-set advancement runs with no probes, and no gate or questionnaire is skipped or weakened by the fast-track signal

### Requirement: The edge-case list wording uses writing-for-agents when available

Before drafting the `E` list, the edge-case review SHALL load the `writing-for-agents` skill through the harness-native skill mechanism: the `Skill` tool on Claude Code, the `skill` tool on opencode. It SHALL reuse a copy already loaded in the chat. The list SHALL follow the shared sequence in `sai/commands/explore/list-writing.md`: draft the list with the skill, finish the lightweight probes and their private corrections, run the path check on non-empty lists, run the review pass, then emit the one message. The path check SHALL follow `abbreviated-path-resolution` even without the skill, changing only paths and placing notices immediately before the list. The review pass SHALL be a second pass of the skill over the complete list, run inline in the same Explore session with the already-loaded skill, and it SHALL be silent: the user sees only the reviewed list, with no change marks and no review notes. After every user adjustment, the path check on non-empty lists and then the review pass SHALL run again over the complete updated list before it is displayed. An empty list SHALL be displayed directly as `- None` and SHALL skip the review pass. When the skill is absent, cannot be loaded, or its load is denied, `sai-explore` SHALL print `Warning: the writing-for-agents skill is unavailable, so the list is shown without its review.` once per `/sai-explore` invocation, skip the review pass, and display the list under the existing rules. The draft and the review pass SHALL change phrasing only: the item set, each item's meaning, and the `E` numbering SHALL stay as drafted, and neither pass SHALL add an item, a technical decision, or a behavior. Scope, numbering, probes, agreement, and the `- None` rule SHALL stay as the edge-case review defines them.

#### Scenario: Skill available

- **WHEN** the edge-case list is drafted and `writing-for-agents` loads
- **THEN** the review pass runs after the probes' private corrections and before the one-message emission, and the displayed list keeps the drafted items, meaning, and `E` numbering

#### Scenario: Revised list

- **WHEN** the user requests additions, removals, or changes to the displayed edge-case list
- **THEN** the review pass runs again over the complete updated list, reusing the loaded skill, before the updated list is displayed

#### Scenario: Empty list

- **WHEN** no in-scope edge case bounds the proposed change
- **THEN** the list is displayed directly as `- None` and the review pass is skipped

#### Scenario: Skill unavailable

- **WHEN** the edge-case list is drafted and `writing-for-agents` is absent or denied
- **THEN** `sai-explore` prints `Warning: the writing-for-agents skill is unavailable, so the list is shown without its review.` once in the invocation, skips the review pass, and displays the list under the existing rules

#### Scenario: Revised E list contains a new abbreviation

- **WHEN** a revision introduces a uniquely matching abbreviated path to an existing file
- **THEN** Explore expands it before display and shows the original and full path immediately before the revised list
