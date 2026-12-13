# ADR 0281: Every `/sai-plan` invocation runs both segments, with its feedback

<!-- adr-index: amends 0199 -->

## Status

Accepted. **Amends** 0199 § Decision 2 ("When the proposal and specs already exist, the disk wins and the spec segment counts as done").

## Context

ADR 0199 let `/sai-plan` route on what `openspec/changes/{name}/` held: complete specs skipped the spec segment, a name without artifacts and a partly present change were refused, and text after a change name was not feedback. With the standalone `/sai-1-spec` and `/sai-2-design` retired, that left no way to correct a plan: `docs/commands/sai-plan.md` recommended feedback that the card refused, a change with only `proposal.md` could not be completed, and an interrupted run resumed from whatever segment its store or the disk named, so a correction could never reach a skipped segment.

## Decision

1. **One path.** Every valid invocation runs the spec segment, then the design segment with its plan tests, then the plan stage and the close. Existing, partial, and interrupted work is input to the workers, never a reason to skip a segment, refuse the run, or delete anything. A worker that finds nothing to change reports a normal completion with no changed file; the checks still run, and the final commit rule already makes no empty commit.
2. **Feedback to both segments.** The words the user writes after a change name, an issue URL, or a document reference are feedback, kept verbatim in the run's `feedback.md` and handed to both workers. Each worker applies what concerns its own artifacts; the coordinator never filters it, and the source issue or stored document is never changed.
3. **A name alone starts a run.** The spec worker judges whether the inputs suffice and asks through the cycle's existing questions and escalation when they do not; it never invents scope from the name.
4. **Revised progress is never stale.** In `plan-run@1`, `segment-start` clears the completion of that segment and every later one and the `expert_checkpoint`. A new invocation that finds an interrupted run keeps its directory, base, baseline, temporary commits, records, and answers, and runs every segment again; only a context compaction inside one invocation resumes where it was.

## Alternatives Considered

- **Route on the artifacts, feedback only to design.** Rejected: a scope correction would never reach the specs.
- **Rerun only when feedback is present, with fingerprints to skip repeated feedback.** Rejected by the user: rare rework is cheaper than feedback-deduplication state.
- **Refuse partial changes, as before.** Rejected: the refusal pointed to retired commands and left no way to complete the change.

## Consequences

- Rerunning `/sai-plan {name}` on a finished plan re-checks it at the cost of two worker passes.
- The baseline of dirty plan paths is recorded once per run, so a run taken up from an earlier invocation keeps its own work in the commit.

## Provenance

Change `plan-invocation-input-pruning`, decisions 5.5, 5.5.1, 5.5.2, 5.5.4, and 6.1 of the `/sai-plan` pruning walk.
