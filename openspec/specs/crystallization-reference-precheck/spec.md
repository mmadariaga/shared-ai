# crystallization-reference-precheck Specification

## Purpose

TBD - created by archiving change verify-code-references-at-crystallization. Update Purpose after archive.

## Requirements

### Requirement: Crystallization checks references before a document is registered or shown

Before a change document is registered or shown, the crystallization SHALL run the reference precheck of `sai/tools/issue-precheck.js` on every document of the set through the pre-emit `change-document.js check-set` call with the project root as `--cwd`, which returns each document's `references`. It SHALL read the `missing` list and the `unchecked` count of each document's `references` and SHALL NOT decide from the exit code. A missing reference that the document's own text says the change adds, creates, or introduces SHALL be added to the `Creates:` line of `## Change`, which the precheck skips, and the document SHALL be checked again. For all other missing slashed paths, including path-and-line references in Goal, Scope and agreed `E` and `I` items, crystallization SHALL apply `resolved` without asking or use conversation context to select among `candidates` or supply an existing correction when none are listed. It SHALL ask only when the context is insufficient, showing all candidates when present. For symbols and bare filenames it SHALL ask in agreed content and otherwise replace once with an existing equivalent, asking when none is clear or the replacement is still missing. It SHALL recheck each correction before registration and show each replacement next to the document when it prints, never before it, in one line naming the section and original and replacement references.

#### Scenario: An agreed path has one match

- **WHEN** an agreed item cites a slashed path with `resolved` that the change does not create
- **THEN** crystallization replaces it without asking, checks again and announces the correction next to the document when it prints

#### Scenario: Missing reference with an existing equivalent is corrected

- **WHEN** the precheck lists a symbol outside agreed content in `missing` that the change does not create, and the repository holds an existing equivalent
- **THEN** the crystallization replaces the reference in the document, checks the document again, registers and shows only the corrected document, and shows the replacement in one line next to it

#### Scenario: Reference that the change creates is declared

- **WHEN** the precheck lists a reference in `missing`, and the document's own text says the change adds or creates it
- **THEN** the reference is added to the `Creates:` line of `## Change`, the check run again reports no missing reference, and the document is registered and shown

#### Scenario: Missing reference in agreed content is put to the user

- **WHEN** the precheck lists a symbol in `missing` that sits in Goal, Scope, or an `E` or `I` item, and the change does not create it
- **THEN** the crystallization asks the user about that reference instead of replacing it silently

#### Scenario: Reference with no equivalent is put to the user

- **WHEN** a symbol is still in `missing` after one replacement, and the change does not create it
- **THEN** the crystallization asks the user about that reference and neither registers nor shows the document until the user answers

#### Scenario: User answer resolves a reference with no equivalent

- **WHEN** the user answers the question about a missing reference with an existing replacement, or confirms that the change creates it
- **THEN** a replacement corrects the document, which is checked again, and a confirmation adds the reference to the `Creates:` line, so it does not block registration or display

### Requirement: Unchecked references are never reported as missing

When the precheck cannot search the working tree, the crystallization SHALL state how many references were not checked and SHALL NOT name any unchecked reference as missing. When the precheck cannot run (a document's `references` carries an `error`), the crystallization SHALL state that the document's references were not checked and SHALL continue with registration and display.

#### Scenario: Bare filename that git cannot locate is unchecked

- **WHEN** git cannot list the tracked files and the document cites a bare file name that it cannot locate
- **THEN** the name is counted in `unchecked` and is not listed in `missing`

#### Scenario: Precheck cannot run

- **WHEN** the reference precheck cannot run during crystallization and `check-set` returns a `references.error`
- **THEN** the crystallization states that the document's references were not checked and continues with registration and display

### Requirement: Dotted symbol names are found through their declaration

The precheck SHALL find a dotted `Class.Method` name when the repository contains that exact form, or when a declaration of `Class` exists in a file and `Method` appears there as an exact word from the declaration line on. A declaration is a `class`, `interface`, `struct`, `def`, `function`, or `type` keyword followed by the name. A mention of `Class` that is not a declaration SHALL NOT count. A name that is not found SHALL be listed in `missing` as written in the document.

#### Scenario: Method declared in its class is found

- **WHEN** a document cites `Class.Method`, and a file declares `class Class` with `Method` appearing as an exact word after that line
- **THEN** the precheck does not list the name in `missing`

#### Scenario: Mention that is not a declaration does not count

- **WHEN** a document cites `Class.Method`, and the repository mentions `Class` only in prose or comments
- **THEN** the precheck lists `Class.Method` in `missing` as written in the document

### Requirement: Each content amendment of a document is checked again

Every amendment that stores new content of a change document SHALL run the reference precheck on that version before the version is shown again: the expert agent amendment and the single-slice amendment of the route selector. The origin amendments of the backlog origin transport change only metadata and SHALL NOT run the precheck, so they stay `metadata` amendments and keep the route authorization.

#### Scenario: Amended document is checked before it is shown

- **WHEN** a route amends the content of a stored change document
- **THEN** the amended version passes the reference precheck before it is stored and shown

#### Scenario: Origin insertion keeps the route authorization

- **WHEN** the backlog origin transport inserts a `Backlog origin:` line into a stored document
- **THEN** no reference precheck runs and the amendment stays a `metadata` amendment

### Requirement: The reference precheck leaves the structural check unchanged and lets /sai-plan import declared references

The reference precheck SHALL NOT change the result of `change-document.js check`, nor the `ok` or `dispatchable` result of `check-set`. The precheck SHALL skip every reference the `Creates:` line of `## Change` declares; a declared path SHALL also cover its `path:line` references, its `./` form, and its bare filename, and a declared symbol its dotted members. The precheck SHALL check no reference of `## Change` itself. `/sai-plan` SHALL continue to refuse an issue import whose precheck reports a missing or unchecked reference, and SHALL import an issue whose only absent references are declared in `Creates:`; the composed document SHALL keep the `Creates:` line.

#### Scenario: /sai-plan still refuses an undeclared missing reference

- **WHEN** an issue import is run on a document whose precheck reports a missing reference
- **THEN** `/sai-plan` lists the missing reference and writes no file

#### Scenario: /sai-plan imports a crystallized issue that declares what it creates

- **WHEN** an issue published from `/sai-explore` cites a file the change creates and declares it in `Creates:`
- **THEN** the precheck reports no missing reference, `/sai-plan` composes the document, and the document keeps the `Creates:` line
