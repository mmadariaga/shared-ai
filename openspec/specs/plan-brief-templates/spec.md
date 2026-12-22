# plan-brief-templates Specification

## Purpose

TBD - created by archiving change plan-brief-and-proof-inputs. Update Purpose after archive.

## Requirements

### Requirement: Plan cards SHALL carry literal brief templates for the workers they launch

The Plan cards SHALL carry literal brief templates with named placeholders for Spec, Design-lite, Plan RED, the expert and Design contrast. The coordinator SHALL fill each placeholder from the run and SHALL NOT generate the brief with a tool.

#### Scenario: Expert and contrast

- **WHEN** Plan dispatches the expert or a fresh design worker for contrast
- **THEN** the validation card supplies the mutations brief or the read-only contrast brief, respectively

#### Scenario: Design-lite brief from the template

- **WHEN** the design segment composes the Design-lite brief
- **THEN** the design card supplies the literal template with the placeholders change, mode, run directory, feedback file, inherited research, and protected paths

#### Scenario: Placeholder without a value

- **WHEN** a run lacks the value of an optional placeholder in a brief template
- **THEN** the coordinator deletes that line from the brief

### Requirement: The Plan RED brief SHALL open with the pointer from the red-steps response

The Plan RED brief template SHALL begin with the line `Active step: {stage} — follow {next.follow}`, using the values of the red-steps response.

#### Scenario: Plan RED brief opening line

- **WHEN** the design segment sends the Plan RED brief after a red-steps response
- **THEN** the first line after the report envelope is the active step line filled from that response
