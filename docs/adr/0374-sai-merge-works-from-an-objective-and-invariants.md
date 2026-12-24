# ADR 0374: `/sai-merge` works from an objective and invariants, with one resolving worker and a clean-context reviewer

<!-- adr-index: supersedes 0201; supersedes 0312; supersedes 0313; refs 0173c; refs 0263; refs 0311 -->

## Status

Accepted.

This record supersedes only the clauses of ADRs 0201, 0312, and 0313 that the Decision below contradicts. The rest of each of those records stands.

The superseded clauses are:

- ADR 0201, Decision 1: the card's instructions travel by the `sai/commands/merge/steps/` pointer; the steps are removed, and the card states goals.
- ADR 0201, Decision 3: the three review rounds by the coordinator, and the suite run against a baseline taken at `HEAD` before the launch with the two-run failure rule; the review is the reviewer's, and the failure rule is § 4 below.
- ADR 0201, Decision 4: `verify` gains a baseline mode, and ADR/DDR renumbering is coordinator-applied; `verify` has no baseline mode, and the worker applies the renumbering.
- ADR 0201, Decision 6: the run state `merge-run@1`; it is `merge-run@2`.
- ADR 0312, Decision: the `merge.js renumber` operation, and the statement that the coordinator runs the `git mv` lines and stages the repair; both are removed.
- ADR 0313, Decision: the `merge.js write --resolution` bullet, the `resolution` field of the merge role, the `merge.js resolution` check, the `merge.js correction --source` bullet, and the `merge.js shortcut` bullet; all are removed.

ADR 0311 is referenced only, because the `sai-state` merge-open and merge-close verbs still apply to the `merge-run@2` state.

## Context

`/sai-merge` ran as a numbered procedure. A real run on another project took 50:48 for 10 commits, one stop, and 16 conflicted files, and about 17 minutes of it added no value. Each failure added another rule to the card, and the card carried a stop cycle, a shortcut step, and a separate worker step for every kind of judgment. ADR 0201 made the command goal-driven in its shape but kept the procedure: eight cards, a strategy gate on every stop, a final-tree correction round, and a worker instructed by step files. ADRs 0312 and 0313 then added `merge.js` subcommands (`renumber`, `write`, `resolution`, `correction`, `shortcut`) and a coordinator that applied their output by hand. The worker composed resolution text twice, and the coordinator relayed it through the tool.

## Decision

`/sai-merge` states an objective, invariants, and tools instead of a step-by-step procedure, and the code does this now:

1. **One worker does the technical work, and the session stays thin.** The coordinator asks the start questions, launches the operation and both workers, carries escalations and reports. The pinned integrator serves even a clean launch: it resolves conflicts, preserves deletions and archives, repairs collisions on the staged merge or finished rebase, verifies and commits. All post-rebase corrections share one local commit.
2. **A reviewer with a clean context reviews the final tree.** The coordinator starts a fresh instance of the same worker in reviewer mode. It reads the final tree against the source branch, writes nothing, and reports its findings as one list. The integrator corrects each finding once. A finding it does not correct is reported with its reason.
3. **`merge.js` stays a set of evidence tools and loses its write surface.** The subcommands `shortcut`, `write`, `resolution`, `correction`, and `renumber` are removed, and so are the steps that called them. `bundle`, `conflicts`, `provenance`, `simulate`, `preflight`, `valid`, `verify`, `duplicates`, and `status` remain. `collision` stays as a notice: it reports only the groups where the current branch contributes one of the two colliding records. The worker applies the renumbering with `git mv` and its own reference edits.
4. **Tests follow ADR 0263 without a pre-launch baseline.** Select conflicted and corrected files only. Rerun failures on the final tree and correct persistent failures once. Finalize without asking even if failures remain or verification is unavailable, naming tests or the cause. Only production or build conflicts call for a full suite.
5. **The run state is `merge-run@2`.** It keeps the method, branch, pre-launch `HEAD`, baseline path, simulation file, report directories, and the tested index hash of a reusable green full suite. Probe before fresh-run guards: a finished rebase may still need review, corrections or tests. Never resume `merge-run@1`.
6. **The collision repair follows ADR 0173c, which stands.** Every record of a colliding group takes a letter suffix by introduction date. The full-suite rule follows ADR 0263, which stands.
7. **The simulation and the report stay advisory.** The `git merge-tree` prediction informs only the closing report, and an unavailable simulation is a note, not a stop.

## Alternatives Considered

- **The session integrates and resolves itself.** Rejected: the session would lose the pinned model of the worker, and its context would fill with resolution text.
- **Keep the procedure and trim the card.** Rejected: it does not make the command goal-driven, and each failure would still add a rule.
- **Keep `merge.js write` and `resolution` as the only write path.** Rejected: the worker composes each resolution twice, once for the tool and once in its report, and the coordinator relays the payload.

## Consequences

- Report handoffs between the session and the worker remain, with their time cost.
- Without a pre-launch baseline, a failing test cannot be classified as pre-existing or new, so the report does not say whether a failing test is new.
- The reviewer uses the same model as the integrator, so a model's blind spot is not independent of the worker's.
- Without `write` and `resolution`, the guarantees of encoding, byte-order mark, line endings, and unrelated content rest on the worker's invariants and the final review, not on a tool check.
- The worker renumbers records itself, so a repair that goes wrong is caught only by the reviewer and the duplicates check.

## Provenance

Change `sai-merge-goal-driven`, decision "A new ADR records this design and supersedes what it contradicts in ADRs 0201, 0312, and 0313; ADRs 0173c and 0263 stand."
