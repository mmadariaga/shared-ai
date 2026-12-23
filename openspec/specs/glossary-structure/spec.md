# glossary-structure Specification

## Purpose
TBD - created by archiving change glossary-by-context. Update Purpose after archive.

## Requirements

### Requirement: Glossary index and per-context definition files

The project glossary SHALL live under `docs/glossary/` as an index file `0000-INDEX.md` plus one definitions file per domain context.

#### Scenario: Glossary stored as index and context files

- **WHEN** a term is written to the glossary
- **THEN** the term's definition is stored in the context file for its domain context under `docs/glossary/`, and the index `docs/glossary/0000-INDEX.md` holds its entry

### Requirement: Index entries mirror their context file

Each index entry SHALL carry the term, its rejected aliases, a one-sentence definition, and a link to its context file, and the aliases and sentence SHALL be copied from that context file in the same write.

#### Scenario: Index entry matches its context file

- **WHEN** a term definition is written or replaced
- **THEN** the index entry for the term and context has the same aliases and sentence as the context file and a link that resolves to it

### Requirement: One current definition per term and context

Each term SHALL keep one current definition per domain context, and a redefinition SHALL replace the current definition. When a context file holds several definitions of one term, the one declared as superseding SHALL remain, otherwise the last one in the file, and the resolved conflict SHALL be listed in the closing report.

#### Scenario: Redefinition replaces the current definition

- **WHEN** a term already defined in a context is written again with a new definition
- **THEN** the context file keeps only the new definition and the index entry is updated to match

#### Scenario: Duplicate definitions resolved in one context

- **WHEN** a context file holds two definitions of the same term and neither is declared as superseding
- **THEN** the last definition in the file remains and the conflict is listed in the closing report

### Requirement: Same name in different contexts keeps both definitions

A term name that means different things in different contexts SHALL keep one definition per context, with one index entry per context.

#### Scenario: Same term name in two contexts

- **WHEN** one term name is defined in two different contexts
- **THEN** the index holds one entry for each context and each context file keeps its own definition

### Requirement: Readers consult the index first

Readers of the glossary SHALL consult the index first and SHALL open only the context files that the index entries match.

#### Scenario: Reader resolves a term through the index

- **WHEN** a reader needs the definition of a term
- **THEN** the reader opens the index, follows the link of the matching entry, and opens only that context file

### Requirement: Writers reuse a fitting context

A writer SHALL reuse a context that the index already lists when one fits the term, and SHALL create a new context only when none fits, without asking the user to confirm it.

#### Scenario: Existing context reused

- **WHEN** a new term fits a context the index already lists
- **THEN** the writer adds the term to that context file and creates no new context file

#### Scenario: New context created without confirmation

- **WHEN** a new term fits no context the index lists
- **THEN** the writer creates a new context file and index entries without asking the user for confirmation

### Requirement: Glossary check after writes

The writer SHALL run the `glossary-index` check of `sai/tools/lint.js` on `docs/glossary/0000-INDEX.md` after its glossary writes and before it reports, and a failed check SHALL be an obstacle the writer fixes.

#### Scenario: Index check fails

- **WHEN** the glossary-index check reports that an index entry does not match its context file
- **THEN** the writer corrects the entry or the context file before it reports the write

### Requirement: Closing report of the spec segment lists the glossary facts

The spec worker SHALL return the new, redefined, and pending terms, the created contexts, the resolved conflicts, and a failed migration in the `notes` of its report, and the closing report of `/sai-plan` SHALL list them in one glossary block after the warnings, omitted when empty. A pending term and a failed migration SHALL also be warnings.

#### Scenario: Plan run writes a term

- **WHEN** the spec segment of a `/sai-plan` run writes a new term in a new context
- **THEN** the closing report shows the glossary block with the term under new terms and the context under created contexts

#### Scenario: Plan run with a protected glossary file

- **WHEN** the protected paths of the spec brief include `GLOSSARY.md` or a path under `docs/glossary/`
- **THEN** the spec worker writes no term, and the closing report lists the terms as pending in the glossary block and as a warning
