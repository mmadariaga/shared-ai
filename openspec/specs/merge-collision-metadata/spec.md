# merge-collision-metadata Specification

## Purpose
Defines the synchronized family-aware metadata the merge collision pass returns for each ADR/DDR rename and how incomplete metadata escalates.

## Requirements

### Requirement: Collision plans preserve synchronized ADR and DDR labels

When `merge.js collision` returns `repair-required`, its plan MUST give, for each rename, the exact old path, new path, family, assigned identifier, old H1, new H1, old index label, new index label, introduction anchor, introduction commit, and full introduction timestamp, and MUST list every canonical reference replacement as a line update. The coordinator MUST apply exactly that plan with `merge.js renumber`, which edits the working tree only, and then run the `git mv` lines it prints, so the same family-aware identifier is used for filename, H1, index label, relationship token, link, and structured metadata updates.

#### Scenario: Coordinator executes a synchronized family-aware rename

- **WHEN** the collision plan holds a rename with complete family-aware metadata
- **THEN** the coordinator applies only the plan's replacements through `merge.js renumber` before its owned `git mv`.

#### Scenario: Provenance-bearing collision rename is applied

- **WHEN** the plan holds a collision-free family-aware target and introduction provenance
- **THEN** `merge.js renumber` SHALL refuse a plan whose tree changed since it was computed, and SHALL never rename to a target occupied by another final-state record.

### Requirement: Collision metadata is incomplete

When the plan cannot establish a record's introduction, or a reference cannot be tied to one record, the tool MUST NOT invent a value and the coordinator MUST NOT reread artifacts to reconstruct it: the plan MUST carry the case as an escalation, which is reported and never modified.

#### Scenario: Ambiguous reference stays unchanged

- **WHEN** a reference names an old identifier that several records of the group shared, and its line neither links one of them nor belongs to one of them
- **THEN** the plan reports an `ambiguous` escalation and changes nothing on that line for that identifier.

#### Scenario: Unresolvable introduction remains an escalation

- **WHEN** a record's introduction event cannot be established from the captured references
- **THEN** the plan SHALL report an `undated` escalation and SHALL not invent a date, destination, or replacement identifier.
