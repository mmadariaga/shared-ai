# Sai Todo Timestamps Specification

## Purpose

Define closure-only `HH:mm` milestone stamps on routed progress task lists, sourced from worker lifecycle payloads without coordinator clock access.

## Requirements

### Requirement: Validator-observed timestamps replace coordinator clock plumbing

The CLI tools SHALL emit `received_at` in `YYYY-MM-DDTHH:MM:SS±HH:MM` form as the first key of every `validate` and `sai-state` JSON response; workers author no time. Coordinators SHALL forward it verbatim, and SHALL not call `date`, `Get-Date`, or any other wall-clock command for stamps.

#### Scenario: A routed wrapper is inspected
- **WHEN** a Claude planning wrapper or routed coordinator is inspected
- **THEN** it uses the common read-only tool scope without a `Bash(date:*)` exception because stamps come from CLI responses.
