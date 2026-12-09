# run-continuity Specification

## Purpose

TBD - created by archiving change harden-backlog-import-and-run-continuity. Update Purpose after archive.

## Requirements

### Requirement: A started run continues to its terminal output

A started SAI run SHALL continue to its terminal output. It SHALL pause only when the user asks for a pause, or when the instructions name a stop, a gate, or an escalation. Context size, cost, and length SHALL NOT be reasons to pause. The stops that the command cards already name SHALL remain in force.

#### Scenario: A long run does not pause for its size

- **WHEN** a started run's context grows large or its cost rises, and no instruction names a stop, gate, or escalation
- **THEN** the run continues to its terminal output without pausing.

#### Scenario: A named stop still pauses the run

- **WHEN** the instructions of a started run name a stop, a gate, or an escalation that applies
- **THEN** the run pauses at that point and reports it.
