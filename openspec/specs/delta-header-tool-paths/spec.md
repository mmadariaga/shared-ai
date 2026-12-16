# delta-header-tool-paths Specification

## Purpose
TBD - created by archiving change shared-tool-resolution-rule. Update Purpose after archive.

## Requirements

### Requirement: Delta header tool path resolution

The system SHALL resolve `check-delta-headers.js` by the shared tool-resolution policy, taking the copy the fetch tool returns in path mode and reporting the paths it tried without a prose fallback when it returns none. Temporary checks of the archive correction SHALL invoke `node <tool-path> <change-name> --delta-dir <dir>/specs`, with the confirmed name and correction directory; `validate-backfill-drafts.js validate` SHALL invoke the checker with `--root` on its private validation project, which holds exactly the referenced spec drafts and a copy of the project's main specs. Accepted flags SHALL remain `--json`, `--root`, `--delta-dir`, and `--specs-dir`, never `--cwd` or the retired `--scenario-exceptions`. Main specs SHALL resolve from the project root, or from the copy of it in the validation project. Claude Code and opencode SHALL share these validation semantics.

#### Scenario: Preflight via resolved copy
- **WHEN** backfill or archive runs header preflight
- **THEN** it uses the resolved tool copy, confirmed name, and accepted flags

#### Scenario: Backfill preflight checks exactly the referenced drafts
- **WHEN** backfill checks temporary drafts through `validate-backfill-drafts.js validate`
- **THEN** the checker compares only the verified spec drafts of the reference set, copied into the private validation project, against the copied main specs, and a transfer file outside the set is never compared

#### Scenario: Temporary exceptions supplement the invocation
- **WHEN** a boundary check receives a request to supply temporary scenario exceptions
- **THEN** it uses no exception file or flag and enforces mandatory preservation against project-root main specs
