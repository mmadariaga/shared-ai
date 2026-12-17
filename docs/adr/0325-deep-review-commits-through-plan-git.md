# ADR 0325: Every `/sai-deep-review` commit goes through `plan-git.js`

<!-- adr-index: refs 0292 -->

## Status

Accepted. Extends ADR 0292 (Plan and Build share the Git and execution-proof tools) to the rest of `/sai-deep-review`; ADR 0292 stays unedited.

## Context

The fix segment already committed through `plan-git.js --build-dir`. The rest of `/sai-deep-review` committed in prose: each report checked with `git check-ignore`, staged alone, and committed with `-- <path>`; the final commit refused any unrelated staged change and squashed with `git reset --soft <base>` and a commit of the index. The build directory was never removed.

## Decision

Right after `build-open prepare`, `/sai-deep-review` records the run's Git baseline with `plan-git.js baseline --build-dir … --base <base_sha> --adopt-head`. The review, audit, assessment, decision-record, and expert-stage temporary commits are `plan-git.js checkpoint` calls with the stage's paths and the subject `chore(deep-review): temporary commit of <stage>`. The final commit is `plan-git.js finalize --base <base_sha> --paths-file <final-paths.txt>`, the file listing every report of the run plus the correction paths, and `--snapshot` of the candidate verification when segment 5 ran. `build-open prepare` leaves the change's report paths out of the build directory's dirty baseline, since the run commits them itself. The completed Close removes the build directory, as `/sai-build` does.

## Alternatives Considered

- Keep the prose commits: six manual rules, and a final squash that cannot leave unrelated staged work in place.

## Consequences

An unrelated staged change no longer stops the final commit: `finalize` builds it in a private index and leaves that change staged. A report that was dirty when the run bound is committed by the run instead of being skipped as protected.

## Provenance

Change `deep-review-prompt-standard`, decision "DR.9 — Every `/sai-deep-review` commit goes through `plan-git.js`", and the build-directory removal of decision "DR.21 — One Close, built from the tools; the Recommended Audits block retires".
