# ADR 0258: Direct Build commits one final commit after squash

<!-- adr-index: supersedes 0251 -->

## Status

Accepted. Supersedes the commit clauses of ADR 0251 (the checkpoint's kept corrections enter the archive commit, and the Direct Build route pre-authorizes two local commits). Its review placement, its `ask` handling, and its reconciliation question stay in force. ADR 0251 is not edited, because existing records are never edited in place.

## Context

Direct Build made its local commits at the end of the archive stretch. The archive worker committed the whole run's changes in one commit, and the route authorized two commits: the archived change and its change telemetry. A stopped run therefore left no reviewable state per stage, and the history of a run could only be recovered by rereading its diff. The archive worker also carried the commit authority, so the coordinator that owns the run had no record of each stage's output.

## Decision

Each Direct Build stage ends with one local temporary commit made by the coordinator, once the stage's feedback rounds have closed. Stage one is build and backfill. Stage two is the expert stage, and it commits only when the expert changed a file. The archive worker stages and archives only, and it never commits.

After archive, the coordinator resets the branch softly to the run's base commit, which keeps the whole run's changes staged, and makes one final commit with the archive message. The change telemetry file is staged before that commit and folded into it, so the route pre-authorizes exactly one local commit, the final commit. Temporary commits are never pushed, amended, or squashed before archive.

## Alternatives Considered

- **One commit per feedback round.** Rejected because the diff of each stage is readable at its end, so intermediate commits add history without information.
- **Keep the archive worker's commit and add temporary commits before it.** Rejected because the archive worker would then rewrite history that the coordinator owns, and the run would carry two commit authorities.
- **Keep a separate telemetry commit after the final commit.** Rejected because it needs a second pre-authorized commit and leaves the run with two commits where the route promises one.

## Consequences

- A stopped run keeps its stage commits on the branch, so each stage's output is reviewable and a retry starts from the last temporary commit.
- The coordinator owns every commit of the run, and the archive worker's commit authority disappears.
- The squash rewrites only commits that the run created in the same session, and the pre-squash head is recorded in the run state for recovery from the reflog.

## Provenance

Change `explore-direct-build-commit-model`, decision "Make each Direct Build run commit once, locally, and stop the archive worker from committing".
