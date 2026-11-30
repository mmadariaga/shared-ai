# ADR 0254: Keep closure-criterion evidence in tasks.md as a build-written Verified field

## Status

Accepted.

## Context

The `sai-build language-switcher-horizontal-padding --publish` run of 2026-11-29 on onira-hub-front (opencode session `ses_dd6d63a41ffefRr2IZT0yd6URW`) closed a verification-only step whose browser closure criterion held, but the observed result lived only in the run directory, which Close removes. The change's review then raised Q1: the rendered-padding check left no observed result. The plan (`tasks.md`) travels with the change and archives with it, and build executes its steps after design writes them; the evidence had no home that both survived the run and reached the reviewer.

## Decision

Every step closed with a `**Closure criterion**` ends with a `**Verified**` field directly after it in `tasks.md`, holding the observed result or `not checked — <reason>` when the environment cannot check it. The `/sai-3-implement` coordinator writes the field as it closes the step, and the field is part of that step's commit. The design instruction declares `**Verified**` as the one build-written field of the closed step-field set; `file-manifest.js format` treats it as outside its format signals, and a plan that carries it stays `current`. The review reads `tasks.md` among the change artifacts when it exists, and a backfilled change without the file is reviewed without it.

## Alternatives Considered

- **Record the closure evidence in the step's commit body.** Rejected: the reviewer's contract does not read `git log`, so the evidence would stay invisible to review.
- **Record it in a new `verification.md` artifact.** Rejected: 0.13.0 reduces the Markdown artifacts, and a new file would need its own reader and archive path.
- **Keep it only in the run directory.** Rejected: Close removes the run directory, which is the defect that produced Q1.

## Consequences

- `tasks.md` gains one field written by build, so the plan's closed field set grows by one entry owned by another command.
- The reviewer must read `tasks.md` when present; a change without it keeps today's review behavior.
- Archived plans carry the build-written field, and the format check keeps accepting both plans with and without it.
- No new artifact, no second source of truth, and no consumer of `git log` is introduced.

## Provenance

Change `sai-build-plan-contract`, decision "Keep closure-criterion evidence as a `**Verified**` field in `tasks.md`".
