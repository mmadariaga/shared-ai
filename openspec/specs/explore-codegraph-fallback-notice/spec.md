# explore-codegraph-fallback-notice Specification

## Purpose

Records that `/sai-explore` runs no research-tooling probe of its own and presents no research-tooling notice: availability detection belongs to the explorer, and the `ladder_discards` it returns stay internal to the consumer.

## Requirements

### Requirement: One-time research-tooling check at explore session start

Explore SHALL NOT perform a main-session research-tooling availability probe at startup or before delegated discovery. Explorer-owned detection and per-segment diagnostics SHALL remain the sole availability signal. Consumers SHALL keep the explorer's diagnostics internal and SHALL present no missing-tool notice; no startup state notice SHALL be inferred independently.

#### Scenario: check fires once before any code search
- **WHEN** an Explore session begins
- **THEN** the principal performs no research-tooling probe or startup state notice and delegates discovery directly

#### Scenario: check does not fire again later in the same session
- **WHEN** the same Explore session continues
- **THEN** the principal runs no independent probe and presents no notice for the diagnostics in returned research results

#### Scenario: check never blocks the session
- **WHEN** startup research availability would otherwise be checked
- **THEN** no independent check runs and no availability notice or halt follows

#### Scenario: other sai commands are unaffected
- **WHEN** another SAI command runs
- **THEN** it gains no Explore startup availability probe, and Design keeps the explorer's diagnostics internal when consuming explorer results

#### Scenario: no check runs before first research
- **WHEN** Explore completes its load
- **THEN** the principal runs no research-availability script probe and delegates discovery without a startup state literal

### Requirement: Read-only detection via tool presence and Glob

The principal SHALL NOT determine research availability through a filesystem probe, caller-supplied mcp-present flag, or Glob. Detection SHALL remain in the explorer's session and shall not mutate the project. The consumer SHALL NOT infer a notice from the explorer's diagnostics or from index contents.

#### Scenario: detection uses only read-only probes
- **WHEN** research-tooling state is evaluated
- **THEN** detection remains explorer-owned without principal availability evaluation or file writes

#### Scenario: harness-namespaced tool names are recognized
- **WHEN** CodeGraph MCP uses a harness namespace
- **THEN** the explorer recognizes the tool in its own session and the principal computes no availability flag

#### Scenario: a root entry other than the sentinel is evidence
- **WHEN** the explorer encounters root index evidence such as codegraph.db
- **THEN** only the explorer evaluates it and the principal infers no state notice independently

#### Scenario: a sentinel-only directory is not evidence
- **WHEN** explorer-observed root results contain only the index sentinel
- **THEN** the explorer may record `codegraph index missing` in `ladder_discards` and the consumer keeps it internal rather than probing independently

#### Scenario: a nested-only directory is not evidence
- **WHEN** an index exists only below another directory and no usable root index is established
- **THEN** the explorer owns that assessment and the principal performs no independent check

#### Scenario: binary probe and explicit MCP flag decide installed state
- **WHEN** tooling outside the live Explore route accepts binary evidence or an explicit MCP flag
- **THEN** the Explore principal produces no caller-supplied availability flag and performs no script-side MCP inference

### Requirement: Three-state detection with matching notice

The principal SHALL NOT restore the retired three-state classification or its not-installed, no-index, and ready literals, its bold leads, ready-state callouts, or warning markers. Availability SHALL remain explorer-owned. Explore and Design SHALL present no missing-tool notice and no remediation from explorer diagnostics, and the explorer SHALL NOT initialize the index itself.

#### Scenario: no code-graph tools present
- **WHEN** the explorer establishes that CodeGraph tools are absent
- **THEN** the consumer prints no notice and no retired state literal, and runs no independent probe

#### Scenario: code-graph tools present but no index
- **WHEN** the explorer establishes project-index absence
- **THEN** the consumer prints no notice, and neither the consumer nor the explorer initializes the index or probes independently

#### Scenario: code-graph tools and index both present
- **WHEN** the explorer has usable tools and index access
- **THEN** the consumer prints no ready-state notice
