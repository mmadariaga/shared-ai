# red-evidence-view Specification

## Purpose

TBD - created by archiving change bounded-red-evidence. Update Purpose after archive.

## Requirements

### Requirement: The evidence subcommand shows each named test as a bounded view

`plan-proof.js evidence` SHALL read the authenticated stdout and stderr of one verified check and SHALL show, for each named test, its matching lines clipped to the `--limit` characters (default 1200), with the total number of matches, the ignored count, and `next_offset` for paging. The view SHALL keep the matches of a page within the limit.

#### Scenario: matches exceed the limit

- **WHEN** a named test matches more lines than fit within `--limit` characters
- **THEN** the view shows only the matches that fit, reports the total, and gives `next_offset`, and passing that value as `--offset` shows the following matches

### Requirement: Evidence reads only authenticated output

`plan-proof.js evidence` SHALL verify the broker signature and the output digest of the check before it reads any log. It SHALL refuse a check whose status is not authenticated, and a rerun check, which keeps no output file, with an error that names the status.

#### Scenario: an edited log is refused

- **WHEN** the output of the named check does not verify
- **THEN** `evidence` fails with an error that names the check and its status, and shows no log lines

### Requirement: A name without a matching line is not RED evidence

The view SHALL report a test whose name matches no line as `not-found`, and a test with a matching line that is an ignored, skipped, or todo line as `ignored`. Neither status SHALL count as RED evidence.

#### Scenario: a test is not in the log

- **WHEN** no line of the authenticated output names the test
- **THEN** the view reports the test with status `not-found`

#### Scenario: a test is on an ignored line

- **WHEN** a line naming the test says the test was ignored or skipped
- **THEN** the view reports the test with status `ignored`

### Requirement: An ignored match stays visible within the limit

When earlier matches fill the limit, the view SHALL still show an ignored match on the first page. Paging SHALL reach every match exactly once within the same bound.

#### Scenario: an ignored match after many matches

- **WHEN** the matches before an ignored match fill the limit
- **THEN** the page shows the ignored match within the limit

### Requirement: Long lines are clipped around the match

The view SHALL clip a line to the smaller of 240 characters and the page limit around the match, marking clipped ends when space permits.

#### Scenario: a very long line

- **WHEN** a matching line is longer than 240 characters
- **THEN** the shown text is a window of at most 240 characters containing the match or its prefix if the name exceeds the window

### Requirement: The RED acceptance reads named tests through the view

Before `--accept` of an expected RED check, the proof and validation instructions SHALL read each named test through `evidence` with the test names of the step, and SHALL NOT read the raw log. The coordinator SHALL use the view's `output_digest` only after confirming the outcome for every named test at its declared path. The `--test-path` label alone SHALL NOT count as a name match.

#### Scenario: a fix RED corrects a plan test

- **WHEN** a fix RED names corrected tests for `step-{n}-red`
- **THEN** the coordinator reads each named test through `evidence` before accepting the check
