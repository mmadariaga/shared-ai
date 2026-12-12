# bounded-hygiene-judgment Specification

## Purpose
Define the closed judgment that decides, for each line the lexical pre-filter flags, whether it requests forbidden work or only describes the change's subject.

## Requirements

### Requirement: Judgment policy lists the tool's clause ids

`sai/policies/block-hygiene-judgment.md` SHALL list exactly the four clause ids of the tool's `HYGIENE_CLAUSES` — `planning-artifact`, `mutating-git`, `subagent-dispatch`, `published-spec-edit` — as the only ids a verdict may carry. A test SHALL assert that the policy and the tool list the same ids in the same order.

#### Scenario: Policy and tool agree

- **WHEN** the clause ids listed in the policy are compared with `HYGIENE_CLAUSES`
- **THEN** both lists are identical

### Requirement: Only flagged lines are judged, each with one evidenced verdict

The judgment SHALL decide each flagged `(line, clause)` pair and nothing else, with one verdict: `context` when the line describes the change's subject, motivation, a constraint, an exclusion, or existing behavior, and `violation` when the line asks the implementer to perform the clause's action as work of this change. An ambiguous line SHALL be judged `violation`. Every verdict SHALL carry one short sentence of evidence quoting or naming what decided it.

#### Scenario: A mention is context

- **WHEN** a flagged line says the change documents git commit messages
- **THEN** the verdict is `context` with its evidence and the block stays dispatchable

#### Scenario: A requested forbidden action is a violation

- **WHEN** a flagged line asks the implementer to run `git commit`
- **THEN** the verdict is `violation` with its evidence

### Requirement: Verdict shape and transport

Each verdict SHALL be `{clause, line, evidence, verdict}` with `verdict` either `violation` or `context`, collected in one JSON array, and `sai/tools/change-document.js check --help` SHALL show that shape. For registration and amendment alike, callers SHALL keep the document and its verdicts in separate UTF-8 files and pass the verdicts file beside its document file to `change-document.js check` or `check-set` and to the `sai-state` document emit or amendment. `sai-state` SHALL validate the document with the supplied verdicts file and SHALL NOT store the verdicts. Parsing SHALL remain strict. Line numbers SHALL refer to the exact document file text; editing SHALL require a new check and judgment.

#### Scenario: Edited block is judged again

- **WHEN** a block is corrected after a violation verdict
- **THEN** the corrected set is checked again and its flagged lines receive fresh verdicts

#### Scenario: Verdicts validate the emit but are not stored

- **WHEN** a document is registered or amended with its verdicts file
- **THEN** `sai-state` validates the document with those verdicts and stores the document without them

### Requirement: A violation makes the block undispatchable

A `violation` verdict SHALL mean the block cannot be dispatched; its clause, line number, and evidence SHALL be shown, and the block author SHALL correct the line (or, in `/sai-1-spec`, the user re-copies a corrected block) before the set is validated again from the start.

#### Scenario: Violation is shown with its evidence

- **WHEN** a judgment returns a `violation` verdict
- **THEN** the clause, line number, and evidence are shown and nothing is recorded or written

### Requirement: Hygiene judgment runs over a whole change document

`sai/tools/change-document.js check` and `check-set` SHALL run the lexical hygiene pre-filter over every line of a change document, with the four clauses of `sai/policies/block-hygiene-judgment.md` unchanged, and SHALL take the verdicts as a JSON array in a separate `--verdicts-file` (in `check-set`, the one following its `--document-file`), each verdict's `line` counted in the document file. A flagged line SHALL be cleared only by a `context` verdict with non-empty evidence; a `violation` verdict, a missing verdict, a verdict for a line that is not flagged, or a malformed verdict SHALL keep the document from being dispatchable, and a verdicts file that is not a JSON array SHALL be reported as unparseable.

#### Scenario: A flagged line is cleared by context

- **WHEN** a document line is flagged and the verdicts file gives it a `context` verdict with evidence
- **THEN** the judgment is clean and the line no longer blocks dispatch.

#### Scenario: A missing verdict blocks dispatch

- **WHEN** a document line is flagged and the verdicts file gives it no verdict
- **THEN** the document is not dispatchable and the line is listed as pending.
