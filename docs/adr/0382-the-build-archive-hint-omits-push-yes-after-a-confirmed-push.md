# ADR 0382: The build archive hint omits `--push yes` after a confirmed push

<!-- adr-index: amends 0379, 0235 -->

## Status

Accepted. Amends ADR 0379, Decision 1, for the successful `/sai-build` close: after a confirmed push the printed command is `/sai-archive {name} (--unattended)`, without a push value. Amends ADR 0235, Decision 3, which printed `--push yes` on a confirmed `yes` or `draft` push. The other decisions of ADR 0379 and ADR 0235 stand, including the inert marker and the `--push no` form, which still prints when the push is not confirmed. `/sai-archive` keeps accepting `--push yes|no`.

## Context

ADR 0235 and ADR 0379 print `/sai-archive {name} --push yes (--unattended)` after a build whose push the publication step confirmed. Users who run the command unattended read `--push yes` as redundant: an unattended archive already pushes a branch that has an upstream or is a change branch. In most unattended runs the value therefore lengthens the command without changing the result. It changes the result only when `archive.pushAfterRun` is `no`, or when the branch has no upstream and is not a change branch: there `--push yes` pushes and the unattended default does not.

## Decision

1. After a confirmed push (the publication answer is `yes` or `draft` and the publication step reports the branch pushed), the successful `/sai-build` close prints `/sai-archive {name} (--unattended)`. The close text beside it states once that removing both parentheses runs the archive unattended, which pushes the branch unless `archive.pushAfterRun` is `no` or the branch has no upstream and is not a change branch, and that archive never creates or updates a request.
2. When the push is not confirmed, the close prints `/sai-archive {name} --push no (--unattended)`, as before, and states once that removing both parentheses runs unattended, that `--push no` keeps the branch local, and that archive never creates or updates a request.
3. `/sai-archive` parsing and the push settlement do not change. A copy of the command with no push value lets `/sai-archive` settle the push from `archive.pushAfterRun` or by asking.

## Alternatives Considered

- **Keep `--push yes` after a confirmed push.** Rejected: it is redundant in most unattended runs, and the close keeps an option the user does not need to choose.
- **Keep the command and explain `--push yes` beside it.** Rejected: the explanation adds text to the close and keeps the option visible, which is the cost this decision removes.

## Consequences

The archive hint is shorter after a confirmed push. An attended `/sai-archive` run can ask the push question again after the build already pushed. With `archive.pushAfterRun: no`, the archive commit stays local, also unattended. The build push sets no upstream, so on a branch with no upstream that is not a change branch an unattended archive leaves its commit local, where `--push yes` pushed it; the text beside the command states this condition.

## Provenance

Change `drop-push-yes-from-archive-hint`, decision "Print no `--push` option after a confirmed push, so that the hint is shorter". Backlog origin: issue 863.
