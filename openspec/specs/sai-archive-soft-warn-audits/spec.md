# sai-archive-soft-warn-audits Specification

## Purpose

Define archive-time artifact classification, soft warnings, and gating behavior for SAI archive flows.

## Requirements

### Requirement: CLI archive runs only when CORE is complete

The `sai-archive` command SHALL run its classification check before archive mutation. When all required CORE artifacts are complete, AUDIT-only gaps SHALL remain informational and the coordinator SHALL then run exactly `openspec archive <name> --yes --json`. No OpenSpec skill is loaded and no manual synchronization or move is performed.

#### Scenario: Classification precedes CLI archive

- **WHEN** all CORE artifacts are complete and the archive flow reaches mutation
- **THEN** classification completes first and the coordinator invokes the CLI archive primitive and no manual sync or move step

#### Scenario: Classification check runs before the CLI archive

- **WHEN** the `sai-archive` command reaches the artifact-completion phase
- **THEN** the classification logic runs first and control passes to the CLI archive flow only after the CORE/AUDIT decision is known

### Requirement: No new flags and no upstream modifications

The AUDIT soft-warning behavior SHALL live in the archive plan tool (`sai/tools/archive-plan.js`, described by `sai/commands/archive/instructions.md`) and SHALL NOT introduce any new CLI flag, environment variable, or argument to `sai-archive`. It SHALL NOT modify OpenSpec-generated skill files or the `sai-workflow` schema (`openspec/schemas/sai-workflow/schema.yaml`).

#### Scenario: Non-interactive archive run with AUDIT-only gaps

- **WHEN** the `sai-archive` command runs in a non-interactive context (no `AskUserQuestion` available) for a change with all five CORE artifacts present and at least one AUDIT artifact missing
- **THEN** the command MUST emit the AUDIT soft warning to stdout
- **THEN** the command MUST run `openspec archive <name> --yes --json`, which moves the change to `openspec/changes/archive/YYYY-MM-DD-<name>`
- **THEN** the command MUST NOT halt or error

### Requirement: AUDIT soft-warning message format

When one or more AUDIT artifacts are missing, `sai-archive` MUST emit exactly one informational message before continuing. The message SHALL list each missing AUDIT artifact by its kebab-case artifact id (`review`, `security`, `performance`, `accessibility`) and SHALL indicate the message is informational, not an error.

#### Scenario: Single AUDIT artifact missing

- **WHEN** `security.md` is the only missing AUDIT artifact and all CORE artifacts are present
- **THEN** the command MUST print a single line that names `security` and labels the message as informational
- **THEN** the command MUST continue with the archive flow

#### Scenario: Multiple AUDIT artifacts missing

- **WHEN** `security.md` and `accessibility.md` are both missing and all CORE artifacts are present
- **THEN** the command MUST print a single line that lists both `security` and `accessibility`
- **THEN** the command MUST continue with the archive flow

#### Scenario: All AUDIT artifacts are present

- **WHEN** all four AUDIT artifacts (`review`, `security`, `performance`, `accessibility`) are present and all five CORE artifacts are `done`
- **THEN** the command MUST NOT emit any AUDIT-missing diagnostic
- **THEN** the archive flow MUST proceed silently

### Requirement: AUDIT artifact with "Not Applicable" justification is treated as done

When an AUDIT artifact file exists and its content includes a "Not Applicable" heading (`## Not Applicable`) followed by a justification, the `sai-archive` command MUST treat the artifact as `done` for the purposes of the soft-warning check. The justification SHALL be any non-empty prose that explains why the surface does not apply to the change. This aligns with the documented convention in `AGENTS.md` ("required; N/A justification if not applicable") and with the explicit "Not Applicable" support in the AUDIT templates of the `sai-workflow` schema.

#### Scenario: AUDIT artifact exists with "Not Applicable" justification

- **WHEN** an AUDIT artifact file (e.g. `security.md`, `performance.md`, `accessibility.md`) exists and its content includes `## Not Applicable` (or an equivalent heading) followed by a justification
- **THEN** that artifact MUST be treated as `done`
- **THEN** the command MUST NOT emit an AUDIT soft warning for it
- **THEN** the archive flow MUST proceed

#### Scenario: AUDIT artifact exists with N/A justification while others are missing

- **WHEN** `security.md` exists with a `## Not Applicable` justification, `accessibility.md` does not exist, and all five CORE artifacts are present
- **THEN** the command MUST treat `security` as `done` and MUST NOT include `security` in any AUDIT-missing diagnostic
- **THEN** the command MUST emit the AUDIT soft warning listing only `accessibility`
- **THEN** the archive flow MUST proceed

### Requirement: Read-only delta comparison supplies informational CLI context

The archive plan tool `sai/tools/archive-plan.js` SHALL compare delta specs with their matching main specs and report additions or differences as informational context. The comparison SHALL not expose a synchronization choice or perform writes; the coordinator or validated Direct Build execute continuation SHALL rely on the CLI archive command to synchronize and move the change.

#### Scenario: A delta capability has no matching main spec

- **WHEN** a delta capability has no matching `openspec/specs/<capability>/spec.md`
- **THEN** the plan reports `[ADD] <capability>` as informational context and the later CLI archive invocation remains responsible for creating the main spec and moving the change

### Requirement: Artifact classification into CORE and AUDIT

The `sai-archive` command SHALL classify the eight artifacts defined by the `sai-workflow` schema into two groups:

- **CORE** (blocking): `proposal`, `specs`, `design`, `tasks`.
- **AUDIT** (informational only): `review`, `security`, `performance`, `accessibility`.

The classification SHALL be computed by the archive plan tool `sai/tools/archive-plan.js`, which reports it in the plan's `report_lines`, and `sai/commands/archive/instructions.md` SHALL describe that plan, whose field list `archive-plan.js --help` documents (no CLI flags, no environment variables, no schema changes). The tool SHALL classify eight artifacts in total, and neither the tool nor the instruction file SHALL refer to "ten", "eleven", `interfaces`, or `change-overview`.

The `sai-archive` Classification Check SHALL evaluate the four CORE artifacts and the four AUDIT artifacts only. No artifact id outside those two groups SHALL appear in the "Missing CORE artifact(s)" halt message or the "informational: missing AUDIT artifact(s)" message under any input condition, and no third classification group exists.

#### Scenario: The classification names eight artifacts

- **WHEN** the `sai-archive` Classification Check is read
- **THEN** it names eight artifacts in the CORE and AUDIT groups and contains no reference to eleven, ten, or nine artifacts

#### Scenario: All eight artifacts are present and complete

- **WHEN** the `sai-archive` command runs for a change whose eight `sai-workflow` artifacts all exist and have status `done` in `openspec status --change "<name>" --json`
- **THEN** the command MUST proceed with the archive flow without emitting a CORE-missing or AUDIT-missing diagnostic
- **AND** the command MUST NOT log any reference to a retired artifact id in the diagnostic output

#### Scenario: Only AUDIT artifacts are missing

- **WHEN** the `sai-archive` command runs for a change where all four CORE artifacts exist with status `done` and one or more of `review`, `security`, `performance`, `accessibility` are missing
- **THEN** the command MUST emit one informational message listing the missing AUDIT artifact names
- **AND** the command MUST proceed with the archive flow without invoking any confirmation prompt for the missing AUDIT artifacts

#### Scenario: One or more CORE artifacts are missing

- **WHEN** the `sai-archive` command runs for a change where any of `proposal`, `specs`, `design`, `tasks` is missing or has status other than `done`
- **THEN** the command MUST halt immediately and print a single error message that lists every missing CORE artifact by name
- **AND** the command MUST NOT perform the archive move and MUST NOT emit any AUDIT soft warning

#### Scenario: No third classification group exists

- **WHEN** the `sai-archive` command runs for a change where all four CORE and all four AUDIT artifacts are present with status `done`
- **THEN** the command MUST proceed with the archive flow without halting, prompting, or emitting any diagnostic

#### Scenario: A retired state key is ignored at archive time

- **WHEN** the `sai-archive` command runs for a change whose `.openspec.yaml` still carries a retired `overview.state` key
- **THEN** the command MUST ignore that key and emit no diagnostic for it
- **AND** the archive flow MUST proceed

#### Scenario: A retired artifact file emits no AUDIT line

- **WHEN** the `sai-archive` command runs for a change that holds no `change-overview.md` file
- **THEN** the command MUST emit no AUDIT line for it, because it is not a `sai-workflow` artifact
- **AND** the archive flow MUST proceed

#### Scenario: A retired artifact on disk does not join a CORE gap

- **WHEN** the `sai-archive` command runs for a change where a retired artifact id is present on disk and at least one CORE artifact is also missing or not `done`
- **THEN** the command MUST halt with the existing single "Missing CORE artifact(s): <id1>, <id2>" error
- **AND** the listed CORE ids MUST NOT include the retired id
- **AND** the command MUST NOT emit any AUDIT soft warning

#### Scenario: A retired artifact on disk does not join an AUDIT gap

- **WHEN** the `sai-archive` command runs for a change where all four CORE artifacts are `done`, a retired artifact id is present on disk, and one or more AUDIT artifacts are also missing
- **THEN** the command MUST emit exactly one informational line listing the missing AUDIT artifact names
- **AND** the listed AUDIT ids MUST NOT include the retired id
- **AND** the archive flow MUST proceed

### Requirement: Backfilled changes explicitly skip the design CORE artifacts

When the `backfilled` field in `openspec/changes/<name>/.openspec.yaml` resolves to `true` (per the existing resolution rules in `sai/commands/archive/instructions.md`), the `sai-archive` Classification Check MUST treat `design` and `tasks` as if they were `done` for the purposes of the CORE check. This is a robustness rule: a backfilled change is reconstructed from a change document and produces no design phase, so the explicit treatment prevents the backfill path from depending on a transitive absence.

The requirement is at the behavior level, not the implementation level. The implementation MAY satisfy it by naming `design` and `tasks` in the backfill skip list, OR by structuring the CORE check so that both are excluded under the backfilled condition. Both implementations are conformant.

#### Scenario: Backfilled change with proposal and specs only

- **WHEN** the `sai-archive` command runs for a change where `backfilled === true` and only `proposal` and `specs` exist with status `done` (no `design.md`, no `tasks.md`)
- **THEN** the command MUST NOT halt with a CORE-missing diagnostic
- **AND** the command MUST NOT emit any diagnostic naming `design` or `tasks`
- **AND** the archive flow MUST proceed exactly as before this change (proposal + specs → archive)

#### Scenario: Backfilled change where the design artifacts are incidentally present

- **WHEN** the `sai-archive` command runs for a backfilled change and `design.md` or `tasks.md` exists on disk (manually authored, stale, or otherwise incidentally present)
- **THEN** the command MUST treat `design` and `tasks` as skipped regardless of their on-disk status
- **AND** the archive flow MUST proceed without halting on either artifact
