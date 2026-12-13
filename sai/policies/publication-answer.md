# Plan and Build publication answer

Resolve one publication choice before any worker starts so the command can close unattended. Done when the caller can record the choice and, for publication, identify the exact authorized target.

## Resolve the answer

Use the first valid source:

1. The caller's parsed `publish` value. An explicit flag replaces a different recorded choice; report the replacement at close. An equal value needs no notice.
2. The caller's recorded choice, if it belongs to this run and is one of its allowed values. Reuse it without asking again.
3. `pr.publishAfterRun`, read with `project-settings.js get pr.publishAfterRun --json --cwd <project-root>` per `tool-resolution.md`. Print its `warnings` verbatim, one per line. Only `yes` and `no` answer; `ask`, an absent or invalid value, and an unavailable read reach the question.
4. The caller's question, using the same options on both harnesses. Read the target below before asking. Name the branch and remote, and the destination repository and base when resolved. When the remote is null, name the reason it is missing or unresolved. If HEAD is detached, ask nothing, record no answer, and report at close that HEAD is detached. An unreadable branch also leaves the question unasked and the answer unrecorded; report the cause. Cancellation or a missing reply to a presented question is `no`.

## Hold the authorization

For a flag or setting that opts in, read the target when the choice resolves. For the picker, read it before the question and hold that result through the reply. Resolve `to-pr.js` per `tool-resolution.md` and run `target --cwd <project-root>`. With an attached branch and named remote, use the existing read-only `collect`, `resolve`, and `destination` operations of `to-pr.js` to identify the provider, repository, source and base branches, and that remote. The source must still equal the branch named by `target`. Require a single push URL (`git remote get-url --push --all -- <remote>`) matching `destination`'s `pushUrl`. A positive choice without a definite destination authorizes no publication.

Keep `{choice, authorized_target}` in the caller's private run data; `to-pr.js destination --help` defines the target object. Replace the evidence with the new resolution, clearing old evidence for a new answer without a target or a negative answer. A recorded choice reuses only matching saved evidence; a missing or mismatched record grants nothing. An explicit flag authorizes the target of this invocation.

At close, use the caller's operation scope. Pass the held `authorized_target` unchanged to `destination` and to its subsequent queries and publication writes. Resolve the destination as usual, including its base, before applying this check. A changed or unverifiable target skips publication and is reported without asking again. A failed or stopped run, an unanswered escalation, and an absent or negative answer publish nothing. Local commits already authorized by the command proceed independently.
