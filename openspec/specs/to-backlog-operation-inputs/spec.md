# to-backlog-operation-inputs Specification

## Purpose

TBD - created by archiving change document-backlog-operation-inputs. Update Purpose after archive.

## Requirements

### Requirement: Operation help lists its input fields

The help of each to-backlog operation SHALL list each of its input fields as required or optional, with the field's meaning, followed by one example request rendered as the entry's content example: the invocation of the operation with `--input-file`, followed by the complete request contents.

#### Scenario: Help of inspect-assignment

- **WHEN** a caller requests the help of the `inspect-assignment` operation
- **THEN** the help lists `provider` and `reference` as required fields and shows one example request with its contents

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
