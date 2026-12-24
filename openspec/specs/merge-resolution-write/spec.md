# merge-resolution-write Specification

## Purpose
TBD - created by archiving change merge-conflict-bundle-and-tool-write. Update Purpose after archive.

## Requirements

### Requirement: Integrator writes conflicted regions with its own tool

The integrator SHALL write each resolved conflicted region with its own file-write tool, and the coordinator SHALL NOT write a repository file. The integrator SHALL keep each resolved file's encoding, byte-order mark, and line endings as captured before its write, and SHALL write only the conflicted regions and the repairs of the ADR/DDR collision plan. The merge tool SHALL provide no write action.

#### Scenario: The merge tool exposes no write

- **WHEN** the merge tool's usage text is printed
- **THEN** it lists no `write` action, and the integrator writes each resolved file with its own file-write tool
