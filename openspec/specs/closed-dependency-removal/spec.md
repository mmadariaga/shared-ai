# closed-dependency-removal Specification

## Purpose

TBD - created by archiving change depends-on-none-for-completed-dependencies. Update Purpose after archive.

## Requirements

### Requirement: Closed dependency issues leave the dependency list before registration

When a change document's `Depends on:` names, by change name or by issue URL, a dependency outside its slice set whose issue the provider reports closed, or a change name that `openspec/changes/archive/` of the checked project root holds as `<date>-<name>`, the validator SHALL remove that value from `Depends on:` before the slice set is registered, SHALL write `None` when no dependency remains, and SHALL report each removed dependency to the user.

#### Scenario: Closed dependency is removed

- **WHEN** a change document declares `Depends on:` a change outside its set whose issue is closed, and no other dependency remains
- **THEN** the validator removes the name, writes `Depends on: None` into the registered text, and reports the removal.

#### Scenario: Only closed dependencies are removed

- **WHEN** a change document declares two dependencies outside its set, one whose issue is closed and one whose issue is open
- **THEN** the validator removes only the closed one and keeps the other in `Depends on:`.

#### Scenario: Archived dependency is removed

- **WHEN** `check-set --cwd <project-root>` checks a document whose `Depends on:` names a change outside its set that is archived under that root
- **THEN** the validator removes the name without reading its issue and reports the removal.

### Requirement: Open or unreadable dependency issues stay with their reason

A dependency outside the set whose issue is open, whose issue was closed without delivering its change (closed as not planned or as a duplicate, state `closed-undelivered`), or whose issue state cannot be read, SHALL remain in `Depends on:`, and the validation result SHALL report its state and the reason it was kept. Such a dependency SHALL raise the missing-dependency violation when it is a change name, and SHALL raise none when it is an issue URL. Only an issue closed as completed, or closed with no reason the provider reports, counts as closed.

#### Scenario: Open dependency is kept

- **WHEN** a change document declares, by change name, a dependency outside its set whose issue is open
- **THEN** the dependency stays in `Depends on:`, the reason is reported, and the missing-dependency violation applies.

#### Scenario: Dependency closed as not planned is kept

- **WHEN** a change document declares, by change name, a dependency outside its set whose issue was closed as not planned
- **THEN** the dependency stays in `Depends on:` with the state `closed-undelivered`, the reason is reported, and the missing-dependency violation applies.

#### Scenario: Provider cannot be read

- **WHEN** a change document declares a dependency outside its set and the provider cannot be read
- **THEN** the dependency stays in `Depends on:` and the reason the state could not be read is reported.

#### Scenario: Open dependency named by its URL

- **WHEN** a change document declares, by issue URL, a dependency outside its set whose issue is open
- **THEN** the URL stays in `Depends on:`, its state is reported, and the set stays valid.

### Requirement: Same-set and unresolvable dependencies are not treated as closed

A dependency inside the same slice set, a change name or the `Backlog origin:` URL of one of its documents, SHALL NOT be read from the provider. A dependency outside the set that is an issue URL SHALL be read from its own provider. A change name outside the set that the archive does not hold SHALL be read through the provider of its document's `Backlog origin:`. Such a name with no resolvable issue, because the document has no `Backlog origin:`, the origin carries no correspondence, or the correspondence has no entry for the name, SHALL have the state `unknown` and SHALL remain in `Depends on:`.

#### Scenario: Same-set name is not read from the provider

- **WHEN** a change document declares a dependency that names a change inside the same slice set
- **THEN** the validator does not read that name from the provider.

#### Scenario: Dependency without a resolvable issue

- **WHEN** a change document declares a dependency outside its set and has no `Backlog origin:`
- **THEN** the dependency has the state `unknown` and stays in `Depends on:`.
