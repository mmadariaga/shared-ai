# explore-document-print-timing Specification

## Purpose
TBD - created by archiving change print-documents-after-expert-checkpoint. Update Purpose after archive.

## Requirements

### Requirement: Explore prints each change document once after the expert checkpoint

`/sai-explore` SHALL print each stored change document of the set, when the expert checkpoint completes, whether or not an expert pass ran, except a document already shown on request whose stored content has not changed since. The crystallization close after a valid document emit SHALL NOT print change documents.

#### Scenario: Checkpoint completes with no expert review

- **WHEN** the expert checkpoint completes with the answer `no` or with the expert review setting set to `no`
- **THEN** the stored documents print once, before the backlog question

#### Scenario: Checkpoint completes with a review

- **WHEN** the expert checkpoint completes with a review and kept corrections
- **THEN** the final stored version of each document prints once, with the kept corrections applied, and a correction applied during the checkpoint prints nothing

### Requirement: Change documents do not print while the expert checkpoint is pending

While the expert checkpoint is pending, `/sai-explore` SHALL NOT print change documents unless the user explicitly requests them.

#### Scenario: Pending checkpoint with an unanswered question

- **WHEN** the expert checkpoint is pending with an unanswered question, a failed expert awaiting retry or decline, or an unapplied amendment
- **THEN** no change document prints

#### Scenario: Explicit request while the checkpoint is pending

- **WHEN** the user explicitly asks to see the document while the checkpoint is pending
- **THEN** the version stored at that moment prints, and it prints again at checkpoint close only when its content has changed

### Requirement: Documents of a sliced set print together at checkpoint close

In a sliced set, `/sai-explore` SHALL print all change documents together and in order when the expert checkpoint closes.

#### Scenario: Sliced set at checkpoint close

- **WHEN** the expert checkpoint closes for a sliced set
- **THEN** every document of the set prints in order, with its slice header and numbering

### Requirement: Reference replacement notices accompany the document

Each reference replacement notice of a change document SHALL print next to that document, never before it, wherever the document first prints.

#### Scenario: Corrected reference

- **WHEN** crystallization replaced a reference in a document and that document prints
- **THEN** the notice naming the section, the old reference, and the new reference prints next to the document

### Requirement: Prints outside the expert checkpoint are preserved

A crystallization that stops on an error before the expert checkpoint SHALL keep printing the change document set, including when the step returned by a valid document emit cannot be loaded; exhausted validation retries SHALL keep printing only the violations. A single-slice amendment outside a pending checkpoint SHALL print the amended document.

#### Scenario: Error before the checkpoint

- **WHEN** the document emit is rejected, or the step it returns cannot be loaded
- **THEN** the change document set prints and the close stops

#### Scenario: Later single-slice amendment

- **WHEN** one stored document is amended after the expert checkpoint has completed
- **THEN** the amended document prints
