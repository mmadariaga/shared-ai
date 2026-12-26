# ADR 0378: An external prerequisite travels as `Blocked by:`, apart from `Depends on:`

<!-- adr-index: refs 0266 -->

## Status

Accepted. Refers to ADR 0266, whose explore-to-plan handoff keeps the change set's dependency order in `Depends on:`. This record leaves that meaning unchanged and adds a second line for prerequisites outside the set.

## Context

`Depends on:` names immediate dependency changes inside one crystallized set. `check-set` requires every name in it to be a document of the set, or to resolve through the `Backlog origin:` correspondence of the set, so a prerequisite issue outside the set cannot be written there. Writing `Depends on: None` and keeping the order in prose published a document whose prerequisite was still open, and neither `/sai-plan` nor `/sai-direct-build` read any dependency state before they started the change.

## Decision

1. `## Change` gains an optional `Blocked by:` line. It holds `None` or comma-separated full issue URLs in the canonical `Backlog origin:` form. A short reference, a repeated issue, or the document's own `Backlog origin:` makes the document not dispatchable. The line stays a known key only of `## Change`; an unknown key still fails.
2. Offline checks (`check`, compose, amend, issue import) validate the form and keep the line. `check-set` reads the provider state of each blocker and removes one whose state is `closed` (delivered) from the line, as it removes a closed dependency, and leaves every other blocker where it is.
3. One provider-independent reading returns `closed`, `closed-undelivered`, `open`, or `unknown`. GitHub keeps its close-reason rule. GitLab records no close reason, so a closed issue counts as delivered. Azure DevOps classifies by the state category of the work item's type: `Completed` is delivered, `Removed` is closed without delivery, and every other category is open.
4. `/sai-plan` and `/sai-direct-build` read the state of every blocker of a document they start, through `change-document.js blockers`, before they create a branch, write a repository file, or dispatch an agent. An undelivered blocker raises one question on an attended start and stops an unattended start (`sai/policies/blocked-by.md`). A continue answer is not stored.
5. A prerequisite outside the set that `/sai-explore` finds open goes on `Blocked by:`, never on `Depends on:`, and the user is told.

## Alternatives Considered

- **Extending `Depends on:` with a URL per entry.** It changes a format that validation, slice publication, and issue import already read, and it would weaken the set-internal meaning of that line. Rejected.
- **Always stopping while a blocker is not delivered.** Starting early can be correct when the prerequisite's code is already in the branch, so a hard stop would force an issue edit. Rejected.
- **Warning only.** An unattended run has no reader for a warning, so the start would proceed. Rejected.

## Consequences

- Two dependency-like lines exist in `## Change`, and the policy text must keep them apart.
- Documents published before this record have no `Blocked by:` line and stay unprotected until amended.
- A closed GitLab blocker is treated as delivered even when it was discarded, because GitLab records no reason.
- The Azure DevOps category read depends on the work-item type's state list as the Azure REST API returns it; it is verified only by offline doubles in this change.

## Provenance

Change `gate-starts-on-external-blockers`, decision "A separate `Blocked by:` line".
