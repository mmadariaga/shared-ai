# ADR 0380: Published relations live inside `## Change`, and every reference key takes URLs

<!-- adr-index: amends 0378 -->

## Status

Accepted. Amends ADR 0378 in two points: `Depends on:` and `Blocked by:` accept issue URLs, and the set's publication writes its relations as `## Change` lines. Every other rule of ADR 0378 stands.

## Context

Publication appended `Parent:`, `Child:` and `Depends on: <url>` lines after the description of each issue, so they fell inside `## Change`. The importer reads that section strictly: `Parent` and `Child` were unknown keys, and a second `Depends on` line repeated a key. The importer then refused every published part, and `/sai-plan` could not start from the published issue. ADR 0378 also refused a URL on `Depends on:`, so a part could not name an issue outside its set there, and publication could only write names.

## Decision

1. `## Change` accepts `Parent:` (one change name or issue URL) and `Child:` (comma-separated change names or issue URLs, each once). Both are informative: the recorded relation is the set's marker.
2. `Depends on:` and `Blocked by:` accept change names and issue URLs, comma-separated. A URL is preferred. Each key appears once in the section, and a repeated value, an unknown key, or the document's own `Backlog origin:` is refused.
3. A URL on `Depends on:` that is the `Backlog origin:` of another document of the set is that document's name. Any other URL is an external reference: its state is read, a delivered one is removed as a delivered name is, and it never raises a missing dependency or a cycle.
4. Publication writes every relation inside the `## Change` list, with URLs in all four keys, and the sai-backlog-slices marker stays after the section. Each `Depends on:` name the marker records becomes its issue URL; every other value is kept as written. A parent without `## Change` gets no relation line, and the marker alone records its relation.
5. Publication checks each body with the importer's check before the first creation, with the names the bodies will carry, and again before the first relation is written, with the issue URLs. A failed check creates nothing, or writes no link and is reported.

## Alternatives Considered

- **Stripping the generated lines on import.** It would let a misspelled key or a repeated key drop a dependency silently, and the validator must not ignore content. Rejected.
- **A `## Links` section.** It invites unrelated content into the change document. Rejected.
- **Repeatable keys.** Each key holds comma-separated values, so a repeated key adds nothing. Rejected.

## Consequences

- The start gate of `/sai-plan` and `/sai-direct-build` still reads `Blocked by:` only; reading `Depends on:` at start is a separate change.
- A name whose issue the set does not record stays a name in the published body, because publication has no URL for it.
- Published issues with repeated keys from before this record need a manual edit before import.

## Provenance

Change `published-relations-pass-import`, issue 854.
