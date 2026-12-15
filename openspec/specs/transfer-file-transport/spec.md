# transfer-file-transport Specification

## Purpose
TBD - created by archiving change transfer-file-references-backfill. Update Purpose after archive.

## Requirements

### Requirement: Harness temp root resolution

`sai/tools/subagent-reports.js` SHALL place every transfer directory under the SAI temp root that the shared module `sai/tools/temp-root.js` resolves: the real form of the temp base followed by the harness folder and `sai`, which is `/tmp/opencode/sai` for opencode and `/tmp/claude-{uid}/sai` for Claude Code on Linux when `/tmp` is a real directory, and `<real os.tmpdir()>/<harness>/sai` on Windows and macOS (an 8.3 short name expanded, a link such as macOS `/var` followed). It SHALL reject any harness other than `claude` or `opencode` and SHALL keep no root logic of its own. On Linux a missing harness root SHALL NOT be created and SHALL be reported as a concrete blocker; the harness root and `sai/` MUST be existing directories that are not symbolic links.

#### Scenario: opencode on Linux uses its fixed root

- **WHEN** the root is resolved for opencode on Linux and `/tmp` is a real directory
- **THEN** transfer directories live under `/tmp/opencode/sai`, and Claude Code on Linux uses `/tmp/claude-{uid}/sai`

#### Scenario: A missing root is never created

- **WHEN** the harness root does not exist on Linux
- **THEN** the module raises a blocker naming the root and creates nothing

#### Scenario: A symbolic-link or file root is rejected

- **WHEN** the harness root or its `sai/` folder is a symbolic link or a regular file
- **THEN** the module rejects it as not an existing non-link directory

#### Scenario: Transfer directories use the real temp base

- **WHEN** the temp base is reached through a link or an 8.3 short name
- **THEN** transfer directories live under the real form of the temp base

### Requirement: Open creates one private per-invocation transfer directory

`subagent-reports.js open --harness <claude|opencode>` SHALL create one unique directory named `sai-transfer-XXXXXX` under the SAI temp root through `temp-root.js`, set its mode to `0700` on POSIX, write a `.sai-transfer` marker file inside it, and return its absolute real path as `dir`. When the temp root is missing or unusable, `open` SHALL exit 2 with the blocker message and create nothing.

#### Scenario: Open returns a private directory

- **WHEN** `open` runs with an existing temp root on POSIX
- **THEN** it returns the absolute path of a new `sai-transfer-` directory under the SAI temp root with mode `0700` that contains the marker file

#### Scenario: Open stops on a missing root

- **WHEN** `open` runs and the Linux harness temp root is missing
- **THEN** it exits 2 with the blocker message and no directory is created

### Requirement: Transfer directory identity

`put`, `verify`, `materialize`, and `close` SHALL accept a directory only when it is an absolute path to an existing non-link directory whose name matches `sai-transfer-XXXXXX`, that contains the `.sai-transfer` marker file, and that is owned by the current user on POSIX; any other directory SHALL fail the check with exit 1.

#### Scenario: A foreign directory is refused

- **WHEN** `put` or `verify` names a directory that lacks the transfer name or marker
- **THEN** the helper exits 1 and reads or writes nothing in it

### Requirement: Put writes standard input inside the transfer directory

`subagent-reports.js put --dir <dir> --path <relative> [--exclusive] [--command <name>] [--input-file <path>]` SHALL, once the liveness and validation checks of the requirements below pass, write the bytes read from the input file, or from standard input when no input file is given, to the forward-slash relative path inside the transfer directory, creating intermediate plain directories, and SHALL return the absolute `path` and the `sha256` of the written bytes. The input file SHALL be read through the shared input reader, so a missing, unreadable, or empty input file fails naming the path and writes nothing. Without `--exclusive`, writing the same path again SHALL replace the file. With `--exclusive`, the file SHALL be created by one exclusive-create open, so an existing name (a file, a symbolic link, anything) fails atomically with exit 1 and leaves the existing entry and its sha256 unchanged, and a failed write leaves no partial file. An absolute path, a path with an empty, `.`, or `..` segment, a backslash or colon, or a reserved name (the marker `.sai-transfer`, the implement ownership marker `.sai-implement-owner`, the ledger `.sai-accepted`, `.sai-retired`, or `.sai-plan-owner`) SHALL be rejected, and an existing intermediate entry that is not a plain directory, or a target that is not a regular file, SHALL fail the check.

#### Scenario: Put returns path and hash

- **WHEN** a worker passes content to `put` with a valid relative path, as an input file or on standard input
- **THEN** the file holds exactly those bytes and the result carries its absolute path and sha256

#### Scenario: An escaping path is rejected

- **WHEN** `put` receives an absolute path, a `..` segment, a backslash, the marker name, or the ledger name
- **THEN** it exits with a failure and writes nothing

#### Scenario: An exclusive put never replaces a file

- **WHEN** `put --exclusive` targets a name that already exists in the transfer directory
- **THEN** it fails and the existing file and its sha256 stay unchanged

#### Scenario: A put without the flag still replaces

- **WHEN** `put` without `--exclusive` targets a name that already exists
- **THEN** the file holds the new bytes and the result carries their sha256

### Requirement: Verify checks location, links, and hash

`subagent-reports.js verify --dir <dir> --path <absolute> --sha256 <hex>` SHALL succeed only when the path lies inside the transfer directory and is neither the marker file nor the ledger file, no path component below the directory is a symbolic link, the target is a readable regular file, the sha256 is 64 lowercase hexadecimal characters, and the file's sha256 equals it. Any other case SHALL exit 1, including a missing file, a repository path, and a `..` traversal that resolves outside the directory.

#### Scenario: A matching reference verifies

- **WHEN** `verify` receives the path and sha256 returned by `put`
- **THEN** it exits 0

#### Scenario: A changed or misplaced file fails

- **WHEN** the file content no longer matches the sha256, or the path lies outside the directory or passes through a symbolic link
- **THEN** `verify` exits 1 with a check failure

### Requirement: Materialize copies only verified bytes

`subagent-reports.js materialize --dir <dir> --path <absolute> --sha256 <hex> --destination <path> [--cwd <root>]` SHALL verify the reference and write exactly the verified bytes to the destination resolved against `--cwd` (default the working directory), creating missing parent directories. The destination MUST stay inside that root, including through symbolic-linked ancestors, and an existing destination that is not a regular file SHALL be refused. On any check failure `materialize` SHALL write nothing.

#### Scenario: Materialized content is byte-identical

- **WHEN** `materialize` runs on a verified reference
- **THEN** the destination holds bytes identical to the transfer file, with parent directories created as needed

#### Scenario: Content changed after validation is not written

- **WHEN** the transfer file changed after its reference was recorded
- **THEN** `materialize` exits 1 and the destination is not written

#### Scenario: An escaping destination is refused

- **WHEN** the destination lies outside the `--cwd` root or reaches outside it through a symbolic link
- **THEN** `materialize` exits 1 and writes nothing

### Requirement: Close removes only its own transfer directory

`subagent-reports.js close --dir <dir>` SHALL remove only the named transfer directory after its identity check, SHALL NOT follow a symbolic link planted at the directory name, and SHALL succeed without removal when a directory with a transfer name is already gone.

#### Scenario: Close leaves other directories intact

- **WHEN** `close` runs on one transfer directory while another transfer directory exists
- **THEN** only the named directory is removed and a repeated `close` succeeds with nothing removed

### Requirement: JSON output and SAI exit codes

Every `subagent-reports.js` call SHALL print one JSON object on standard output and SHALL exit 0 on success, 1 on a check failure, and 2 on a usage error or IO failure, including an unknown sub-command, an unknown flag, a missing required flag, or a missing harness temp root.

#### Scenario: Usage errors exit 2

- **WHEN** `subagent-reports.js` runs with an unknown sub-command or a missing required flag
- **THEN** it prints a JSON object with `ok: false` and exits 2

### Requirement: Put validates a worker report before writing

With `--command <name>`, naming a command that `worker-report-validator.js` knows, `subagent-reports.js put` SHALL validate the draft bytes with that same validator module before it writes: as a terminal report of that command, or, when the target name starts with `progress-`, always as a progress report, `--command` then being ignored. An invalid draft SHALL answer `outcome: report-invalid` with the validator's errors, exit 1, and write nothing, so the worker corrects the draft and runs the same `put` again, with the same `--path`, in the same turn. A valid draft SHALL be saved exactly as without validation (same bytes, same `{path, sha256}` output). Without `--command`, a target not named `progress-` SHALL be written as given, which keeps the budget agents' saves unchanged. The coordinator's `receive` SHALL keep validating every terminal report, so a report is never trusted because `put` accepted it.

#### Scenario: An invalid draft is refused unwritten
- **WHEN** a worker runs `put --command implement` with a draft that fails the implement report schema
- **THEN** `put` answers `outcome: report-invalid` with the validator's errors, exits 1, and creates no file

#### Scenario: A valid draft is saved unchanged
- **WHEN** a worker runs `put --exclusive --command review` with a valid review report
- **THEN** `put` writes the same bytes and prints the same `{path, sha256}` as a save without `--command`

#### Scenario: A progress name is validated as progress
- **WHEN** a worker saves a report named `progress-1.json`
- **THEN** `put` validates it as a progress report whatever `--command` says

#### Scenario: A budget save is not validated
- **WHEN** a budget agent runs `put` without `--command` for a target not named `progress-`
- **THEN** `put` writes the bytes as given

### Requirement: Worker reports are saved exclusively

Every worker report save SHALL use `subagent-reports.js put --exclusive`, and every routed worker's report save SHALL also carry `--command <its command>`: `sai/policies/worker-report-author.md` and every worker card that spells the report `put` command SHALL carry both flags (a `progress-` save needs no `--command`). Block export and backfill drafts SHALL keep the replacing default.

#### Scenario: Worker cards spell the exclusive save

- **WHEN** a worker card or the author policy spells the command that saves a worker's terminal report
- **THEN** that command carries `--exclusive` and `--command <its command>`

### Requirement: Accept records processed references in a ledger

`subagent-reports.js accept --dir <dir> --path <path> --sha256 <hex>` SHALL verify the reference as `verify` does and SHALL record it in the reserved ledger file `.sai-accepted` inside the transfer directory, one JSON line per reference. A relative `--path` SHALL resolve against `--dir` before the containment and hash checks, which stay unchanged, so a path that escapes the directory SHALL be refused. Recording a reference that is already in the ledger SHALL change nothing. The result SHALL carry `already` (the reference was recorded before this call) and `recorded` (this call recorded it). With `--check`, the call SHALL only look the reference up in the ledger: it SHALL read no report, record nothing, and answer `already`. A torn ledger line SHALL NOT count as a reference.

#### Scenario: A processed reference is recorded once

- **WHEN** `accept` runs twice on the same verified path and sha256
- **THEN** the first call answers `recorded: true` and the second answers `already: true` and adds no ledger line

#### Scenario: Check mode records nothing

- **WHEN** `accept --check` runs on a reference that is not in the ledger
- **THEN** it answers `already: false`, reads no report, and leaves the ledger unchanged

#### Scenario: A reference that fails verification is not recorded

- **WHEN** `accept` runs on a path outside the directory or with a sha256 that does not match the file
- **THEN** it exits 1 and records nothing

#### Scenario: A relative path resolves against the directory

- **WHEN** `accept` runs with a `--path` relative to `--dir` that names a report inside it with its correct sha256
- **THEN** it verifies and records the reference under its absolute path

### Requirement: Watch reports undelivered reports

`subagent-reports.js watch --dir <dir> [--settle <duration>] [--max <duration>] [--poll <duration>] [--silent-after <window>] --input-file <paths> [--cwd <root>]` SHALL poll the transfer directory inside its own process, every `--poll` (default 5s), until the directory holds at least one report that is not in the ledger and whose file has not changed for at least the settle delay (default 60s). It SHALL then print those reports as `reports`, each `{path, sha256}` with the sha256 computed by the tool, in creation order, and exit 0. `--input-file` SHALL be required: without it the call SHALL exit 2 with a usage error that names the flag and SHALL start no watch, and a file that holds `[]` SHALL be valid. When the worker shows no activity for the silence window (`--silent-after`, default 20 minutes), it SHALL print an empty `reports` list with `ended: silent` and `silent_for_ms` and exit 0. When `--max` (default 30m) passes first, it SHALL print an empty `reports` list and exit 0. A `silent` or `max` result SHALL carry `walk_limited`, the listed writable paths whose activity walk stopped at the entry limit, when there are any. A duration SHALL be a whole number followed by `ms`, `s`, `m`, or `h`, and any other value SHALL be a usage error. Draft files (a name that contains `.draft.`), symbolic links, the transfer marker, and the ledger SHALL never be reported. A directory that disappears during the watch SHALL end it with an empty list.

#### Scenario: A settled unaccepted report is found

- **WHEN** the directory holds a report that is not in the ledger and has been on disk for the settle delay
- **THEN** `watch` exits with that report's path and sha256 in `reports`

#### Scenario: Reports come out in creation order

- **WHEN** several unaccepted settled reports exist
- **THEN** `watch` lists them in the order they were created

#### Scenario: An accepted or unsettled report is not reported

- **WHEN** the only reports in the directory are in the ledger or changed less than the settle delay ago
- **THEN** `watch` keeps polling and does not report them

#### Scenario: The maximum ends the watch with an empty list

- **WHEN** no qualifying report appears before `--max`
- **THEN** `watch` exits 0 with an empty `reports` list

#### Scenario: Drafts are never reports

- **WHEN** the directory holds a file whose name contains `.draft.`
- **THEN** `watch` never lists it

#### Scenario: A silent worker ends the watch

- **WHEN** no file of the directory and no file of the listed writable paths changes for the silence window, before `--max`
- **THEN** `watch` exits 0 with an empty `reports` list, `ended: silent`, and `silent_for_ms`

#### Scenario: A watch without its writable paths is refused

- **WHEN** `watch` is invoked without `--input-file`
- **THEN** it exits 2 with a usage error that names the flag and starts no watch

### Requirement: Transfer CLI rejects repeated single-value flags

`subagent-reports.js` SHALL reject any of its single-value flags given more than once as a usage error: it SHALL print a JSON object with `ok: false` and an error naming the flag (`<flag> accepts one value`), exit 2, and change nothing. It SHALL NOT silently keep the last value of a repeated flag.

#### Scenario: Repeated --dir on close
- **WHEN** `close --dir <dir> --dir <dir>` runs on an existing transfer directory
- **THEN** it exits 2, the error says `--dir accepts one value`, and the directory still exists

#### Scenario: Repeated --path on put
- **WHEN** `put` runs with `--path` given twice
- **THEN** it exits 2 and writes no file

### Requirement: Retire-handle records retired worker handles

`sai/tools/subagent-reports.js` SHALL provide `retire-handle --dir <dir> --handle <id>`, which records a worker handle as retired in the reserved file `.sai-retired` inside the transfer directory, beside the `.sai-accepted` ledger. The handle SHALL be the agent ID on Claude Code or the `sessionID` on opencode, and a handle outside the accepted identifier pattern SHALL be a usage error with exit 2. Recording a handle that is already recorded SHALL change nothing. The result SHALL carry `handle`, `already`, and `recorded`. `.sai-retired` SHALL be a reserved name that is never treated as a report.

#### Scenario: A handle is recorded once
- **WHEN** `retire-handle` runs twice with the same handle in one transfer directory
- **THEN** the first call returns `recorded: true`, the second returns `already: true`, and `.sai-retired` holds the handle once

#### Scenario: Invalid handle is refused
- **WHEN** `retire-handle` runs with a handle that does not match the accepted identifier pattern
- **THEN** it exits 2 and records nothing

### Requirement: Live reports the caller's run state

`sai/tools/subagent-reports.js` SHALL provide `live --dir <dir> [--harness <claude|opencode>]`, which reports `state` for the caller's own harness session, read through `sai/tools/harness-session.js` for the harness named by `--harness` or, without the flag, the harness of the install root the tool runs from. The state SHALL be `gone` when the directory no longer exists, `retired` when the caller's session is recorded in `.sai-retired`, and `live` otherwise, including when the session cannot be read. `live` SHALL exit 0 for every state.

#### Scenario: Live for an active worker
- **WHEN** `live` runs in an existing transfer directory and the caller's session is not recorded as retired
- **THEN** it reports `live` and exits 0

#### Scenario: Retired for a retired worker
- **WHEN** `live` runs and the caller's session is recorded in `.sai-retired`
- **THEN** it reports `retired` and exits 0

#### Scenario: Gone for a closed directory
- **WHEN** `live` runs for a transfer directory that no longer exists
- **THEN** it reports `gone` and exits 0

#### Scenario: Unreadable session is live
- **WHEN** `live` runs and the caller's session cannot be read
- **THEN** it reports `live`

### Requirement: Put refuses a retired handle

`subagent-reports.js put` SHALL check liveness before any validation or write and SHALL answer its refusal in machine-readable form with the same states as `live`: `state: retired` when the caller's own harness session is recorded as retired in the transfer directory, and `state: gone` when the directory no longer exists. Either refusal SHALL exit 1 and write nothing, and a retired caller SHALL never receive validation errors to fix. When the caller's session cannot be read, `put` SHALL skip the retired check and write as before. Because `put` is the liveness guard at save time, a worker SHALL run no separate `live` check before it saves a report.

#### Scenario: Put from a retired handle writes nothing
- **WHEN** a caller whose session is recorded in `.sai-retired` runs `put`
- **THEN** `put` answers `state: retired`, exits 1, and no file is created

#### Scenario: Put into a closed directory
- **WHEN** a caller runs `put` for a report directory that no longer exists
- **THEN** `put` answers `state: gone`, exits 1, and writes nothing

#### Scenario: Liveness comes before validation
- **WHEN** a retired caller runs `put --command <name>` with an invalid draft
- **THEN** `put` answers `state: retired` and reports no validation errors

#### Scenario: Put without a readable session
- **WHEN** a caller whose session cannot be read runs `put` in a directory that records retired handles
- **THEN** the write succeeds as before

### Requirement: Receive checks, validates, and records a worker report in one call

`sai/tools/subagent-reports.js` SHALL provide `receive --dir <dir> --path <path> --sha256 <hex> --kind terminal|progress [--command <name>] [--paths-file <paths>] [--cwd <root>]`. A `--kind terminal` call without `--command`, a `--command` outside the commands `worker-report-validator.js` knows, or a `--kind` other than `terminal` or `progress` SHALL be a usage error. A relative `--path` SHALL resolve against `--dir` before the containment and hash checks. A reference already in the `.sai-accepted` ledger SHALL answer `already: true` and `outcome: duplicate`, and SHALL validate and record nothing. Otherwise a terminal report SHALL be verified and validated once, from the bytes read once, against the closed shape of `--command` by `worker-report-validator.js`, which `receive` loads relative to its own file; a progress report SHALL be verified and recorded without validation, because `sai-state emit --progress` validates it. The reference SHALL be recorded in the ledger before the call returns, for an accepted report, an invalid one, and a report whose claimed hash differs from its bytes (recorded under both the claimed and the actual hash, so the watch never offers it again); a reference that names no file inside the directory SHALL record nothing. The call SHALL print one JSON object with `already`, `recorded`, `outcome` (`duplicate`, `accepted`, `recorded`, `report-invalid`, or `delivery-failed`), `validation` (the validator's verdict of a terminal report with the parsed `payload` of an accepted one, `null` for a duplicate and a progress report), and `watch`, the exact `subagent-reports.js watch` command of that directory, whose `--input-file` and `--cwd` values come from `--paths-file` and `--cwd` and stay placeholders without them. It SHALL exit 1 when the report is not usable. `accept` and `accept --check` SHALL stay unchanged for the budget agents.

#### Scenario: A duplicate reference changes nothing
- **WHEN** `receive` runs on a reference that the ledger already holds
- **THEN** it answers `already: true` with `outcome: duplicate` and `validation: null`, and adds no ledger line

#### Scenario: A valid terminal report is accepted and recorded
- **WHEN** `receive --kind terminal --command <command>` runs on a new reference whose report fits that command's shape
- **THEN** it answers `outcome: accepted` with the parsed `payload`, and the ledger holds the reference

#### Scenario: An invalid report is recorded
- **WHEN** `receive` runs on a new terminal report that breaks the closed schema or whose sha256 does not match its bytes
- **THEN** it answers `report-invalid` or `delivery-failed` with the validator's errors, exits 1, and records the report so the watch does not offer it again

#### Scenario: A progress report is recorded without validation
- **WHEN** `receive --kind progress` runs on a new `progress-` report reference
- **THEN** it verifies and records the reference and answers `outcome: recorded` with `validation: null`

#### Scenario: The answer names the watch command
- **WHEN** `receive` runs with `--paths-file` and `--cwd`
- **THEN** its `watch` field is the `subagent-reports.js watch` command of that report directory with those two values filled in

### Requirement: Status reports the last activity of a waited-on worker

`sai/tools/subagent-reports.js` SHALL provide `status --dir <dir> --input-file <paths> [--cwd <root>] [--since <time>] [--handle <id>] [--role <name>]`, a one-shot foreground query that starts no background process. It SHALL report the newest file created or changed in the report directory or below the writable paths of `--input-file` (the measure `watch` uses) with its path and age, the reports of the directory that the ledger does not list, and the worker's `state`: `retired` when `--handle` is recorded as retired, `gone` when the directory no longer exists, and `live` otherwise. `--since`, an ISO 8601 date-time or epoch milliseconds, SHALL be the time the message was sent: older activity SHALL NOT count, and a worker with no activity since then SHALL report `active: false`. The answer SHALL carry `line`, the activity line to print, which names the worker by `--role`.

#### Scenario: No activity since the message was sent
- **WHEN** `status` runs with `--since` and nothing in the report directory or the writable paths changed after that time
- **THEN** it reports `active: false` and a line saying there was no activity since the message was sent

#### Scenario: An unledgered report is named
- **WHEN** the report directory holds a saved report that the ledger does not list
- **THEN** `status` lists it in `unledgered` and its line says a saved report is not yet received

#### Scenario: Active worker
- **WHEN** a writable path changed after `--since`
- **THEN** `status` reports `active: true` and a line that names the role, the age of the last activity, and its path

#### Scenario: Retired or gone worker
- **WHEN** `--handle` is recorded as retired, or the report directory no longer exists
- **THEN** `status` reports `state: retired` or `state: gone` with a matching line
