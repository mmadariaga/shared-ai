# retire-docs-analysis Specification

## Purpose
Defines `/sai-retire-docs`: bounded discovery of active ADR/DDR records, evidence-ledger dispositions, and per-candidate confirmed archival of records and retired-only capability specs.

## Requirements

### Requirement: Bounded decision-record candidate discovery

The utility SHALL inspect `docs/adr/0000-INDEX.md` and `docs/ddr/0000-INDEX.md` in that order and SHALL consider only active entries before the matching historical heading. A missing or empty family index SHALL represent absence of that family, and the utility MUST NOT recursively scan either family to infer candidates.

#### Scenario: Historical and missing index entries are bounded

- **WHEN** a family index is missing or an entry appears below its historical heading
- **THEN** the utility SHALL continue without that family or entry as an active archival candidate

### Requirement: Targeted evidence correlation

The utility SHALL correlate each active record using explicit relationships, named paths, named capabilities, named changes, named commands, and narrowly targeted exact searches in related specifications or implementation paths. It MUST NOT perform a repository-wide semantic audit or run `openspec validate --specs`.

#### Scenario: Related evidence is inspected without a broad scan

- **WHEN** an active record names related specifications or implementation paths
- **THEN** the utility SHALL inspect only those bounded locations and report unresolved evidence instead of widening the search

### Requirement: Explicit candidate disposition

The utility SHALL assign exactly one disposition to every active candidate: supported, superseded, orphaned, premise-missing, conflicting, or needs-review. Unreadable, structurally invisible, malformed, dangling, ambiguous, and contradictory evidence MUST remain needs-review or otherwise active and MUST NOT be classified as obsolete.

#### Scenario: Incomplete evidence remains active

- **WHEN** a record or related specification cannot be read or its evidence is structurally unresolved
- **THEN** the utility SHALL retain the candidate and assign an active non-archival disposition

### Requirement: Confirmation-gated reversible archival

The utility SHALL remain read-only through analysis and SHALL propose archival only for superseded, orphaned, or premise-missing candidates. A related capability spec SHALL be its own candidate when it is retired-only, meaning every requirement has a confirmed active canonical home elsewhere. The utility SHALL request confirmation separately for each proposal and SHALL act only after collision checks, source-byte checks, a final reread, and reference-safety checks pass. A confirmed action SHALL be one exact-path rename into the family archive (`docs/adr/archive/`, `docs/ddr/archive/`, or `openspec/specs/_archived/<capability>/`) plus, for a decision record, the matching family-index update: its active entries removed, one entry added under the historical heading with the `./archive/<basename>` link, and other links inside that index repointed. An active reference to the candidate outside its own family index SHALL block the move.

#### Scenario: Confirmed archival passes final safeguards

- **WHEN** a user confirms an eligible record and its source, destination, bytes, and references pass final checks
- **THEN** the utility SHALL rename the record to the exact family archive path and move its index entry to the historical section, touching no other file

#### Scenario: An outside reference blocks the move

- **WHEN** another active record, spec, or card still links to a confirmed candidate
- **THEN** the utility SHALL report the reference and keep the candidate in place

#### Scenario: A retired-only capability spec is proposed on its own

- **WHEN** every requirement of a related capability spec has a confirmed active canonical home elsewhere
- **THEN** the utility SHALL propose moving it to `openspec/specs/_archived/<capability>/` behind its own confirmation

### Requirement: Applied instruction-passage discovery

Before an eligible decision-record candidate receives its archival confirmation, the utility SHALL derive distinctive terms from the record and search only the instruction roots `sai/commands/`, `sai/policies/`, and `skills/` for every contiguous instruction block that matches a derived term. Each finding SHALL carry its path, starting line, literal quote, and the terms that matched it, and a block matched by several terms SHALL appear once per file. The utility MUST keep code, documentation, generated wrappers under `commands/`, and `AGENTS.md` outside the search. A term present in more than the configured number of instruction files MUST be excluded as generic and reported, and a search left with no distinctive term MUST be skipped with a notice. A finding that names or links to the record SHALL be treated as an active reference under the existing stop, not as an uncited application. When no passage matches, the utility SHALL state the paraphrase limit and MUST NOT claim the decision is unused.

#### Scenario: A matching instruction block is reported once

- **WHEN** a derived term occurs in a contiguous sentence, list item, or paragraph of an instruction root
- **THEN** the utility SHALL report that block once with its path, starting line, literal quote, and matching terms

#### Scenario: Generic and unmatched terms are excluded and reported

- **WHEN** a derived term occurs in more than the configured number of instruction files or in no instruction file
- **THEN** the utility SHALL exclude the term from the search and report the exclusion and any skipped search

#### Scenario: A citation keeps the existing stop

- **WHEN** a matching block names or links to the record
- **THEN** the utility SHALL report it as an active reference and keep the candidate in place

### Requirement: Adversarial passage review

When uncited findings exist and no active reference has stopped the candidate, the utility SHALL dispatch one read-only `budget-subagent` reviewer with the record file and the scan result. The reviewer SHALL check every quote against its source file, judge whether the passage applies the decision, and return one verdict per finding with the literal-quote result, the applies result, a one-line reason, and, when the matched block lacks its condition or exception, the complete literal block and its source range. The utility SHALL validate the report before showing any finding: every finding MUST have exactly one verdict, its source file MUST match the scan, and a revised block MUST be literal at the supplied range in the finding's file, contain the scanned occurrence, keep the whole condition or exception, and exclude headings. Findings that resolve to the same final occurrence SHALL be shown once; separate occurrences SHALL stay separate. A missing or invalid review SHALL show no passage, block that candidate's archival, and be reported.

#### Scenario: Only reviewed passages are shown

- **WHEN** the reviewer returns one literal verdict with an applies judgment for every finding
- **THEN** the utility SHALL show and list in the passage report only the findings that pass both checks

#### Scenario: An invalid review blocks the candidate

- **WHEN** the report has a missing, duplicate, or unknown verdict, the source has changed since the scan, or a revised block is not literal at its range, does not contain its scanned occurrence, or includes a heading
- **THEN** the utility SHALL treat the review as failed, show no passage, and leave the candidate unarchived

### Requirement: Per-passage confirmed retirement

For every surviving passage, the utility SHALL ask one closed-choice question that names the passage's `path:line`, its literal quote, the reviewer's reason, and what each choice means, with the choices remove the passage, keep the block, and dismiss it as not applicable. `keep the block` SHALL leave the bytes unchanged and block the candidate. `dismiss it as not applicable` SHALL not block archival. `remove the passage` SHALL delete only the confirmed byte range after verifying the expected file contents, the exact range, and the exact quoted bytes, and SHALL refuse without writing on any mismatch. After a successful removal the utility SHALL update the expected contents by that deletion alone and shift every later range in the file by the bytes removed; a pending range that intersects the removed bytes SHALL be refused rather than relocated by text. Headings and all surrounding bytes MUST stay unchanged, even when a section becomes empty. The candidate SHALL reach its archival confirmation only when every surviving passage was removed or dismissed.

#### Scenario: A confirmed removal deletes only the quoted block

- **WHEN** the user removes a passage and the file contents, range, and quoted bytes still match
- **THEN** the utility SHALL delete exactly that block and leave headings and surrounding bytes unchanged

#### Scenario: A changed file or quote is refused

- **WHEN** the file contents or the quoted bytes differ from the reviewed state
- **THEN** the utility SHALL refuse the removal without writing and report the passage as blocking

#### Scenario: A kept passage blocks archival

- **WHEN** the user keeps a surviving passage or its removal fails
- **THEN** the utility SHALL leave the candidate in place and report the blocking passage

### Requirement: Passage report per candidate

For each candidate whose applied-passage check ran, the utility SHALL add one passage section to its report with the search notices, any review failure, and every surviving passage with its original `path:line`, literal quote, reviewer reason, and disposition, including a failed removal, ending with the candidate's final outcome, including when it stays in place.

#### Scenario: The report names every passage outcome

- **WHEN** a candidate's passage decisions are complete
- **THEN** the utility SHALL report each surviving passage with its original path and line, quote, reviewer reason, disposition, and the candidate's final outcome
