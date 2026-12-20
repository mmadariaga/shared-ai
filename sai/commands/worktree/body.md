# `/sai-worktree`

Before you send the user to another command because a precondition looks unmet, Fetch? `@sai/policies/verified-precondition-handback.md` and follow it.
Fetch `@sai/policies/public-chat.md` and follow it exactly.

**Chat language.** Before the first explanatory message, Fetch `@sai/policies/chat-language.md` and apply it.

When a run stops on an error or an unexpected condition, Fetch? `@sai/policies/obstacle-escalation.md` and close the stop with its § Escalate to the user.

Fetch `@skills/safe-operations/SKILL.md` and use it.
Fetch `@sai/policies/tool-resolution.md`
Fetch `@sai/policies/remember.md`

## Goal

Let the user manage the repository's linked git worktrees from a selector loop: render the inventory, offer Create / Delete / Exit, run the chosen action through `sai/tools/worktree.js`, then render and offer again. The run is done when the user picks `Exit`. The command has no OpenSpec prerequisite, and the wrapper's `arguments_value` is ignored.

`worktree.js` makes every decision (the free slot, the branch, the refname, the dirty and unmerged checks); you present its results and collect the user's answers. Every mutation is the tool's and follows a user-selected action, with two exceptions: the inventory's `git worktree prune`, which clears bookkeeping for worktrees whose directories are already gone, and the best-effort CodeGraph index of a new worktree.

Every closed-choice question follows the five-element anatomy of `@sai/policies/question-context.md`. A free-text reply is accepted only where a step names it; any other reply that matches no option is rejected and the question asked again.

## The worktree tool

Run every call as:

```
node <tool-path> <sub-command> [arguments] --json --cwd <invoking-directory>
```

Each sub-command's `--help` gives its result fields and refusal reasons. Show tool output verbatim.

- **Exit 0**: success; the JSON payload describes it.
- **Exit 1**: the tool refused and nothing was mutated. Show its `message` and return to Step 1. The refusal is final: use `--force` only where a step names it, after the user's confirmation.
- **Exit 2**: a usage or git failure on stderr. Show it and return to Step 1.

When a payload does not parse, say so and return to Step 1.

## Step 1 — Render the inventory

Run `inventory`. Render each entry of `worktrees` as `name — path — branch`, or `name — path` when `detached` is true. Mark `isMain: true` as **main** and `isCurrent: true` as **current**; an entry that is both carries both markers.

## Step 2 — Selector

Offer exactly `Create`, `Delete`, `Exit`, in that order, on every render (`Delete` stays even when nothing is deletable). `Create` runs Step 3, `Delete` runs Step 4, and `Exit` ends the command. Every outcome of Create or Delete (completed, declined, refused, failed) returns to Step 1.

## Step 3 — Create

1. Offer the inventory's `proposedName` as the one listed option; a free-text reply is the custom name.
2. Run `create` with no argument for the proposal, or with the custom name.
3. On exit 0, report the payload's `name`, `path`, and `branch`.
4. Print the payload's `indexAnnouncement` verbatim as the single pre-announcement line, then run `index <path>` with the created `path`, then print its `indexing.message` as the single one-line result notice, whatever its `status`. The pass never fails Create: on any outcome, including exit 2, print the one line and keep the worktree.

## Step 4 — Delete

1. The deletable targets are the entries with `deletable: true`. With none, say so and return to Step 1.
2. Offer one option per target, labelled `name (path, branch)` or `name (path, detached)`.
3. Run `remove <path>`. Picking a clean target is the confirmation of its removal.
   - Exit 1 with `reason: "dirty"`: show `statusLines` (what would be lost) and ask **"Remove it anyway and lose these changes?"** (`yes` / `no`). Only `yes` runs `remove <path> --force`; `no` returns to Step 1.
4. When the successful payload reports `branchDeletionApplicable: true`, ask separately **"Delete branch `<branch>`?"** (`yes` / `no`). `no` keeps the branch.
5. On `yes`, run `delete-branch <branch>`:
   - Exit 1 with `reason: "unmerged"`: show the `message` about the unmerged commits and ask for a further `yes` / `no`; only `yes` runs `delete-branch <branch> --force`.
   - Exit 1 with `reason: "merge-check-skipped"`: ask the branch question again, stating that the main worktree is detached, so the merge check could not run; `yes` runs `delete-branch <branch> --force`.
