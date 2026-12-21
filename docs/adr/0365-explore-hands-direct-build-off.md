# ADR 0365: Explore hands Direct Build off to /sai-direct-build

<!-- adr-index: refs 0226 -->

## Status

Accepted. Refs ADR 0226, whose store-backed Direct Build run on the explore route it retires.

## Context

`/sai-explore` ran Direct Build inside its own session. That run carried its own question batch (branch, publication, base, slice continuation), an assignment step, slice parking and resumption, and the `direct-build-run@1` machine, while the Plan route only printed a `/sai-plan` hand-off. The route question recommended neither route.

## Decision

Explore hands a Direct Build change off exactly as it hands a change off to `/sai-plan`, and `/sai-direct-build` owns the branch, assignment, and publication questions.

- Choosing `Direct build` prints a `/sai-direct-build` hand-off in the `url` or `placeholder` form and ends the turn without starting a worker. `change-document.js plan-handoff` takes `--target <sai-plan|sai-direct-build>` for both routes (`sai/commands/explore/steps/route-selector.md` § Hand-off).
- Explore no longer runs the Direct Build batch or the assignment question. The run card, the worker contract, and the expert stage moved to `sai/commands/direct-build/`; the explore overlay, the resume card, the pipeline step, and the assignment step are retired, together with the `direct-build-run@1` machine. The `direct-build.js` facade keeps only its document caller.
- `explore-slice@1` keeps the inventory, `route-choice` (rejected while a stored document is stale), and `status`; every slice stays pending.
- The route question marks one option ` (Recommended)`: `Plan` for a change that needs new specs and tests, careful design, or tests-first work, or that is large, and `Direct build` for a small, clear bug or change without specs. `Plan` wins when neither fits.
- The backlog question is asked first, and the route question only after it resolves.

The code matches the planned decision. It also retires the `declared-clean` drift answer, as the change document's second decision states.

## Alternatives Considered

- Keep the branch question in `/sai-explore` before the hand-off: rejected, because `/sai-direct-build` must ask it when a user launches it by hand.
- Keep `declared-clean` and review it in a later change: rejected, because this change already rewrites the intake and the route selector.

## Consequences

Both routes share one hand-off, and a user can launch either command directly with the same questions. A slice set needs one new chat per slice for Direct Build, as for Plan, instead of an in-session chain. A stopped Direct Build run no longer resumes inside Explore.

## Provenance

Change `explore-direct-build-handoff`, decision "Explore hands Direct Build off instead of running it".
