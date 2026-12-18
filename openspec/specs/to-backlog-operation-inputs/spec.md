# to-backlog-operation-inputs Specification

## Purpose

TBD - created by archiving change document-backlog-operation-inputs. Update Purpose after archive.

## Requirements

### Requirement: Operation help lists its input fields

The help of each to-backlog operation SHALL list each of its input fields as required or optional, with the field's meaning, followed by one example request rendered as the entry's content example: the invocation of the operation with `--input-file`, followed by the complete request contents.

#### Scenario: Help of inspect-assignment

- **WHEN** a caller requests the help of the `inspect-assignment` operation
- **THEN** the help lists `provider` and `reference` as required fields and shows one example request with its contents

#### Scenario: Help of apply-assignment

- **WHEN** a caller requests the help of the `apply-assignment` operation
- **THEN** the help lists `provider`, `reference`, `answer`, and `expected_assignees` as required and `expected_actor` and `verify_only` as optional, states the result's `outcome` values, and shows one example request that the operation's validator accepts

### Requirement: Provider-specific input fields name their providers

A field that only some providers read SHALL be listed as optional in the help of each operation that accepts it, and the help SHALL name the providers that read it.

#### Scenario: Azure DevOps only field

- **WHEN** a caller requests the help of the `query` operation
- **THEN** the help lists `type` as an optional field and states that it is read by Azure DevOps only

### Requirement: Unsupported results from to-backlog name their cause

An `unsupported` result that the to-backlog tool itself returns SHALL carry a `reason` of `provider-not-registered` when the registry lacks the requested provider, and `capability-missing` when the provider is registered but lacks the operation. The status value SHALL remain `unsupported`.

#### Scenario: Provider not registered

- **WHEN** a caller requests an operation for a provider id that the registry does not contain
- **THEN** the result is `unsupported` with `reason` `provider-not-registered`

#### Scenario: Operation not available for the provider

- **WHEN** a caller requests the `publish` operation for a registered provider that lacks the `publish` capability
- **THEN** the result is `unsupported` with `reason` `capability-missing`

### Requirement: Adapter unsupported results keep their own reason

An `unsupported` result that a provider adapter returns SHALL keep the `reason` the adapter gives, and the tool SHALL NOT replace it with a cause of its own.

#### Scenario: Adapter reports an incompatible destination

- **WHEN** a provider adapter returns `unsupported` with `reason` `incompatible-destination`
- **THEN** the tool returns that result with `reason` `incompatible-destination`

### Requirement: The tool reads the provider registry of its own installation

Every `to-backlog.js` operation SHALL accept the `<registry.json>` positional as optional. Without it, the tool SHALL read the registry of its own installation root: `skills/to-backlog/providers/registry.json` beside an installed `sai/tools/`, or `skills/universal/to-backlog/providers/registry.json` in a source checkout, and SHALL fail before any remote call when neither exists. An explicit positional SHALL keep producing the same output.

#### Scenario: An installed tool runs without a registry argument

- **WHEN** an installed `sai/tools/to-backlog.js` runs an operation without `<registry.json>`
- **THEN** it reads `skills/to-backlog/providers/registry.json` of the same harness root and returns the same result as with that path passed explicitly

### Requirement: Recovery folds the single automatic retry into one call

`recover`, `recover-set`, and `recover-set-update` SHALL accept an optional boolean `auto_continue`. With `true`, the verb SHALL verify read-only first; when the verification returns a `continuation` for pending work and the receipt's automatic retry is unconsumed, it SHALL continue that work in the same call through the existing retry gate (`recover` with `confirmation` and `automatic_retry: true` on GitHub, `continue-set`, `continue-set-update`), which records the retry in the receipt. With the retry already consumed, no continuation, candidates to identify, a `fallback` request, or an individual recovery outside GitHub, it SHALL return the verification unchanged. The result SHALL name the outcome in `auto_continue`: `continued`, `failed`, `exhausted`, `needs-approval`, or `not-applicable`. Without the field, every verb SHALL behave as before; `auto_continue` SHALL NOT be combined with `confirmation` or `automatic_retry`.

#### Scenario: Verified pending work continues once

- **WHEN** `recover-set` runs with `auto_continue: true` on a receipt whose automatic retry is unconsumed and verification returns a `continuation`
- **THEN** the same call runs `continue-set` with that token and `automatic_retry: true`, the receipt records the consumed retry, and the result carries `auto_continue: continued`

#### Scenario: A consumed retry or a fallback needs an explicit answer

- **WHEN** `recover-set` runs with `auto_continue: true` and the receipt's retry is consumed, or the request names `fallback`
- **THEN** the verification is returned unchanged with `auto_continue` `exhausted` or `needs-approval`, and no continuation runs
