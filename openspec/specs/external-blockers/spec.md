# external-blockers Specification

## Purpose

TBD - created by archiving change gate-starts-on-external-blockers. Update Purpose after archive.

## Requirements

### Requirement: Blocked by line on the Change section

The `## Change` section of a change document SHALL accept an optional `Blocked by:` line whose value is `None` or one or more comma-separated change names or full issue URLs in the canonical Backlog origin form, a URL being preferred. The check SHALL refuse a short reference such as `#17`, a repeated value, and the document's own Backlog origin.

#### Scenario: Full issue URL accepted

- **WHEN** a document's `## Change` section carries `Blocked by: https://github.com/owner/repo/issues/17`
- **THEN** the check accepts the line and records that issue as a blocker of the document

#### Scenario: Short reference refused

- **WHEN** a document's `## Change` section carries `Blocked by: #17`
- **THEN** the check reports INVALID_BLOCKED_BY and the document is not dispatchable

#### Scenario: Own origin refused

- **WHEN** a document's `Blocked by:` value repeats its own `Backlog origin:` URL
- **THEN** the check reports BLOCKER_IS_ORIGIN and the document is not dispatchable

#### Scenario: Change name accepted

- **WHEN** a document's `## Change` section carries `Blocked by: other-change, https://github.com/owner/repo/issues/17`
- **THEN** the check accepts both values

### Requirement: Open blocker does not block publication

Open blockers SHALL NOT prevent an otherwise eligible document from being emitted or published. The offline checks SHALL read no blocker state; only `check-set` and the start gate read it.

#### Scenario: Open blocker publishes

- **WHEN** a document with `Blocked by:` names an open issue is emitted or published
- **THEN** the document is accepted and no blocker state blocks it

### Requirement: Blocker state reading

The `change-document.js blockers` verb SHALL print `{ok, blockers}` with one entry per prerequisite on the `Depends on:` and `Blocked by:` lines, holding its `reference` (the change name or issue URL as written), its `state` (`closed`, `closed-undelivered`, `open`, or `unknown`), and its `reason`. With `--cwd <project-root>`, a change name that `openspec/changes/archive/` of that root holds as `<date>-<name>` SHALL be `closed`. A GitLab issue reported closed SHALL count as `closed`, and an Azure DevOps work item in the `Completed` category SHALL count as `closed` while one in the `Removed` category SHALL count as `closed-undelivered`.

#### Scenario: Blockers listed with states

- **WHEN** `change-document.js blockers --document-file <path>` runs on a document with two `Blocked by:` issues
- **THEN** the verb prints `{ok: true, blockers}` with one entry per issue and its state and reason

#### Scenario: Unreadable blocker reported as unknown

- **WHEN** a blocker issue cannot be read from its provider
- **THEN** its entry carries the state `unknown` and the provider's error as `reason`

#### Scenario: Archived name listed as closed

- **WHEN** `change-document.js blockers --document-file <path> --cwd <project-root>` runs on a document whose `Depends on:` names a change archived under that root
- **THEN** its entry carries the name as `reference`, the state `closed`, and the archive folder in `reason`

### Requirement: Delivered blocker leaves the line

`check-set` SHALL remove each blocker whose state is `closed` from its document's `Blocked by:` line, set the line to `None` when none remains, and report each removal in its `removed` entries. Every other blocker SHALL stay on the line and be reported to the user by `/sai-explore` with its state without failing validation.

#### Scenario: Delivered blocker removed

- **WHEN** `check-set` runs on a document whose blocker is closed and whose other blocker is open
- **THEN** the closed blocker is removed, the open blocker stays on the line, and the removal is reported

### Requirement: Blockers travel with the agreement

Composition, issue import and amendment SHALL preserve `Blocked by:` unless amended or removed as delivered. A change to this line SHALL be substantive. The line SHALL NOT enter `.openspec.yaml`. `## Additional notes` SHALL remain subject to hygiene and reference checks but never supply change metadata.

#### Scenario: Amending a prerequisite

- **WHEN** a user replaces a blocker URL in a published agreement
- **THEN** the amendment is not metadata-only and import retains the replacement URL

### Requirement: Explore puts open external prerequisites on Blocked by

`/sai-explore` SHALL put an open prerequisite issue outside the set on `Blocked by:`, as its issue URL, and tell the user, because the start gate reads that line.

#### Scenario: Open external prerequisite at crystallization

- **WHEN** `/sai-explore` crystallizes a change that needs an open issue outside its set delivered first
- **THEN** the document lists that issue's URL on `Blocked by:` and the user is told
