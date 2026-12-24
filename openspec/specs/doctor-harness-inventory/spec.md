# doctor-harness-inventory Specification

## Purpose

Defines how `doctor` detects the installed harnesses and classifies each detected harness's expected files as present, missing, or unexpected.

## Requirements

### Requirement: harness auto-detection

The doctor SHALL treat a harness as installed only when its user-global dir is present and its executable is found on `PATH`. The user-global dir is resolved through the same global roots the installer resolves through the shared resolver (`CLAUDE_CONFIG_DIR`, else `~/.claude`, on Claude Code; the directory `opencode debug paths` reports, else `XDG_CONFIG_HOME/opencode`, else `~/.config/opencode`, on opencode). The doctor SHALL NOT require a `--harness` flag. A harness that is not installed SHALL be reported as not installed rather than emitting missing-file errors for it.

#### Scenario: only installed harnesses get sections
- **WHEN** the user has a resolved Claude Code dir (`~/.claude` when `CLAUDE_CONFIG_DIR` is unset) and the `claude` executable on `PATH`, but no opencode user-global dir
- **THEN** the doctor emits a Claude Code section and reports opencode as not installed, without flagging their expected files as missing

#### Scenario: both harnesses detected
- **WHEN** both harness user-global dirs are present and both executables are on `PATH`
- **THEN** the doctor emits a labeled section for each harness

### Requirement: per-harness file inventory

For each detected harness, the doctor SHALL classify the harness's expected files — derived from the same source→destination logic the installer uses to populate that harness — as present, missing, or unexpected. Present means the expected file exists at its destination; missing means an expected file is absent; unexpected means a file exists in a doctor-inspected location that the installer would not have written there.

#### Scenario: missing expected file is flagged
- **WHEN** an expected wrapper or instruction file for a detected harness is absent from its destination
- **THEN** the doctor lists that file under missing for that harness and the harness section fails

#### Scenario: present files pass
- **WHEN** every expected file for a detected harness exists at its destination
- **THEN** the doctor reports those files as present and the inventory check passes for that harness

#### Scenario: unexpected file is reported
- **WHEN** a file the installer would not write is found in a doctor-inspected harness location
- **THEN** the doctor lists that file as unexpected for that harness

### Requirement: not-installed harness gets one informational line

For a harness that is not installed, the doctor SHALL emit exactly one informational detection record. The record is neither an error nor a warning, names the missing user-global directory or the missing executable, and does not affect the exit code. When both parts are missing, it names the directory. In the JSON output the section of that harness SHALL be `notInstalled: true`, whichever part is missing.

The doctor SHALL run no other check for a harness that is not installed. The `doctor` requirements of every other capability about the files, project commands, managed agents, version, or configuration of a harness SHALL apply only when that harness is installed. The general checks (project health, OpenSpec, and CodeGraph versions) SHALL run in every case.

#### Scenario: executable missing
- **WHEN** the user-global dir of a harness exists but its executable is not on `PATH`
- **THEN** the doctor prints one informational line that says the executable is missing and emits no file-inventory records for that harness

#### Scenario: user-global dir missing
- **WHEN** the executable of a harness is on `PATH` but its user-global dir is absent
- **THEN** the doctor prints one informational line that says the directory is missing

#### Scenario: broken launcher counts as installed
- **WHEN** on Windows the user-global dir of a harness exists and the launcher file on `PATH` leads to no existing program file
- **THEN** the doctor treats the harness as installed and runs all its checks

#### Scenario: unusable PATH entry does not count
- **WHEN** on Linux or macOS the only `PATH` entry for a harness executable is a dangling link or a file that is not executable
- **THEN** the doctor reports the harness as not installed

#### Scenario: project files of an uninstalled harness are not checked
- **WHEN** the project has `.claude/` commands, `.opencode/` commands, or an `opencode.json`, and the harness they belong to is not installed
- **THEN** the doctor emits no record for those files

#### Scenario: no harness installed
- **WHEN** neither harness is installed
- **THEN** the doctor prints one informational line per harness, runs the general checks, and exits 1 only when one of those checks fails
