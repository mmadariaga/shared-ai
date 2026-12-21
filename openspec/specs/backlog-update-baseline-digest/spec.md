# backlog-update-baseline-digest Specification

## Purpose

TBD - created by archiving change to-backlog-baseline-digest-review. Update Purpose after archive.

## Requirements

### Requirement: Update operations pass the baseline by digest
`read-update` SHALL return `baseline_digest` alongside `baseline`: the provider's SHA-256 digest of that object alone, using the same serialization as comparison. `query-update` and `update` SHALL require exactly one of `baseline_digest` and `baseline`.

#### Scenario: Digest accepted in place of the baseline object
- **WHEN** a caller passes `baseline_digest` and no `baseline` to `query-update` or `update`
- **THEN** the operation SHALL compare the digest with the digest of the item it reads and continue with the same confirmation as the baseline form

#### Scenario: Both forms supplied
- **WHEN** a caller passes both `baseline` and `baseline_digest`
- **THEN** the operation SHALL refuse the request

### Requirement: A mismatched digest stops the write
A `baseline_digest` that does not match the current item SHALL stop the write.

#### Scenario: Stale digest returned by query
- **WHEN** `query-update` receives a `baseline_digest` that does not match the current item
- **THEN** it SHALL return `stale-baseline` with the current baseline and its new digest

#### Scenario: Stale digest at update
- **WHEN** `update` receives a `baseline_digest` that does not match the current item
- **THEN** it SHALL write nothing

### Requirement: Set operations pass the origin baseline by digest
`query-set` and `publish-set` SHALL require exactly one of `origin_baseline_digest` and `origin_baseline` with an origin and neither SHALL be required without one.

#### Scenario: Origin digest accepted
- **WHEN** a set with an origin is published with `origin_baseline_digest` and without `origin_baseline`
- **THEN** the operation SHALL verify the digest against the origin issue before it writes

#### Scenario: An earlier token cannot override a mismatch
- **WHEN** `publish-set` or `update` receives an earlier valid token but a mismatched digest
- **THEN** the operation SHALL stop before any write

### Requirement: The confirmation token keeps binding the baseline content
The confirmation token SHALL keep binding the freshly read baseline content. The private receipt and `recover-update` SHALL continue to use that content unchanged.

#### Scenario: Content changed after confirmation
- **WHEN** the baseline content changes between confirmation and `update`
- **THEN** `update` SHALL reject the confirmation token

### Requirement: A ready update writes a review file
A `ready` result of `query-update` or `query-set-update` SHALL write a `review_file` beside its `--input-file`, with mode `0600`, holding the destination, the visibility, a unified diff of title and description, the planning changes, and the provider note, and SHALL return the path of that file.

#### Scenario: Ready result returns the review path
- **WHEN** an update query returns `ready`
- **THEN** the result SHALL carry the path of the written review file

#### Scenario: No changes writes no review file
- **WHEN** an update query returns `no_changes`
- **THEN** no review file SHALL be written

#### Scenario: Review file cannot be written
- **WHEN** the review file cannot be written
- **THEN** the query SHALL report the failure instead of returning `ready`

#### Scenario: Ready update without an input file
- **WHEN** the update would be ready but no `--input-file` locates its review
- **THEN** the query SHALL fail instead of returning `ready`

#### Scenario: Exact outgoing contents
- **WHEN** a single or set update is ready
- **THEN** the review SHALL identify each changed item and compare its baseline to the token-bound title and `proposal.description`, including rendered HTML for an HTML Boards item

#### Scenario: Provider note unavailable
- **WHEN** the registry's `updateInstructions` lacks a nonempty `## Required note before approval` section
- **THEN** the query SHALL fail instead of returning `ready`; otherwise the review SHALL copy that section's body verbatim

### Requirement: The to-backlog skill shows the review file for an update
For single updates the skill SHALL pass `baseline_digest` to both query and execution, and for new sets under an origin it SHALL pass `origin_baseline_digest` to both operations. For single and published-set updates it SHALL show the contents of `review_file` unchanged instead of the full baseline and proposal. New publications SHALL keep the complete proposal.

#### Scenario: Update approval
- **WHEN** the skill presents an update for approval
- **THEN** it SHALL show the `review_file` returned by the ready result, unchanged

#### Scenario: Auto-approved update
- **WHEN** `publication.autoApprove` authorizes publication without a question
- **THEN** the skill SHALL still show the file contents unchanged and ask no approval question

#### Scenario: New publication approval
- **WHEN** the skill presents a new publication for approval
- **THEN** it SHALL show the complete proposal
