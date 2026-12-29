# abbreviated-path-resolution Specification

## Purpose

TBD - created by archiving change detect-abbreviated-path-earlier-correct. Update Purpose after archive.

## Requirements

### Requirement: A single-match abbreviated path is expanded without a question

An abbreviated repository path that matches exactly one tracked location SHALL be reported with its full path, and the explore flow SHALL replace it without asking the user, including inside agreed `E` and `I` items.

#### Scenario: One match expands automatically
- **WHEN** an agreed item cites `orders/application`, and exactly one tracked location ends with `/orders/application` by whole segments and exists in the working tree
- **THEN** the precheck reports the entry as `missing` with `resolved` set to the full path, and the explore flow replaces the reference with that path and announces the change in one line with the original and the full path

### Requirement: Several or no matches are resolved from context before asking

An abbreviated repository path that matches several tracked locations, or none, SHALL be resolved from the conversation context first, and the user SHALL be asked only when that context does not settle it.

#### Scenario: Several matches list candidates
- **WHEN** an abbreviated path matches two or more tracked locations
- **THEN** the precheck reports the entry as `missing` with `candidates` set to the full paths, and the explore flow chooses the candidate the conversation context supports, or asks the user with the candidates as options

#### Scenario: No match is corrected from context
- **WHEN** an abbreviated path matches no tracked location
- **THEN** the explore flow corrects the path from the conversation context, or asks the user when the context does not settle it

### Requirement: Abbreviated paths match by whole path segments

For a path containing a slash and absent from the root, the precheck SHALL ignore a leading `./` and trailing slash and match whole-segment suffixes of tracked files and their directories that exist in the working tree. A path that exists as written from the root SHALL be kept unchanged. A path reference outside the project SHALL stay missing without expansion. A slash-leading token is a path reference only under the root rule of `issue-precheck-slash-routes`; any other slash-leading token is neither matched nor listed as missing.

#### Scenario: An existing tracked directory matches
- **WHEN** `./orders/application/` is absent at the root and only `web/orders/application` contains a tracked file among existing matching directories
- **THEN** the missing entry carries `resolved` equal to `web/orders/application`

#### Scenario: A deleted tracked file cannot resolve
- **WHEN** the only tracked match was deleted from the working tree
- **THEN** the reference remains missing without a suggestion

#### Scenario: A path escapes the project
- **WHEN** a path reference points outside the project even though a tracked suffix looks similar
- **THEN** it stays missing without suggestions even if git cannot list files

#### Scenario: A partial segment does not match
- **WHEN** an abbreviated path `orders/application` is compared with `web/src/preorders/application`
- **THEN** the location is not a match

#### Scenario: A path that exists from the root is kept
- **WHEN** a path with a slash exists as written from the root
- **THEN** the precheck reports it as found and does not look for abbreviated matches

#### Scenario: A web route is not matched as an abbreviated path
- **WHEN** an issue cites `/orders/application`, `/orders` does not exist at the filesystem root, and a tracked location ends with `/orders/application`
- **THEN** the precheck lists no missing entry, `resolved`, or `candidates` for the token

### Requirement: A path-and-line reference validates the line against the resolved file

A path-and-line reference whose path is abbreviated SHALL report `resolved` only for a unique match whose file contains the referenced line. Several path matches SHALL remain candidates until context or the user selects the file, whose line SHALL then be checked.

#### Scenario: A line number is not a path choice
- **WHEN** two files match and only one contains the cited line
- **THEN** both are candidates and the precheck supplies no automatic resolution

#### Scenario: Line out of range stays missing
- **WHEN** an abbreviated path-and-line reference points at a line beyond the end of the single matched file
- **THEN** the entry stays `missing` without a `resolved` field

### Requirement: A created path and a bare filename are not expanded

A path that the change declares it creates SHALL be kept as written, and a bare file name without a slash SHALL keep its current resolution.

#### Scenario: A declared new path is kept
- **WHEN** a reference is listed on the `Creates:` line of the change
- **THEN** the precheck does not check it and the explore flow does not correct it

#### Scenario: A bare filename is not expanded
- **WHEN** a reference is a bare file name without a slash
- **THEN** the precheck resolves it through the tracked files as before and reports no `resolved` or `candidates` field

### Requirement: An unlistable repository leaves an abbreviated path unchecked

When git cannot list the tracked files, an abbreviated path that does not exist as written and is inside the project SHALL be reported as `unchecked`, and its path SHALL NOT be modified.

#### Scenario: Git cannot list the files
- **WHEN** git cannot list the tracked files and an abbreviated path is not found as written
- **THEN** the precheck counts the reference in `unchecked`, does not list it in `missing`, and the explore flow reports it as not checked

### Requirement: The reference check runs on E and I lists before display

The explore flow SHALL run the path check on every non-empty `E` or `I` list before the list is displayed and again after each user adjustment, and SHALL correct only `path` and `path-line` references.

#### Scenario: The check runs before display
- **WHEN** the explore flow is about to display a non-empty `E` or `I` list
- **THEN** it runs the path check first, shows the notices of any correction right before the list, and displays the corrected list

#### Scenario: A list check fails
- **WHEN** Explore writes the list under a `##` heading with backticked paths in a private `subagent-reports.js open` directory and `issue-precheck.js` fails
- **THEN** Explore reports the failure in one line and displays the list without path changes
