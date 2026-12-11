# crystallization-reference-precheck Specification

## Purpose

TBD - created by archiving change verify-code-references-at-crystallization. Update Purpose after archive.

## Requirements

### Requirement: Crystallization checks references before a document is registered or shown

Before a change document is registered or shown, the crystallization SHALL run `sai/tools/issue-precheck.js check` on the document file, with the project root as `--cwd`, once for each document of the set. It SHALL read the `missing` and `unchecked` lists of that check and SHALL NOT decide from its exit code. A missing reference that the document's own text says the change adds, creates, or introduces SHALL stay in the document and SHALL NOT block registration or display. Any other missing reference SHALL be replaced with an existing equivalent, and the document SHALL be checked again. A reference still missing after one replacement SHALL be put to the user before registration or display.

#### Scenario: Missing reference with an existing equivalent is corrected

- **WHEN** the precheck lists a reference in `missing` that the change does not create, and the repository holds an existing equivalent
- **THEN** the crystallization replaces the reference in the document, checks the document again, and registers and shows only the corrected document

#### Scenario: Reference that the change creates does not block

- **WHEN** the precheck lists a reference in `missing`, and the document's own text says the change adds or creates it
- **THEN** the reference stays in the document, is recorded as pending to create, and the document is registered and shown

#### Scenario: Reference with no equivalent is put to the user

- **WHEN** a reference is still in `missing` after one replacement, and the change does not create it
- **THEN** the crystallization asks the user about that reference and neither registers nor shows the document until the user answers

#### Scenario: User answer resolves a reference with no equivalent

- **WHEN** the user answers the question about a missing reference with an existing replacement, or confirms that the change creates it
- **THEN** a replacement corrects the document, which is checked again, and a confirmation records the reference as pending to create, so it stays in the document and does not block registration or display

### Requirement: Unchecked references are never reported as missing

When the precheck cannot search the working tree, the crystallization SHALL state how many references were not checked and SHALL NOT name any unchecked reference as missing. When the precheck cannot run or prints unreadable output, the crystallization SHALL state that the document's references were not checked and SHALL continue with registration and display.

#### Scenario: Bare filename that git cannot locate is unchecked

- **WHEN** git cannot list the tracked files and the document cites a bare file name that it cannot locate
- **THEN** the name is counted in `unchecked` and is not listed in `missing`

#### Scenario: Precheck cannot run

- **WHEN** `issue-precheck.js` cannot run or prints unreadable output during crystallization
- **THEN** the crystallization states that the document's references were not checked and continues with registration and display

### Requirement: Dotted symbol names are found through their declaration

The precheck SHALL find a dotted `Class.Method` name when the repository contains that exact form, or when a declaration of `Class` exists in a file and `Method` appears there as an exact word from the declaration line on. A declaration is a `class`, `interface`, `struct`, `def`, `function`, or `type` keyword followed by the name. A mention of `Class` that is not a declaration SHALL NOT count. A name that is not found SHALL be listed in `missing` as written in the document.

#### Scenario: Method declared in its class is found

- **WHEN** a document cites `Class.Method`, and a file declares `class Class` with `Method` appearing as an exact word after that line
- **THEN** the precheck does not list the name in `missing`

#### Scenario: Mention that is not a declaration does not count

- **WHEN** a document cites `Class.Method`, and the repository mentions `Class` only in prose or comments
- **THEN** the precheck lists `Class.Method` in `missing` as written in the document

### Requirement: Each stored version of a document is checked again

Every amendment that stores a new version of a change document SHALL run the reference precheck on that version before the version is shown again. This applies to the expert review amendment and the single-slice amendment of the route selector, and to the origin amendments of the backlog origin transport.

#### Scenario: Amended document is checked before it is shown

- **WHEN** a route amends a stored change document
- **THEN** the amended version passes the reference precheck before it is stored and shown

### Requirement: The reference precheck leaves the structural check and /sai-plan unchanged

The reference precheck SHALL NOT change the result of `change-document.js check`. `/sai-plan` SHALL continue to refuse an issue import whose precheck reports a missing or unchecked reference.

#### Scenario: /sai-plan still refuses a missing reference

- **WHEN** an issue import is run on a document whose precheck reports a missing reference
- **THEN** `/sai-plan` lists the missing reference and writes no file
