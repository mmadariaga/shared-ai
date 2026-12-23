# transfer-file-transport Specification

## Purpose
Define the report directory tool `subagent-reports.js`: how a coordinator opens one directory per worker, how a worker saves the file named for each message, how the coordinator receives it, and how the watch measures a hung worker. Hashed shared artifacts (`verify`, `materialize`, `hash`) stay.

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

`subagent-reports.js put --dir <dir> --path <relative> [--exclusive] [--command <name>] [--input-file <path>]` SHALL, once the liveness and validation checks of the requirements below pass, write the bytes read from the input file, or from standard input when no input file is given, to the forward-slash relative path inside the transfer directory, creating intermediate plain directories, and SHALL return the absolute `path` and the `sha256` of the written bytes. The input file SHALL be read through the shared input reader, so a missing, unreadable, or empty input file fails naming the path and writes nothing. Without `--exclusive`, writing the same path again SHALL replace the file. With `--exclusive`, the file SHALL be created by one exclusive-create open, so an existing name (a file, a symbolic link, anything) fails atomically with exit 1 and leaves the existing entry unchanged, and a failed write leaves no partial file. An absolute path, a path with an empty, `.`, or `..` segment, a backslash or colon, or a reserved name (the marker `.sai-transfer`, the ownership markers `.sai-implement-owner` and `.sai-plan-owner`, `heartbeat`, or a name that contains `.draft.`) SHALL be rejected, and an existing intermediate entry that is not a plain directory, or a target that is not a regular file, SHALL fail the check.

#### Scenario: Put returns path and hash

- **WHEN** a worker passes content to `put` with a valid relative path, as an input file or on standard input
- **THEN** the file holds exactly those bytes and the result carries its absolute path and sha256

#### Scenario: An escaping or reserved path is rejected

- **WHEN** `put` receives an absolute path, a `..` segment, a backslash, the marker name, `heartbeat`, or a `.draft.` name
- **THEN** it exits with a failure and writes nothing

#### Scenario: An exclusive put never replaces a file

- **WHEN** `put --exclusive` targets a name that already exists in the transfer directory
- **THEN** it fails and the existing file stays unchanged

#### Scenario: A put without the flag still replaces

- **WHEN** `put` without `--exclusive` targets a name that already exists
- **THEN** the file holds the new bytes and the result carries their sha256

### Requirement: Verify checks location, links, and hash

`subagent-reports.js verify --dir <dir> --path <absolute> --sha256 <hex>` SHALL succeed only when the path lies inside the transfer directory and is not the marker file, no path component below the directory is a symbolic link, the target is a readable regular file, the sha256 is 64 lowercase hexadecimal characters, and the file's sha256 equals it. Any other case SHALL exit 1, including a missing file, a repository path, and a `..` traversal that resolves outside the directory.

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

### Requirement: Transfer CLI rejects repeated single-value flags

`subagent-reports.js` SHALL reject any of its single-value flags given more than once as a usage error: it SHALL print a JSON object with `ok: false` and an error naming the flag (`<flag> accepts one value`), exit 2, and change nothing. It SHALL NOT silently keep the last value of a repeated flag.

#### Scenario: Repeated --dir on close
- **WHEN** `close --dir <dir> --dir <dir>` runs on an existing transfer directory
- **THEN** it exits 2, the error says `--dir accepts one value`, and the directory still exists

#### Scenario: Repeated --path on put
- **WHEN** `put` runs with `--path` given twice
- **THEN** it exits 2 and writes no file

### Requirement: Put validates a worker report before writing

With `--command <name>`, naming a command that `worker-report-validator.js` knows, `subagent-reports.js put` SHALL validate the draft bytes with that same validator module before it writes, reading the kind from the content: `event` makes a progress report and `status` that command's terminal report, and a payload with both keys or neither is invalid. An invalid draft SHALL answer `outcome: report-invalid` with the validator's errors, exit 1, and write nothing, so the worker corrects the draft and runs the same `put` again with the same `--path`. A valid draft SHALL be saved exactly as without validation. Without `--command` (a budget agent's result), the bytes SHALL be written as given. The coordinator's `receive` SHALL validate again, so a report is never trusted because `put` accepted it. The file name carries no kind: no `progress-` prefix is recognized.

#### Scenario: An invalid draft is refused unwritten
- **WHEN** a worker runs `put --command implement` with a draft that fails the implement report schema
- **THEN** `put` answers `outcome: report-invalid` with the validator's errors, exits 1, and creates no file

#### Scenario: A valid draft is saved unchanged
- **WHEN** a worker runs `put --exclusive --command review` with a valid review report
- **THEN** `put` writes the same bytes as a save without `--command`

#### Scenario: The kind comes from the content
- **WHEN** a worker saves a report whose content carries `event: progress` into a file of any name
- **THEN** `put` validates it as a progress report

#### Scenario: A budget save is not validated
- **WHEN** a budget agent runs `put` without `--command`
- **THEN** `put` writes the bytes as given

### Requirement: Worker reports are saved exclusively

Every routed worker's report save SHALL use `subagent-reports.js put --exclusive --command <its command>` into the file its coordinator named for the message, and the report carries no hash the worker must return. The worker policy `sai/policies/subagent-worker.md` and every worker card that spells the save SHALL carry both flags. A budget agent's save SHALL use `--exclusive` and no `--command`. Block export and backfill drafts SHALL keep the replacing default.

#### Scenario: Worker cards spell the exclusive save

- **WHEN** a worker card or the worker policy spells the command that saves a report
- **THEN** that command carries `--exclusive`, and `--command <its command>` for a routed worker

### Requirement: Open creates one directory per worker and one per helper

`subagent-reports.js open --harness <claude|opencode>` SHALL create one report directory for one worker, and a coordinator SHALL open one for every worker it creates, a replacement included (`--like <dir>` copies the run owner records of an existing directory of the same run, and when `<dir>` is missing but its `<dir>.retired` copy exists, the retired copy SHALL be the source of those records). An existing `<dir>` SHALL be the only source checked: it SHALL NOT fall back to its retired copy. The retired copy SHALL be checked with the same directory, ownership, and marker checks, and SHALL only be read for its owner records, never opened for worker operations. `open --parent <dir>` SHALL create a private directory inside an existing report directory, a worker's helper directory, whose files count as the worker's activity for `watch`. With `--agent <name>` (and `--cwd <project-root>`), `open` SHALL also answer the route of that agent's creation beside `dir`, as `route`, `cause`, and `notice` when present, by running the `route` function imported from the dispatch module of the calling harness (`--harness claude`: `opencode-dispatch.js`; `--harness opencode`: `claude-dispatch.js`), never a copy of it, before the directory is created; `--agent` SHALL require `--harness`, also beside `--parent`, where `--harness` selects the route query alone. The directory of a disposed worker SHALL be renamed to `<dir>.retired`, and `close` SHALL remove both the directory and that copy.

#### Scenario: Open answers the route of the creation
- **WHEN** a coordinator runs `open --harness opencode --agent <worker> --cwd <project-root>`
- **THEN** the answer carries `dir` and the `route`, `cause`, and `notice?` that `claude-dispatch.js route` gives for that worker, and `open --agent` without `--harness` is refused with nothing created

#### Scenario: A helper directory nests inside its worker's
- **WHEN** a worker opens a helper directory with `--parent <its dir>`
- **THEN** the helper's directory lies inside the worker's and a write there counts as the worker's activity

#### Scenario: Close removes the retired copy
- **WHEN** `close` runs on a directory that a dispose renamed to `<dir>.retired`
- **THEN** both the directory and the `.retired` copy are removed

#### Scenario: Replacement opens from the retired copy of the first directory
- **WHEN** `open --like <dir>` runs and `<dir>` is missing while `<dir>.retired` exists
- **THEN** the new directory carries the owner records of the retired copy, and the retired copy is not opened for worker operations

#### Scenario: Missing original without a retired copy is refused
- **WHEN** `open --like <dir>` runs and neither `<dir>` nor `<dir>.retired` exists
- **THEN** the command fails with nothing created

#### Scenario: Invalid existing original does not fall back
- **WHEN** `open --like <dir>` runs and `<dir>` exists but fails the marker check, while `<dir>.retired` exists
- **THEN** the command fails with nothing created, and the retired copy is not used

#### Scenario: Invalid retired copy is refused
- **WHEN** `open --like <dir>` runs, `<dir>` is missing, and `<dir>.retired` is a symbolic link, belongs to another user, or lacks the marker file
- **THEN** the command fails with nothing created

### Requirement: Receive validates the expected file in one call

`subagent-reports.js receive --dir <dir> --path <expected> --command <name>` SHALL read the file the coordinator named for the message once, read its kind from its content, validate it as `worker-report-validator.js` does, and print `kind` (`terminal`, `progress`, or `null`) and `outcome` (`accepted` or `report-invalid`) once at the top level, with `validation` carrying the parsed `payload` of an accepted report and no repeated `kind` or `outcome`. A relative `--path` SHALL resolve against `--dir`. A missing file SHALL be `report-invalid`. It SHALL exit 1 when the report is not usable. There is no hash to check, no ledger, no `--kind`, and no duplicate answer: the file is the one the coordinator named.

#### Scenario: A valid terminal report is accepted
- **WHEN** `receive --command <command>` runs on an expected file whose report fits that command's shape
- **THEN** it answers `outcome: accepted`, `kind: terminal`, and the parsed `payload`

#### Scenario: A progress report is told by its content
- **WHEN** the expected file holds `event: progress` with valid step ids
- **THEN** it answers `kind: progress` and `outcome: accepted`

#### Scenario: A missing or invalid file is report-invalid
- **WHEN** the expected file does not exist, or breaks the closed schema
- **THEN** it answers `report-invalid` with the errors and exits 1

### Requirement: Live reports whether the directory still exists

`subagent-reports.js live --dir <dir>` SHALL answer `state: gone` when the directory no longer exists (the worker was disposed) and `live` otherwise, and exit 0 for both. `put` SHALL answer `state: gone`, exit 1, and write nothing when its directory no longer exists. There is no retired-handle record and no `--harness` flag on `put` or `live`.

#### Scenario: Put into a disposed directory
- **WHEN** a worker runs `put` for a directory that a dispose renamed
- **THEN** `put` answers `state: gone`, exits 1, and writes nothing

#### Scenario: Live for a disposed directory
- **WHEN** `live` runs for a directory that no longer exists
- **THEN** it reports `gone` and exits 0

### Requirement: Status reports the last activity of a waited-on worker

`subagent-reports.js status --dir <dir> [--since <time>] [--role <name>]` SHALL be a one-shot foreground query that starts no background process. It SHALL report the newest activity under the worker's directory (the measure `watch` uses) with its path and age, and the worker's `state` (`live` or `gone`). `--since`, an ISO 8601 date-time or epoch milliseconds, is the time the message was sent: older activity SHALL NOT count, and a worker with no activity since then SHALL report `active: false`. The answer carries `line`, the activity line to print, which names the worker by `--role`.

#### Scenario: No activity since the message was sent
- **WHEN** `status` runs with `--since` and nothing under the directory changed after that time
- **THEN** it reports `active: false` and a line saying there was no activity since the message was sent

#### Scenario: Active worker
- **WHEN** a file under the directory changed after `--since`
- **THEN** `status` reports `active: true` and a line that names the role, the age of the last activity, and its path

#### Scenario: Gone worker
- **WHEN** the directory no longer exists
- **THEN** `status` reports `state: gone` with a matching line

### Requirement: Watch ends on inactivity or on a saved expected report

`subagent-reports.js watch --dir <dir> [--path <expected>] [--grace] [--window <duration>] [--poll <duration>]` SHALL poll the worker's directory, nested helper directories included, every `--poll` (default 5s), and any file created or changed under it SHALL restart the window (default 20 minutes). It SHALL end with `ended: timeout` and `quiet_for_ms` only after a whole window with no activity. With `--grace` (window default 5 minutes) it SHALL end with `ended: active` and the path at the first activity after its start, else with `ended: timeout`. With `--path <expected>`, the name `receive` uses, it SHALL end with `ended: delivered` and the report's path once that file has stayed unchanged for 60 seconds, a constant of the tool with no option; from the moment the file exists it SHALL end neither `active` nor `timeout`, in both modes. `delivered` states only that the file exists: `receive` validates it. Without `--path`, a saved report SHALL count as any other activity. A `--path` outside the directory SHALL be refused. A directory that disappears SHALL end it with `ended: closed`. A stopped watch prints nothing. A duration is a whole number followed by `ms`, `s`, `m`, or `h`, and any other value is a usage error. `--settle`, `--silent-after`, `--max`, `--input-file`, `--cwd`, the `reports` output, and a ledger do not exist.

#### Scenario: Activity restarts the window

- **WHEN** a file of the directory or of a nested helper directory changes during the window
- **THEN** the watch keeps running and measures the quiet time from that change

#### Scenario: A saved expected report ends the watch

- **WHEN** the file named by `--path` has stayed unchanged for 60 seconds
- **THEN** the watch ends `delivered` with its path

#### Scenario: A report saved near the end of the grace window

- **WHEN** `watch --grace --path` sees the expected report appear less than 60 seconds before its window ends
- **THEN** it waits out the 60 seconds and ends `delivered`, never `active` or `timeout`

#### Scenario: A watch without the expected report's name

- **WHEN** a report is saved while a watch without `--path` runs
- **THEN** the watch restarts its window and ends only on its timeout or on a disposed directory

#### Scenario: Grace ends on the first activity

- **WHEN** `watch --grace` sees a file other than the expected report change within 5 minutes
- **THEN** it ends `active`; with no change it ends `timeout`

#### Scenario: A disposed directory ends the watch

- **WHEN** the directory disappears while the watch runs
- **THEN** it ends `closed`
