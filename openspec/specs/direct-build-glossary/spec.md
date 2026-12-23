# direct-build-glossary Specification

## Purpose
TBD - created by archiving change glossary-by-context. Update Purpose after archive.

## Requirements

### Requirement: Direct Build writes new and updated terms

Direct Build SHALL record the new and updated terms of its change in the glossary, including terms that arise during implementation even when the change document does not carry them.

#### Scenario: Term from the change document recorded

- **WHEN** the change document's Terms section names a term with its context
- **THEN** Direct Build writes that term into the glossary under the named context

#### Scenario: Term arising during implementation recorded

- **WHEN** implementation introduces a domain term that the change document does not carry
- **THEN** Direct Build writes that term into the glossary

### Requirement: Context chosen when the document gives none

When a change document gives a term no context, the writer SHALL choose the context.

#### Scenario: Term without a named context

- **WHEN** a term in the change document has no context in brackets
- **THEN** the writer chooses the context and records the term under it

### Requirement: Glossary update in the Direct Build commit

The Direct Build glossary update SHALL run from the same implementer, next to the decision-record pass, and SHALL add the glossary files, including the deletion of the old glossary, to the committed paths.

#### Scenario: Glossary files committed with the change

- **WHEN** Direct Build writes at least one term
- **THEN** the glossary files and any deletion of the old glossary are added to the committed paths of the run

#### Scenario: No term written

- **WHEN** no term qualifies for the glossary during the run
- **THEN** the implementer writes nothing to the glossary

#### Scenario: Order sent without decisions or document terms

- **WHEN** no decision of the document qualifies for a record and the document has no Terms section
- **THEN** the coordinator still sends the glossary order to the same implementer

### Requirement: Dirty baseline leaves terms pending

When the run's dirty baseline lists a glossary file, the implementer SHALL write no term and SHALL return the terms as pending.

#### Scenario: Glossary file already dirty at run start

- **WHEN** the run's dirty baseline lists a file under `docs/glossary/` or `GLOSSARY.md`
- **THEN** the implementer writes no term and reports the terms as pending

### Requirement: No confirmation for terms or contexts

Direct Build SHALL NOT ask the user to confirm a term or a new context, and the closing report SHALL list the new terms, redefined terms, and created contexts for review in the pull request.

#### Scenario: New context created without asking

- **WHEN** Direct Build creates a new context during the run
- **THEN** no question is asked of the user and the closing report lists the created context

### Requirement: Closing report glossary block

The closing report of Direct Build SHALL include one glossary block after the warnings, listing new, redefined, and pending terms, created contexts, resolved conflicts, and a failed migration, and the block SHALL be omitted when empty.

#### Scenario: Glossary block shown after warnings

- **WHEN** a Direct Build run writes or redefines a term
- **THEN** the closing report shows the glossary block after the warnings

#### Scenario: Empty glossary block omitted

- **WHEN** a Direct Build run has no new, redefined, or pending term, no created context, no resolved conflict, and no failed migration
- **THEN** the closing report omits the glossary block
