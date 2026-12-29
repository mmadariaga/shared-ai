# explore-implementation-details Specification

## Purpose

TBD

## Requirements

### Requirement: The implementation-details stage surfaces and confirms technical decisions

When the user advances to the `Implementation details` stage of the pre-crystallization staged progression (`explore-pre-crystallization-stages`), `sai-explore` SHALL surface the technical decisions surfaced during exploration as numbered proposed statements `I1` through `In`, followed by one plain conversational confirmation question asking whether the list accurately captures the agreed technical decisions or needs adjustment. When no technical decision qualifies, it SHALL propose exactly `- None` as the list and ask the same confirmation question; the stage SHALL never close on its own. The question SHALL name the `next-step` token as the advancement action — confirming completes the stage and advances into the `Crystallize` stage, which counts as the explicit crystallization request (`explore-pre-crystallization-stages`) — and SHALL state that a bare `next-step` turn confirms the list as written and advances in the same turn. The question SHALL follow the `@sai/policies/question-context.md` anatomy, SHALL be understandable in the conversation's ambient language, SHALL NOT depend on a fixed confirmation phrase, and SHALL NOT use a native yes/no option picker. Only technical decisions that direct or constrain the implementation qualify as `I` items — the "what"; the rationale behind a decision and rejected alternatives SHALL NOT be surfaced as `I` items, as they belong in the block's **Decisions & Rationale** and **Alternatives Considered** sections. A decision whose object is a bookkeeping artifact of the change (`openspec/changes/{name}/**`, `openspec/specs/**`) does not qualify as an `I` item — it is a consequence owned by backfill and archive. An agreed `I` item MAY carry exact repository-relative paths when the agreed decision is grounded in specific files; this adds no field to the block template and does not convert the block into an implementation plan.

The complete display and question SHALL follow **Display and question** in `sai/commands/explore/list-writing.md`, with no partial stage-local restatement. It SHALL name the list and current change, explain the scope-preservation purpose, and offer confirmation as written or additions, removals, or changes. User confirmation, including `- None`, SHALL be subject to the presentation-currency check before recording agreement or advancing.

#### Scenario: Advancing to the stage surfaces the decisions

- **WHEN** the user advances into `Implementation details` and exploration surfaced technical decisions
- **THEN** the decisions are presented as numbered `I1`–`In` statements with one confirmation question in the ambient language

#### Scenario: The question states that a bare next-step confirms the list

- **WHEN** the implementation-details confirmation question is asked for a non-empty list or for a proposed `- None`
- **THEN** the question states that a bare `next-step` confirms the list as written and advances in the same turn

#### Scenario: Grounded I item carries exact target paths

- **WHEN** an agreed technical decision is grounded in specific files and carries exact repository-relative paths
- **THEN** the item keeps its `I` identifier and wording with those paths inline and the block template gains no new field

#### Scenario: The question names the advancement action

- **WHEN** the implementation-details confirmation question is asked
- **THEN** the question names the `next-step` token as the action that advances the progression

#### Scenario: Rationale is not surfaced as an I item

- **WHEN** exploration surfaced reasoning or rejected alternatives but no decision that directs the implementation
- **THEN** no `I` item is invented for the reasoning, which remains material for **Decisions & Rationale** / **Alternatives Considered**

#### Scenario: Bookkeeping artifact decisions are excluded

- **WHEN** the stage-3 implementation-details list includes a decision whose object is a bookkeeping artifact of the change
- **THEN** that decision is excluded from the proposed `I` items and does not appear in the confirmation question or agreed list

#### Scenario: No qualifying decision proposes None for confirmation

- **WHEN** no technical decision qualifies, including when every decision is a bookkeeping-artifact decision
- **THEN** the stage proposes exactly `- None` with the confirmation question and advances only after a bare `next-step` or explicit agreement

#### Scenario: Empty list after exclusion emits None deterministically

- **WHEN** all technical decisions in the exploration would qualify as bookkeeping-artifact decisions
- **THEN** the stage proposes exactly `- None` with the confirmation question and does not advance until a bare `next-step` or explicit agreement confirms it

### Requirement: Confirmation converges the implementation-details stage

When the user semantically confirms the proposed list, including a proposed `- None`, `sai-explore` SHALL record the current ordered list as agreed, complete the stage, and advance the progression to the `Crystallize` stage within the same turn. A disagreement, removal, addition, or material revision SHALL update and renumber the proposed list consecutively, keep the stage open, and ask the confirmation question again. An ambiguous response SHALL be treated as continued discussion and the question SHALL be clarified and re-asked.

For user-confirmed lists, agreement SHALL be accepted only when the latest complete displayed list, with current identifiers, incorporates every semantic change agreed since its presentation and includes the complete confirmation notice from **Display and question** in `sai/commands/explore/list-writing.md`. Otherwise the shared review, display, and question sequence SHALL run and wait for another confirmation; the earlier answer SHALL neither record agreement nor advance. The automatic empty-E recording remains exempt, while an I list containing `- None` remains subject to this check. A list is displayed only when the full text of every item, or `- None` for an empty list, stands in a chat message to the user; the path check file, tool inputs and results, a summary, an identifier range, and items condensed into the question do not display it.

#### Scenario: Semantic confirmation closes the stage and advances

- **WHEN** the user communicates that the proposed technical-decision list is correct and the latest complete displayed list, with current identifiers, includes every agreed semantic change and the complete confirmation notice
- **THEN** the list is recorded as agreed, the stage completes, and the progression advances to the `Crystallize` stage within the same turn

#### Scenario: Confirming None records the empty list

- **WHEN** the user confirms a proposed `- None` and, for user-confirmed lists, the latest complete displayed list includes all agreed semantic changes and the complete confirmation notice
- **THEN** the empty list is recorded as agreed and the progression advances to the `Crystallize` stage within the same turn

#### Scenario: A requested change iterates the list

- **WHEN** the user asks to change, add, or remove a technical decision
- **THEN** the list is updated and renumbered consecutively and the confirmation question is re-asked

### Requirement: The implementation-details list wording uses writing-for-agents when available

Before drafting the `I` list, the implementation-details stage SHALL load the `writing-for-agents` skill through the harness-native skill mechanism: the `Skill` tool on Claude Code, the `skill` tool on opencode. It SHALL reuse a copy already loaded in the chat. The list SHALL follow the shared sequence in `sai/commands/explore/list-writing.md`: draft the list with the skill, run the path check on non-empty lists, run the review pass, then display. The path check SHALL follow `abbreviated-path-resolution` even without the skill, changing only paths and placing notices immediately before the list. The review pass SHALL be a second pass of the skill over the complete list, run inline in the same Explore session with the already-loaded skill, and it SHALL be silent: the user sees only the reviewed list, with no change marks and no review notes. After every user adjustment, the path check on non-empty lists and then the review pass SHALL run again over the complete updated list before it is displayed. When the skill is absent, cannot be loaded, or its load is denied, `sai-explore` SHALL print `Warning: the writing-for-agents skill is unavailable, so the list is shown without its review.` at most once per `/sai-explore` invocation, counting a warning already printed by the edge-case stage, skip the review pass, and display the list under the existing rules. The draft and the review pass SHALL change phrasing only: the item set, each item's meaning, and the `I` numbering SHALL stay as drafted, and neither pass SHALL add an item, a technical decision, or a behavior. Scope, numbering, agreement, and the `- None` rule SHALL stay as the stage defines them.

#### Scenario: Skill available

- **WHEN** the implementation-details list is drafted and `writing-for-agents` loads
- **THEN** the review pass runs over the complete list before display, and the displayed list keeps the drafted items, meaning, and `I` numbering and is followed by the unchanged confirmation question

#### Scenario: Revised list

- **WHEN** the user requests adjustments to the displayed implementation-details list
- **THEN** the review pass runs again over the complete updated list, reusing the loaded skill, before the updated list is displayed

#### Scenario: Warning already printed in this invocation

- **WHEN** the edge-case stage already printed the unavailable-skill warning and the implementation-details list is drafted without the skill
- **THEN** `sai-explore` prints no second warning, skips the review pass, and displays the list under the existing rules

#### Scenario: Revised I list contains a new abbreviation

- **WHEN** a revision introduces a uniquely matching abbreviated path to an existing file
- **THEN** Explore expands it before display and shows the original and full path immediately before the revised list

### Requirement: Every Ready to Propose block carries both Implementation Details sections

Every `Ready to Propose` block — the single-change protocol and each per-slice block of the sliced protocol — SHALL include a dedicated `**Implementation Details**` section placed immediately after `**Edge Cases**`, followed immediately by a mandatory `**Out of scope Implementation Details**` section. In a single-change block `**Implementation Details**` SHALL carry every agreed `I` statement, or exactly one `- None` bullet when the user confirmed that no technical decision qualifies, and `**Out of scope Implementation Details**` SHALL be exactly `- None`. In each per-slice block `**Implementation Details**` SHALL carry at least one in-scope agreed `I` statement and never `- None`; the agreed list SHALL be split by judgment: the items the slice needs are in scope and every other item, from an earlier or a later slice, is out of scope. `**Out of scope Implementation Details**` SHALL carry every other agreed statement, or exactly one `- None` bullet when it holds no item; both sections SHALL keep the established global order with identifiers and wording preserved. Within one block each identifier SHALL appear exactly once, in exactly one of the two sections, and together the sections SHALL cover the full agreed list. Every agreed item SHALL be in scope of at least one slice of a sliced set. An item that several slices need SHALL be in scope in each of those slices' blocks; an item that an earlier slice delivered SHALL be out of scope unless this slice must extend it. A slice with no item of its own SHALL be a slicing defect resolved before emission. The sections SHALL carry only the agreed technical decisions; their rationale and alternatives SHALL remain in **Decisions & Rationale** and **Alternatives Considered**.

#### Scenario: A single-change block includes the agreed decisions

- **WHEN** a single-change block is emitted with agreed `I` items
- **THEN** the block's `**Implementation Details**` section lists the agreed `I1`…`In` statements in order immediately after `**Edge Cases**`, and `**Out of scope Implementation Details**` follows as exactly `- None`

#### Scenario: A single-change block carries a confirmed None

- **WHEN** the user confirmed `- None` at the `Implementation details` stage and a single-change block is emitted
- **THEN** both `**Implementation Details**` and `**Out of scope Implementation Details**` carry exactly `- None`

#### Scenario: Every per-slice block carries the section with an own item

- **WHEN** the sliced protocol emits a set of per-slice blocks
- **THEN** each block carries both sections, every agreed identifier appears exactly once across them in global order, and each block's `**Implementation Details**` holds at least one item

#### Scenario: A shared item is in scope in every slice that needs it

- **WHEN** an agreed item is needed by more than one slice
- **THEN** it is listed under `**Implementation Details**` in each of those slices' blocks

#### Scenario: An earlier-slice item is out of scope unless extended

- **WHEN** an agreed item was delivered by an earlier slice
- **THEN** it is listed under `**Out of scope Implementation Details**` in a later slice's block, unless that later slice must extend it, in which case it is in scope
