# sai-backfill-input-handling Specification

## Purpose

Defines how `/sai-backfill` handles its input: it never uses the change picker, resolves an empty argument itself, and proposes a change name concisely.

## Requirements

### Requirement: Wrapper MUST NOT fetch the change-picker

The routed `sai-backfill` card set (`sai/commands/backfill/coordinator.md` and `sai/commands/backfill/worker.md`) MUST NOT contain a `Fetch @sai/policies/change-picker.md` directive (nor any directive resolving to the retired `sai/instructions/change-picker.md`). Backfill stays detached from the picker: no step of its flow queries `openspec list --json` or prompts the user with a numbered change list. The legacy utility body that carried this rule is retired; the prohibition now governs both routed cards.

#### Scenario: Routed cards have no change-picker fetch

- **WHEN** the agent reads `sai/commands/backfill/coordinator.md` and `sai/commands/backfill/worker.md` after this change is applied
- **THEN** neither file contains any change-picker fetch line, and neither contains any other directive that resolves to a change-picker instruction

### Requirement: Empty-arguments resolution delegates to backfill.md

When `/sai-backfill` is invoked with an empty `$ARGUMENTS`, the boot MUST forward the empty envelope byte-for-byte to the routed coordinator and its dispatched worker, where resolution is handled exclusively by the STOP Conditions section of `sai/commands/backfill/instructions.md` — no additional resolution mechanism (no inline list, no re-prompt, no `openspec list` call) is introduced anywhere in the chain. The derived-name case is handled by the instruction's Change Name Confirmation phase. The envelope is a byte-for-byte pass-through to both.

#### Scenario: Empty arguments falls through to STOP Conditions

- **WHEN** the user runs `/sai-backfill` with no arguments
- **THEN** the worker returns a terminal payload whose summary is exactly `Change name required. Run: /sai-backfill <name>`, presented by the coordinator as the run's stop

#### Scenario: Non-empty arguments proceed unchanged

- **WHEN** the user runs `/sai-backfill some-kebab-name` with a kebab-case change name
- **THEN** the worker receives exactly `some-kebab-name` as `arguments_value`, uses it as the change name, and proceeds to the Change Name Confirmation phase without any picker interaction

#### Scenario: No picker side effects on the backfill path

- **WHEN** `/sai-backfill` runs (with or without arguments)
- **THEN** no surface in the chain executes `openspec list` for picker purposes, presents a numbered change list, or prompts the user with "Which change? Enter a number (1-N)"

### Requirement: Concise change-name proposal with preceding context

For a change name inferred from the diff or interview answers, or proposed for a Direct Build prepared document, the change-name proposal SHALL state the inference in ordinary chat per the concise-format rule and SHALL ask the short summary question with yes and no options. An explicit kebab-case argument SHALL win without a question. An accepted document's `Change name` SHALL be accepted directly with no confirmation question, identically with and without `fast_track_active`. A Direct Build prepared document SHALL keep its existing confirmation rule, accepting the proposed name directly only when `fast_track_active` is true after a resolved diff source.

#### Scenario: Short change-name question follows context

- **WHEN** a block-supplied or derived change name is proposed for confirmation
- **THEN** preceding plain text states the proposal and the picker asks only the short summary question

#### Scenario: Accepted document name is accepted without a question

- **WHEN** an accepted document supplies its `Change name` and no explicit kebab-case name is given
- **THEN** the change name is used directly and no confirmation question is asked

### Requirement: Invocation classification accepts one document source or generic text

`/sai-backfill` SHALL classify its arguments with the shared `sai/tools/invocation.js` backfill mode. It SHALL accept one change document as pasted text or as one complete `--document-file` and `--document-hash` pair, never both; a standalone kebab-case argument SHALL name the generic backfill output and SHALL NOT request a lookup; empty input and ordinary prose SHALL remain the generic backfill. Invocation options SHALL be `--staged`, `--unstaged`, `--diff <sha>`, and `--fast-track`; options stay in the header before the pasted document's `# <title>` line, and a flag-shaped line inside the document body SHALL be document text. A mixed pasted-plus-reference source, an incomplete or mismatched document pair, URL issue and change lookup requests, several documents, and the retired `Ready to Propose` block or `--block-file` and `--block-hash` flags SHALL be refused before any question. An explicit kebab-case name SHALL win over a document's `Change name`; without one, an accepted document's `Change name` SHALL be used. Accepting a document SHALL NOT set `fast_track_active`.

#### Scenario: Pasted document options are separated from the body

- **WHEN** options and an optional explicit name accompany a pasted document
- **THEN** everything before the opening `# <title>` line is the options header and the document body keeps flag-shaped lines as document text

#### Scenario: Explicit name wins over the document name

- **WHEN** an explicit kebab-case name accompanies a pasted or referenced document
- **THEN** the classifier returns that name instead of the document's `Change name`

#### Scenario: Document reference pair verifies once

- **WHEN** one `--document-file` argument and one `--document-hash` argument are passed
- **THEN** only a matching hash and a dispatchable document allow acceptance, and the checked body supplies the intent even if the source path changes during diff selection

#### Scenario: Standalone kebab-case name stays generic

- **WHEN** the invocation is a single kebab-case word
- **THEN** the classifier returns the name form and never treats the word as an issue or change lookup

#### Scenario: Refused input stops before questions

- **WHEN** the invocation mixes document sources, requests a URL issue or change lookup, or carries several documents
- **THEN** the classifier returns a failed classification with the refusal message and no question is asked
