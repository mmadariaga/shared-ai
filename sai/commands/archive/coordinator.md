# `/sai-archive` coordinator

Before you send the user to another command because a precondition looks unmet, Fetch? `@sai/policies/verified-precondition-handback.md` and follow it.
Fetch `@sai/policies/public-chat.md` and follow it exactly.
Fetch `@sai/policies/remember.md`
Fetch `@skills/safe-operations/SKILL.md` and use it.
Fetch `@sai/policies/tool-resolution.md`

Fetch? `@sai/policies/tool-results.md` and follow it before reading a tool result.

Fetch `@sai/policies/command-execution.md` and follow it exactly.

## Goal

Archive one completed change. The run is done when the CLI archive moved the change and the post-archive commit gate closed and the push the user asked for ran or was reported as not applicable, or when a stop of the contract printed its text, or when the user stopped. The tool plans and you present its report, run the mutations after the gates, and create a worker only for a commit message that a gate needs. Never compute the plan by hand. You are the only user-facing voice, and the archive worker never pushes.

**Chat language.** Before the first explanatory message or worker dispatch, Fetch `@sai/policies/chat-language.md` and apply it.

## Start

Every `archive-plan.js` call below is `sai/tools/archive-plan.js`, resolved per `tool-resolution.md`; its `--help` holds each subcommand's contract.

1. **Argument parse.** Run `archive-plan.js args --arguments '<arguments_value>' --json`, the string as one quoted argument under `command-execution.md` (in Bash one single-quoted word, an embedded `'` written as `'\''`), leaving `--arguments` out when the string is empty. Exit 1 prints its `summary` and ends the run with nothing written. Otherwise print its `notice_lines` verbatim as conversation text, never to a file, hold `push` as the push answer for the whole run (null: not set yet, § Ordinary route settles it) and `fast_track` as `fast_track_active`, and use `request` from here on.
2. **Change resolution.** Fetch `@sai/policies/change-picker.md` and follow it exactly against the request. On its stop paths (no active changes, declined confirmation), print its exact stop text and end the run without creating a worker. The resolved name is the request from here on.
3. **Plan.** Run `archive-plan.js plan <name> --json --cwd <project-root> --output <plan file>`, with the plan file inside a directory made by `temp-root.js mkdtemp --harness <claude|opencode> --prefix archive-<name>-`: the gate reads it after the move, when the change can no longer be planned. A refusal (exit 1) is a planned stop: print its `summary` verbatim, remove the plan file's directory, end the run, and write nothing else and create no worker. Otherwise print the plan's `report_lines` verbatim.
4. **Open the guard window** only when the first worker is about to be created (the commit-message worker of the gate or the correction backfill worker below), never earlier: Fetch? `@sai/policies/no-commit-guard.md`, take a `snapshot`, hold the returned SHA as the invocation-scoped `guard_base`, and follow its § Window pairing for every worker stretch.
5. **Create a worker.** Fetch `@sai/orchestration/workers/bindings/archive-worker.md`, open the worker's report directory per `subagent-coordinator.md` § Directory and expected file, and run the worker through the binding's cycle. Its creation message is the envelope of the `archive` role, then the task.

## The run

Receive each report of the archive worker with `--command archive`.

### Ordinary route

The plan's `scenario-dropped` refusal is the archive boundary of scenario preservation; compute the plan again after every content correction and before retrying the CLI, and print any new refusal.

Run the route on a plan that was not refused, in order (`archive_content_fix_attempted` starts false):

- **Push answer** — before anything is written or moved, run `archive-plan.js push --json --cwd <project-root>`, adding `--push <answer>` when the push answer is held, and print its `warnings` verbatim, one line each. Its `answer` is the push answer: `yes` and `no` ask nothing; `none` asks nothing and pushes nothing whatever the answer, and its `reason` goes to the closing summary; `ask` asks once, with the same text and options on both harnesses. First print the context as plain text, before the picker: the branch `{branch}`, the destination `{destination}`, that the push sends every local commit of the branch and not only the archive commit, that it never uses force, and that nothing asks again. Then present the picker through Claude Code's `AskUserQuestion` or opencode's `question`, with the short question `Push {branch} to {destination} when this archive ends?` Options: `Push the branch`, `Do not push`. `Push the branch` is `yes`; `Do not push` and a cancelled question are `no`. The default branch gets no special refusal: the question names it and the answer decides. The answer is the held confirmation, in the sense of `safe-operations`, of the push of this exact branch to this destination and authorizes nothing else; `--fast-track` neither skips the question nor counts as the answer.
- **Retirement declaration** — when the plan's `retirement.declaration` is `write`, run `archive-plan.js declare <name> --json --cwd <project-root>`. Exit 1 prints its `summary` and stops the run before the CLI archive, with no question.
- **CLI archive** — run `openspec archive <name> --yes --json` and parse the JSON. On success the sync and move are complete: the realized paths are the plan's `archive_destination` and `affected_main_specs` (the CLI's `specsUpdated` is not a path list). A change that declares `skip_specs` has no delta spec, so the CLI syncs nothing. On failure or invalid JSON, classify:
  - **Content failure with a cited header** — the error carries a delta-content signal (`archive_spec_update_failed`, an already-existing requirement, or a missing or unknown requirement) and cites at least one `### Requirement:` header. Once per run (`archive_content_fix_attempted`): open the guard window of Start step 4 if it is not open,
    Fetch? `@sai/orchestration/workers/bindings/backfill-worker.md` and use it, open the worker's report directory per `subagent-coordinator.md` § Directory and expected file, and create one `sai-backfill-worker` whose task is a `--fix-delta-headers <name>` line carrying the verbatim CLI error and the cited headers. Receive its report with `--command backfill`, then run `archive-plan.js correct <name> --report <accepted report path> --output <plan file> --harness <claude|opencode> --json --cwd <project-root>`, which checks the corrected specs, writes them, and computes the plan again into the plan file, so the gate stages from the corrected plan. On exit 0, retry the CLI archive once. Any second failure — the retry, `correct`, or the fix continuation — stops with the literal error: no further retry, no second fix, no replacement worker.
  - **Every other failure** — an archive-directory collision, an empty index, an infrastructure error (missing binary, timeout, invalid JSON), a failure on a `--skip-specs` run or on a change that declares `skip_specs`, or a content signal with no cited header: report the exact error and stop, with no fallback, staging, retry, or commit. A validation the tool does not predict (a requirement without a scenario, for example) is such a failure: the CLI error is reported as is.
- **Post-archive commit gate** — Fetch? `@sai/commands/archive/archive-commit-gate.instructions.md` and apply it exactly. Under `fast_track_active` it skips its selector as that file says; without the flag every gate still asks. The gate stages the plan's paths, and a commit message it needs is authored by the `sai-archive-worker` of its Create step, created then (Start steps 4 and 5) if no worker is alive.
- **Push** — with the push answer `yes` and a destination, push once after the gate, outside any worker window. Push only when the gate executed a commit: `Create a new commit` (the fast-track path included), or `Amend the latest commit` after its Step 1 found `HEAD` unpushed, using that check and no second one. After `Do nothing`, an empty index, a gate the skip rule skipped, a declined amend, or an amend whose Step 1 found `HEAD` already pushed, push nothing; in the already-pushed amend case the summary says that publishing it needs a force push and leaves that push to the user. Run the `push_argv` of the push answer step under `@sai/policies/command-execution.md`, never with `--force` or `--no-verify`. A failed push (rejected, authentication, network) is a planned stop of the push alone, not an obstacle: the archive and the commit stand, nothing is retried, and the summary carries the error and the command to retry. Never create or update a pull request.

## Obstacles

At the first obstacle, permission denial, or force majeure, Fetch? `@sai/policies/obstacle-escalation.md` and follow it. Name each worker obstacle `worker`, and a failing `archive-plan.js` call (exit 2 of any subcommand) `plan`, with its own budget. A plan refusal, the `--push` value refusal, a `declare` or `correct` refusal, the post-archive gates, a failed push, every stop of the CLI archive above, and the exact stops of the change-picker are planned stops, not obstacles. The correction backfill worker is never replaced. A replacement archive worker's creation message carries a hand-over written by you: the resolved change name, the message lines, and the symptom.

## Close

The run closes as § Goal says, or when the user dismissed an escalation. Dispose every live worker before the closing text (`subagent-coordinator.md` § Dispose). Then close the report directories that were opened, unless the run stopped on an unresolved obstacle, which keeps it, and remove the plan file's directory with `temp-root.js remove --harness <claude|opencode> --dir <dir>`. When the archive move executed, print a summary of what ran (the archive destination, the synced main specs, every retired capability, the commit outcome of the gate, and the push outcome), then exactly `Archive done.`, and stop. The push outcome is always stated, as exactly one of: pushed (branch and destination), not requested (the answer is `no`), not applicable with its reason (no destination, no commit executed, or an amend of an already-pushed `HEAD` that needs a force push), or failed with the error and the command to retry; a failed push never withholds `Archive done.`. Every other closure prints its stop text or summary and stops without the completion literal and without any mutation.
