# ADR 0340: `change-document.js plan-metadata` writes the spec worker's change metadata

<!-- adr-index: refs 0276, refs 0285 -->

## Status

Accepted. Refs ADR 0276, whose `change-document.js` owns the change document format, and ADR 0285, whose Plan producers validate their own artifacts.

## Context

The spec worker wrote three pieces of metadata from prose: the document's `Backlog origin` and `Explore origin` into `.openspec.yaml`, `skip_specs: true` for a `Specs: none — <reason>` declaration with an empty `specs/`, and a byte-for-byte copy of the document's `## Additional notes` into `proposal.md` as `## Request Additional Notes`. The rules came from `spec/worker.md`, `spec/steps/proposal.md`, and an always-loaded `issue-origin-preservation.md` (3.7k plus 7.3k on demand), of which the worker used one paragraph. No check proved the copy or the merge; a model rewriting `.openspec.yaml` could drop a key or reflow the notes.

## Decision

`sai/tools/change-document.js` has a `plan-metadata` verb: `plan-metadata --change <name> [--document-file <path>] [--proposal <path>] [--cwd <root>]`. With a document it merges `backlog_origin`, the flat `explore_origin` list in document order, and `skip_specs: true` (only while `specs/` holds no file) into the existing `.openspec.yaml`, keeping every other line as written; a different valid `backlog_origin` already in the file is kept with a warning, and a non-canonical URL is left out with a warning. With `--proposal` it writes the document's `## Additional notes` body byte for byte as the proposal's `## Request Additional Notes`, before `## Additional Notes`, and removes the section when the document has none. Without a document it changes nothing. It prints `{ok, changed, changed_files, warnings}`; its `--help` owns the contract, and a help-drift test runs its examples. `spec/steps/proposal.md` calls it after `openspec new change` and before writing `proposal.md`, and again with `--proposal` after writing it. The spec worker no longer loads `issue-origin-preservation.md`; the policy keeps its other callers.

## Alternatives Considered

- Keep the prose and the policy load: every run pays for text the worker uses one paragraph of, and nothing checks the result.
- Share a helper with `backfill-no-specs.js compose`: its origin rule differs (a supplied origin wins over the document's), so no helper was factored and its output is unchanged.

## Consequences

The spec worker's metadata and notes copy are deterministic and tested. Its always-loaded set loses the origin policy. The design worker, backfill, Direct Build, and every other `change-document.js` verb are unchanged.

## Provenance

Change `spec-worker-prompt-standard`, decisions "SW.7 — A `change-document.js` verb writes the spec worker's `.openspec.yaml` metadata" and "SW.17 — The SW.7 verb also writes `## Request Additional Notes` byte-for-byte".
