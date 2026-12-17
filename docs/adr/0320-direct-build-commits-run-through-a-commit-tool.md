# ADR 0320: Direct Build commits run through `direct-build-commit.js`

<!-- adr-index: refs 0258; refs 0280 -->

## Status

Accepted. Refines ADR 0258 and ADR 0280; both stay unedited.

## Context

The Direct Build card made its stage temporary commits and its final squash by hand: a path-scoped `git add` that had to skip the dirty baseline, a commit subject, a HEAD check, the five steps of `foreign-index-preservation.md` (a policy the main session never loaded), `git reset --soft`, and `git commit -F -` with the archive worker's message. It also assembled the squash's owned paths from every temporary commit and the archive worker's staged paths. Each of these has one right answer.

## Decision

`sai/tools/direct-build-commit.js` runs the run's commits, with its contract in `--help`. `stage-commit` stages and commits exactly the listed owned paths (pathspec-scoped, deletion-aware, never an unscoped `-A`, `.`, or `-f`) with `git commit --only`, and refuses a path of the dirty baseline. `squash-open` refuses when HEAD is not the expected head, derives the owned paths from `git diff --name-only <base> <expect-head>` and the archive plan file (its archive destination, owned staging paths, and already staged deletions), sets every other staged entry aside under `foreign-index-preservation.md`, and soft-resets to the base. `squash-commit` commits the `summary` of the archive worker's accepted message report and restores the foreign entries; a failed commit leaves the index and the open squash as they are and names `squash_from`. Every path is a literal pathspec, and the project's commit hooks run. An open squash is recorded beside the index and becomes stale once HEAD leaves its base. The card keeps the timing, the grants, the subject template, the message stretch, and the stops.

## Alternatives Considered

- Keep the prose sequence and fetch `foreign-index-preservation.md` in the main session: more always-loaded text for a sequence a model can only drift from.
- Let the archive worker commit: ADR 0258 keeps every commit with the coordinator.

## Consequences

The guardrails of ADR 0258 hold by construction: only owned paths enter a commit, a moved HEAD stops the squash, and foreign entries are restored. The squash no longer depends on the coordinator reassembling a path union. A Step 8 plan whose fingerprint changed reruns Step 7, so the plan file the squash reads is the plan the archive worker staged.

## Provenance

Change `direct-build-prompt-standard`, decisions "DB.10 — a Direct Build commit tool runs the temporary commits and the squash" and "DB.11 — the squash derives its owned paths".
