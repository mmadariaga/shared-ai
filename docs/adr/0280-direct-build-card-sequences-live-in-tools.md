# ADR 0280: The Direct Build card's deterministic sequences live in its tools

## Status

Accepted. Refs 0277, which gave `explore-slice@1` the slice set's route state; it supersedes no earlier record.

## Context

The Direct Build coordinator card (`sai/commands/explore/direct-build-coordinator.md`, shared by `/sai-explore` and `/sai-direct-build`) spelled out several deterministic sequences in prose that the coordinator ran by hand: the derivation of the implementer's writable paths for the undelivered-report watch, the `.openspec.yaml` canonical form and proposal structure checks of the backfill drafts (repeated in `/sai-backfill`), the assembly of the archive worker's `--direct-build-execute` order, the closing-footer amendment and its re-check, and the draft state of the publication request. Each one was a computation with one right answer, so a model reading it could only drift from it, and each one cost always-loaded card text.

## Decision

1. **`change-document.js watch-paths`** computes the implementer's writable-paths file from the verified document: the directories of the cited repository paths, the root-file and nearest-existing-parent rules, and the scratch folder.
2. **`validate-backfill-drafts.js validate`** checks the `.openspec.yaml` canonical form of `backfill/instructions.md` § 6a and the proposal structure, so `/sai-backfill` and Direct Build no longer check them by hand; `openspec-cli-unavailable` keeps its precedence.
3. **`archive-plan.js order`** recomputes the plan and prints the closed `--direct-build-execute` order, with the drafts section of `validate-backfill-drafts.js order --target archive`; `archive-plan.js --help` documents the plan's fields, which `archive/instructions.md` no longer restates.
4. **`archive-plan.js footer --amend`** amends the local commit itself when the closing line is missing, moved, or joined by another `Closes` line, re-checks it, and answers `present`, `amended`, or `failed`.
5. **The `explore-slice@1` run view derives `publish_pr_as_draft` and `pending_other`**, so the publication reads the request state instead of computing it from `branch_strategy` and `pending`.

Each tool documents its contract in `--help`, with an example a test passes through the tool.

## Alternatives Considered

- **Keep the sequences in the card.** Rejected: the card is always loaded on both callers, and a prose computation is redone, and can be redone differently, on every run.
- **One general "direct build helper" tool.** Rejected: each sequence already belongs to a tool that owns its data (the document, the drafts, the plan, the slice set).

## Consequences

- The card shrinks from 66.2k to about 23k characters and names the tools at their points of use.
- `footer` is no longer read-only: with `--amend` it runs `git commit --amend --only`, in the coordinator's shell, between guard windows.
- The `direct-build-run@1` machine drops its unused `step-2`, left empty when the Direct Build functional review was removed.

## Provenance

Change `explore-direct-build-card-pruning`, decisions D17, D32, D38 (amendment), D39, D40, D44, and D29.
