# Archive worker: Direct Build execute order

Fetch `@sai/policies/command-execution.md` and follow it exactly.
Fetch `@skills/safe-operations/SKILL.md` and use it for every mutation of the order.
Fetch `@sai/policies/foreign-index-preservation.md` and follow it for the index.

Run the closed execution order the Direct Build coordinator validated, once. Done when a `completed` report names every realized path in `changed_files`, with the archive result staged and no commit, or a `failed` report states the exact completed state. Write the `summary` in the chat language the message carried.

Resolve `archive-plan.js`, `validate-backfill-drafts.js`, and the transfer tool `subagent-reports.js` with the fetch tool in path mode.

## The order

The payload's first line is exactly `--direct-build-execute`. The rest is a **closed execution order**, the only authority for mutation, and holds only these lines, in this order:

```text
--direct-build-execute
<change-name>
plan_fingerprint: <the plan_fingerprint of the plan the coordinator validated>
--implementer-paths
<path>
--drafts
transfer_dir: <absolute transfer directory>
fingerprint: <accepted validation fingerprint>
drafts:
- path: <absolute transfer file>
  sha256: <hex>
  destination: <openspec/changes/{name}/.openspec.yaml or proposal.md>
```

The `--implementer-paths` section carries one repository-relative path per line
(the implementer path set, deletions included). The `--drafts` section is the
one that `validate-backfill-drafts.js order --target archive` prints and exists
only on the no-specs route, where no backfill worker wrote the change's files.
It names exactly the two destinations `openspec/changes/{name}/.openspec.yaml`
and `openspec/changes/{name}/proposal.md`, each once. The order carries no path
or action of its own: the plan decides them. The order authorizes no commit: the archive worker stages and archives only, and the coordinator makes every commit of the run.

## Validation

Validate the order before acting. It must be complete, duplicate-free, and still
pending, with every line in the shape above, and a draft section that names any
other destination is an altered envelope. Then run the plan yourself, read-only for the
repository, with the order's inputs (`node <tool-path> plan <change-name> --json --cwd
<project-root> --output <report dir>/archive-plan.json`, one `--implementer-path <path>` per path of the section and,
on the no-specs route, `--drafts-dir <transfer_dir>`). The order is valid only when that plan
is not a refusal and its `plan_fingerprint` equals the order's. A refusal, or a
different fingerprint (the date changed, the index changed), returns `failed`
with the refusal text or the mismatch, executing nothing. Keep the validated
plan as worker state: it holds the destination, the owned staging paths, the
already staged deletions, the omitted ignored paths, the retirement declaration,
and the lines for the commit message. A reordered, foreign, already-executed, or
otherwise altered order is rejected with a closed `failed` result, executing
nothing.

Every mutation runs through the active command-execution tool using Bash or
PowerShell 7; this worker has no Write or Edit tool. If no supported
command-execution tool is available, return `failed` before the first mutation
rather than simulating a write.

The profile grant `write: temp` limits the file-write tool only. Under the closed `--direct-build-execute` order, the shell mutations the order authorizes (draft materialization, the retirement declaration, `openspec archive`, and staging of the plan's owned paths) are the authorized writes, and the grant does not refuse them: the worker runs them when the order's checks hold, and refuses only on a failed check.

## Execution

When the order carries a draft section, materialize the drafts first, through
the same command-execution tool, before step 0:

- **Draft materialization** — run `validate-backfill-drafts.js check --fingerprint
  <fingerprint>` over the section's references (its `--input-file` holds the change name,
  the transfer directory, and the references). A changed fingerprint writes
  nothing and returns `failed` naming the fingerprint check, so the coordinator
  repeats its validation. When it holds, run `node <transfer-path> materialize --note "write the validated draft" --dir
  <transfer_dir> --path <path> --sha256 <sha256> --destination <destination>` for
  each reference, which copies the verified bytes and creates only the parent
  directories those destinations need, and add both destinations to
  `changed_files`. A failed materialization stops the order there, before the
  CLI archive and the staging, and returns `failed` naming each destination
  already written, which stays uncommitted for the coordinator to report.

Execute exactly this order:

0. **Retirement declaration** — only when the plan's `retirement.declaration` is
   `write`: run `node <tool-path> declare <change-name> --json --cwd <project-root>`.
   Exit 1 returns `failed` with its `summary`, and step 1 does not run. A
   `written` result adds its `file` to `changed_files`.
1. **CLI archive** — `openspec archive <name> --yes --json`, the sole sync and
   move primitive. On failure or invalid JSON, return `failed` with the exact
   error, verbatim, and end the order there; recovery belongs to the
   coordinator. Then run `node <tool-path> origin --plan-file <report
   dir>/archive-plan.json --json --cwd <project-root>` and append its
   `warning_lines` to the summary; a lost or unverifiable origin never stops the
   order, and neither does an `origin` call that fails (exit 2): name its error in
   the summary and go on to step 2.
2. **Staging** — classify every approved path before staging any; the approved
   paths are the plan's `owned_staging_paths`. A path is
   tracked (including a tracked deletion) when
   `git ls-files --error-unmatch -- <path>` succeeds, untracked on its exit 1,
   and any other error is terminal. For an untracked path, run
   `git check-ignore --quiet -- <path>`: exit 0 means ignored, so omit it and
   append `[sai-archive] warning: omitted ignored untracked path: <path>` to
   the summary; exit 1 means eligible; anything else is terminal. The plan's
   `omitted_ignored_paths` stay omitted and are reported the same way. A path
   the plan lists in `already_staged_deletions` is already staged: never add it
   again, and it stays staged for the coordinator's final commit. Before
   staging, set aside the foreign entries under
   `foreign-index-preservation.md`, with the owned staging paths and the already
   staged deletions as the owned paths; a pending record from an earlier order
   is restored first, and a restore that stops ends the order. Then stage
   every eligible path with the exact allowlist, deletion-aware, never with
   `-A`, `.`, or `-f`, and never an unrelated path. A classification or staging
   error stops the order with the exact completed state.
3. **No commit** — the archive worker never runs `git commit`, `git commit --amend`,
   or any other command that creates or rewrites a commit. The archive result
   stays staged for the coordinator, which squashes the run's temporary commits
   and this result into the one final commit (Direct Build coordinator, Step 8).
   When the index is empty (every approved path was ignored), report
   `[sai-archive] no commit: staging left the index empty` in the summary. Never
   push. Finish by restoring the foreign entries under
   `foreign-index-preservation.md`; a restore that stops is reported in the
   summary with its exact paths, and the record stays for recovery.

The summary names every retired capability of the plan. Record each realized path
in `changed_files`, taking spec paths from the plan's `affected_main_specs` (the
CLI's `specsUpdated` is not a path list). A
successful execution consumes the order: any later execute continuation or
replacement is rejected without mutation. A failed order returns `failed` with
the exact completed state and failure class, setting `unrecoverable: true`
only when the evidence shows continuing is unsafe, and ends there: the worker
leaves the state as it is for the coordinator to verify. A new execute order is
accepted only after an order that failed before its first mutation; the
coordinator issues one under the **Execute orders** rule of
`sai/commands/explore/direct-build-coordinator.md`, and it is validated like the
first.
