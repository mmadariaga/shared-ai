# `/sai-build` archive step

Loaded by `sai/commands/build/coordinator.md` § Close only when the run's archive answer is `yes`. It runs once, after the telemetry step and before publication, and is done when one outcome of § Outcome for the closing report holds. It asks nothing and never pushes: the push stays with publication. It does not load `sai/commands/archive/coordinator.md`, which does both.

Every `archive-plan.js` and `temp-root.js` call is the tool in `sai/tools/`, resolved per `tool-resolution.md`; its `--help` holds each subcommand's contract. A failure here never stops the build: the build stays completed, publication continues, and the closing report carries the error (E6, E11).

## Preconditions

1. **Completed build with no pending findings.** `finalize` answered `committed`, `existing`, or `empty` (a rerun of an already built change, E9), and `pending-findings.md` in the build directory is absent or holds no entry. With any entry, the outcome is **Skipped** (E5).
2. **Change still active.** When a resumed session finds `openspec/changes/{name}/` gone and its archived directory present, this step already moved the change: do not run the steps again. The outcome is **Archived** when the archive paths are committed, otherwise **Moved, not committed** (E8).

## Steps

A stop goes to step 6, then step 7, with the outcome that the location of the change gives: **Not moved** while `openspec/changes/{name}/` exists, **Moved, not committed** once it is gone. An exit 2 of a tool is a stop like an exit 1.

1. **Plan.** Fetch? `@sai/policies/foreign-index-preservation.md` and first restore any pending record as its § Recovery says; a restore that stops is a stop. Create the plan directory with `temp-root.js mkdtemp --harness <claude|opencode> --prefix archive-{name}-`, then run `archive-plan.js plan {name} --json --cwd <project-root> --output <plan file>` with the plan file inside it: the later calls read it after the move, when the change can no longer be planned. A refusal is a stop with its `summary` as the error.
2. **Retirement declaration.** When the plan's `retirement.declaration` is `write`, run `archive-plan.js declare {name} --json --cwd <project-root>`. A refusal is a stop with its `summary` as the error.
3. **CLI archive.** Run `openspec archive {name} --yes --json` and parse the JSON. A failure or invalid JSON is a stop with the exact error. Dispatch no delta spec fix (I7).
4. **Set aside the staged work.** Apply § Rule, steps 1 to 3, of `foreign-index-preservation.md`, with the plan's `owned_staging_paths` and `already_staged_deletions` as the owned paths.
5. **Commit.** Fetch? `@sai/commands/archive/archive-commit-gate.instructions.md` and apply only its § Archive paths and § Create a new commit, without its skip rule and selector: the archive answer already authorizes this one new local commit on top of the build commit. Never amend, and never pass `--no-verify`. A failed `origin` call is a warning, not a stop. A commit that fails is a stop, with no retry. That section points to the archive card for its worker; do this instead:
   - **Guard window.** After the staging, Fetch? `@sai/policies/no-commit-guard.md`, take a `snapshot`, and hold its SHA as `guard_base`. Run `verify` once the worker's report is in and **before** the commit, so the window never covers this step's own commit.
   - **Worker.** Fetch? `@sai/orchestration/workers/bindings/archive-worker.md`, open the worker's report directory per `subagent-coordinator.md` § Directory and expected file, and create one `sai-archive-worker` through the binding. Receive its report with `--command archive`, then dispose it. When its attempts are spent, stop without escalating to the user.
6. **Restore the staged work.** Whether the commit ran or not, restore the entries step 4 set aside as § Rule, steps 4 and 5, of `foreign-index-preservation.md` say. A restore that stops keeps its record and becomes a warning with its exact paths; it does not change the outcome.
7. **Remove the plan directory** with `temp-root.js remove --harness <claude|opencode> --dir <plan directory>`.

## Outcome for the closing report

- **Archived.** The change moved and its archive commit exists, or `stage` answered `empty` because the project ignores the archive paths (add its `notice`). Say that the change was archived and that `/sai-deep-review` can no longer review it, and give no `/sai-archive` hint. When publication is skipped or fails, the archive commit stays local and `/to-pr` publishes it (E7).
- **Moved, not committed** (E11). `/sai-archive {name}` can no longer find the change. Give the error, list the uncommitted archive paths (the removed `openspec/changes/{name}/`, the plan's `archive_destination`, and its `affected_main_specs`), and tell the user to commit only them, in place of the `/sai-archive` hint. Say also that `/sai-deep-review` can no longer review the change.
- **Not moved** (E6). Give the error, the paths under `openspec/` this step left uncommitted (the `.openspec.yaml` that step 2 wrote, any main spec the CLI wrote), and the hint `/sai-archive {name}`.
- **Skipped** (E5). Give the reason, naming the pending findings, and the hint `/sai-archive {name}`.
