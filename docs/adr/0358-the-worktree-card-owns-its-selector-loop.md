# ADR 0358: The worktree card owns its selector loop; `instructions.md` retires

<!-- adr-index: refs 0142, refs 0356 -->

## Status

Accepted. Refs ADR 0142, whose wrapper → card extension point is kept (both wrappers still fetch `sai/commands/worktree/body.md` unchanged), and ADR 0356, which folded the status card's single-loader satellite the same way.

## Context

`sai/commands/worktree/body.md` was a 0.9k `<TASK>` shell whose only work was to fetch `sai/commands/worktree/instructions.md` (5.9k) on every run. No other file loaded `instructions.md`, so the split bought no deferred load, only an indirection. The shell's "User's request: the wrapper's `arguments_value`" contradicted the step file's "`$ARGUMENTS` carries nothing and is ignored", and its chat-language line named a worker dispatch the command never makes. `tool-resolution.md` sat behind a `Fetch?` "at this read" whose condition always held, since `/sai-worktree` is an outer command and always runs the chat-language read. The step file restated what the tool help, `remember.md` § Closed-choice prompts, `tool-resolution.md`, and `safe-operations` already carry.

## Decision

- `sai/commands/worktree/body.md` is the one card: its heading, the header loads, `## Goal` (objective, completion when the user picks `Exit`, no OpenSpec prerequisite, `arguments_value` ignored, mutation scope), `## The worktree tool` (invocation shape and the three exit rules), and `## Step 1`–`## Step 4` with every user literal, confirmation, `--force` rerun, and return rule.
- It fetches `sai/policies/tool-resolution.md` unconditionally among its header loads, so the policy arrives in the first `fetch.js` batch.
- `sai/commands/worktree/instructions.md` is deleted. The manifest retirement `retired-worktree-instructions` removes installed copies on both harnesses, recognized by the hash of every committed version.
- Restatements of the tool help, `remember.md`, `tool-resolution.md`, and `safe-operations` leave the card; a clean target's pick is the confirmation of its removal.
- Delete keeps `remove` then `delete-branch`; `destroy` stays `/sai-explore`'s and the card does not name it.

## Alternatives Considered

- Keep the split and trim both files: keeps a 0.9k shell, its `<TASK>` frame, and the hand-off between files.
- Keep a `Fetch?` for `tool-resolution.md` at the tool step: both conditions hold on every run, so it only adds a call.
- Delete with `destroy` after both confirmations: it forces past the unmerged check and reorders the questions.

## Consequences

A `/sai-worktree` run through the chat-language read loads about 2.3k less (41.2k → 38.9k on Claude Code with the `fetch` skill; Load tree 17.6k / 36.3k → 25.8k / 34.0k, now counting `tool-resolution.md` as always loaded) with one `fetch.js` call and one Read turn fewer. The user sees the same inventory, selector, questions, confirmations, reports, and return rules. `/sai-explore` is unaffected.

## Provenance

Change `sai-worktree-prompt-standard`, decisions "WT.1 — The card owns the selector loop; `instructions.md` folds into `body.md` and retires", "WT.2 — The card fetches `tool-resolution.md` unconditionally; the \"at this read\" `Fetch?` goes", "WT.3 — The card keeps only what `--help`, `remember.md`, `tool-resolution.md`, and `safe-operations` do not carry", and "WT.5 — Delete keeps `remove` then `delete-branch`; `destroy` stays `/sai-explore`'s and the card does not name it".
