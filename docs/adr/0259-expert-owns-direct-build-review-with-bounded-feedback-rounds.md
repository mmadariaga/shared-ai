# ADR 0259: The expert reviewer owns Direct Build code review with bounded feedback rounds

<!-- adr-index: supersedes 0251 -->

## Status

Accepted. Supersedes the review-ownership clauses of ADR 0251 (the coordinator runs a functional fix loop of its own, and it runs review rounds on the backfill drafts). ADR 0251's placement of the expert review after backfill and before archive stays in force, and so do its `ask` handling and its reconciliation question. ADR 0251 is not edited, because existing records are never edited in place.

## Context

Direct Build ran two review loops in the coordinator: a functional fix loop after implementation, and review rounds on the backfill drafts. The expert review of ADR 0251 ran after both loops. Handing findings between the coordinator, the implementer, and the expert cost more than a first pass by one reviewer that finishes the work, and the coordinator carried a review role that its contract did not assign to it.

## Decision

After build and backfill, the expert reviewer owns the code and the change artifacts. The coordinator supervises the contract, runs the feedback rounds, runs the final verification, and makes the commits. Each feedback loop runs at most three rounds, counted separately, and after the last round the expert's version stands. The coordinator no longer runs the functional fix loop and no longer reviews the backfill drafts. Its deterministic checks stay as contract supervision: transfer verification, schema validation, scenario preservation, and CLI validation.

A failed final verification is corrected by the expert within the same three rounds, and archive does not run while it fails. The coordinator never corrects code itself.

## Alternatives Considered

- **Keep the coordinator's functional fix loop and add the expert afterwards.** Rejected because it keeps two reviewers and the handoff cost the decision removes.
- **Let the coordinator correct a failed final verification.** Rejected because the coordinator has no code-write assignment and the expert owns the code.
- **One commit per feedback round.** Rejected because the diff of each stage is readable at its end, so intermediate commits add history without information.

## Consequences

- The coordinator's review rounds are gone, so the cost of the review sits with the expert reviewer, which reads the whole product. Its cost against the previous model is not measured yet.
- The functional excess-scope check that the removed fix loop ran is not replaced by a requirement in this change. A later change must decide whether the expert brief carries it.
- A feedback round is a continuation of the same expert worker, so the worker keeps its context across the rounds of one loop.

## Provenance

Change `explore-direct-build-review-loops`, decision "Let an expert reviewer own the Direct Build code after implementation, with bounded feedback loops".
