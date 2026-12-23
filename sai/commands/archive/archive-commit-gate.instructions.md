# Archive Commit Gate

The coordinator-owned post-archive commit gate of `/sai-archive`, applied on
the ordinary route after `openspec archive <name> --yes --json` succeeded.

## Archive paths

The gate stages exactly the **archive paths** of the plan the run holds (the
file `archive-plan.js plan --output` wrote before the CLI archive moved the
change; the tool cannot plan a change that is already archived) with
`archive-plan.js stage --plan-file <plan file> --json --cwd <project-root>`.
Print its `warning_lines` verbatim, one per line. When its `empty` is true,
staging left the index empty: print its `notice` exactly, create no commit,
amend nothing, run no further git mutation, and end the gate.

## Skip rule

Run `git status`. With no changes, skip the gate entirely: no question, no
staging, no commit.

## Selector

Present a closed-choice action selector through the harness-native
option-picker per "Closed-choice prompts" in `sai/policies/remember.md`, with
exactly these options in this order:

1. **Create a new commit (Recommended)**
2. **Amend the latest commit**
3. **Do nothing**

The selection is this invocation's commit authorization: no further
authorization question follows, and no session-scoped grant is offered, set, or
read. Staging starts only after an option is selected.

## Create a new commit

1. Stage the archive paths.
2. Author the message with the `sai-archive-worker`: create it when none is
   alive (the coordinator card's Start steps 4 and 5) and send it the
   `--archive-commit-message` envelope of `sai/commands/archive/worker.md` with
   the plan's `commit_body_lines` and `closing_line`. The worker writes the
   subject and body from the staged diff under `sai/policies/commit-rules.md`,
   the single source of message rules; the body lines and the closing line come
   from the plan, never from the worker.
3. Run `archive-plan.js origin --plan-file <plan file> --json --cwd
   <project-root>` and print its `warning_lines`: a lost or unverifiable origin
   warns and never blocks.
4. Commit with the worker's message (the `summary` of its accepted report)
   passed literally on standard input to `git commit -F -`.

## Amend the latest commit

1. Before any staging, check whether `HEAD` is pushed: run
   `git log '@{push}..HEAD' --oneline`. When `@{push}` does not resolve (no
   upstream), or the output is non-empty, `HEAD` is unpushed. When the output
   is empty, `HEAD` is pushed: print an explicit warning and ask a secondary
   confirmation. A decline ends the gate with nothing staged and nothing
   committed.
2. Stage the archive paths.
3. Read the latest commit message with `git log -1 --format=%B` and add the
   plan's `closing_line` when the message does not already contain it. With no
   missing line, run `git commit --amend --no-edit`. Otherwise run
   `git commit --amend -F -` with the current message plus the missing line
   passed literally on standard input. An amend asks the worker for nothing.

## Do nothing

Stage nothing and commit nothing.

## Fast-track

Under `fast_track_active`, or with `--unattended`, the selector is not shown:
the gate runs **Create a new commit** directly, after the same skip rule. An
unattended run never amends: it creates a new commit.
