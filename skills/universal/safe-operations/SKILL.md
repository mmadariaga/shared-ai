---
name: safe-operations
description: >
  Confirmation rules for destructive, hard-to-reverse, or shared-system actions.
  TRIGGER when: the user mentions dangerous, destructive, or shared-system operations, or when the task involves git push --force, rm -rf, deleting files/branches, or bypassing safety checks
license: MIT
compatibility: opencode, claude
metadata:
  author: Mikel Madariaga
  version: "1.0"
---

Weigh the reversibility and impact of every action. Local, reversible actions (editing files, running tests) go ahead. An action that is hard to reverse, destructive, or visible on a shared system waits for the user's confirmation:

- **Destructive**: deleting files or branches, dropping database tables, `rm -rf`.
- **Hard to reverse**: `git push --force`, `git reset --hard`, amending published commits.
- **Visible to others**: pushing code, commenting on PRs or issues, sending messages, modifying shared infrastructure.

A confirmation the running command already holds for that exact operation counts: an authorization gate the user answered, or a user selection the command defines as pre-authorizing it (such as Direct Build's one local commit, or the no-commit guard's mixed `git reset <guard_base>`). A granting value of the project setting `publication.autoApprove` (`true`) or `pr.publishAfterRun` (`yes`) is such a selection for the publication that key covers, whether it comes from `.sai/settings.jsonc` or from `.sai/settings.local.jsonc`, which overrides it key by key. Ask again only for an operation that confirmation does not name. `--fast-track` is never such a confirmation: it skips a command's own gates, not these. `--unattended` on `/sai-plan`, `/sai-build`, or `/sai-archive` is such a selection for their non-force pushes and for the PR publication of `/sai-plan` and `/sai-build`; it never confirms a force push.

When an obstacle blocks you, resolve its cause or report it and ask how to proceed. Safety checks stay on (no `--no-verify`), and unfamiliar files stay in place, since they may be someone's in-progress work.
