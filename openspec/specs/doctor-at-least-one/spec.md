# doctor-at-least-one Specification

## Purpose
TBD - created by archiving change dual-subagent-depth-v1-v2. Update Purpose after archive.

## Requirements

### Requirement: Doctor validates experimental.subagent_depth with minimum 3

Doctor SHALL validate the winning config file read-only without creating, modifying, or deleting any file, requiring `experimental.subagent_depth` present with a numeric value at least 3. A top-level `subagent_depth` SHALL be ignored. A missing key, a value below 3, a wrong-type value, or a non-object `experimental` container SHALL error; unreadable, unparsable, non-object-root, or missing-parser states SHALL warn or skip without content validation.

#### Scenario: Valid experimental depth passes
- **WHEN** doctor checks a winning file whose `experimental.subagent_depth` is 3 or higher
- **THEN** the depth check passes with ok severity

#### Scenario: Top-level depth does not affect a valid experimental depth
- **WHEN** doctor checks a winning file with `experimental.subagent_depth` at least 3 and a top-level `subagent_depth` of any value, including below 3
- **THEN** the depth check passes with ok severity

#### Scenario: Missing experimental depth errors even with a valid top-level key
- **WHEN** doctor checks a winning file with no `experimental.subagent_depth` and a top-level `subagent_depth` of at least 3
- **THEN** the depth check errors stating that opencode v2 does not read a top-level `subagent_depth` and requesting re-run of the installer to backfill `experimental.subagent_depth` at 3

#### Scenario: Below-minimum or wrong-type experimental depth errors
- **WHEN** doctor checks a winning file whose `experimental.subagent_depth` is below 3 or non-numeric, or whose `experimental` container is not an object
- **THEN** the depth check errors naming the invalid key and its minimum-3 expectation

#### Scenario: Unreadable or unparsable warns read-only without validation
- **WHEN** doctor cannot read the winning file or cannot parse it as a JSONC object or the parser is unavailable
- **THEN** the depth check warns or skips without content validation and writes nothing

### Requirement: Doctor reports a project opencode config that lowers the depth

Doctor SHALL also read the checked project's `opencode.json`, which merges over the user-global config. When it sets `experimental.subagent_depth` below 3, doctor SHALL report an error naming the project file, the minimum, and the fix of raising it or removing the key. An absent file or key and a valid value SHALL add no error; an unparsable file or unavailable parser SHALL warn and skip.

#### Scenario: a project file lowers the depth

- **WHEN** doctor checks a project whose `opencode.json` sets `experimental.subagent_depth` to 2 while the user-global file is valid
- **THEN** doctor reports an error naming the project file and the minimum 3, and the user-global check still passes

#### Scenario: a project file at the floor adds no record

- **WHEN** doctor checks a project whose `opencode.json` sets `experimental.subagent_depth` to 3
- **THEN** doctor adds no depth record for the project file
