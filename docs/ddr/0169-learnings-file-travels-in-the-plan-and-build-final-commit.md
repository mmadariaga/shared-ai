# DDR 0169: The final commit of plan and build carries the root learnings file

<!-- ddr-index: supersedes 0163, 0155 -->

## Status

Accepted. Supersedes, in part, DDR 0163 and DDR 0155: the parts that give root `SAI_LEARNINGS.md` to the terminal documentation commit of the retired apply run (0155 only when its promotion wrote the file, 0163 whenever the file was modified). The rest of both records stands.

## Context

The root `SAI_LEARNINGS.md` receives entries from the build's promotion step, yet the final commit of `/sai-build` left the file out. The learnings stayed uncommitted, so the user committed them by hand. The verification before that commit also compared the modified file and refused with `candidate-mismatch`, so the run had to restore the file, repeat the full suite, commit, and put the change back.

## Decision

The final commit of `/sai-plan` and of `/sai-build` (and the final commit of `/sai-deep-review`, which runs the same tool) carries the pending change of the root `SAI_LEARNINGS.md`: an edit, a creation, or a deletion.

- `plan-git.js` is the single owner of the rule. Its `finalize` in plan and build modes, and `snapshot --candidate` in build mode, add the file themselves, so no caller has to pass the path.
- The file is committed even when the dirty baseline protected it before the run, because `/sai-plan` never writes it and a leftover would otherwise never be committed.
- The exception is limited to those two calls and to this one path. Checkpoints, scope, and restore keep the dirty baseline protection, and workers still do not write `SAI_LEARNINGS.md`.
- A file the project ignores stays out, and a staged version that differs from both `HEAD` and the working tree still refuses.

## Alternatives Considered

- Keep the file out of the commits and enforce the exclusion: the learnings would still need manual commits.
- Change only the command cards to pass the path: the rule would again live only in text, repeated across several cards.

## Consequences

A learning travels with the change that proved it. `plan-git.js` learns one specific file name. A manual edit of `SAI_LEARNINGS.md` made before a run, or during one that no worker reported, enters the next plan or build commit.

## Provenance

Change `commit-learnings-with-plan-and-build`, from issue 868.
