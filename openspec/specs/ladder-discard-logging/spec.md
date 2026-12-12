# ladder-discard-logging Specification

## Purpose

Makes the explorer's research-ladder decisions observable: every skipped ladder level is reported with a plain-English reason in the `ladder_discards` field of the structured response.

## Requirements

### Requirement: Explorer emits ladder_discards field for audit trail

The explorer SHALL emit per-segment ladder_discards even when the caller's output contract omits it. The cache-warming background wait that `sai/policies/cache-warming.md` defines SHALL NOT produce a refusal entry. This field SHALL remain the sole research-availability signal to the principal, without a principal probe. Each entry SHALL be an object with exactly `level` and a plain-phrase `reason`, with no `classification`, `tool`, `granted`, `applicable`, or `remediation` field. A permission rejection SHALL be recorded as `required permission denied`. A missing project index SHALL be recorded as `codegraph index missing`, and the explorer SHALL never initialize an index itself. Consumers SHALL retain all entries internally and SHALL present no missing-tool notice.

#### Scenario: Codegraph MCP tool not available
- **WHEN** CodeGraph MCP is absent from the explorer session
- **THEN** an entry with the reason `codegraph MCP tool not available` is the sole detection signal, without a principal probe and without a consumer notice

#### Scenario: Codegraph CLI binary not available
- **WHEN** shell access exists but the CodeGraph binary is absent from PATH
- **THEN** an entry with the reason `codegraph binary not on PATH` is emitted without a principal probe

#### Scenario: Shell unavailable, affects both codegraph CLI and level 2
- **WHEN** shell support is absent
- **THEN** affected levels emit entries with the reason `shell unavailable` without a principal probe

#### Scenario: Git not on PATH despite shell available
- **WHEN** shell is available but Git is absent from PATH
- **THEN** an entry with the reason `git not on PATH` is emitted without a principal probe

#### Scenario: Not a git repository
- **WHEN** shell and Git are available but the working directory is not a Git repository
- **THEN** an entry with the reason `working tree not a git repository` records that state without presenting it as missing Git or running a principal probe

#### Scenario: Caller prescribed a tool despite the ladder
- **WHEN** a caller names a research tool contrary to the ladder
- **THEN** the ladder governs and a `caller prescribed <tool>` entry remains internal without a principal probe

#### Scenario: Shell operation other than git grep or codegraph is requested
- **WHEN** a caller requests another shell purpose than the cache-warming background wait that a warming line defines
- **THEN** the explorer refuses execution and emits an internal `shell operation refused: <description>` entry without a principal probe

#### Scenario: Discard logging emitted per execution segment
- **WHEN** the explorer continues into another segment under its forty-call ceiling
- **THEN** that segment emits its own ladder_discards as the sole availability signal without a principal probe

#### Scenario: Field emitted even when output contract omits it
- **WHEN** the caller's output contract omits ladder_discards
- **THEN** the explorer still emits it and consumers keep it internal without a principal probe
