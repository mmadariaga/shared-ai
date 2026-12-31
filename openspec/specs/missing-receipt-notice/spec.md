# missing-receipt-notice Specification

## Purpose

TBD - created by archiving change plan-run-does-not-complete. Update Purpose after archive.

## Requirements

### Requirement: Receiving a completed producer report without receipts marks the answer

`subagent-reports.js receive` SHALL add `receipts: "absent"` to its answer when it accepts a `completed` report of `spec`, `design`, `implement`, or `expert` whose `verification_receipts` is missing or empty, and SHALL add no such key otherwise. It SHALL read the field from the full report, before the summary of a long report drops it. The mark SHALL NOT reject the report or change its exit code. The `receive --help` notes SHALL describe the key. Outside `/sai-plan` the mark SHALL change no behavior.

#### Scenario: A completed report without receipts is marked

- **WHEN** `receive` accepts a `completed` report of a producer command whose `verification_receipts` is missing or an empty list
- **THEN** the answer is `outcome: accepted` with `receipts: "absent"` and exit code 0

#### Scenario: A report with any receipt is not marked

- **WHEN** `receive` accepts a `completed` report that carries at least one receipt, even one above 8,000 serialized characters
- **THEN** the answer has no `receipts` key

#### Scenario: A report that is not completed is not marked

- **WHEN** `receive` accepts a progress, `needs_input`, `failed`, or `cancelled` report
- **THEN** the answer has no `receipts` key

#### Scenario: Another command is not marked

- **WHEN** `receive` accepts a `completed` report of a command other than `spec`, `design`, `implement`, and `expert`
- **THEN** the answer has no `receipts` key
