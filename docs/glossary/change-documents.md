# Change documents

Domain terms of the change document: the stored, verified agreement a `/sai-explore` crystallization hands to the start of a change, and the prerequisites it names.

## Language

**Blocker**: "An issue outside the change set that is listed on the `Blocked by:` line of a change document and must be delivered before the change starts."
*Avoid*: prerequisite issue outside the set, dependency issue, gate

**Delivered Blocker**: "A blocker closed as completed, or closed on a provider that records no close reason."
*Avoid*: finished blocker, merged blocker, done dependency

**Reference Key**: "A `## Change` key whose values are change names or issue URLs: `Depends on:`, `Blocked by:`, `Parent:` and `Child:`."
*Avoid*: link key, relation key

**Relation Line**: "A `Parent:`, `Child:` or `Depends on:` line that publication writes inside the `## Change` section of a published body, with issue URLs as its values."
*Avoid*: appended link, loose link line, relation block

## Relationships

- **Blocker** is listed on a change document's **Blocked by** line (at most one line per document)
- **Delivered Blocker** is a **Blocker** whose state is `closed`; `check-set` removes it from its document's line
- **Relation Line** is written from a **Reference Key** of the set, one line per key, and each key appears once in `## Change`

## Example dialogue

> **Dev:** "The change needs the export issue first. Where does it go?"
> **Domain expert:** "On `Blocked by:`, as its full issue URL, because the start gate reads that line. `Depends on:` also takes the URL of an outside issue, but nothing stops the start on it."

## Flagged ambiguities

- **"Blocker"** is also the rejected alias of the **Verify-First Marker** (planning-artifacts). **Resolution:** a verify-first risk orders steps inside one change; a **Blocker** is an outside issue. Use **Blocker** only for an issue URL on `Blocked by:`.
- **"Delivered"** on a GitLab blocker means closed, because GitLab records no close reason. **Resolution:** a closed GitLab issue is a **Delivered Blocker**, even when it was discarded.
