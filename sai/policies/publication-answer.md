# Plan and Build publication answer

Resolve one publication choice before any worker starts so the command can close unattended. Done when the caller can record the choice and, for publication, identify the exact authorized target.

## Resolve the answer

Plan uses the first valid source. Build's inspection resolves the same precedence and supplies the pending question.

1. The caller's parsed `publish` value. An explicit flag replaces a different recorded choice; report the replacement at close. An equal value needs no notice.
2. The caller's recorded choice, if it belongs to this run and is one of its allowed values. Reuse it without asking again.
3. `pr.publishAfterRun`, read with `project-settings.js get pr.publishAfterRun --json --cwd <project-root>` per `tool-resolution.md`. Print its `warnings` verbatim, one per line. Only `yes` and `no` answer; `ask`, an absent or invalid value, and an unavailable read reach the question.
4. The caller's question, using the same options on both harnesses. Read the current target below before asking. Name the branch and remote, and the destination repository and base when resolved. When the Start round offers a branch, name both possible sources: the proposed branch (show the type as pending if asked) and the current branch if creation is declined or incomplete. Label current target details as provisional in that case. When the remote or destination is null or unresolved, name the reason. If `branch` is null, ask nothing, record no answer, and report at close that HEAD is detached when detached, otherwise the unreadable-branch cause, with `reason`. Cancellation or a missing reply to a presented question is `no`.

## Hold the authorization

Resolve `to-pr.js` per `tool-resolution.md` and call its read-only `authorization-target` once for a fresh positive flag or setting, or before a needed question; hold the result through the reply. Exception for Plan and Direct Build with a pending branch decision or creation: use the pre-question lookup for display only. For any fresh `yes` (including flag or setting), resolve the exact target once after the branch step on the resulting active branch, before assignment. See its `--help` for the display facts, failure reason and exact authorization. A positive choice with null `authorized_target` grants no publication. Skip the lookup for negative and recorded answers.

Keep `{choice, authorized_target}` in the caller's private run data; `to-pr.js destination --help` defines the target object. Replace the evidence with the new resolution, clearing old evidence for a new answer without a target or a negative answer. A recorded choice reuses only matching saved evidence; a missing or mismatched record grants nothing. An explicit flag authorizes the freshly resolved target of this invocation.

At close, use the caller's operation scope. Pass the held `authorized_target` unchanged to `destination` and to its subsequent queries and publication writes. Resolve the destination as usual, including its base, before applying this check; `destination` still requires the single matching push URL and refuses a changed target. A changed or unverifiable target skips publication and is reported without asking again. A failed or stopped run, an unanswered escalation, and an absent or negative answer publish nothing. Local commits already authorized by the command proceed independently.
