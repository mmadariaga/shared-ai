# ADR 0274: `explore-idea@1` stores only what a transition reads

## Status

Accepted. Refs 0225, 0273.

## Context

`explore-idea@1` stored the identifier lists of every stage (`ideaList`, `candidateList`, `edgeCaseList`, `implementationDetailsList`), the source of each section, a `pocLane` flag, and accepted a `recordedList` event before each `next-step`. No response exposed any of it, and no transition used most of it: `pocLane` was never read, `candidateList` and `source` were written and never consulted, no prompt ever recorded `ideaList`, and the list change detection compared positional ids, so a renumbered list of the same length never reopened its section. The one live use, the intent-less advance after an empty edge-case list, was certified by the same agent that recorded the empty list. Every list stage still cost an extra tool call.

## Decision

The machine stores `exploration`, `stage`, the state of each section (`agreed` or `open`), and `moves`. The `recordedList` event, the content-based empty-list advance, the section `source` and `list`, `pocLane`, and every list are removed. A list stage closes with one `next-step` after the presentation-currency check; an empty edge-case list closes with `next-step` and no question, and an empty implementation-details list still waits for confirmation, both by prompt rule. A material change reopens the later sections with a `sections` event and a `goto explore-change`, which the store can now honor. The issue seed of `change-document.js sections` carries the section state alone.

## Alternatives Considered

- **Keep the edge-case and implementation-details lists for the empty-list advance.** Rejected: the guarantee was self-certified and cost a call per stage.
- **Expose the section source in `run`.** Rejected: the three decisions that read it run in the same intake turn and the conversation holds it.

## Consequences

- Two tool calls fewer per exploration and one fewer per POC lane.
- The "never advance on readiness" rule is a prompt rule; the machine still refuses any advance without `next-step`.
- Stored sessions with the old fields load: unknown fields are dropped.

## Provenance

Change `explore-idea-stage-pruning`, decisions D3.0a–D3.0d.
