# ADR 0252a: Single-publication backlog origin transport

## Status

Accepted.

## Context

A single `to-backlog` publication in the same session returned the created issue's `issue.url`, but no step persisted it. `to-pr` and the archive plan build the closing line only from `backlog_origin` in the active or archived `.openspec.yaml`, and the origin transport ran only after a completed slice-set publication with a parent/child `correspondence`. A single publication therefore left the issue unlinked, so merging the pull request did not close it.

The backlog action runs after crystallization and before the route selector, when the change directory does not exist. The stored change document is then the only canonical carrier, and explore writes no repository file. The same gap left the archived `.openspec.yaml` without `backlog_origin` in the reported runs.

## Decision

A completed single publication of exactly one stored change document transports its created `issue.url` into that document. The transport verifies the exported reference with `change-document.js verify-file` (because `set-origin` reads its file without a hash), runs `change-document.js set-origin`, validates the returned file, and amends the stored document through the existing `sai-state emit --amend` protocol. The amendment is metadata-only and preserves the route authorization or parked cursor. The spec worker, the backfill instructions § 6a, and the no-specs compose then persist the line as `.openspec.yaml`'s `backlog_origin`; `to-pr` and `archive-plan` keep reading that key.

The single mode requires exactly one stored document. With several, the set mode applies or the action stops; the single mode never chooses one. A same-URL publication changes nothing, a different existing origin is refused without writing, a failed or URL-less publication writes nothing, and a transport that fails after publication stays pending before branch action and route selection. Only creation is transported; an update keeps the origin the document already carries. A set publication keeps `attach-origin` with `correspondence`. A publication with no stored document invents no origin.

Under `publish-stop`, the single transport runs before the publish-and-stop close, so the stored document keeps the origin for a later route.

## Alternatives Considered

- **Write `backlog_origin` directly into the change's `.openspec.yaml` after publication.** Rejected because the change directory does not exist when the backlog action runs and explore writes no repository file.
- **Pass the issue URL as `closing_line` from the build publication.** Rejected because it adds no persistence: the URL must be stored before the build, the build session does not hold the explore conversation, and the archive commit would still lack the closing line.
- **Treat the single publication as a set of one.** Rejected because it changes the publication shape and the parent/child identity semantics, against the non-goal of not changing set publication.
- **Add a single-document mode to `attach-origin`.** Rejected because `set-origin` already writes a single document's origin and a second path would duplicate that write.

## Consequences

- A pull request and an archive commit close the issue created by a single publication in the same session.
- The single publication requires exactly one stored change document; several documents take the set mode or stop.
- A manual `to-backlog` before crystallization, or a publication after the route consumed the document, stays unlinked and is out of scope.
- A conflicting existing origin stops the run instead of being overwritten.
- `to-pr`, `archive-plan`, the spec worker, the backfill instructions, and the no-specs compose keep their current reads; the transport adds no closing parameter and reads no conversation.

## Provenance

Change `single-publication-backlog-origin`, decision "Single-publication backlog origin transport".
