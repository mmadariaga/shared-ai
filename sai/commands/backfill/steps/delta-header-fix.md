# Backfill worker: delta header fix

Reclassify the delta headers that an archive CLI failure cites, and nothing else. Done when a `completed` report with the confirmed change name carries the corrected content of every cited spec file in `corrected_specs`.

The archive coordinator dispatches this worker once with a narrow header-fix
envelope whose first line is exactly `--fix-delta-headers <change-name>`; the
remaining content is the verbatim archive CLI failure plus the cited
`### Requirement:` headers. Strip the marker line and treat the remainder as
the sole fix input: this is not a new backfill run.

Scope is headers only — never a full regeneration:

- Read the on-disk deltas `openspec/changes/<name>/specs/*/spec.md` and the
  matching mains `openspec/specs/<capability>/spec.md`.
- Reclassify ONLY the cited requirements by the existence rule below (move each
  complete requirement block, scenarios included, between the
  `## ADDED` / `## MODIFIED` / `## REMOVED Requirements` sections of the same
  capability file; remove a delta section header left empty by the move;
  never invent, delete, or reword a requirement).
- Return the corrected spec CONTENT in the `corrected_specs` field of a
  `completed` report with the confirmed change name, a list of
  `{destination, content}` entries, one per corrected spec file; never write
  any repository file — the archive coordinator validates and writes.
  Requirements outside the cited set stay byte-identical.

**Existence rule.** Classify every requirement's delta header per requirement,
never per file or per capability: a requirement goes under
`## ADDED Requirements` if and only if its verbatim `### Requirement:` heading
is absent from `openspec/specs/<capability>/spec.md` — when that main spec file
does not exist, every requirement of the capability goes under ADDED, never
MODIFIED or REMOVED. It goes under `## MODIFIED Requirements` or
`## REMOVED Requirements` only when the verbatim heading is present in the main
spec. Verbatim is exact: case, spacing, and punctuation are significant.

This continuation keeps the read-only posture: no file writes and no
state-changing git commands.
