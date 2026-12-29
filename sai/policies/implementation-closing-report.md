# Implementation Closing Report

The single closing-format authority for `/sai-direct-build`, `/sai-plan`, and `/sai-build`. Each command prints this form once, at its terminal close, including failure, cancellation, and interruption. An execution question or a pending recovery choice is a pause, not a close.

Use only results already available from execution: checks, incidents, warnings, affected files, commits, and authorization decisions. Run no verification solely to compose the report. Completion conditions, authorizations, and safety gates stay with each command.

## Shape

The report has two blocks in this order. The last line belongs to `Next step`.

1. **status** opens with the state, exactly one of:
   - `ok`: the command completed and no warning is known.
   - `ok with warnings`: the command completed, and at least one warning is known.
   - `stopped`: the command did not complete, including failure, cancellation, blocking, and an unanswered escalation. The cause comes first, then the warnings.

   Below the state, list the warnings from least to most important. Each warning is one short line with its effect. Name every uncovered part of the work as a warning. Answer overrides (`Answers:`) follow the state and any stop cause.
   With declared out-of-scope fixes, add an `Out-of-scope fixes` block after the warnings, one line per fix with its file, change, and reason, from the run's `declared-fixes.md`, read before its directory is removed. Without fixes, omit the block.
2. **Next step** holds the decision to review, when one exists, and the action. It includes the PR link when a PR exists.

The last line states the state and the action in one sentence:

- `<Command> ok: <action>.`
- `<Command> ok with warnings: <action>.`
- `<Command> stopped: <recovery action>.`

`<Command>` is `Direct build`, `Plan`, or `Build`. The sentence is the closing line; it has nothing after it.

## Warnings

- Always warn about uncovered work. Include other warnings, including tool incidents and telemetry, only when they change the result or need an action from the user. A tool gap named under `tool-source.md` is a warning even when it changes no result and needs no user action: name the tool and the missing information, one line each. Treat stage, test, audit, publication and telemetry reporting instructions as sources of facts, not additional output formats.
- Put the stage reports of `/sai-build` (segment, expert, review) into the warnings and the decision to review. Do not print them as blocks of their own.
- Pending glossary terms and a failed glossary migration are warnings; § Glossary block lists them too.
- Keep the artifacts (`telemetry.md`, the expert report, the review report) as they are. The report names them when the user must open them.

## Glossary block

`/sai-plan` and `/sai-direct-build` print one glossary block after the warnings, and before any `Out-of-scope fixes` block, from the glossary facts its worker reported (`glossary-format.md` § Adding or updating a term). Omit an empty line, and the block when every line is empty:

- **New terms**: each term with its context.
- **Redefined terms**: each term with its context.
- **Created contexts**: each new context file under `docs/glossary/`.
- **Resolved conflicts**: each conflict of `glossary-format.md` § Rules, with the definition that remained.
- **Pending terms**: each term not written, with its reason (a dirty glossary, an ignored `docs/glossary/`, or a failed migration).
- **Failed migration**: its cause, and that the old `GLOSSARY.md` is intact.

## Next step by outcome

- **ok, or ok with warnings, with no PR published:** name the local branch and the local commit, and name `/to-pr` as the command that publishes them. When HEAD is detached or no new commit was made, say so instead of inventing a branch or commit.
- **ok, or ok with warnings, with a PR:** link the PR and ask the user to review it, naming any decision.
- **stopped:** give the recovery command in place of the publication action. For `/sai-direct-build`, separate a fresh restart from a manual command for the remaining work. For `/sai-build` with a failing final verification, name the temporary commits and the retry instruction.
- **Completed `/sai-build`:** say whether the change was archived. An archived change is a result, not a warning: give no `/sai-archive` hint and repeat that `/sai-deep-review` can no longer review it. With the archive answer `yes`, an archive that was skipped or failed is a warning with its reason: the hint stays while the change is active, and once it has moved the uncommitted archive paths and the instruction to commit them take the place of the hint.
- **On completion only:** give the Plan or Build continuation hint before the final sentence, except a Build whose change has moved to the archive. Without a PR, end on the optional `/to-pr` action with the local facts above; with a PR, end on the review action.

## Report content that never appears

The report holds no "Execution details" block and no "What the change does" summary. The PR, the commit, and the stage artifacts carry that information.

## Closing check

Before printing, check that `status` covers all warnings and the last line repeats its state with the action from `Next step`.
