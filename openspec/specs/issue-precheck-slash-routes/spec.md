# issue-precheck-slash-routes Specification

## Purpose

TBD - created by archiving change precheck-ignore-web-routes. Update Purpose after archive.

## Requirements

### Requirement: A slash-leading token is a path reference only when its first segment exists at the filesystem root

The issue reference precheck SHALL classify a token that starts with a slash as a path reference only when its first segment exists at the filesystem root of the resolved `--cwd` volume. A relative `--cwd` SHALL resolve to the same root. The first segment is the part of the token before its second slash, or the whole token when it has no second slash, without a trailing line suffix such as `:12`. Parameters, a query, or a file extension in the token SHALL NOT change the rule, and the project root SHALL NOT be searched for the first segment. A slash-leading token that is not a path reference SHALL count in none of `checked`, `unchecked`, and `missing`. Every consumer of the precheck SHALL apply this rule.

#### Scenario: Web route whose first segment is absent at the root is not a reference

- **WHEN** an issue cites `/zone/pantry` and `/zone` does not exist at the filesystem root
- **THEN** the precheck counts the token in none of `checked`, `unchecked`, and `missing`

#### Scenario: Route with parameters or a query follows the same rule

- **WHEN** an issue cites `/recipes/:id`, `/zone/[id]`, and `/search?q=x`, and none of their first segments exists at the filesystem root
- **THEN** the precheck counts none of them

#### Scenario: Path whose first segment exists at the root is checked

- **WHEN** an issue cites `/tmp/x`, `/tmp` exists at the filesystem root, and the path leads outside the project
- **THEN** the precheck counts the token in `checked` and lists it in `missing` without reading it, whether or not the path exists on the machine

#### Scenario: The file extension plays no part

- **WHEN** an issue cites `/api/data.json` and `/api` does not exist at the filesystem root
- **THEN** the precheck counts the token in none of `checked`, `unchecked`, and `missing`

#### Scenario: Project path written with a leading slash is not checked

- **WHEN** an issue cites `/sai/tools`, `sai/tools` exists in the project, and `/sai` does not exist at the filesystem root
- **THEN** the precheck counts the token in none of `checked`, `unchecked`, and `missing`

#### Scenario: Unattended import of an issue that cites web routes

- **WHEN** `/sai-plan` imports a ready issue whose only slash-leading tokens are web routes with first segments absent at the filesystem root
- **THEN** the import does not refuse the issue because of those tokens

### Requirement: A slash word is never checked as a path

The issue reference precheck SHALL NOT check a slash word, a slash followed by one segment that starts with a letter and holds only letters, digits, and hyphens, even when that segment exists at the filesystem root.

#### Scenario: Slash word stays unchecked

- **WHEN** an issue cites `/tmp` or `/sai-plan`
- **THEN** the precheck counts the token in none of `checked`, `unchecked`, and `missing`

### Requirement: A bare slash and a token with an empty first segment are never references

The issue reference precheck SHALL NOT treat a bare slash or a token whose first segment is empty as a reference. Such a token SHALL count in none of `checked`, `unchecked`, and `missing`.

#### Scenario: Bare slash is not counted

- **WHEN** an issue cites a bare `/`
- **THEN** the precheck counts the token in none of `checked`, `unchecked`, and `missing`

### Requirement: Paths without a leading slash keep their current classification

The issue reference precheck SHALL classify a token that does not start with a slash exactly as it did before this rule was introduced.

#### Scenario: Relative path is classified as before

- **WHEN** an issue cites `sai/tools/issue-precheck.js`
- **THEN** the precheck classifies the token as it did before the root rule

### Requirement: The precheck states the root rule in its help and header

The `--help` text and the header comment of `sai/tools/issue-precheck.js` SHALL state which slash-leading tokens are checked as paths, that a reference outside `--cwd` is reported missing and never read, and that only the first segment of a slash-leading token is looked up outside `--cwd`.

#### Scenario: Help states the rule

- **WHEN** a user runs the precheck with `--help`
- **THEN** the help text states that a slash-leading token is checked only when its first segment exists at the filesystem root
