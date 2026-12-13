# ADR 0284: Plan and Build publication answers bind the target

<!-- adr-index: refs 0272 -->

## Status

Accepted.

## Context

Plan and Build duplicated the rules for choosing a publication answer. Their run machines store the choice, but `yes` by itself cannot establish which branch or remote the user approved. Plan can also commit documents for publication, while Build can mark a draft ready; those scopes are different.

## Decision

Plan and Build resolve the choice through one policy at their existing validation and recording points. Each supplies its allowed values, native-picker wording and operation scope. Retain the repository identity, source and base branches, remote, and single push URL before asking the user, or when a positive flag or setting is selected. Keep that target separately from the machine choice and pass it to the existing publication operations for checking. An affirmative choice with missing, changed or unverifiable evidence cannot authorize a different destination.

## Alternatives Considered

- Keep each copy: the two rules could drift in precedence or how they treat interrupted runs.
- Share the entire publication workflow or treat an affirmative choice as transferable: either would obscure what the user actually authorized for each command.

## Consequences

An interrupted run can reuse its recorded answer without a new picker; publication still requires evidence for the same target. Optional publication does not govern preauthorized local planning or build commits.

## Provenance

Change `plan-startup-questions`, decision "Share publication answer rules across Plan and Build" (2.9.1).
