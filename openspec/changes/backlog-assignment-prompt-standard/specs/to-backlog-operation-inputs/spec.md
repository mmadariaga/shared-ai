## MODIFIED Requirements

### Requirement: Operation help lists its input fields

The help of each to-backlog operation SHALL list each of its input fields as required or optional, with the field's meaning, followed by one example request rendered as the entry's content example: the invocation of the operation with `--input-file`, followed by the complete request contents.

`apply-assignment` SHALL accept only an object containing nonblank strings `provider` and `reference`, `answer` in `assign|keep|replace`, an array `expected_assignees` of distinct IDs (empty for `assign`), optional ID `expected_actor` and optional boolean `verify_only`. IDs SHALL be nonempty strings or positive safe integers. Unknown fields and other malformed input SHALL fail as input errors before any provider call, not as completed outcomes.

#### Scenario: Inspection rows identify their provider

- **WHEN** `inspect-assignment-set` returns issue rows
- **THEN** each row includes `provider` as documented in its help: the resolved registry ID even on inspection failure, or `null` only without a unique match

#### Scenario: Help of inspect-assignment

- **WHEN** a caller requests the help of the `inspect-assignment` operation
- **THEN** the help lists `provider` and `reference` as required fields and shows one example request with its contents

#### Scenario: Help of apply-assignment

- **WHEN** a caller requests the help of the `apply-assignment` operation
- **THEN** the help lists `provider`, `reference`, `answer`, and `expected_assignees` as required and `expected_actor` and `verify_only` as optional, states the result's `outcome` values, and shows one example request that the operation's validator accepts
