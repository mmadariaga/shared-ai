# retired-file-disposition Specification

## Purpose

Define how the installer disposes of manifest-declared retired files: which content it may delete, how it treats symbolic links and linked ancestor directories, and when a customization carry must preserve the retired file.

## Requirements

### Requirement: Retirement traverses linked ancestor directories

The installer SHALL follow every intermediate directory symbolic link between the harness root and a retired destination and require each to resolve to a directory; the final destination entry SHALL be inspected without being followed. Installation SHALL remove at most the single declared entry per retirement record and SHALL never delete recursively. A broken, looping, inaccessible, or non-directory linked ancestor SHALL be skipped with a notice naming it and the reason; a missing ordinary ancestor or destination SHALL remain a not-found result.

#### Scenario: Managed retired file behind a linked ancestor is deleted
- **WHEN** a harness root reaches a recognized retired regular file through a linked ancestor directory
- **THEN** installation deletes the named destination entry and removes no other file

#### Scenario: Unrecognized retired file behind a linked ancestor is preserved
- **WHEN** a harness root reaches a retired file through a linked ancestor directory and the file matches no managed variant
- **THEN** installation preserves the file with a notice and doctor reports it as an unrecognized retired copy

#### Scenario: Broken linked ancestor is skipped with a notice
- **WHEN** an intermediate directory link is broken, looping, inaccessible, or resolves to a non-directory
- **THEN** installation removes nothing under it and emits a notice naming the ancestor and the reason

#### Scenario: Directory destination is skipped
- **WHEN** a declared retired destination entry is a directory
- **THEN** installation skips it with a notice and performs no recursive or external deletion

### Requirement: Regular retired files require managed content identity

Installation SHALL delete a retired regular file only when its bytes match a managed variant declared by the retirement record: a managedHashes digest, or a managedBodyHashes digest after the declared tunable lines are stripped. For a record that declares customizationsTo, the managed portion before the customization marker, with its trailing line ending, SHALL also count as a managed variant. A file that matches no managed variant SHALL be preserved with a notice naming the reason, and doctor SHALL report it as an unrecognized retired copy.

#### Scenario: Recognized managed copy is deleted
- **WHEN** a retired regular file matches a managed hash of its retirement record
- **THEN** installation deletes that exact file

#### Scenario: Tunable-only difference is recognized and deleted
- **WHEN** a retired regular file differs from a managed body only in its declared tunable lines
- **THEN** installation deletes that exact file without transferring its tuning

#### Scenario: Unrecognized copy is preserved and reported
- **WHEN** a retired regular file matches no managed variant of its retirement record
- **THEN** installation preserves the file with a notice and doctor reports it as an unrecognized retired copy

### Requirement: Destination symbolic links are removed without touching their targets

When the declared destination entry is a symbolic link, installation SHALL unlink it by directory entry without reading, writing, or changing its target. The customization carry SHALL apply only to regular files.

#### Scenario: Destination link is unlinked and its target stays intact
- **WHEN** a declared retired destination entry is a symbolic link to a file outside the installation
- **THEN** installation unlinks the link and leaves the target file byte-identical

#### Scenario: Customization carry skips a destination link
- **WHEN** a retirement record declares customizationsTo and the destination entry is a symbolic link
- **THEN** installation unlinks the link and reads or transfers no customization from its target

### Requirement: Customization carry precedes deletion of a recognized retired file

When a recognized regular retired file's record declares customizationsTo and its suffix below the customization marker is not blank, installation SHALL carry that suffix into the successor before unlinking the retired file. If the successor is missing, has no customization marker, or cannot be read or written, installation SHALL preserve the retired file and report the failed carry with its reason.

#### Scenario: Carry succeeds before deletion
- **WHEN** a recognized retired regular file carries a nonblank customization suffix and its successor has the customization marker
- **THEN** installation writes the suffix into the successor and then deletes the retired file

#### Scenario: Missing successor preserves the retired file
- **WHEN** a recognized retired regular file carries a customization suffix and its successor is missing
- **THEN** installation preserves the retired file and reports the failed carry

#### Scenario: Missing customization marker preserves the retired file
- **WHEN** a recognized retired regular file carries a customization suffix and its successor has no customization marker
- **THEN** installation preserves the retired file and reports the failed carry

#### Scenario: Unwritable successor preserves the retired file
- **WHEN** a recognized retired regular file carries a customization suffix and its successor cannot be read or written
- **THEN** installation preserves the retired file and reports the failed carry
