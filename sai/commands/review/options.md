# Review Options

The options the review card accepts after the change name. Any other token that starts with `--` is unknown.

- `--full` — review the whole tree of the current branch, with no diff.
- `--path <dir>` — review that directory, with no diff; with `--parent-branch`, review the diff against that branch limited to `<dir>`.
- `--parent-branch <branch>` — the branch the diff is taken against. Default: detected per `steps/establish-diff-scope.md`. Not combined with `--full`.

The review, the triage, and the audits of one run share the scope these options define. It is unattended: it asks nothing between change resolution and its close.

The parent branch is passed only as `--parent-branch <branch>`; a second positional value is rejected.
