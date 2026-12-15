# closed-dependency-removal Specification

## Purpose

TBD - created by archiving change depends-on-none-for-completed-dependencies. Update Purpose after archive.

## Requirements

### Requirement: Closed dependency issues leave the dependency list before registration

When a change document's `Depends on:` names a change outside its slice set whose issue the provider reports closed, the validator SHALL remove that name from `Depends on:` before the slice set is registered, SHALL write `None` when no dependency remains, and SHALL report each removed dependency to the user.

#### Scenario: Closed dependency is removed

- **WHEN** a change document declares `Depends on:` a change outside its set whose issue is closed, and no other dependency remains
- **THEN** the validator removes the name, writes `Depends on: None` into the registered text, and reports the removal.

#### Scenario: Only closed dependencies are removed

- **WHEN** a change document declares two dependencies outside its set, one whose issue is closed and one whose issue is open
- **THEN** the validator removes only the closed one and keeps the other in `Depends on:`.

### Requirement: Open or unreadable dependency issues stay with their reason

A dependency outside the set whose issue is open, whose issue was closed without delivering its change (closed as not planned or as a duplicate, state `closed-undelivered`), or whose issue state cannot be read, SHALL remain in `Depends on:`, and the validation result SHALL report the reason it was kept. Only an issue closed as completed, or closed with no reason the provider reports, counts as closed.

#### Scenario: Open dependency is kept

- **WHEN** a change document declares a dependency outside its set whose issue is open
- **THEN** the dependency stays in `Depends on:`, the reason is reported, and the missing-dependency violation applies.

#### Scenario: Dependency closed as not planned is kept

- **WHEN** a change document declares a dependency outside its set whose issue was closed as not planned
- **THEN** the dependency stays in `Depends on:` with the state `closed-undelivered`, the reason is reported, and the missing-dependency violation applies.

#### Scenario: Provider cannot be read

- **WHEN** a change document declares a dependency outside its set and the provider cannot be read
- **THEN** the dependency stays in `Depends on:` and the reason the state could not be read is reported.

### Requirement: Same-set and unresolvable dependencies are not treated as closed

A dependency name that is inside the same slice set SHALL NOT be read from the provider. A dependency outside the set with no resolvable issue, because the document has no `Backlog origin:`, the origin carries no correspondence, the correspondence has no entry for the name, or the issue is not a GitHub issue, SHALL have the state `unknown` and SHALL remain in `Depends on:`.

#### Scenario: Same-set name is not read from the provider

- **WHEN** a change document declares a dependency that names a change inside the same slice set
- **THEN** the validator does not read that name from the provider.

#### Scenario: Dependency without a resolvable issue

- **WHEN** a change document declares a dependency outside its set and has no `Backlog origin:`
- **THEN** the dependency has the state `unknown` and stays in `Depends on:`.
