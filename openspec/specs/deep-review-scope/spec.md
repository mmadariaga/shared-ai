# deep-review-scope Specification

## Purpose

TBD - created by archiving change deep-review-uniform-scope. Update Purpose after archive.

## Requirements

### Requirement: One scope for the review, the triage, and the audits

`/sai-deep-review` SHALL resolve one scope for the whole run from its options. `--full` SHALL be the whole tree of the current branch with no diff. `--path <dir>` without `--parent-branch` SHALL be the whole directory `<dir>` with no diff. `--path <dir>` with `--parent-branch <branch>` SHALL be the diff against that branch limited to `<dir>`. `--parent-branch <branch>` alone SHALL be the diff against that branch. With none of these options the scope SHALL be the diff against the parent branch the run resolves. `invocation.js deep-review` SHALL resolve the parent branch of a diff scope once at Start and hand it as `--parent-branch` to the review and to every audit, so no worker detects its own. The review, the triage, and the audits SHALL all use that scope.

#### Scenario: Full scope covers the whole tree

- **WHEN** `/sai-deep-review {name} --full` runs on a branch with changes
- **THEN** the review, the triage, and the audits all cover the whole tree of the current branch and no diff is taken

#### Scenario: Path with parent branch limits the diff

- **WHEN** `/sai-deep-review {name} --path src --parent-branch main` runs
- **THEN** the review, the triage, and the audits cover only the diff against `main` under `src`

### Requirement: --full together with --parent-branch is an argument error

`/sai-deep-review` SHALL reject `--full` together with `--parent-branch`, in either order and in either form, at Start before any dispatch. It SHALL print `Cannot start /sai-deep-review: --full takes no --parent-branch.` and write nothing.

#### Scenario: Full with parent branch stops at Start

- **WHEN** `/sai-deep-review {name} --full --parent-branch main` runs
- **THEN** the run prints the argument error, starts no segment, and writes nothing

### Requirement: The empty-diff stop applies only to a diff scope

The `outcome: no-changes` of the review segment SHALL occur only for a diff scope with no changed files. A scope with no diff, `--full` or `--path` without `--parent-branch`, SHALL never yield that outcome: the review lists the files of the tree or directory instead. An empty directory SHALL be a failed review that names it.

#### Scenario: Full scope is never reported as no changes

- **WHEN** `/sai-deep-review {name} --full` runs on a tree that has no changes against any parent branch
- **THEN** the review segment reviews the tree and the run does not end with `outcome: no-changes`

### Requirement: A scope with no diff is reviewed in parts

When a scope with no diff does not fit in one pass of the review worker, the review SHALL split it into parts until the whole scope is covered. When a part stays unreviewed after that, the review SHALL name the part and its reason in `review.md`.

#### Scenario: A part that fails is named in review.md

- **WHEN** one part of a `--full` scope fails its pass after the split
- **THEN** `review.md` names that part as unreviewed with its reason

### Requirement: The review report states its scope

`review.md` SHALL carry a `**Scope:**` line that states the scope of the run: the diff against the parent branch, the diff limited to a directory, the whole tree of the branch, or the directory with no diff.

#### Scenario: Scope line for a full review

- **WHEN** the review segment of `/sai-deep-review {name} --full` writes `review.md`
- **THEN** the `**Scope:**` line names the whole tree of the branch
