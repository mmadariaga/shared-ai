# ADR 0364: Design delivers a verified Test Command

<!-- adr-index: amends 0070 -->

## Status

Accepted. Amends ADR 0070, whose parameterised scoping idiom it keeps, and whose point of verification it moves to the design worker.

## Context

In the measured run plan RED spent 24 minutes debugging the test harness after design left the Test Command `ambiguous`.

## Decision

Design-lite chooses the Test Command with `sai/tools/test-select.js`, runs it until it finds the project's tests, and delivers it as the line `Test Command: <command>` in the `notes` of its report (`sai/commands/design/steps/design.md` § Verify the Test Command). The report schema gains no field.

- A project with no test runner gets the sentinel `None — no test runner in this project`.
- Design-lite never delivers an `ambiguous` command or one it did not run. When it cannot verify the command, for example because it needs an external service, it returns `needs_input` with the candidates and the error.
- The coordinator passes the command to plan RED in the brief, and plan RED copies it into `## Implementation Context` of `tasks.md` without researching it again.

The code matches the planned decision.

## Alternatives Considered

- Leave the command to plan RED: rejected because plan RED lost its time on the harness the command selects.
- Add a `test_command` field to the design report: rejected because a line of `notes` carries it without changing the validator.

## Consequences

Plan RED starts with a command that has already found tests. A project whose command cannot be verified stops design with a question instead of passing the doubt on.

## Provenance

Change `simplify-plan-design-phase`, decision "The verified Test Command and the disposal of the design worker on delivery are in scope".
