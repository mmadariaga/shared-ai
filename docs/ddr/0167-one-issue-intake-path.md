# DDR 0167: An issue is recognized by its form and takes one intake path

<!-- ddr-index: refs adr:0274 -->

## Status

Accepted

## Context

`/sai-explore` recognized an issue by a URL import, by issue headings, or by the user calling a text an issue, and then forked: a `Ready to propose` issue got a summary, a precheck, and one question round, while any other issue got the full text, a project assessment for an imported one, the work question alone, and a later drift check. The assessment overlapped the drift check's validation and the stage-1 discovery, and the trigger lived in the file it was meant to load.

## Decision

- An issue is an imported issue URL or text that carries at least four of the six issue headings (Problem, Goal, Scope, Non-goals, Open questions, Maturity). Any other text, including text the user calls an issue, is an ordinary idea.
- Every issue takes the same path: one reading by `change-document.js sections`, a summary, a precheck when the seed leaves a section agreed, and one round with the work question and, when a section is agreed, the drift check. The project assessment is retired.
- `Maturity` decides only whether the tool composes the document: `Ready to propose`, every section agreed, and a clean drift check.

## Alternatives Considered

- **Treat a non-mature issue as free text.** Rejected: its explicit sections would be agreed again stage by stage.
- **Accept one issue heading.** Rejected by the user in favor of four of six, to keep stray headings in a design note from starting an intake.

## Consequences

- A pasted ticket without the headings is explored as an idea; the user can still import it by URL.
- The intake loads about 14k characters less, and the work steps load only after `work`.

## Provenance

Change `explore-idea-stage-pruning`, decisions D4-flow, D4a–D4i.
