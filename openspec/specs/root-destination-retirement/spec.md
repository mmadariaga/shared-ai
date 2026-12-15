# root-destination-retirement Specification

## Purpose
TBD: define managed retirement of former root destinations.

## Requirements

### Requirement: Former root destinations SHALL be retired by managed-content hash

The manifest MUST retain retirements for sai/change-overview.md, sai/adr-index.template.md, and sai/ddr-index.template.md for both supported harnesses. Installation and project refresh SHALL delete an exact retired regular file only when its content matches a managed variant of the record, and SHALL unlink an exact retired file symlink without touching its target; an unrecognized regular retired copy SHALL be preserved with a notice. Historical hashes SHALL remain doctor-recognition and guarded-uninstall metadata. Doctor SHALL stay read-only; uninstall SHALL retain unrecognized customized copies. Retirement SHALL traverse linked parent directories below the harness root, skip a destination that is a directory or other non-regular, non-link entry, and never delete recursively.

#### Scenario: Remove an unchanged former root copy
- **WHEN** installation, doctor, or uninstall evaluates an unchanged former root destination
- **THEN** installation deletes the recognized retired file, doctor reports without mutation, and guarded uninstall can remove its recognized copy while the command-owned replacement remains active

#### Scenario: Preserve a changed or unknown former root copy
- **WHEN** a former root destination is modified or unrecognized
- **THEN** installation preserves the exact retired regular file with a notice, doctor remains read-only and reports it as unrecognized, and guarded uninstall retains unrecognized content
