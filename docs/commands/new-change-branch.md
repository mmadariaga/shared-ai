# `/new-change-branch`

## Command function

Creates and switches to a consistently named **local** branch in Claude Code
and opencode, reusing the current discussion. No OpenSpec setup is required.

## Inputs and choices

There are no documented behavior flags. The skill derives the change type,
name, and optional relevant work-item identifier from context, asking only when
information is missing or ambiguous.

- Types: `feat`, `fix`, `docs`, `chore`.
- Names: `<type>/<name_with_underscores>` or `<type>/<id>_<name_with_underscores>`.
  The name becomes lowercase, underscore-separated words; an actual work-item
  identifier is preserved exactly. Existing branches keep their names.
- Base: you always choose a suggested reference or enter one. Suggestions include
  the current branch, a detected parent, and available `main`/`master` references.
  A detected parent is the nearest tip among the 20 most recent first-parent
  commits, a convenience and not proof of historical origin. Just before the
  question, the tool refreshes every remote with `git fetch --prune`, without
  interaction (no terminal prompt and no Git Credential Manager window) and with a 30-second limit per remote, so remote options carry no
  staleness note. When a remote cannot be refreshed, the question still appears
  with the existing references and one warning naming that remote and the
  reason; only that remote's options are marked. A workflow that supplies the
  base skips the question and the fetch. In both
  Claude Code and opencode, suggested options show short names such as `main`
  and `origin/main`, with localized local/remote qualifiers when names coincide.
  Each option still selects its full, exact Git reference. This display change
  applies only to suggested options; free-text input and option order stay unchanged.
  Claude Code shows at most four options per page: with more than four bases, the
  first page carries three bases and a `More` option. A detached HEAD has no
  current-branch option.

## In detail

The skill shows the final branch and base commit before creating it. Your explicit
request and base selection authorize only creation and switching. Cancellation
before creation leaves the repository unchanged.

An occupied name requires a new choice; it is never reused or automatically
suffixed. A missing HEAD or an active merge/rebase blocks the workflow. Staged,
unstaged, and untracked work are preserved. If Git prevents switching, the skill
stops rather than stashing or discarding work.

A display-only `preview` operation formats the same names without Git validation
or branch-existence lookup. It accepts the literal identifier `<id>` for the
pending issue number that backlog publication will create, preserves a known
identifier exactly, and omits the identifier and its separator when none is
given. Git ref validation alone permits angle brackets, so `name` and `create`
reject the `<id>` placeholder before any Git action, and it never becomes a
stored branch name.

A calling workflow can ask the tool to stop on uncommitted changes
(`require_clean`). `/sai-explore` does this for chained per-slice branches only;
the standalone flow keeps its behavior.

Success reports the verified active branch and base SHA. A calling workflow
receives the exact verified SHA from `create`; [`/sai-plan`](sai-plan.md) uses it
as its run base after creating a branch. A failed operation
reports whether creation occurred and which branch remains active. There is no
automatic cleanup or retry, remote tracking, commit, or push. The only remote
operation is the base-list fetch, which changes remote-tracking references
only; its prune removes references of branches deleted on the server, never
local branches.
