# preset-install Specification

## Purpose
TBD - created by archiving change opencode-preset-examples. Update Purpose after archive.

## Requirements

### Requirement: Installer preserves existing destination presets

OpenCode preset installation SHALL preserve files and other entries in its `sai/presets` library except for current distributed destinations and stale files covered by the cleanup requirement below. The targeted migration SHALL update recognized retired audit command and worker keys while preserving unrelated entries and any explicit new destination key.

#### Scenario: Reinstall with customized preset

- **WHEN** the OpenCode preset library contains legacy unprefixed files, personal presets, non-JSON files, directories, or symbolic links that are not current distributed destinations
- **THEN** installation SHALL preserve those entries, applying only the targeted migration to eligible preset contents while refreshing the distributed defaults

### Requirement: Opencode preset install stays harness-isolated
Opencode preset projection SHALL never read or write the Claude preset library.
#### Scenario: Opencode install runs alongside Claude library
- **WHEN** the opencode-preset-examples projection executes
- **THEN** only the opencode sai presets destination is affected and the Claude library path is untouched

### Requirement: Manifest validation accepts the copy-if-absent strategy
The install manifest validation SHALL accept copy-if-absent as a known projection strategy.
#### Scenario: Manifest declares preset projection
- **WHEN** sai/install-manifest.json declares strategy copy-if-absent for the preset projection
- **THEN** validation passes and the copy-if-absent dispatch branch handles the projection

### Requirement: Uninstall preserves customized example presets
Uninstall SHALL preserve a customized example preset via the override guard and remove only pristine hash-matching files.
#### Scenario: Uninstall with customized preset
- **WHEN** the destination example preset differs from the installed source
- **THEN** uninstall keeps the customized file and removes only unmodified copies

### Requirement: Installer preserves existing Claude destination preset

Claude Code preset installation SHALL preserve files and other entries in its `sai/presets` library except for current distributed destinations and stale files covered by the cleanup requirement below. The targeted migration SHALL update recognized retired audit command and worker keys while preserving unrelated entries and any explicit new destination key.

#### Scenario: Reinstall with customized Claude preset

- **WHEN** the Claude Code preset library contains an old unprefixed OPUS.json, personal presets, non-JSON files, directories, or symbolic links that are not current distributed destinations
- **THEN** installation SHALL preserve those entries, applying only the targeted migration to eligible preset contents while refreshing `[sai-default]-Claude.json`

### Requirement: Claude preset install stays harness-isolated
Claude preset projection SHALL never read or write the opencode preset library.
#### Scenario: Claude install runs alongside opencode library
- **WHEN** the claude-preset-examples projection executes
- **THEN** only the Claude sai presets destination is affected and the opencode library path is untouched

### Requirement: Uninstall preserves customized Claude example preset
Uninstall SHALL preserve a customized Claude example preset via the override guard and remove only pristine hash-matching files.
#### Scenario: Uninstall with customized Claude preset
- **WHEN** the destination `[sai-default]-Claude.json` differs from the installed source
- **THEN** uninstall keeps the customized file and removes only unmodified copies

### Requirement: Installer refreshes distributed SAI default presets

Every installation SHALL copy each distributed preset into the selected harness's `sai/presets` library, replacing an existing destination with the distributed version. Distributed filenames SHALL prepend the exact literal `[sai-default]-` to the previous filename. Installation SHALL NOT apply these presets to projects or change project model selections.

#### Scenario: OpenCode installation refreshes all distributed defaults

- **WHEN** OpenCode installation runs with absent or edited distributed default files
- **THEN** it SHALL install the distributed contents of `[sai-default]-opencodeGo.json` and `[sai-default]-openAI.json` without applying them to projects

#### Scenario: Claude Code installation refreshes its distributed default

- **WHEN** Claude Code installation runs with an absent or edited distributed default file
- **THEN** it SHALL install the distributed contents of `[sai-default]-Claude.json` without applying it to projects

#### Scenario: Reinstallation replaces direct edits again

- **WHEN** a user edits a distributed default after installation and runs installation again
- **THEN** the installer SHALL replace that file with the distributed version while leaving project model selections unchanged

### Requirement: Doctor reports missing SAI default presets as errors

Doctor SHALL treat missing distributed default preset files projected with the `copy` strategy as fatal missing-file errors for both harnesses, rather than warning-only missing examples.

#### Scenario: Distributed default is absent

- **WHEN** doctor checks a Claude Code or OpenCode installation with a missing distributed default preset
- **THEN** its file census SHALL report a fatal missing-file error for that expected preset

### Requirement: Preset keys migrate by audit role

Preset migration SHALL map command and worker entries for security 6 to 5, performance 7 to 6, and accessibility 8 to 7. It SHALL transfer an old entry only when the new key is absent, retain an explicit new key, remove the retired key, and preserve unrelated entries. Installation SHALL migrate JSON presets in the selected harness library before retired-file cleanup; model customization SHALL also migrate loaded preset keys. Distributed defaults SHALL continue to refresh from their shipped contents.

#### Scenario: A legacy preset has role-specific models
- **WHEN** a preset contains retired security, performance, and accessibility command or worker entries and no corresponding new keys
- **THEN** their values appear under their own renamed audit keys, without assigning security's model to performance

#### Scenario: Destination key already exists
- **WHEN** a preset has both a retired audit key and its new key
- **THEN** migration retains the new key's value and removes only the retired key

#### Scenario: Preset cannot be migrated
- **WHEN** installation cannot parse or migrate a preset JSON file
- **THEN** it reports that file as pending resolution and continues without inventing replacement settings

### Requirement: Preset-key migration is separate from definition retirement

Existing targeted audit preset-key migration SHALL remain separate from definition refresh and retirement. Preset preparation SHALL NOT clone legacy command or agent files or transfer their tuning or instructions into renamed definitions. Existing preset-key precedence and unrelated-entry preservation SHALL remain unchanged.

#### Scenario: Preset compatibility does not clone definitions
- **WHEN** installation prepares old audit preset keys and encounters retired audit definitions
- **THEN** preset entries follow the existing role-key mapping while exact retired files are deleted without importing their settings or instructions into current-name definitions

### Requirement: Installer removes stale distributed preset files

Each harness installation SHALL recursively remove every regular file under its own `sai/presets` library whose basename starts with the literal `[sai-default]-` and ends with `.json`, except for the directory entries at current distributed destinations. It SHALL match by filename and path, never by file contents, and SHALL cover nested files. A differently cased path that resolves to the same directory entry on a case-insensitive filesystem is still the current destination. The cleanup SHALL run only in `install`, after the distributed defaults are refreshed; `install setup`, `uninstall`, and the preset-key migration SHALL NOT run it.

#### Scenario: Stale and nested reserved presets are removed

- **WHEN** a harness preset library contains an undistributed reserved-prefix JSON file, a nested reserved-prefix JSON file, the current distributed defaults, a personal preset, a non-JSON file, and a directory
- **THEN** installation SHALL remove both stale reserved-prefix files, refresh the current defaults, and leave the personal preset, non-JSON file, and directory in place

#### Scenario: Repeated installation removes nothing

- **WHEN** installation runs again after a successful cleanup with no new stale preset added
- **THEN** it SHALL refresh the current defaults and remove zero presets

### Requirement: Installer refuses linked preset paths

Before projecting or cleaning presets, a harness installation SHALL fail with an error that names the link when `sai`, `sai/presets`, or any component of a current preset destination below the harness root is a symbolic link that does not resolve, or whose real path is the other harness's root or lies inside it. A link at one of those paths that resolves outside the other harness's root, such as a `sai` directory shared by two roots of the same harness, SHALL be followed. The installer SHALL skip other symbolic links within the preset library without reading or changing their targets. A harness installation SHALL NOT access another harness's library through a link.

#### Scenario: Preset library linked into the other harness fails the install

- **WHEN** a harness `sai/presets` path is a symbolic link to the other harness's preset library
- **THEN** installation SHALL fail with an error naming the link, and the linked library and its files SHALL stay unchanged

#### Scenario: Unresolvable preset link fails the install

- **WHEN** a current preset destination is a symbolic link whose target does not exist
- **THEN** installation SHALL fail with an error naming the link, and the link SHALL stay unchanged

#### Scenario: Same-harness shared library installs through the link

- **WHEN** a harness `sai` path is a symbolic link to the `sai` directory of another root of the same harness
- **THEN** installation SHALL refresh the distributed defaults and remove stale distributed presets in the linked library, and the link SHALL stay in place

#### Scenario: Nested symbolic links stay untouched

- **WHEN** the preset library contains a file symbolic link and a directory symbolic link
- **THEN** installation SHALL complete and leave both links and their targets unchanged

### Requirement: Installer reports preset cleanup failures by path

When a preset directory cannot be inspected or a matching stale preset cannot be removed, the harness installation SHALL fail with an error that names the affected path. It SHALL NOT report a silent partial success.

#### Scenario: Removal failure names the file and fails the install

- **WHEN** removing a stale reserved-prefix preset fails
- **THEN** installation SHALL fail with an error naming that file, and the file SHALL remain

#### Scenario: Inspection failure names the directory and fails the install

- **WHEN** inspecting a preset directory during cleanup fails
- **THEN** installation SHALL fail with an error naming that directory

### Requirement: Installer reports removed preset counts

When a harness installation removes one or more stale distributed presets, `install` SHALL print one line naming the removed count for that harness. When it removes none, it SHALL print no such line.

#### Scenario: Removal count is printed when above zero

- **WHEN** installation removes stale distributed presets from a harness library
- **THEN** it SHALL print one line naming the removed count for that harness

#### Scenario: No count line is printed when nothing is removed

- **WHEN** installation removes no stale distributed preset from a harness library
- **THEN** it SHALL print no removal count line for that harness
