# command-owned-file-layout Specification

## Purpose
TBD: define the canonical layout for command-owned instruction files.

## Requirements

### Requirement: Decision-record index templates live beside the command that consumes them

The canonical source layout MUST place the ADR/DDR index templates under `sai/commands/implement/`, retaining their established filenames.

Runtime consumers that name an index template SHALL resolve `sai/commands/implement/adr-index.template.md` or `sai/commands/implement/ddr-index.template.md`. They SHALL NOT resolve or project the retired root paths `sai/adr-index.template.md` or `sai/ddr-index.template.md` as the live template locations.

The workflow schema has no separate artifact `path` field for the index templates; their live location appears only where a card names it. No schema artifact or embedded `instruction:` names a retired root path as a live location.

#### Scenario: Resolve the command-owned source files

- **WHEN** the source inventory resolves either decision-record index template
- **THEN** it SHALL resolve `sai/commands/implement/adr-index.template.md` or `sai/commands/implement/ddr-index.template.md` respectively, and SHALL not resolve the former `sai/` root paths

#### Scenario: index template Fetch targets the command-owned path

- **WHEN** a card loads an index template
- **THEN** its Fetch target is `@sai/commands/implement/adr-index.template.md` or `@sai/commands/implement/ddr-index.template.md`
- **AND** it does not Fetch a retired root path as the live template

#### Scenario: the workflow schema names no retired template location

- **WHEN** the workflow schema is read
- **THEN** it declares no `change-overview` artifact and no `interfaces` artifact, and names no retired root path as a live location
