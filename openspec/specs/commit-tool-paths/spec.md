# commit-tool-paths Specification

## Purpose
TBD - created by archiving change shared-tool-resolution-rule. Update Purpose after archive.

## Requirements

### Requirement: Commit tool path resolution

The system SHALL resolve `commit.js` per the shared tool-resolution rule (the copy the fetch tool returns in path mode; if it returns none it SHALL name the paths it tried and stop with no prose fallback) and SHALL invoke `node <tool-path> collect --json --cwd <repo>` and `node <tool-path> apply --report <path> --json --cwd <repo>` byte-identically, including the `--amend`, `--allow-attribution`, and `--acknowledge-secrets` variants. The worker resolves it with the fetch tool in path mode.

#### Scenario: Collect and apply via resolved copy

- **WHEN** commit collects staged state or applies the authorized message
- **THEN** it uses the same resolved `commit.js` copy with unchanged flags
