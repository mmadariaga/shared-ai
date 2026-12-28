# change-document-relations Specification

## Purpose

TBD - created by archiving change published-relations-pass-import. Update Purpose after archive.

## Requirements

### Requirement: Change section accepts Parent and Child keys once each

The `## Change` section of a change document SHALL accept the keys `Parent` and `Child` alongside `Depends on` and `Blocked by`. Each key SHALL appear at most once. Several values of a key SHALL be comma-separated, and `Parent` SHALL hold one value. A repeated key, an unknown key, or a repeated value SHALL be rejected by the strict check.

#### Scenario: Repeated key refused

- **WHEN** a document's `## Change` section carries two `Depends on:` lines
- **THEN** the strict check SHALL reject the document and name the repeated key

#### Scenario: Parent with several values refused

- **WHEN** a document's `## Change` section carries `Parent:` with two values
- **THEN** the strict check SHALL reject the document

#### Scenario: Repeated value refused

- **WHEN** a document's `Child:` line lists one issue URL twice
- **THEN** the strict check SHALL reject the document

#### Scenario: Composition keeps the relations

- **WHEN** a change document is composed from an issue whose `## Change` section carries `Parent:`, `Child:`, and URL values
- **THEN** the composed document SHALL carry the same values

### Requirement: Reference keys accept change names and issue URLs

The keys `Depends on`, `Blocked by`, `Parent`, and `Child` SHALL accept change names and canonical issue URLs, mixed and comma-separated. A URL SHALL be the preferred form. The document's own `Backlog origin` SHALL be rejected in `Depends on` and `Blocked by`.

#### Scenario: Mixed values accepted

- **WHEN** a document's `## Change` section carries `Depends on: crystallized-dependencies, https://github.com/owner/repo/issues/12`
- **THEN** the strict check SHALL accept both values

#### Scenario: Own origin refused in Depends on

- **WHEN** a document's `Depends on:` repeats its own `Backlog origin:` URL
- **THEN** the strict check SHALL reject the document

### Requirement: A set reads a URL on Depends on

In a set, a `Depends on` URL that is the `Backlog origin` of another document of the set SHALL count as that document's name, for the order, the cycle check, and the marker. Any other URL SHALL be read on its issue, SHALL be reported with its state, and SHALL never raise a missing dependency or a cycle. A name and a URL that resolve to one member SHALL be refused as a repeated value. A change name absent from the set that is not delivered (neither archived under the checked project root nor closed on its issue) SHALL still fail `check-set`, and the message SHALL say that an outside issue is named by its URL.

#### Scenario: Sibling named by its URL

- **WHEN** a document's `Depends on` holds the `Backlog origin` URL of another document of the set
- **THEN** `check-set` SHALL order the two documents as if the change name were written

#### Scenario: Open outside issue named by its URL

- **WHEN** a document's `Depends on` holds the URL of an open issue outside the set
- **THEN** `check-set` SHALL accept the set and report the issue's state in `dependencies`

#### Scenario: Absent change name

- **WHEN** a document's `Depends on` names a change that no document of the set declares, that is not archived, and whose issue is not closed
- **THEN** `check-set` SHALL report MISSING_DEPENDENCY with the hint to name an outside issue by its URL

### Requirement: Publication writes relations inside the Change section

Publication of a change set SHALL write the relation lines inside the `## Change` list of each issue body, with the issue URL of every issue the set records in all four reference keys, and SHALL keep the `sai-backlog-slices` marker after that list. Publication SHALL write no loose relation lines after the section. A body without a `## Change` section SHALL get no relation line, and its marker alone SHALL record the relation.

#### Scenario: Part body published with relations inside Change

- **WHEN** a part of a published set has a parent, a child, and a URL in `Depends on`
- **THEN** its body SHALL hold `Parent`, `Child`, and `Depends on` inside `## Change`, each key once, and the marker after that section

#### Scenario: Name without a recorded issue stays a name

- **WHEN** `Depends on` names a change whose issue the set does not record
- **THEN** publication SHALL keep that name as written

#### Scenario: Parent without a Change section

- **WHEN** a set is published whose parent description has no `## Change` section
- **THEN** the parent SHALL carry only its marker, and the publication check SHALL NOT fail for the missing section

### Requirement: Publication validates before creation and before linking

Publication SHALL run the importer's check, the complete document check for a part and the strict reading of `## Change` for a parent that has that section, on the agreed body before it creates the first issue, and SHALL run it again on the final body before it writes the links. A failure before the first creation SHALL create nothing. A failure before the links SHALL write no links and SHALL be reported.

#### Scenario: Invalid agreed body creates nothing

- **WHEN** the agreed body of a set fails the importer's check before the first creation
- **THEN** publication SHALL create no issue and SHALL report the failure

#### Scenario: Invalid final body writes no links

- **WHEN** the final body fails the importer's check before the links are written
- **THEN** publication SHALL write no links and SHALL report the failure

#### Scenario: Published part imports

- **WHEN** `/sai-plan` or `/sai-direct-build` imports a published part
- **THEN** the import SHALL compose a valid change document, while the import of its parent stays refused

### Requirement: Published issues are read as they are

An import SHALL NOT modify a published issue or ignore its lines. An issue with one loose `Parent:` line and no repeated key SHALL be accepted, and an issue that repeats a key SHALL be refused until each key appears once. The `sai-backlog-slices` marker of a description, a comment or an escaped HTML block, SHALL NOT be read as a `## Change` line.

#### Scenario: Issue published with repeated keys

- **WHEN** an imported issue carries two `Depends on:` lines in `## Change`
- **THEN** the import SHALL refuse it and name the repeated key
