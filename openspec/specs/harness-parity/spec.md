# harness-parity Specification

## Purpose

*To be determined — brief description of what this capability does and why it exists.*

## Requirements

### Requirement: Report malformed input consistently

Both harnesses SHALL reject an unknown option with the same validation outcome before change-name resolution or worker dispatch, and SHALL preserve equivalent `--fast-track` behavior for valid flag orderings.

#### Scenario: Missing values fail in both harnesses

- **WHEN** either harness receives `--unknown-flag` without a value or immediately followed by another option
- **THEN** it reports the same unknown-option outcome and performs no dispatch

#### Scenario: Flag order remains equivalent in both harnesses

- **WHEN** either harness receives a fast-track token beside an unknown option, in either order
- **THEN** it keeps fast-track behavior equivalent and rejects the unknown option with the same literal before any dispatch

#### Scenario: Documentation surfaces are covered by parity checks

- **WHEN** the contract suite checks wrapper option support
- **THEN** it asserts equivalent flag documentation in both harness wrapper pairs and in the named shared command/coordinator contracts

### Requirement: Supported harnesses share selector titles and order

The shared crystallization-close selector contract MUST keep the selector titles and their order identical across Claude Code and opencode while using each harness's native option picker.

#### Scenario: Both supported harnesses present the renamed selector

- **WHEN** either supported harness presents the crystallization-close selector
- **THEN** it presents `Plan - Unattended`, `Direct Build - Unattended`, and `Manual` in the same order.
