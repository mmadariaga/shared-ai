# worker-closing-delivery Specification

## Purpose
TBD - created by archiving change deliver-worker-report-notices. Update Purpose after archive.

## Requirements

### Requirement: A routed worker delivers its closing line through SubagentHandback

A routed worker whose session offers `SubagentHandback` SHALL deliver its closing line with that tool, once, as the last action of its turn, after its report has been saved. The closing line SHALL carry no result; the saved report file carries the result.

#### Scenario: Session offers the delivery tool

- **WHEN** a routed worker has saved its report with `subagent-reports.js put` and its session offers `SubagentHandback`
- **THEN** the worker calls `SubagentHandback` once with its closing line as the message and ends its turn

### Requirement: A refused closing delivery falls back to SendMessage or text

When Claude Code refuses the `SubagentHandback` call, a worker SHALL send the same closing line with `SendMessage` to the agent that launched it. A worker that has no `SendMessage` or cannot name that agent SHALL end its turn with the closing line as text. A refused delivery SHALL NOT repeat the work or the `put`.

#### Scenario: Claude Code refuses the delivery call

- **WHEN** the `SubagentHandback` call is refused
- **THEN** the worker sends the same closing line with `SendMessage` to the launching agent, or ends its turn with the line as text when it cannot

#### Scenario: A refused delivery does not repeat the work

- **WHEN** a closing delivery is refused after the report was saved
- **THEN** the worker does not repeat its work and does not repeat its `put`

### Requirement: A session without the delivery tool ends with text

A subagent whose session does not offer `SubagentHandback` SHALL end its turn with the closing line as text.

#### Scenario: Opencode session

- **WHEN** a subagent's session does not offer `SubagentHandback`
- **THEN** the subagent ends its turn with the closing line as text

### Requirement: Budget helpers deliver their closing line by the same rules

The `budget-explorer`, `budget-subagent`, and `budget-executor` helpers SHALL deliver their closing line by the rules of the requirements above, after they have saved their named file.

#### Scenario: Budget helper saves its file

- **WHEN** a budget helper has saved its named file
- **THEN** it delivers its closing line by the rules above, and its dispatcher reads the named file directly
