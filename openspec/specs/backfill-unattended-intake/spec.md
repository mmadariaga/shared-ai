# backfill-unattended-intake Specification

## Purpose

TBD — created by archive sync of change unattended-backfill. Describe: pinned-label crystallized-block intake with three-step label → mine → ask field resolution.

## Requirements

### Requirement: Crystallized-block intake replaces intent capture

Before any question, spec read, or repository write, `/sai-backfill` SHALL write its raw arguments to a request-body file in its own report directory and classify that file with `sai/tools/invocation.js` in backfill mode. The classification SHALL return a `form` of `pasted` (one pasted change document, from its opening `# <title>` line to the end), `reference` (one complete verified `--document-file`/`--document-hash` pair), `name`, `prose`, or `empty`, together with the resolved diff source, `fast_track`, and `change_name`. A change document, pasted or stored, SHALL be accepted only when `change-document.js` reports `dispatchable: true` under the shared acceptance criterion of `sai/policies/change-document-format.md` § Acceptance; a document-shaped paste that is not dispatchable, a missing or mismatched hash, mixed pasted and reference input, an incomplete document pair, more than one pasted document, a URL or issue or change lookup, and the retired `Ready to Propose` block or its `--block-file` and `--block-hash` flags SHALL be refused with the classifier's message as a terminal `failed` result before the diff-source question, with no partial parsing and no fallback to the generic flow. A paste without change-document shape SHALL keep the generic flow unchanged. An accepted document SHALL skip the intent-capture choice and proceed directly into intent reconciliation with document-derived records; acceptance alone SHALL NOT activate `fast_track_active`. When no classifier or validator candidate exists, backfill SHALL name the tried paths and stop; a tool failure SHALL be reported and stop. The Direct Build prepare envelope SHALL carry `--document-file` and `--document-hash`, verified with `verify-file` before any other work and kept as the prepared document path and hash alongside the remaining envelope tokens; the verified file SHALL be the prepared document intake, and the prepare route SHALL keep its existing behavior.

#### Scenario: Plain literals route to structured intake

- **WHEN** an invocation carries a pasted change document whose title line and English section headings are intact
- **THEN** the classifier returns a pasted form, the intent-capture choice is never presented, and the flow proceeds directly into intent reconciliation with document-derived records

#### Scenario: Pinned labels route to structured intake

- **WHEN** the invocation carries a `--document-file` and `--document-hash` pair whose hash verification and dispatchable check pass
- **THEN** the classifier returns a reference form, the intent-capture choice is never presented, and the flow proceeds directly into intent reconciliation with document-derived records

#### Scenario: Unlabeled paste falls through intact

- **WHEN** pasted text has no change-document shape
- **THEN** the classifier returns a generic form and the command runs the generic flow unchanged, never partially parsing the text as a document

#### Scenario: Missing detector stops backfill

- **WHEN** no invocation classifier or `change-document.js` candidate resolves under the tool-resolution order
- **THEN** backfill names the tried paths and stops without detecting the document in prose

#### Scenario: Detector failure stops backfill

- **WHEN** the classifier or `change-document.js` fails to run
- **THEN** backfill reports the tool failure and stops

#### Scenario: Retired block is rejected

- **WHEN** the invocation is a `Ready to Propose` block or carries `--block-file` or `--block-hash`
- **THEN** the classifier refuses it with the retired-format message and backfill returns a terminal `failed` result without converting the block

#### Scenario: Non-dispatchable paste is refused before the diff question

- **WHEN** a paste has change-document shape but `change-document.js` does not report `dispatchable: true` for it
- **THEN** the classifier refuses the paste and no diff-source question is asked

#### Scenario: Several pasted documents are refused

- **WHEN** a change-document paste holds more than one `# ` title line
- **THEN** the classifier refuses the input as more than one document without partial parsing

#### Scenario: Mixed or incomplete document sources are refused

- **WHEN** the invocation mixes a pasted document with a `--document-file` and `--document-hash` pair or gives an incomplete pair
- **THEN** the classifier refuses the input without asking any question

#### Scenario: Accepted document does not activate fast-track

- **WHEN** an invocation carries an accepted document without `--fast-track`
- **THEN** `fast_track_active` stays false, reconciliation and name questions are omitted, and the command still asks for a missing diff source and for confirmation of any spec conflicts

### Requirement: Consumed block fields resolve label then mined prose then ask

Every consumed document section SHALL resolve by existence alone, identically with and without `fast_track_active`. For an accepted document, `Problem` SHALL supply fixed Question 1's answer and `Non-goals` together with `Trade-offs accepted` SHALL supply fixed Question 2's answer, carrying the section values when they carry content and retaining `None.` with no content fallback and no ask; neither fixed question SHALL be asked. `Capabilities`, `Scope`, `Edge cases`, `Implementation notes`, and `Decisions` items SHALL become intent items, with only in-scope `Implementation notes` items included and `Out-of-scope implementation notes` items kept as non-normative context; `Alternatives considered` entries SHALL become rejected-alternative context. For a Direct Build prepared document the earlier resolution SHALL remain: a section that exists skips its question by existence and carries its content or `None.`, otherwise the answer is mined from the surrounding pasted prose, otherwise the ordinary ask channel is restored. Mined answers SHALL feed proposal prose only and never become normative requirements without qualifying evidence. The `Change name:` line of `## Change` SHALL supply the change name when the invocation carries no explicit kebab-case name.

#### Scenario: Existing Why literal skips Question 1

- **WHEN** the document contains a `## Problem` section
- **THEN** "What problem does this solve?" is never presented and the section's value serves as the fixed answer

#### Scenario: Labeled Why answers Question 1 without asking

- **WHEN** the document's `## Problem` section carries content
- **THEN** "What problem does this solve?" is answered from that content and is never presented to the user

#### Scenario: Missing limitations fall through to the ask

- **WHEN** a prepared document's `Trade-offs accepted` and `Non-goals` sections and the surrounding prose yield no answer for "What are the known limitations or technical debt left behind?"
- **THEN** the command asks that question exactly as written, identically in manual and fast-track modes

#### Scenario: None sections still skip without an ask

- **WHEN** an accepted document's `Problem` section or its `Non-goals` and `Trade-offs accepted` sections read `None.`
- **THEN** both fixed answers are still derived from the document and neither fixed question is asked

#### Scenario: Accepted document answers both fixed questions

- **WHEN** an accepted document supplies `Problem`, `Non-goals`, and `Trade-offs accepted`
- **THEN** both fixed answers are carried from those sections without any interview question

### Requirement: Direct Build route produces metadata-declaring artifact set

The Direct Build (unattended) backfill route SHALL compose and deliver a draft artifact set that includes `openspec/changes/{name}/.openspec.yaml` in the canonical three-key form (schema, created as YYYY-MM-DD date only, backfilled: true), in addition to `proposal.md` and capability specs, enabling the archive gate to classify the change as backfilled and skip design, tasks, and implementation from the blocking CORE set.

#### Scenario: Metadata file joins backfill artifact set
- **WHEN** the Direct Build route executes its preparation phase (step 3) after the implementer completes with a staged diff
- **THEN** the returned draft set from the backfill worker includes `openspec/changes/{name}/.openspec.yaml` with exactly the three canonical keys

#### Scenario: Metadata file survives to execute order
- **WHEN** the spec-review phase (step 4) validates the returned draft set
- **THEN** the metadata file is accepted as part of the set and validated as the canonical form (schema: sai-workflow, created as YYYY-MM-DD only, backfilled: true)

#### Scenario: Unattended build changes can be archived without planning artifacts
- **WHEN** the archive gate evaluates a change produced by the Direct Build route and reads `backfilled: true` from `.openspec.yaml`
- **THEN** the change can be archived by the standalone path without requiring design, tasks, or implementation artifacts

### Requirement: Backfill copies Request Additional Notes verbatim into the proposal draft

When an accepted or prepared change document carries an `## Additional notes` section with content, `/sai-backfill` SHALL copy that content byte-for-byte, without rewriting, summarizing, translating, or merging it, into a `## Request Additional Notes` section of the `proposal.md` draft. The section SHALL be placed after `## Impact` and before any `## Additional Notes` section. The section SHALL feed no intent record, fixed answer, or requirement. When the document has no such section, or no document supplied the intake, the draft SHALL omit the section.

#### Scenario: Direct Build backfill carries the notes

- **WHEN** backfill composes a `proposal.md` draft from an accepted or prepared document that carries `## Additional notes` content
- **THEN** the draft contains that content byte-for-byte in a `## Request Additional Notes` section after `## Impact`

#### Scenario: No field means no section

- **WHEN** backfill runs without a document or with a document that carries no `## Additional notes` section
- **THEN** the `proposal.md` draft contains no `## Request Additional Notes` section

### Requirement: Out-of-scope implementation items never become intent items

When a change document is detected, `/sai-backfill` SHALL map only the items under the `Implementation notes` section onto intent items. Items under `Out-of-scope implementation notes` SHALL be non-normative context and SHALL NOT become intent items.

#### Scenario: Out-of-scope items are excluded from reconciliation

- **WHEN** a detected document lists items under `## Out-of-scope implementation notes`
- **THEN** those items are not classified as intent items and never appear as `stated-but-unevidenced` items or as normative requirements in the drafts

### Requirement: The no-specs composer reads a change document

`sai/tools/backfill-no-specs.js compose` SHALL take `--document-file <path> --document-hash <sha256> --change-name <name> --transfer-dir <dir>`, verify the document against its hash, and derive the `.openspec.yaml` and `proposal.md` drafts from the document's sections: `Goal` and the `Implementation notes` items for What Changes, `Problem` for Why, `Capabilities`, `Edge cases`, `Scope`, and `Non-goals` as listed context, `Decisions` under `## Additional Notes`, `Research leads` paths for the impact, and `## Additional notes` copied into `## Request Additional Notes`. It SHALL take `backlog_origin`, `explore_origin`, and the `Specs: none — <reason>` declaration from the `## Change` lines. A list item reading `None`, `None.`, or `N/A` SHALL count as no item. Missing `--document-file`, `--document-hash`, `--change-name`, or `--transfer-dir` SHALL be an error naming the expected flags.

#### Scenario: No-specs document composes both drafts

- **WHEN** the Direct Build route runs `backfill-no-specs.js compose` on a verified document whose `## Change` section declares `Specs: none — <reason>`
- **THEN** the tool writes the `.openspec.yaml` and `proposal.md` drafts derived from the document's sections into the transfer directory

#### Scenario: Retired block flags are refused

- **WHEN** `backfill-no-specs.js compose` is called with `--block-file` and `--block-hash` instead of `--document-file` and `--document-hash`
- **THEN** it fails with an error naming the expected document flags and writes no draft

### Requirement: Change document acceptance requires a dispatchable verdict

A consumer of a change document (`/sai-plan` and `/sai-backfill`) SHALL accept the document only when `change-document.js` reports `dispatchable: true` for it, before any dependent work or question. A stored file SHALL first pass `verify-file` against its hash; a pasted document SHALL be written verbatim to one file and checked. On a structural violation the consumer SHALL show every violation with its line number, problem, and detail; a flagged line without a `context` verdict SHALL refuse the document, and a consumer that resolves flagged lines SHALL judge them per `block-hygiene-judgment.md` and check again with the verdicts file, refusing a `violation` verdict or a still-pending line. The acceptance criterion SHALL be defined once in `sai/policies/change-document-format.md` § Acceptance and referenced by both commands without restating its rules.

#### Scenario: Dispatchable document is accepted

- **WHEN** `change-document.js` reports `dispatchable: true` for the verified or checked change document
- **THEN** the consumer accepts the document before any dependent question or work

#### Scenario: Unresolved flagged line refuses the document

- **WHEN** `change-document.js` flags a line and its context verdict is missing or violating
- **THEN** the document is refused and the consumer shows the cause

#### Scenario: Structural violation names its line and problem

- **WHEN** the change document has a structural violation
- **THEN** the consumer refuses it showing the violation's line number, problem, and detail
