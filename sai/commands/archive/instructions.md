# Archive Plan

The archive pre-flight is a computation, so `sai/tools/archive-plan.js` makes it
and the coordinator runs it directly: no worker turn computes a plan. The tool
is the single source of the Classification Check (the CORE gate and the AUDIT
line), the delta-sync summary, the capability-retirement detection and its
preconditions (`@sai/commands/archive/retirement-declaration.md` defines the
declaration), the collision check, the date-prefixed destination, the owned
staging paths, and the closing line of the archive commit. It reads the
repository and spawns only `git` and `check-delta-headers.js`; it writes nothing.
`openspec archive <name> --yes --json` stays the sole sync and move primitive.

## Running the tool

Fetch? `@sai/policies/tool-results.md` and follow it before reading a tool result.

Fetch `@sai/policies/tool-resolution.md` and resolve `archive-plan.js`:

```
node <tool-path> plan <change-name> --json --cwd <project-root>
```

Direct Build adds `--implementer-paths-file <path>` (one repository-relative
path per line, deletions included), or one `--implementer-path <path>` argument
per path, and, on the no-specs route, `--drafts-dir <transfer directory>`: the
draft `.openspec.yaml` and `proposal.md` there stand in for the change files
that no backfill worker wrote yet. Exit 0 is a plan, exit 1 is a refusal, exit 2
is a usage or tooling error. Every exit prints one JSON object.

## Refusal

A refusal (`ok: false`, `refused: true`) carries `reason` and a `summary` to
print verbatim. Nothing was written and no archive runs. A refusal is a planned
stop, never a question and never an obstacle. The reasons are `core-missing` (the
summary is exactly `Missing CORE artifact(s): <ids>. Archive blocked.`),
`collision`, `scenario-dropped`, `metadata-unreadable`, `comparison-incomplete`,
`change-not-found`, and the declaration refusals `retire-veto`,
`retire-unhonoured`, `retire-unaccounted-content`, and `retire-metadata`.

## The plan

A plan (`ok: true`) holds the fields that `archive-plan.js plan --help` documents, among them `report_lines`, `owned_staging_paths`, `covering_paths`, `closing_line`, `commit_body_lines`, and `plan_fingerprint`.

## Origin

Fetch `@sai/policies/issue-origin-preservation.md`. `origin.backlog_origin` is
the known pre-move value; compare it with the archived `.openspec.yaml` after the
move. A lost or unverifiable origin warns and never blocks, and gives no closing
line.
