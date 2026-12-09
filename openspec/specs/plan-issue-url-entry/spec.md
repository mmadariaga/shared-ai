# plan-issue-url-entry Specification

## Purpose

TBD - created by archiving change sai-plan-issue-url-entry. Update Purpose after archive.

## Requirements

### Requirement: /sai-plan takes one backlog issue URL as its input

`/sai-plan` SHALL treat its cleaned `arguments_value` as a backlog issue only when that value is exactly one `https://` URL that `from-backlog.js detect` classifies with `verdict: issue`. A URL SHALL NOT be used as a change name: when no document accompanies a URL that is not the whole input, or `from-backlog.js detect` does not return `verdict: issue`, the run SHALL end with the `Cannot start /sai-plan` message of Start step 2. A document SHALL follow the existing document path whatever URLs its text contains.

#### Scenario: Backlog issue URL as the whole input

- **WHEN** the user runs `/sai-plan https://github.com/owner/repo/issues/123` and `from-backlog.js detect` returns `verdict: issue` for that URL
- **THEN** `/sai-plan` runs the issue import and continues with the composed document as its input

#### Scenario: Pull request URL as the whole input

- **WHEN** the user runs `/sai-plan` with a pull request URL and `from-backlog.js detect` returns `verdict: none`
- **THEN** `/sai-plan` ends with the `Cannot start /sai-plan` message and writes no file

#### Scenario: Issue URL with other text and no document

- **WHEN** the user runs `/sai-plan https://github.com/owner/repo/issues/123 some-change`
- **THEN** `/sai-plan` ends with the `Cannot start /sai-plan` message, never uses the URL as a change name, and writes no file

### Requirement: The import plans only an issue whose Maturity is Ready to propose

The import SHALL decide maturity only from the `ready_to_propose_form` value that `change-document.js sections` reports, never from a reading of the issue by the model. When that value is not `true`, the import SHALL refuse, name the maturity it read, and point to `/sai-explore <url>`.

#### Scenario: Issue not yet ready

- **WHEN** `change-document.js sections` reports `ready_to_propose_form: false`
- **THEN** `/sai-plan` ends with a message naming the maturity it read and pointing to `/sai-explore <url>`, and writes no file

### Requirement: The import refuses before any repository write

The import SHALL refuse without writing any repository file, without changing anything at the provider, and without asking the user anything when the issue is closed, is the parent of a slice set, has no change name, cannot be read, cites references absent from the working tree, or has references the precheck cannot check. The import SHALL refuse a composed document that fails `change-document.js check`, and SHALL have no model composition fallback.

#### Scenario: Closed issue

- **WHEN** the provider read reports the issue as closed
- **THEN** `/sai-plan` ends with a message naming the closed issue and writes no file

#### Scenario: Cited reference absent from the working tree

- **WHEN** `issue-precheck.js` reports one or more missing references
- **THEN** `/sai-plan` lists each missing reference and writes no file

#### Scenario: Parent of a slice set

- **WHEN** the provider read reports the issue with correspondence role `parent`
- **THEN** `/sai-plan` ends listing each child issue and writes no file

#### Scenario: A deterministic tool cannot run

- **WHEN** `from-backlog.js detect`, `change-document.js sections`, or `issue-precheck.js` cannot run or prints unreadable output, or the precheck reports `unchecked` above zero
- **THEN** `/sai-plan` ends showing the cause and writes no file

### Requirement: The composed document enters the existing plan path

After a successful import, `/sai-plan` SHALL continue as if it had received `--document-file` and `--document-hash` for the composed document, carrying the imported issue URL as the document's `Backlog origin:` line; when the issue already names a different origin, the existing origin SHALL be kept and a warning shown. The composed document SHALL be the only write of the import, and it SHALL go to a transfer directory outside the repository.

#### Scenario: Ready issue planned

- **WHEN** the issue is ready, passes the precheck, and the composed document passes `change-document.js check`
- **THEN** `/sai-plan` starts the spec segment with the composed document and the imported URL as its backlog origin

#### Scenario: Issue names a different origin

- **WHEN** the issue's `## Change` section already names a `Backlog origin:` different from the imported URL
- **THEN** the composed document keeps the existing origin and `/sai-plan` shows a warning
