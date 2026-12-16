# backfill-draft-transport Specification

## Purpose
TBD - created by archiving change transfer-file-references-backfill. Update Purpose after archive.

## Requirements

### Requirement: One transfer directory per backfill invocation

The `/sai-backfill` coordinator and Explore Direct Build route SHALL run `subagent-reports.js open --harness <claude|opencode>` before the first backfill worker dispatch and retain its returned directory as invocation-scoped state for drafts. The report directory SHALL be a second, separate directory: standalone `/sai-backfill` SHALL open it with another `subagent-reports.js open` call before the first dispatch, and Direct Build SHALL keep sending its own; reports and drafts SHALL never share one directory. Exit 2 of either call SHALL report the verbatim error and stop before dispatch or final writes. Ordinary backfill SHALL retain its invocation-close cleanup and close only its named transfer directory on completed, failed, or cancelled closure, and SHALL close its report directory the same way unless the run stopped on an unresolved obstacle, which keeps it. Direct Build SHALL retain its separate draft directory through archive, corrections, validation, recovery, interruption, and exhausted or otherwise unresolved closure. Its report and draft evidence SHALL be cleaned up only after accepted route closure when no continuation or recovery needs them.

#### Scenario: A missing temp root stops before dispatch
- **WHEN** `open` exits 2 at backfill invocation start, for the transfer directory or the report directory
- **THEN** the coordinator reports the verbatim error and dispatches no worker and writes no file

#### Scenario: The directory survives until close
- **WHEN** a Direct Build backfill stage moves from prepare to execute
- **THEN** the transfer directory still exists through archive and corrections and remains available until accepted terminal closure permits cleanup

#### Scenario: Unresolved close retains drafts
- **WHEN** Direct Build closes with interrupted or exhausted report verification
- **THEN** the draft transfer directory and references remain retained with the report evidence rather than being removed at that unresolved close

### Requirement: Transfer directory disclosed only with the task

The coordinator SHALL deliver the transfer directory to the backfill worker only in the message that carries its task, which is its creation message, through `--transfer-dir <dir>` ahead of the envelope, never as a message of its own; `original_envelope` SHALL remain exactly `arguments_value`. On every route, ordinary and full Direct Build alike, the outermost `--report-dir <absolute path>` line SHALL precede it; the worker SHALL strip the report line first, then the transfer line, and keep both paths as invocation-scoped state outside `$ARGUMENTS`. A dispatch needing the transfer line and lacking it SHALL return `failed` with no changes and a summary naming the missing line, with no inline draft-content fallback. Reports SHALL use private report references on every route, with draft references retained inside the report and their own separate directory. The archive `--fix-delta-headers` envelope SHALL carry the report line and no transfer line, and SHALL return its corrected content in the `corrected_specs` field of a report.

#### Scenario: A missing transfer line fails closed
- **WHEN** the creation message of an ordinary or Direct Build backfill task lacks the `--transfer-dir` line
- **THEN** the worker reports failed in a saved report naming the missing line, performs no draft writes, and returns no draft content

#### Scenario: Full Direct Build has two separate directory lines
- **WHEN** full Direct Build creates the backfill worker with its task
- **THEN** report-dir is outermost, transfer-dir follows it, and both are stripped before ordinary envelope parsing, exactly as on the standalone route

### Requirement: Worker hands drafts over as references

After composing its drafts, the backfill worker SHALL write each draft with `subagent-reports.js put` at the path that mirrors its destination relative to `openspec/changes/{name}/` (`.openspec.yaml`, `proposal.md`, `specs/<capability>/spec.md`) and SHALL return its terminal `completed` report, saved in the report directory, with a `draft_references` field: a list carrying exactly one `{path, sha256, destination}` entry per draft and no draft content. The worker SHALL NOT write transfer files through any other tool and SHALL NOT write any repository file on the ordinary route or the prepare stretch. When the helper is unavailable or its invocation is denied, the worker SHALL return `failed` naming the blocked operation and SHALL NOT fall back to inline content.

#### Scenario: Completed payload carries references only

- **WHEN** the worker completes draft composition
- **THEN** the accepted payload of its terminal report lists one reference per draft with its absolute transfer path, sha256, and final destination, and contains no draft text

#### Scenario: A denied helper fails without inline content

- **WHEN** the worker's `subagent-reports.js put` invocation is denied or the helper is unavailable
- **THEN** the worker returns `failed` naming the blocked operation and the route performs no final write

### Requirement: Coordinator verifies references before any use

The coordinator's `validate-backfill-drafts.js validate` run SHALL verify every reference through the `subagent-reports.js` verification before any other draft check, and SHALL reject duplicate destinations and any destination other than `openspec/changes/{name}/.openspec.yaml`, `openspec/changes/{name}/proposal.md`, and `openspec/changes/{name}/specs/{capability}/spec.md`. A verification failure — a missing or unreadable file, a sha256 mismatch, a path outside the transfer directory, a repository path, or a path reached through a symbolic link — SHALL cause no final write and SHALL resume the same worker with the verbatim result to request a corrected result with new references. With every reference verified, the tool SHALL read each transfer file and apply the existing validation rules unchanged.

#### Scenario: A mismatched reference is sent back

- **WHEN** a returned reference fails verification inside `validate`
- **THEN** the coordinator writes nothing and resumes the same worker with the verbatim result for corrected references

#### Scenario: A duplicate destination is rejected

- **WHEN** two references name the same destination
- **THEN** the coordinator rejects the result and writes nothing

### Requirement: Latest references supersede earlier ones

A corrected worker result SHALL re-`put` every changed draft and return the complete latest `draft_references` list, which SHALL supersede every earlier reference. The coordinator and any replacement worker SHALL use only the latest references, and continuation, reconstruction, and execute-order state SHALL carry the transfer directory path and those references only, never complete draft contents.

#### Scenario: A correction replaces the reference set

- **WHEN** the worker returns a corrected result after a verification, validation, preflight, or findings continuation
- **THEN** the coordinator discards the earlier references and verifies and validates only the new list

### Requirement: Ordinary route materializes validated drafts

Ordinary backfill SHALL require a successful receiver-side `validate-backfill-drafts.js validate` of the complete set (schema, header and preservation preflight, and OpenSpec CLI validation) before any write. The coordinator SHALL write the drafts only through `validate-backfill-drafts.js write` with the accepted fingerprint, which checks that fingerprint against the same complete reference set and current specifications, configuration, and schemas, reverifies all references, and checks every destination before its first write. A mismatch or any other failure before the first write SHALL write nothing and require repeated validation. Only a fully validated, fresh set SHALL be written, byte-for-byte, to its allowed destinations; a failure after the first write SHALL report the written and unwritten destinations.

#### Scenario: Validated drafts reach the change directory byte-for-byte
- **WHEN** all checks pass and accepted inputs remain unchanged immediately before writing
- **THEN** `write` copies the verified files to their change destinations byte-for-byte and prints the written destinations

### Requirement: Direct Build execute order carries references

The Direct Build execute order SHALL contain the confirmed change name, exact latest validated draft references, and the accepted receiver-validation fingerprint, never draft content. The worker SHALL validate marker, name, allow-list, duplicate-free destination set, reference identity, and pending execution state. It SHALL then write through `validate-backfill-drafts.js write` with the accepted fingerprint, which checks it over the complete draft set and current specifications, configuration, and schemas, and verifies every reference and destination before its first write; scenario preservation against current main specs is part of the receiver validation that fingerprint binds. Missing or stale evidence or failed checks SHALL write nothing and return diagnostics for repeated receiver validation. Only all-passing checks SHALL permit the byte-for-byte write.

#### Scenario: Execute materializes verified references
- **WHEN** the worker receives a valid pending order with the accepted fingerprint and exact references
- **THEN** `write` verifies references and complete-set fingerprint freshness before writing only the named destinations, and the worker reports the written paths

#### Scenario: An unverifiable reference writes nothing
- **WHEN** a reference fails verification
- **THEN** the worker writes no destination and returns failed with the helper report

#### Scenario: Changed main specs invalidate stale preservation evidence
- **WHEN** main specifications change after receiver validation
- **THEN** the worker rejects stale validation evidence and writes no draft until repeated receiver validation succeeds

### Requirement: Transfer helper grants on command profiles

`sai/install-manifest.json` SHALL add the shell grant `node {sai}/tools/subagent-reports.js *` to the `archive-command` and `backfill-command` profiles alongside their existing grants, and the `backfill-command` profile SHALL also carry `node {sai}/tools/validate-backfill-drafts.js *`, the tool that validates and writes its drafts; no new tool is added for either harness. The `merge-command` profile SHALL carry no `subagent-reports.js` grant of its own: `/sai-merge` uses no draft transfer files and opens its report directory through the `node {sai}/tools/subagent-reports.js open *` grant it inherits from `coordinator`.

#### Scenario: Command profiles carry the transfer grant

- **WHEN** the archive, backfill, and merge command profiles are read from the install manifest
- **THEN** the archive and backfill shell grant lists contain `node {sai}/tools/subagent-reports.js *` and the merge profile has no such grant of its own

### Requirement: Direct Build corrections are verified before rewriting drafts

After an archive failure, the same backfill worker SHALL recompose only named draft sections from existing grounding and diagnostic evidence, put corrected drafts into transfer files, run its author `validate-backfill-drafts.js validate` (which includes preservation checking), and return the complete latest references without repository writes. The receiver SHALL independently verify and validate the complete corrected set with the OpenSpec CLI and check freshness before authorizing exact corrected references with the accepted fingerprint. The worker SHALL rewrite only the named corrected drafts through `validate-backfill-drafts.js write --only`, which reverifies references and checks full-set freshness against the accepted fingerprint, binding the preservation result of that receiver validation, before its first write. Correction SHALL complete the pending correction without replaying an initial order or granting commit authority. A repeated defect without progress SHALL end corrections with its verbatim failure.

#### Scenario: Correction first returns temporary references
- **WHEN** archive-failure feedback names sections to correct
- **THEN** the worker returns author-checked temporary draft references without rewriting repository files

#### Scenario: Receiver approves exact corrected bytes
- **WHEN** the receiver validates the complete corrected set and authorizes exact references with their fresh accepted fingerprint
- **THEN** the worker repeats reference, preservation, and freshness checks before rewriting only the named drafts and reporting each path

#### Scenario: Correction does not replay execution or authorize commit
- **WHEN** an authorized correction finishes
- **THEN** it closes only the pending correction without replaying execution or authorizing a commit

### Requirement: The backfill worker contract states its reference-only payload

The worker contract SHALL return draft_references to transfer files and never draft content on ordinary or Direct Build paths. It SHALL retire scenario_exception_reference and temporary exception metadata. The archive header-fix continuation SHALL remain the sole content-returning exception, returning its corrected specs in the `corrected_specs` field of a saved report, a list of `{destination, content}` entries, which the archive coordinator validates with `--command backfill` before reading.

#### Scenario: The worker contract names its content exception
- **WHEN** the backfill worker contract is read
- **THEN** Draft transfer returns draft references only, no scenario-exception reference, and the delta header fix (`steps/delta-header-fix.md`) remains the sole corrected-content payload, carried in the `corrected_specs` report field
