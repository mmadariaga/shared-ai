# ADR 0339: One assignment question decides a slice whose context changed

<!-- adr-index: refs 0338 -->

## Status

Accepted. Refs ADR 0338, whose `ask` outcome raises it.

## Context

A slice whose issue no longer matched the held answer went through two questions to replace an assignee: keep, replace, or stop, then Approve, Stop, or Skip on the exact proposal. The set-level rule said "ask keep, replace, or skip" while the step offered keep, replace, or stop.

## Decision

When `apply-assignment` returns `ask`, or no set-level answer is held, the step shows the issue URL, the authenticated user, every current assignee, and the assignees each option leaves, and asks one native closed-choice question for that slice: with assignees **Keep** / **Replace with {actor}** / **Skip** / **Stop**; without **Assign {actor}** / **Skip** / **Stop**. The chosen answer runs `apply-assignment` with the shown user and assignees as the expected values, so any further change asks again before a write. The answer holds for that slice only.

## Alternatives Considered

- Keep the separate Approve question: it repeats a proposal the single question already shows.

## Consequences

A replace costs one question instead of two, and Skip is offered whenever the question is asked.

## Provenance

Change `backlog-assignment-prompt-standard`, decision "BIS.8 — Steps 2–3 become one question on `ask` (user-visible)".
