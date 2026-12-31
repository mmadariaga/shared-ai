# pr-title-validation Specification

## Purpose
Defines the pull request title rules enforced before PR creation.

## Requirements

### Requirement: pr-title-validation enforces pull request title format rules

The pr-title-validation check SHALL enforce three rules on pull request title text: length MUST NOT exceed 70 characters, a Conventional Commits type/scope prefix MUST be present, and a trailing period MUST NOT be present. Emoji characters, digits, `#`, and `*` MUST NOT by themselves cause a violation. The check SHALL be callable as the `pr-title-rules` subcommand of `sai/tools/lint.js` and exported as the `checkPrTitleRules` function for programmatic use.

#### Scenario: validates via CLI subcommand
- **WHEN** the pr-title-rules check is invoked as `lint.js pr-title-rules <title-text>`
- **THEN** it validates the title against all three format rules and exits 0 on conformance, exit 1 with findings when violations are detected
- **AND** findings are reported line-by-line on stdout

#### Scenario: validates via exported function
- **WHEN** `checkPrTitleRules(titleString)` is called as an imported function
- **THEN** it validates the title and returns an array of violation objects (empty array if no violations)
- **AND** each violation object contains file (the string "pull request"), line, problem (violation code such as "TITLE_TOO_LONG", "INVALID_FORMAT", or "TRAILING_PERIOD"), and detail (human-readable description)

#### Scenario: detects all four violation types
- **WHEN** pr-title-validation checks a malformed title
- **THEN** it reports all applicable violations: length > 70 characters, absence of type prefix, or trailing period
- **AND** exit 0 if compliant, exit 1 if any violation is found

#### Scenario: respects Conventional Commits prefix requirement
- **WHEN** a title lacks a Conventional Commits type/scope (type: scope or type: format)
- **THEN** it reports INVALID_FORMAT violation
- **AND** the check rejects the title

#### Scenario: accepts emojis, digits, # and *
- **WHEN** a title with an emoji (a flag or a keycap sequence included), digits, `#`, or `*` meets the three rules
- **THEN** it reports no violation

#### Scenario: keeps the type prefix first in an emoji title
- **WHEN** the check receives `feat: ✨ add export` and `✨ feat: add export`
- **THEN** the first title reports no violation and the second reports only INVALID_FORMAT

#### Scenario: keeps the length limit in an emoji title
- **WHEN** a title with a type prefix, an emoji, and no trailing period is longer than 70 characters, where one emoji can count as two or more characters
- **THEN** it reports only TITLE_TOO_LONG
