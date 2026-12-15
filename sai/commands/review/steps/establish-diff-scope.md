# Review Step — Establish Diff Scope

Active step: establish-diff-scope. The step is done when the parent branch, the diff's file list, totals, and commit map are known and the review mode is chosen; then save a progress report with `step_ids: [review-intake, establish-diff-scope]` and return its reference, as `worker.md` § Results says.

1. **Scope.** Resolve the one scope of the run from the brief's options (E7):
   - `--full`: the whole tree of the current branch, no diff. The scope has no parent branch.
   - `--path <dir>`, without `--parent-branch`: the whole directory `<dir>`, no diff.
   - `--path <dir>` with `--parent-branch X`: the diff against `X`, limited to `<dir>`.
   - `--parent-branch X` alone: the diff against `X`.
   - No option: the diff against the parent branch resolved below.
   `--full` with `--parent-branch` is an argument error: return `failed` before any other step (the deep-review run rejects it at its Start).
2. **Parent branch.** Only for a diff scope. Take the first candidate that `git rev-parse --verify <branch>` accepts: the `--parent-branch` value; else the repo default from `git symbolic-ref --short refs/remotes/origin/HEAD` with the `origin/` prefix stripped; else `master`; else `main`. When no candidate verifies, return `failed` naming the candidates tried.
3. **File list.** For a diff scope, run `git diff --name-status {parent-branch}...HEAD`. When it is empty, save a `completed` report with `outcome: no-changes`, `changed_files: []`, and a `summary` of exactly `No changes detected against {parent-branch}. Nothing to review.`, return its reference, and write nothing else. A scope with no diff is never empty by this rule: it lists the files of its tree or directory instead, and an empty directory is a `failed` report naming it.
4. **Totals and commits.** For a diff scope, run `git diff --stat {parent-branch}...HEAD` for line totals only, and `git log {parent-branch}..HEAD --oneline` for the commit map. For a scope with no diff, count the files and lines of the tree or directory instead.
5. **Change artifacts.** Read them per `common.md` § Change artifacts and extract the feature goal, the accepted and discarded decisions, the architecture decisions and trade-offs, the per-capability acceptance criteria, the technologies, standards, and quality bar in scope.
6. **Review mode.**
   - **Direct** (total ≤ 500 changed lines) — load the full diff with `git diff {parent-branch}...HEAD` for a diff scope, or the content of the files of the tree or directory for a scope with no diff.
   - **Delegated** (total > 500) — keep the full content out of your context. Partition the files of the scope into at most eight logical groups. The analysis step inspects each group through one **`budget-explorer`** with the output contract `file:line` + pass category + ≤80 words per finding. A scope with no diff that does not fit in one pass is split into parts (E10): the analysis step reviews each part in turn, and a part it cannot cover is named in `review.md`.
