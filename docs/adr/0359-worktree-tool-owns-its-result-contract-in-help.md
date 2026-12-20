# ADR 0359: `worktree.js` owns its result contract in `--help`

<!-- adr-index: refs 0357 -->

## Status

Accepted. Refs ADR 0357, the latest application of ADR 0273 (a machine's contract lives in the tool's help) and ADR 0288 (declared notes are part of every tool help).

## Context

The worktree card branches on result fields and refusal reasons (`deletable`, `proposedName`, `indexAnnouncement`, `indexing.status`, `statusLines`, `branchDeletionApplicable`, `reason: dirty`, `unmerged`, `merge-check-skipped`) that `worktree.js --help` did not name. The top-level help stated no exit codes; the contract lived in the card's sub-command table and the file's header comment, with no drift test.

## Decision

- The top-level `notes` of `worktree.js --help` state the exit codes and the refusal payload (`ok: false`, `action`, `refused: true`, `reason`, `message`, plus the fields each reason lists).
- Each sub-command's `--help` names its result fields and refusal reasons: `inventory` (worktree entry fields, the free-slot rule, repository fields, the `git worktree prune` it runs), `create` (branch derivation, `indexAnnouncement`, five reasons), `index` (`indexing.status` values, never fatal), `remove` (`branchDeletionApplicable`, four reasons), `delete-branch` (merge fields, four reasons), and `destroy` (its reasons, and that it serves `/sai-explore`'s POC lane).
- A help-drift test on a throwaway repository fails when a sub-command's success or refusal payload has a top-level key its help (with the top-level notes) does not name, or when a `new Refusal('<reason>'` in the source appears in no sub-command help.
- Non-help stdout, exit codes, and exports are unchanged.

## Alternatives Considered

- Keep the contract only in the card and the header comment: two copies and no drift test.

## Consequences

The card points at `--help` instead of carrying a sub-command table; `/sai-explore`'s POC lane reads the same, richer help with the same outcomes. The test keeps the help and the code in step.

## Provenance

Change `sai-worktree-prompt-standard`, decision "WT.4 — `worktree.js --help` owns its exit codes and result contract".
