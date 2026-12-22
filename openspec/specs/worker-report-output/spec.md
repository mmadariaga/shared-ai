# worker-report-output Specification

## Purpose

TBD - created by archiving change bound-worker-report-output. Update Purpose after archive.

## Requirements

### Requirement: Summarized receive output above the payload threshold
`receive` in `sai/tools/subagent-reports.js` SHALL print an accepted report whose serialized payload exceeds 8,000 characters in summary form. The summary SHALL keep the verdict, kind, `status`, `summary`, `event`, and a needs_input `question` and `options`, and `validation.summarized` SHALL list every other field with its size and the `field` call that reads it.

#### Scenario: Large accepted report is summarized
- **WHEN** a worker report is accepted and its serialized payload exceeds 8,000 characters
- **THEN** `receive` prints the kept fields and `validation.summarized` listing each omitted field with its size and read call

#### Scenario: Small accepted report is printed whole
- **WHEN** a worker report is accepted and its serialized payload is at or below 8,000 characters
- **THEN** `receive` prints the complete accepted payload without `validation.summarized`

### Requirement: Invalid reports keep every validation error
`receive` SHALL print all validation errors of an invalid report, whatever their size, and SHALL NOT summarize an invalid report.

#### Scenario: Invalid report shows all errors
- **WHEN** a worker report fails validation with more errors than fit the summary
- **THEN** `receive` prints every validation error of that report

### Requirement: Needs-input questions are never summarized
`receive` SHALL print the question and options of a needs_input report whole, even when the rest of the report is summarized.

#### Scenario: Summarized needs_input report keeps its question
- **WHEN** a needs_input report above the threshold is accepted
- **THEN** `receive` prints its `question` and `options` whole and summarizes the other fields

### Requirement: Field subcommand reads one omitted field
`subagent-reports.js` SHALL provide a `field` subcommand that reads one omitted field of an accepted report. It SHALL validate the report again with the same `--command` before it returns the field, and it SHALL refuse a report that is invalid or does not match the command.

#### Scenario: Reading an omitted field
- **WHEN** the coordinator runs `field` for a field listed in `validation.summarized`
- **THEN** the tool validates the report with the same `--command` and returns that field

#### Scenario: Field read refuses an invalid report
- **WHEN** the report named to `field` fails validation
- **THEN** the tool exits with an error and returns no field content

### Requirement: Large fields are delivered in parts
`field` SHALL deliver a field whose serialized size exceeds the threshold in parts of at most 8,000 characters, and each part SHALL name the call that reads the next part.

#### Scenario: Field above the threshold
- **WHEN** a field is larger than 8,000 characters
- **THEN** `field` returns the first part and the call that reads the next part

### Requirement: Coordinator reads omitted fields only with field
The coordinator SHALL act on what `receive` prints and SHALL read an omitted field only with the `field` subcommand, never by running `receive` again. It MAY pass the report reference directly to a validating tool. For `changed_files` claims, including Design RED, it SHALL pass the report to `plan-git.js scope` rather than retype the list.

#### Scenario: Coordinator needs an omitted field
- **WHEN** a coordinator needs a field that `receive` summarized
- **THEN** it runs the `field` call the summary names and does not run `receive` again
