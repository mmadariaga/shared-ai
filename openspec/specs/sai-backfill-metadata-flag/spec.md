# sai-backfill-metadata-flag Specification

## Purpose

Defines the `backfilled: true` flag that `/sai-backfill` writes in `.openspec.yaml`.

## Requirements

### Requirement: .openspec.yaml MUST declare backfilled: true

`sai/commands/backfill/instructions.md` Phase 5a MUST write a `backfilled: true` field into `openspec/changes/{name}/.openspec.yaml` alongside the existing `schema` and `created` keys. The `backfilled` field MUST be a boolean literal `true`; the field MUST NOT be omitted, MUST NOT be set to a string or any other type, and MUST NOT be conditionally written.

#### Scenario: backfilled key is present and true

    - **WHEN** `/sai-backfill` writes `openspec/changes/{name}/.openspec.yaml` during Phase 5a
    - **THEN** the file MUST contain a line `backfilled: true` and MUST still contain the existing `schema:` and `created:` keys

#### Scenario: backfilled key is read by archive and other consumers

    - **WHEN** a downstream tool reads `openspec/changes/{name}/.openspec.yaml`
    - **THEN** the `backfilled` key MUST be present with boolean value `true` and parsers MUST be able to read it as a boolean (not a string)

### Requirement: backfilled is a binary flag for now

The `backfilled` field MUST be a binary boolean. The field MUST NOT carry additional metadata such as `backfilled_at`, `base_sha`, or any other companion key. Adding richer metadata is a future change and is out of scope for this capability.

#### Scenario: No companion metadata keys

    - **WHEN** the agent writes `.openspec.yaml` in Phase 5a
    - **THEN** the file MUST contain exactly one `backfilled` key with value `true` and MUST NOT contain any key whose name starts with `backfilled_` (e.g. `backfilled_at`, `backfilled_from`)

### Requirement: Direct Build Validates .openspec.yaml Against Both Canonical Forms

The Direct Build (unattended) spec-review step SHALL validate a prepared `openspec/changes/{name}/.openspec.yaml`, through `validate-backfill-drafts.js validate`, against the canonical forms that `validate-backfill-drafts.js validate --help` states (and `sai/commands/backfill/instructions.md` section 6a selects) rather than against the capability schema. The three-key form (`schema`, `created` as a `YYYY-MM-DD` date only, `backfilled: true`) SHALL validate for a run with no usable intent context, and the four-key form (those three keys plus `prior_intent: true`) SHALL validate for a run with usable intent context. Each form SHALL validate under its own condition. Either form SHALL also accept the optional validated `backlog_origin` and `explore_origin` keys and, on a no-specs run, the optional `skip_specs: true`; no other key SHALL be accepted. The `explore_origin` key SHALL be the block's `**Explore origin**` sessions as a flat flow list in the block's order, and it SHALL never set `prior_intent`.

#### Scenario: A prepared draft carries the four-key intent form

- **WHEN** the spec-review step validates a prepared `.openspec.yaml` from a backfill run that had usable intent context
- **THEN** the four-key form including `prior_intent: true` validates, while a three-key draft from a run without usable intent context also validates under its own condition

#### Scenario: A prepared draft carries explore_origin

- **WHEN** the spec-review step validates a prepared `.openspec.yaml` from a block that carries `**Explore origin**: opencode ses_a, ses_b`
- **THEN** the draft with `explore_origin: [ses_a, ses_b]` validates under its canonical form
