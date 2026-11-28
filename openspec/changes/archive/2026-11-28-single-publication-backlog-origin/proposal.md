> **⚠ POST-HOC RECORD** — This proposal was backfilled after implementation against a user-supplied statement of intent. It describes a decision already made, not one being proposed.

## Why

A backlog issue created by a single `to-backlog` publication in the same session is not linked to the change. The pull request and the archive commit carry no closing reference, so merging the pull request does not close the issue. `to-pr` builds the closing line only from `closing_change` (the change name, resolved through `backlog_origin` in the active or archived `.openspec.yaml`) or from `closing_line`, and the archive plan reads the same key. A single publication returns `issue.url`, but no step persists it: the origin transport runs only after a completed set publication, and it requires `correspondence` with a parent and one child URL per change. In the reported run, the backlog action runs after crystallization and before the route selector. At that moment the change directory does not exist, so the stored change document is the only canonical carrier. It does not receive the URL because the transport has no single-publication path. The same gap leaves the archive `.openspec.yaml` without `backlog_origin`, so neither the archive commit nor the pull request closes the issue. Evidence: `sai/policies/backlog-origin-transport.md:3`, `sai/commands/explore/steps/route-selector.md` § Optional pre-route actions, `sai/commands/build/publication.md:5`, `skills/universal/to-pr/SKILL.md` § 5, `sai/tools/to-pr.js:213-273`, and `sai/tools/archive-plan.js:594-599`.

## What Changes

- After a completed single `publish` of a stored change document, write the created issue URL into that document as `Backlog origin:` and amend it, so the existing writers persist `backlog_origin` and `to-pr` and `archive-plan` close the issue. `to-pr` keeps its current inputs and reads no conversation.
- I1: The single-document mode reuses `sai/tools/change-document.js set-origin`: it writes the created `issue.url` as the `Backlog origin:` line of `## Change`, preserves the rest of the bytes, and returns `{ok, action, origin, hash, document_file, transfer_dir}`, where `action` is `inserted`, `unchanged`, or `kept` (a different existing origin, kept with a warning). The transport adds the refusal of a different existing origin: it refuses on `action: kept`. The set mode (`attach-origin`, `correspondence`, parent/children) does not change.
- I2: `sai/policies/backlog-origin-transport.md` covers a completed single publication of a stored document: it receives the document reference and `issue.url`, and runs the same verify, attach, validate, amend, and export sequence. `set-origin` reads its file without a hash, so the transport verifies the exported reference with `change-document.js verify-file --document-file <path> --document-hash <sha256>` before calling it. A set publication keeps `correspondence`.
- I3: `sai/commands/explore/steps/route-selector.md` § Optional pre-route actions calls the single-document transport after a completed single publication and before the branch action and the route selector, and under `publish-stop` before `## Publish and stop close`. With several stored documents it does not choose one: the set path applies or the action stops.
- I4: The single-document mode writes nothing when the document already carries the same URL, refuses without writing when it carries another, and writes nothing when the publication is not completed or carries no `issue.url`.
- I5: The amendment uses the existing `sai-state emit --amend <name> --document-file ... --verdicts-file ...` protocol; `change-document.js compare` classifies it as `metadata`, and the route authorization or parked cursor survives. No new store field is added.
- I6: The consumers do not change: the spec worker, `sai/commands/backfill/instructions.md` § 6a, `backfill-no-specs.js compose`, `to-pr.js`, and `archive-plan.js` keep reading `Backlog origin:` and `backlog_origin`. The transport adds no closing parameter, reads no conversation, and makes no host decision; `to-pr` keeps its host check.
- I7: The existing tests are extended: attaching a single document without a parent, preserving bytes, no-op with the same URL, refusal with another URL, no write without a URL, and the trigger from the route selector; the set mode stays green.
- I8: The single source is updated in the policy, the route-selector step, and the `AGENTS.md` description; the single/set split is stated once and not duplicated in other cards.

## Capabilities

### New Capabilities
- None

### Modified Capabilities
- None

## Impact

Edge cases agreed for this change:
- E1: After a completed single `publish` of a stored change document, the URL returned by the publication (`issue.url`) is written as the `Backlog origin:` line of `## Change` in that document and the document is amended in the store, before the branch action and the route selector. Under a `publish-stop` answer the single transport also runs, before `## Publish and stop close`, so the stored document keeps the origin for a later route. The existing writers (spec, backfill, and the no-specs compose) copy it to `.openspec.yaml`.
- E2: Only a completed publication with an issue URL transports the origin. A failed, uncertain, or URL-less publication writes and amends nothing and stops route selection until it is resolved or stopped. A transport that fails after a completed publication (export, `set-origin`, check, amendment, or re-export) stays pending: it is reported and blocks the branch action and route selection until it is retried or stopped.
- E3: If the document already carries `Backlog origin:` with the same URL, the transport changes nothing. If it carries another URL, it refuses and stops before the route selector.
- E4: A set publication keeps its current contract: `correspondence` with one child URL per change and the parent URL. The single publication does not reuse or alter that shape.
- E5: Only creation is transported. An update of an existing issue preserves the origin the document already has and does not rewrite it.
- E6: The amendment is metadata-only: it adds or changes the `Backlog origin:` line and preserves the rest of the bytes, dependencies, and E/I items; it does not invalidate the route authorization.
- E7: The single publication requires exactly one stored document. With several documents, the case is a set publication or a stop; the model does not choose one.
- E8: A publication with no stored document at that moment (manual before crystallization, or after the route consumed the document) is outside this change: no origin is invented.
- E9: The `Closes` line of the pull request and of the archive commit still comes from `backlog_origin` in the active or archived `.openspec.yaml`; `to-pr` and `archive-plan` do not change. An issue on another host or repository produces no closing line.

Scope of this change:
- A completed single `publish` of exactly one stored change document writes the returned `issue.url` as the `Backlog origin:` line of `## Change` in that document and amends the stored document before the branch action and the route selector.
- The single-document write reuses `change-document.js set-origin`; `attach-origin` keeps the set mode with `correspondence`.
- A document that already carries the same URL is unchanged; a document that carries another URL stops the run before the route selector; a failed, uncertain, or URL-less publication writes nothing.
- The amendment is metadata-only and preserves the rest of the document and the route authorization or parked cursor.
- The spec worker, the backfill instructions § 6a, and the no-specs compose persist the origin into `.openspec.yaml`; `to-pr` and `archive-plan` keep reading the active or archived file.
- A publication with no stored document is outside this change.
- A single publication requires exactly one stored document; with several, the set path applies or the action stops.

Non-goals of this change:
- Do not change how slice sets are published.
- Do not make `to-pr` read the conversation or guess the issue.
- Do not add a closing-line parameter to `sai/commands/build/publication.md`.
- Do not address the missing destination and public-visibility display of the auto-approved `to-backlog` path; it is a separate change.
- Do not invent an origin when no stored document exists.

Out of scope: design.md, tasks.md, implementation.md — not generated by /sai-backfill

## Proposal Research Documentation

**Local files**:
- None

**External URLs**:
- None

## Request Additional Notes

- The second incident (#598) is expected to share this root cause when it was a single publication. A set publication that lost its origin needs a separate investigation.
- The missing destination and public-visibility display of the auto-approved `to-backlog` path is a separate change.

## Additional Notes

Decisions agreed for this change:
- Persist the origin in the stored change document, not in the change `.openspec.yaml` at publication time: the backlog action runs before the route creates the change directory, and explore writes no repository file.
- Extend the document origin transport instead of adding a closing-line parameter to the build: the URL must be durably stored before the build, and the build session does not hold the explore conversation.
- Reuse `change-document.js set-origin` instead of adding a single-document mode to `attach-origin`: `set-origin` already writes a single document's origin and avoids duplicating that write.
- Keep the auto-approved `to-backlog` display gap out of this change.
