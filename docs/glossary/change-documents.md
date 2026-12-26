# Change documents

Domain terms of the change document: the stored, verified agreement a `/sai-explore` crystallization hands to the start of a change, and the prerequisites it names.

## Language

**Blocker**: "An issue outside the change set that is listed on the `Blocked by:` line of a change document and must be delivered before the change starts."
*Avoid*: prerequisite issue outside the set, dependency issue, gate

**Delivered Blocker**: "A blocker closed as completed, or closed on a provider that records no close reason."
*Avoid*: finished blocker, merged blocker, done dependency

## Relationships

- **Blocker** is listed on a change document's **Blocked by** line (at most one line per document)
- **Delivered Blocker** is a **Blocker** whose state is `closed`; `check-set` removes it from its document's line

## Example dialogue

> **Dev:** "The change needs the export issue first. Where does it go?"
> **Domain expert:** "On `Blocked by:`, as its full issue URL. `Depends on:` is only for changes in the same set."

## Flagged ambiguities

- **"Blocker"** is also the rejected alias of the **Verify-First Marker** (planning-artifacts). **Resolution:** a verify-first risk orders steps inside one change; a **Blocker** is an outside issue. Use **Blocker** only for an issue URL on `Blocked by:`.
- **"Delivered"** on a GitLab blocker means closed, because GitLab records no close reason. **Resolution:** a closed GitLab issue is a **Delivered Blocker**, even when it was discarded.
