# plan-proof-approve-input-rules Specification

## Purpose

TBD - created by archiving change plan-brief-and-proof-inputs. Update Purpose after archive.

## Requirements

### Requirement: approve --help SHALL state the input rules of a plan

The help of `plan-proof.js approve` SHALL state that `inputs` accepts files and directories, that a directory is digested over its files while its `.git` and `node_modules` entries are skipped, that `stages` and `roles` are non-empty lists of distinct names beginning with a lowercase letter or digit and containing only lowercase letters, digits and hyphens up to 64 characters, and that a shell line runs as `["bash", "-c", "<line>"]`.

#### Scenario: Help lists the input rules

- **WHEN** a user runs `plan-proof.js approve --help`
- **THEN** the output states the directory rule, the skipped entries, the name format of stages and roles, and the `bash -c` form

#### Scenario: Closed schema unchanged

- **WHEN** a plan contains a key outside `version` and `checks`, or a check key outside the closed set
- **THEN** `approve` rejects the plan as before, and the help states the same closed schema
