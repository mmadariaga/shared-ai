# ADR 0283: Plan opening is one state CLI operation

<!-- adr-index: refs 0182, 0281 -->

## Status

Accepted. Follows the single-writer rule of ADR 0182 and the invocation path in ADR 0281.

## Context

Plan's opening instructions spread the session lookup, temporary directories, and Git base across a coordinator and a cycle shared with now-retired standalone segments. A missing directory could leave active state that pointed nowhere, and the old outside-root path retired active state automatically. A resumed run can hold temporary commits and a dirty baseline, so a silent restart changes which work Plan can safely commit.

## Decision

Plan alone opens and closes `plan-{name}`. `sai-state plan-open` coordinates existing state transitions, temporary directories, transfers and the original Git base; the `plan-run@1` transition remains free of filesystem and Git effects. It binds a fresh run to its canonical Git worktree because two worktrees can use the same session key and base SHA. A recoverable run keeps its state and base. An inaccessible, foreign, or older unbound active run is left in place and blocks dispatch. Failure to open the fresh run's required report channel stops the run before removing its new directory; the research channel is optional.

New invocations still enter Spec before Design. Compaction within an invocation continues pending work, including any pending escalation, without calling `plan-open` again.

## Alternatives Considered

- Keep the opening sequence in prose: the agent would still implement path and ownership checks on every run.
- Offer abandonment or a manual opening fallback: starting over would require reconstructing ownership of the earlier run and its temporary commits.

## Consequences

The CLI returns one opening result on either harness. An unsafe opening blocks planning until the state can be accessed safely. Later emits still have the run-directory fallback. The CLI recovers a second concurrent invocation as an interrupted run, so one Plan invocation per change at a time is a user constraint, stated in the `/sai-plan` user page.

## Provenance

Change `plan-startup-questions`, decision "Automate Plan opening and preserve recoverable state" (2.1–2.3 and override 2.2.6.3).
