# user-level-definition-sync Specification

## Purpose

TBD - created by archiving change after-reinstall-user-level-agent. Update Purpose after archive.

## Requirements

### Requirement: User-level definitions take the repo copy on reinstall

The installer MUST write the repo copy of each user-level agent and command definition on every reinstall, for both opencode and Claude Code, including the `model`, `variant`, and `effort` lines.

#### Scenario: tuned user-level model is overwritten

- **WHEN** an installed user-level agent definition has a `model` that differs from the repo and the installer runs
- **THEN** the reinstalled definition carries the repo `model` value

### Requirement: User-level customizations below the marker are kept

The installer MUST keep the text below `<!-- User customizations below this line -->` of an installed user-level definition. When that text is absent, the installer MUST use the repo copy's text below the marker. An installed user-level definition without the marker MUST be replaced by the repo copy.

#### Scenario: installed suffix survives reinstall

- **WHEN** an installed user-level definition has text below the marker
- **THEN** the reinstalled definition keeps that text and takes everything above the marker from the repo copy

#### Scenario: empty installed suffix takes the repo suffix

- **WHEN** an installed user-level definition has no text below the marker
- **THEN** the reinstalled definition uses the repo copy's text below the marker

#### Scenario: file without the marker is replaced

- **WHEN** an installed user-level definition has no customization marker
- **THEN** the installed file is replaced by the repo copy

### Requirement: Retire recognized user-level definitions safely

The installer MUST remove only recognized retired SAI definitions and MUST transfer any customizations before deletion.

#### Scenario: Successful transfer

- **WHEN** a recognized retired definition has customizations and a writable replacement with a marker
- **THEN** the installer carries the customizations into the replacement before deleting the retired file

#### Scenario: No safe transfer

- **WHEN** a retired file has customizations but no replacement or the transfer fails
- **THEN** the retired file is preserved

### Requirement: Project-level tunables are unchanged

The installer MUST keep the project-level tunable-seed behavior for `model` and `variant`: a project-level definition keeps the tunable lines of its installed file.

#### Scenario: project-level model survives setup

- **WHEN** a project-level agent definition has a `model` that differs from the repo and `setup` runs
- **THEN** the installed project-level definition keeps its `model` line

### Requirement: Doctor reports user-level tuning drift

Doctor MUST compare each user-level definition by its full file, ignoring only the text below the marker. A difference in `model`, `variant`, or `effort` MUST be reported as an error that recommends re-running the installer.

#### Scenario: changed user-level model is drift

- **WHEN** an installed user-level definition has a `model` that differs from the repo
- **THEN** doctor reports an error for that definition with a reinstall recommendation
