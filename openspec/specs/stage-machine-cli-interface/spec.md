# stage-machine-cli-interface Specification

## Purpose
TBD - created by archiving change replace-state-sidecar-with-cli. Update Purpose after archive.

## Requirements

### Requirement: Deterministic UUID derivation

The `spawn --key <stable-key>` verb SHALL derive a well-formed UUIDv4 from the stable key by hashing with SHA-256, then fixing the version (4) and variant (RFC 4122) nibbles in the resulting string, producing a value that:
- Matches the pattern `^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$` (case-insensitive)
- Remains stable across multiple invocations with the same key
- Allows callers to predict the session id from the key without a separate lookup

#### Scenario: Same key always derives the same session id

- **WHEN** `spawn --key mykey` is invoked twice
- **THEN** both invocations return the same `{id}` value

#### Scenario: Different keys derive different session ids

- **WHEN** `spawn --key key1` and `spawn --key key2` are invoked
- **THEN** the returned `id` values differ

### Requirement: Session file store on local filesystem

The store SHALL persist each session's state in a JSON file `sai-state/<id>.json` under the SAI temp root that `sai/tools/temp-root.js` resolves for the harness whose installed root holds the running `bin/sai-state.js` copy (Claude Code for a source checkout), with owner-only permissions (0600 semantics, closest Windows equivalent). It SHALL NOT read `TMPDIR`, `TEMP`, `TMP`, or `os.tmpdir()` itself, and sessions stored in an earlier location SHALL NOT be found. A missing or unsafe SAI temp root SHALL make the CLI print `sai-state: <message>` on stderr and exit 2. File writes SHALL be atomic using temp-file-plus-rename so a process crash mid-write never leaves a truncated session file. The session record SHALL carry an integer `revision` that every write raises by one; a file without one SHALL count as revision 0. A write SHALL carry the record the verb read at its start, its sibling machines included, with no re-read and merge of a fresher record.

#### Scenario: Session file stores persisted machine state

- **WHEN** `emit` applies a transition and persists the outcome
- **THEN** the session file under the harness SAI temp root contains the per-machine ledger and state in JSON form `{createdAt, stateVersion, stateByMachine: {machineId: {state, rev, lastEventId, lastOutcome}}, revision}`, with `revision` one higher than the revision the verb read

#### Scenario: Reset atomically updates machine state

- **WHEN** `reset <id> <machineId>` is invoked with other machines in the session
- **THEN** the session file is atomically rewritten with only that machine reset to initialState and other machines' state preserved

#### Scenario: Close deletes the session file

- **WHEN** `close <id>` is invoked
- **THEN** the session file is deleted from the store directory

#### Scenario: An opencode copy stores sessions in the opencode root

- **WHEN** a `bin/sai-state.js` copy installed under an opencode root runs `spawn`
- **THEN** the session file is created in `sai-state/` under the opencode SAI temp root

#### Scenario: The temp environment receives no session on Linux

- **WHEN** `spawn` runs on Linux with `TMPDIR`, `TEMP`, and `TMP` pointing at another directory
- **THEN** that directory receives no file

### Requirement: Closed error vocabulary via JSON error field

Every failed emit (invalid event, unknown machine, version mismatch) SHALL return a JSON response. The response SHALL carry a mandatory `error` field with one of the closed-vocabulary values `INVALID_EVENT`, `UNKNOWN_MACHINE`, `VERSION_MISMATCH`, `ALREADY_RUNNING`, or `READINESS_IS_NOT_INTENT`. It SHALL also carry the current state's `next` pointer. An `INVALID_EVENT` caused by an event read from stdin that cannot be parsed SHALL additionally carry `reason: "EVENT_UNPARSEABLE"`. A block amendment rejected because stdin carries more than one block SHALL carry `reason: "AMEND_BLOCK_COUNT"`, and one rejected because the block's change name differs from the amended slice SHALL carry `reason: "AMEND_NAME_MISMATCH"`. A block emit rejected because the same session's `explore-idea@1` stage is not `crystallize` SHALL carry `reason: "STAGE_NOT_CRYSTALLIZE"` and the found `stage`, with the `explore-idea@1` pointer as its `next`. A file-backed block emit composition failure SHALL carry `reason: "BLOCK_COMPOSITION_FAILED"` with `error: "INVALID_EVENT"` and exit 1 before any state read or write; this pre-state failure need not carry `next`. Every other failed emit SHALL carry no `reason`. Exit code SHALL be 1. A session-file write that does not complete SHALL instead answer `error: "STORE_WRITE_FAILED"`, or `error: "STORE_CONFLICT"` when another writer changed the file between the verb's read and its write, with the error text in `detail`, no `stage`, no `next`, and exit code 1; `emit`, `spawn`, and `reset` SHALL report these two values the same way. In progress mode, stdin that fails validation, including stdin that is not JSON, SHALL produce an invalid `validation` block with exit code 1 and no `error` field, and never `EVENT_UNPARSEABLE`. A machine error after a valid verdict SHALL carry the same `error` vocabulary alongside `validation`. Reset failures also return `error` with closed-vocabulary values, but without a `next` pointer. The `block` verb SHALL answer a missing block with `{error: "BLOCK_NOT_FOUND"}` and export failures with `{error: "BLOCK_EXPORT_FAILED", reason}`, exit 1 and no `next`.

#### Scenario: Invalid machineId returns INVALID_EVENT

- **WHEN** `emit` is called with a missing or unparsable `machineId`
- **THEN** the response carries `{error: "INVALID_EVENT", next: {follow, hint}}` with no `reason`

#### Scenario: Unparseable event returns INVALID_EVENT with reason

- **WHEN** `emit` reads event text from stdin that fails to parse as JSON
- **THEN** the response carries `{error: "INVALID_EVENT", reason: "EVENT_UNPARSEABLE", next: {follow, hint}}` with exit code 1 and no transition

#### Scenario: Unknown machine returns UNKNOWN_MACHINE

- **WHEN** `emit` is called with a registered `machineId` that is not in the code registry
- **THEN** the response carries `{error: "UNKNOWN_MACHINE", next: {follow, hint}}`

#### Scenario: Reset with unknown machine returns error without pointer

- **WHEN** `reset` is called with a machine id not in the code registry
- **THEN** the response carries `{error: "UNKNOWN_MACHINE"}` with exit code 1 and no `next` field

#### Scenario: Rejected amendment carries its reason

- **WHEN** a block amendment carries two blocks or a block for another change name
- **THEN** the response carries `{error: "INVALID_EVENT", reason: "AMEND_BLOCK_COUNT"}` or `{error: "INVALID_EVENT", reason: "AMEND_NAME_MISMATCH"}` with a `next` pointer and exit code 1

#### Scenario: Block emitted before crystallize carries its reason

- **WHEN** a dispatchable block set is emitted while the session's `explore-idea@1` stage is `explore-change`, `review-edge-cases`, or `implementation-details`
- **THEN** the response carries `{error: "INVALID_EVENT", reason: "STAGE_NOT_CRYSTALLIZE", stage}` with the `explore-idea@1` pointer and exit code 1

#### Scenario: A failed write carries no pointer

- **WHEN** an `emit` cannot write the session file
- **THEN** the response carries `{error: "STORE_WRITE_FAILED", detail}` with exit code 1 and no `stage` or `next` field

### Requirement: Minimal wire outcomes
Each CLI verb SHALL return minimal JSON without state serialization, with `received_at` as the first key of every response:
- `spawn`: `{received_at, id}`, or `{received_at, id, reset: [<machineId>, ...]}` when it carries `--reset`
- `emit` success: `{received_at, stage, next: {follow, hint}, rejected?, unknown_ids?, warnings?, corrupt_file?}`
- `emit` failure: `{received_at, error: <name>, reason?, next: {follow, hint}}`, where the existing reason vocabulary additionally permits `STAGE_NOT_CRYSTALLIZE` and file-backed `BLOCK_COMPOSITION_FAILED`; composition failure before state reads omits `next`
- store failure of `emit`, `spawn`, or `reset`: `{received_at, error: "STORE_WRITE_FAILED" | "STORE_CONFLICT", detail, warnings?, corrupt_file?}`, with no `stage` and no `next`
- `emit --progress`: `{received_at, validation}` on an invalid verdict; on a valid verdict, `{received_at, validation, …}` followed by the `emit` success or failure fields above, unchanged
- `reset` success: `{received_at, reset: <machineId>}`, or `{received_at, reset: <machineId>, stage, next: {follow, hint}}` on a machine that exposes a first filed step
- `reset` failure: `{received_at, error: <name>}`
- `close`: `{received_at, closed: id}`
- `block` success: `{received_at, hash, text}`, or with export `{received_at, hash, block_file, transfer_dir}` without text
- `block` failure: `{received_at, error: "BLOCK_NOT_FOUND"}` or `{received_at, error: "BLOCK_EXPORT_FAILED", reason}`

The machine's internal state remains in the session file; no snapshot or state object is serialized to stdout.

#### Scenario: Emit response carries no state object
- **WHEN** `emit` applies a transition that advances the stage
- **THEN** the stdout JSON contains only `{received_at, stage, next, rejected?, warnings?}` without `state`, `snapshot`, or other internal fields

#### Scenario: Reset response carries only machine id
- **WHEN** `reset` completes successfully on a machine that exposes no first filed step
- **THEN** the stdout JSON contains only `{received_at, reset: <machineId>}` without `state`, `snapshot`, or other internal fields
- **AND** on a step machine it contains only `{received_at, reset, stage, next}`, still without `state`, `snapshot`, or other internal fields

### Requirement: Session file version and idempotency
Each session file SHALL carry a `stateVersion` field matching the CLI tool's version. The per-machine ledger (entry.lastEventId, entry.lastOutcome) SHALL be persisted for observability, but the implementation SHALL NOT enforce idempotent replay: `bin/sai-state.js` persists with a fixed empty eventId and does not compare incoming eventIds, so re-emitting the same `eventId` MUST NOT be specified as returning the identical prior outcome without re-applying the transition.

#### Scenario: Replay of same eventId returns stored outcome
- **WHEN** `emit <id> <machineId>` is called twice with the same event identifier
- **THEN** the specification documents ledger persistence only and makes no identical-response-without-advance promise; the second invocation MUST NOT be specified as returning the identical prior outcome without re-applying

### Requirement: No inter-process HTTP, no port discovery, no tokens

The store SHALL operate as a local-only service with no HTTP server, no listening port, no token file, no parent-process polling, and no health-check endpoint. Session state lives only in the temp directory file; callers locate sessions deterministically via the derived session id (from stable key) or carry the id in conversation state.

#### Scenario: No port or token in spawn response

- **WHEN** `spawn` is invoked
- **THEN** the response contains only `{id}` with no `port`, `token`, `pid`, or `reused` field

#### Scenario: No tombstone or delayed close

- **WHEN** `close` is invoked
- **THEN** the session file is deleted immediately with no tombstone delay, graceful shutdown period, or lingering liveness window

### Requirement: Event delivery on stdin
Except for the identifier flag form, the Ready to Propose block file form, and the progress reference mode, the `emit` verb SHALL read its event JSON from the file named by `--input-file <path>` when that option is given, and otherwise only from stdin, marked by `-` as the third and last positional argument; with `--input-file`, the third positional argument SHALL be absent or `-`, and the input file SHALL win over stdin. It SHALL read the input as UTF-8 through the shared input reader `sai/tools/input-reader.js`. Before parsing, it SHALL strip a leading BOM (`U+FEFF`) and trim surrounding whitespace and line breaks. In progress mode, it SHALL instead pass the raw, unnormalized input text to the validator module, so its verdict matches `validate --kind progress` byte-for-byte. `--progress` is a flag that takes no value, so the following `-` stays positional. In the progress reference mode (`--report-dir`, `--report-file`, and `--report-hash`, all three together) it SHALL read neither an input file nor stdin: it SHALL verify the reference and validate those verified bytes, and a partial reference, or a reference beside `--input-file` or `-`, SHALL be a usage error with exit code 2. It SHALL return a usage error with exit code 2, without reading stdin, in any of these cases:
- the id or machine id is missing;
- without `--input-file`, the third positional argument is not `-`;
- any positional argument follows `-`;
- without `--input-file`, stdin is an interactive terminal.
A missing, unreadable, or empty input file SHALL exit 2 with a stderr message that names the path and states that no transition occurred. The usage-error stderr message SHALL show the canonical form `node <tool-path> emit <id> <machineId> --input-file <path>` and state that stdin `-` is still accepted, or in progress mode the progress reference form `node <tool-path> emit <id> <machineId> --progress --report-dir <dir> --report-file <path> --report-hash <sha256>` and the progress form `node <tool-path> emit <id> <machineId> --progress --input-file <path>`. Characters degraded to `?` by the sending shell SHALL be accepted as received, without error. The `spawn`, `reset`, and `close` verbs SHALL be unchanged, apart from the session id check that `emit`, `reset`, `close`, and `block` run before any file operation.

#### Scenario: BOM and CRLF around a valid event are accepted
- **WHEN** the caller pipes `﻿{"intent":"next-step"}\r\n` to `emit <id> explore-idea@1 -`, or writes the same bytes to an input file passed with `--input-file`
- **THEN** the process exits 0 with a `stage` in the response, no `reason`, and nothing written to stderr

#### Scenario: Event JSON passed as an argument is a usage error
- **WHEN** the caller invokes `emit <id> explore-idea@1 '{"intent":"next-step"}'`
- **THEN** the process exits 2 without reading stdin, writes no JSON payload to stdout, and writes a stderr message showing the `--input-file <path>` form

#### Scenario: Missing marker or extra arguments is a usage error
- **WHEN** the caller invokes `emit <id> <machineId>` without `-`, without `--input-file`, and without any event flag, or `emit <id> <machineId> - extra`
- **THEN** the process exits 2

#### Scenario: Payload with spaces and degraded characters is accepted
- **WHEN** the caller pipes `{"intent":"goto","target":"a b ?","reason":"user-request"}` to `emit <id> explore-idea@1 -`
- **THEN** the process exits 0 and the event reaches the machine as received, which answers `GOTO_UNKNOWN_TARGET`

#### Scenario: Missing input file changes no state
- **WHEN** the caller invokes `emit <id> <machineId> --input-file <path>` with a path that does not exist
- **THEN** the process exits 2, the stderr message names the path and states that no transition occurred, and the session is unchanged

### Requirement: Delivery failure reason on unparseable events
When the normalized stdin text fails `JSON.parse`, `emit` SHALL answer `{error: "INVALID_EVENT", reason: "EVENT_UNPARSEABLE", next: {follow, hint}}` with exit code 1 and no transition. This SHALL apply to every parse failure of an event emit, including empty stdin, truncated JSON, trailing text, and broken or escaped quotes. `emit` SHALL write one stderr line showing the canonical stdin form. For ordinary JSON events the `reason` field SHALL appear only on these delivery failures; Ready to Propose file composition separately permits `BLOCK_COMPOSITION_FAILED` before any state read or write. An `INVALID_EVENT` for a valid event that the machine rejects, or for a malformed machine id, SHALL carry no `reason`, and neither SHALL `UNKNOWN_MACHINE` or `VERSION_MISMATCH`. In progress mode, a parse failure SHALL instead be an invalid `validation` verdict carrying the validator's invalid-JSON error, with no `reason` and no machine read. The store SHALL NOT detect quote-stripping or escaped-quote signatures and SHALL NOT write a hint pointing to a quoting section.

#### Scenario: Empty stdin is a delivery failure
- **WHEN** the caller invokes `emit <id> explore-idea@1 -` with empty stdin
- **THEN** the process exits 1 with `error: "INVALID_EVENT"`, `reason: "EVENT_UNPARSEABLE"`, and a `next` pointer, and stderr shows the `emit <id> <machineId> -` form

#### Scenario: Every parse failure carries the reason
- **WHEN** the caller pipes `{"intent":`, `{"intent":"plan"} extra`, `{\"intent\":\"plan\"}`, `{intent:plan}`, or `not-json` to `emit <id> explore-idea@1 -`
- **THEN** each invocation exits 1 with `error: "INVALID_EVENT"` and `reason: "EVENT_UNPARSEABLE"` and no transition

#### Scenario: Non-delivery failures carry no reason
- **WHEN** the caller pipes valid JSON to `emit <id> invalid-machine -` or to `emit <id> no-such-machine@1 -`
- **THEN** the responses carry `INVALID_EVENT` and `UNKNOWN_MACHINE` respectively with exit 1 and no `reason` field

### Requirement: Every JSON response carries received_at as its first key
Every stdout JSON response of `bin/sai-state.js` SHALL carry `received_at` as its first key: every verb, including `spawn`, `reset`, `emit`, `emit --progress`, `close`, `block`, `plan-open`, `plan-close`, `implement-inspect`, `implement-discard`, and `build-open`, in responses with `rejected` or `warnings` (exit 0), machine errors with exit 1 (`INVALID_EVENT`, `UNKNOWN_MACHINE`, `VERSION_MISMATCH`), implement errors with exit 1 (`STORE_CONFLICT` or `IMPLEMENT_START_FAILED`), and store failures with exit 1 (`STORE_WRITE_FAILED`, `STORE_CONFLICT`). The value SHALL be read once per invocation from `generateReceivedAt` of the clock module `sai/tools/received-at.js`, resolved relative to `bin/sai-state.js` in the installed and source layouts, in `YYYY-MM-DDTHH:MM:SS±HH:MM` form with local wall-clock time and a numeric offset, never `Z`. Every verb SHALL load that clock module, and none SHALL depend on the worker-report validator for it. Usage errors (exit 2), a missing clock module, a missing validator on the verbs that need it, IO errors and exceptions SHALL go to stderr and carry no time. Each field named in the other wire-outcome requirements follows `received_at`.

#### Scenario: Reset exposes the segment start time
- **WHEN** the caller invokes `sai-state reset <id> <machineId>` on a step machine
- **THEN** the response is `{received_at, reset, stage, next}` with `received_at` first

#### Scenario: Machine error responses carry the time
- **WHEN** `emit` returns `INVALID_EVENT`, `UNKNOWN_MACHINE` or `VERSION_MISMATCH` with exit 1
- **THEN** the stdout JSON's first key is `received_at` and stderr carries no time

### Requirement: Ready to Propose block emit

`sai-state emit <id> explore-slice@1 --ready-to-propose -` SHALL read a complete `Ready to Propose` block set as text from stdin, optionally followed by a line equal to `<<<VERDICTS>>>` and the bounded-judgment verdicts as a JSON array. It SHALL validate the set with the `dispatchable` profile of `sai/tools/ready-to-propose.js` before any session, machine, or registry read. `--ready-to-propose` SHALL be a flag that takes no value. A dispatchable set SHALL be accepted only while the same session's `explore-idea@1` stage is `crystallize`, where an absent `explore-idea@1` state counts as its initial `explore-change` stage; at any other stage the command SHALL record nothing, leave the machine untouched, answer `INVALID_EVENT` with `reason: "STAGE_NOT_CRYSTALLIZE"`, the found `stage`, and the `explore-idea@1` pointer, and exit 1. A single-slice amendment (`--amend <change-name>`) SHALL be outside this stage check. On a dispatchable verdict at the `crystallize` stage — structurally valid with every flagged line carrying a `context` verdict — the command SHALL derive `{"recordedList": [...]}` from the extracted change names in display order, advance the machine, store per change name each block's text and sha256 hash, never its verdicts, in the same session-file write, and return the ordinary emit fields. The set SHALL be validated as a whole: a non-dispatchable verdict SHALL exit 1, record no name, and leave the machine untouched. Every response SHALL carry `received_at` as its first key and a `validation` object `{ok, structural_ok, profile, blocks: [{index, line, violations, flagged}], violations, flagged, judgment: {ok, pending, violations, unknown, invalid}}`, where `ok` is true only for a dispatchable set, with no change names on the wire. These inputs SHALL be a delivery failure that answers `INVALID_EVENT` with `reason: "EVENT_UNPARSEABLE"` and a `next` pointer, exits 1, and makes no transition: empty stdin, stdin with no block heading, and a final block cut off before its `---` line. These SHALL be usage errors with exit 2: use on any machine other than `explore-slice@1`; combination with `--progress`; a missing id, machine id, or `-` marker; extra positional arguments; and interactive stdin. When the detector module is found in neither candidate location relative to the CLI, the command SHALL exit 2 and name the tried paths.

The block emit SHALL additionally accept `--block-file <path> --verdicts-file <path>` in place of stdin and its `-` marker, for both registration and amendment. It SHALL compose the files through the shared composer before validation or state reads. Composition failures SHALL answer `INVALID_EVENT` with `BLOCK_COMPOSITION_FAILED`, exit 1, and make no transition or write. Successful file composition SHALL enter the same dispatchable validation, crystallize gate, amendment rules, and storage behavior as stdin.

#### Scenario: Valid single block records its name

- **WHEN** a valid single block is piped to `emit <id> explore-slice@1 --ready-to-propose -` with no active slice while the session's `explore-idea@1` stage is `crystallize`
- **THEN** the process exits 0 with `validation.ok` true, stage `waiting`, and the route-selector pointer

#### Scenario: One invalid block fails the whole set

- **WHEN** a set with one valid block and one invalid block is piped
- **THEN** the process exits 1 with a `validation` that identifies the failing block by index, and the machine records nothing

#### Scenario: Duplicate change names fail validation

- **WHEN** two blocks carrying the same change name are piped
- **THEN** validation fails with exit 1 and nothing is recorded

#### Scenario: Empty or cut-off delivery is unparseable

- **WHEN** empty stdin, heading-less text, or a block cut off before its `---` line is piped
- **THEN** the process exits 1 with `error: "INVALID_EVENT"` and `reason: "EVENT_UNPARSEABLE"` and no transition

#### Scenario: Change names stay off the wire

- **WHEN** a valid block set is recorded
- **THEN** the response text contains none of the extracted change names

#### Scenario: Non-English prose validates

- **WHEN** a valid block whose field prose is written in another language is piped
- **THEN** validation passes and its change name is recorded

#### Scenario: Misuse is a usage error

- **WHEN** the option is used on another machine, combined with `--progress`, or given without either the `-` marker or paired file options
- **THEN** the process exits 2 with no transition

#### Scenario: Unjudged flagged line records nothing

- **WHEN** a structurally valid set with a flagged line and no verdict is piped
- **THEN** the process exits 1 with `validation.structural_ok` true, the line in `validation.judgment.pending`, and nothing recorded

#### Scenario: Block emitted before crystallize records nothing

- **WHEN** a dispatchable block set is piped while the session's `explore-idea@1` stage is `explore-change`, `review-edge-cases`, or `implementation-details`
- **THEN** the process exits 1 with `reason: "STAGE_NOT_CRYSTALLIZE"` and the found `stage`, and nothing is recorded

#### Scenario: Amendment is not stage-checked

- **WHEN** an accepted slice is amended with `--amend <change-name>` after the `explore-idea@1` stage has left `crystallize`
- **THEN** the amendment is processed without the stage check

### Requirement: Local CLI verb interface
The stage machine store SHALL provide its CLI verbs via the `sai-state` script. Its usage is the single source for the complete verb list and each form; the long-standing verbs are:
1. `spawn --key <stable-key> [--reset <machineId> ...]` initializes or locates a session, deriving a deterministic UUIDv4 from the stable key, and returns `{received_at, id}` on success; with `--reset` it also resets the named machines (see Spawn resets machines in the same write).
2. `emit <id> <machineId> -` applies a transition. It accepts the session id and target machine id as arguments and reads the JSON event object from stdin, and it returns the minimal wire outcome. In progress mode, `emit <id> <machineId> --progress -`, it instead reads a worker progress payload from stdin. It validates the payload, derives the event `{"step_ids": [...]}` from a valid payload, and returns the timeless verdict as `validation` alongside the minimal wire outcome and the top-level `received_at`. With `--ready-to-propose` on `explore-slice@1` it reads a block set as text, and with `--ready-to-propose --amend <change-name>` one amended block.
3. `reset <id> <machineId>` clears only that machine's state to its initialState with an atomic write, leaves other machines untouched, and returns `{received_at, reset: <machineId>}` on success. When the machine exposes a first filed step (the first step whose `follow` is a file), the success response additionally carries `stage` and `next: {follow, hint}` for that step; a machine without one, or whose lookup fails or yields a malformed pointer, returns only `{received_at, reset: <machineId>}`.
4. `close <id>` terminates a session by deleting the session file and returns `{received_at, closed: id}` on success.
5. `block <id> <change-name>` returns `{received_at, hash, text}` for one recorded slice's stored block, or `{received_at, error: "BLOCK_NOT_FOUND"}` with exit code 1 when the block is absent.

The CLI SHALL also provide `plan-open` and `plan-close`, and the shared Implement lifecycle verbs `implement-inspect`, `implement-discard`, and `build-open` whose contracts live in `session-state-lifecycle`. The held id of `implement-discard` and `build-open` SHALL be checked as a session id before any file operation. Each verb writes minimal JSON to stdout on success and writes error text to stderr on failure. Exit code 0 indicates success; exit code 1 or 2 indicates failure.

Ready to Propose registration and amendment SHALL also accept paired block/verdict file options, composed before validation without shell text re-encoding. `block --export --harness <claude|opencode>` SHALL validate the stored hash and return a private file/hash reference without text. Invalid or omitted export harness SHALL be a usage error with exit 2. Export failure SHALL return `BLOCK_EXPORT_FAILED` with exit 1. Existing non-export and ordinary event forms SHALL remain available.

#### Scenario: CLI spawn returns session id
- **WHEN** the caller invokes `sai-state spawn --key <key>` for a new or existing session
- **THEN** the process outputs a JSON `{received_at, id}` with exit code 0

#### Scenario: CLI emit returns minimal wire outcome
- **WHEN** the caller pipes an event JSON to `sai-state emit <id> <machineId> -`
- **THEN** the process exits 0 and outputs JSON `{received_at, stage, next, rejected?, warnings?}` on success. On failure it exits 1 and outputs `{received_at, error: <name>, reason?, next: {follow, hint}}`.

#### Scenario: CLI reset clears one machine and returns confirmation
- **WHEN** the caller invokes `sai-state reset <id> <machineId>` with a registered machine id
- **THEN** that machine's state is reset to its initialState with an atomic write, other machines in the session remain untouched, and the process outputs `{received_at, reset: <machineId>}` with exit code 0, and for each step machine that has a first filed step the output also carries `stage` and `next` naming that step

#### Scenario: CLI reset with missing arguments returns usage error
- **WHEN** the caller invokes `sai-state reset` with missing id or machineId
- **THEN** the process exits with code 2 and writes a usage message to stderr

#### Scenario: CLI reset with unknown machine returns error
- **WHEN** the caller invokes `sai-state reset <id>` with a machine id not in the registry
- **THEN** the process outputs `{received_at, error: "UNKNOWN_MACHINE"}` with exit code 1

#### Scenario: CLI close deletes and returns confirmation
- **WHEN** the caller invokes `sai-state close <id>`
- **THEN** the session file is deleted from the store directory and the process outputs `{received_at, closed: id}` with exit code 0

#### Scenario: CLI block returns the stored block
- **WHEN** the caller invokes `sai-state block <id> <change-name>` for a recorded slice
- **THEN** the process outputs `{received_at, hash, text}` with exit code 0

### Requirement: Spawn resets machines in the same write

`spawn --key <stable-key>` SHALL accept a repeatable `--reset <machineId>` option, in the separate or the attached `--reset=<machineId>` form. Before reading or writing the session file, it SHALL resolve every named machine against the registry: a malformed machine id SHALL return `{received_at, error: "INVALID_EVENT"}` and an unregistered one `{received_at, error: "UNKNOWN_MACHINE"}`, each with exit code 1 and no write. A `--reset` without a machine id SHALL be a usage error with exit code 2. When every machine resolves, `spawn` SHALL open or locate the session and set each named machine back to its initial state, exactly as `reset <id> <machineId>` does, leaving every other machine untouched, in one atomic session-file write, and SHALL return `{received_at, id, reset: [<machineId>, ...]}` naming the machines in the order given. A store failure of that write SHALL be reported as any `spawn` store failure. Without `--reset`, `spawn` SHALL behave as before.

#### Scenario: Three machines reset in one call
- **WHEN** the caller invokes `sai-state spawn --key <key> --reset explore-idea@1 --reset explore-slice@1 --reset direct-build-run@1` on a session whose machines hold progress
- **THEN** the process exits 0 with `{received_at, id, reset: ["explore-idea@1", "explore-slice@1", "direct-build-run@1"]}`, the three machines are at their initial state, and the session file was written once

#### Scenario: Unknown machine fails before writing
- **WHEN** the caller invokes `sai-state spawn --key <key> --reset explore-idea@1 --reset no-such-machine@1`
- **THEN** the process exits 1 with `error: "UNKNOWN_MACHINE"`, and the session file is neither created nor changed

#### Scenario: Missing machine id is a usage error
- **WHEN** the caller invokes `sai-state spawn --key <key> --reset`
- **THEN** the process exits 2 and writes nothing

### Requirement: Store write failures are reported, never swallowed

A session-file write of `emit`, `spawn`, or `reset` that does not complete SHALL NOT be swallowed. When the write fails, the verb SHALL exit 1 with `error: "STORE_WRITE_FAILED"`, SHALL return no `stage` or `next`, and the session file SHALL keep its previous state, so no pointer is returned for state that was not saved. Before the rename, the verb SHALL read the file's `revision` again; when it differs from the revision the verb read at its start, the verb SHALL write nothing and exit 1 with `error: "STORE_CONFLICT"`. The store SHALL NOT retry either failure itself. The check detects a crossed write and SHALL NOT lock the file; the small window between the second read and the rename is accepted.

#### Scenario: A failed write leaves the session file unchanged

- **WHEN** an `emit` applies a valid transition and the session-file write fails
- **THEN** the process exits 1 with `error: "STORE_WRITE_FAILED"` and no `stage` or `next`, and the session file holds the same bytes as before the call

#### Scenario: A crossed write is a conflict

- **WHEN** another writer raises the session file's `revision` between an `emit`'s read and its rename
- **THEN** the `emit` writes nothing and exits 1 with `error: "STORE_CONFLICT"`, and the other writer's state stays in the file

#### Scenario: Spawn and reset report store failures

- **WHEN** `spawn` or `reset` cannot write the session file
- **THEN** the verb exits 1 with `error: "STORE_WRITE_FAILED"` or `error: "STORE_CONFLICT"` and the error text in `detail`

### Requirement: An unparseable session file is set aside

Any verb that reads a session file that exists but cannot be parsed as a JSON object SHALL rename it to `<session-file>.corrupt`, or, when that name is taken, to `<session-file>.corrupt.<n>` with the first free numeric suffix, so an earlier copy survives. The verb SHALL continue from the initial state, and its response SHALL carry `warnings` whose first value is `SESSION_FILE_CORRUPT` and the path of the preserved copy in `corrupt_file`. When the rename fails, the file SHALL stay in place and no write of that verb SHALL replace it.

#### Scenario: Spawn preserves a corrupt session file

- **WHEN** `spawn` runs for a key whose session file holds unparseable text
- **THEN** that text is preserved at `<session-file>.corrupt`, the response carries `warnings: ["SESSION_FILE_CORRUPT"]` and `corrupt_file`, and a new session file is written from the initial state

#### Scenario: An earlier corrupt copy survives

- **WHEN** a session file is found corrupt again while `<session-file>.corrupt` already exists
- **THEN** the new copy is renamed to `<session-file>.corrupt.1` and the earlier copy is unchanged

### Requirement: recovery-ledger@1 is not registered

The registry SHALL NOT register `recovery-ledger@1`, and the repository SHALL NOT ship `sai-state/machines/recovery-ledger.js`. The installed copy of that machine file SHALL be a retired path of the installer for both Claude Code and opencode.

#### Scenario: Emit to the removed machine is an unknown machine

- **WHEN** `emit <id> recovery-ledger@1` is called with a valid event
- **THEN** the response carries `error: "UNKNOWN_MACHINE"` with exit code 1

### Requirement: Identifier events built from flags

The `emit` verb SHALL build one event from command-line flags when the invocation carries `--set`, `--add`, or `--set-path`, and SHALL then read neither an input file nor stdin. `--set <field>=<id>` SHALL set one value; repeatable `--add <field>=<id>` SHALL append to a list in flag order, and `--add <field>=` SHALL record an empty list; `--set-path <field>=<path>` SHALL set a path. Each flag SHALL accept its argument either as the next argument or joined with `=`, and a repeated flag SHALL add to the event rather than overwrite an earlier one. A field name SHALL start with a letter followed by letters, digits, or `_`. A `--set` or `--add` value SHALL match the `ID_PATTERN` that `sai-state/machines/run-core.js` exports and `bin/sai-state.js` imports, so the flag parser and the run machines share one identifier rule. A `--set-path` value SHALL be non-empty and SHALL hold no `"`, `$`, backtick, or control character. The event SHALL carry at least one field. The flag forms SHALL be the same for Claude Code and opencode.

Each of these SHALL be a usage error that exits 2, writes no JSON payload, changes no state, and writes a stderr message stating that no transition occurred and showing the flag form: a flag without `<field>=<value>`, an invalid field name, a `--set` or `--add` value outside `ID_PATTERN`, a rejected `--set-path` value, a field set twice with `--set` or `--set-path`, a field named both by `--add` and by `--set` or `--set-path`, a missing id or machine id, and any flag combined with `--input-file`, stdin `-`, `--progress`, or `--ready-to-propose`. The message for a `--set` value outside `ID_PATTERN` SHALL name `--set-path <field>="<value>"` for that field as the correction. The message for a rejected `--set-path` value SHALL name `--input-file` as the alternative. The CLI usage text SHALL list the flag form.

#### Scenario: Flags drive a run machine
- **WHEN** the caller invokes `emit <id> <machineId> --set kind=start --set-path dir="<run-dir>"`, or records a list with one `--add <field>=<id>` per entry
- **THEN** the process exits 0, the machine receives the event built from the flags, and repeated `--add` values arrive as one list in flag order

#### Scenario: Empty list from a bare add
- **WHEN** the caller passes `--add recordedList=`
- **THEN** the event carries `recordedList` as an empty list

#### Scenario: Malformed flag changes nothing
- **WHEN** a `--set` value does not match `ID_PATTERN`, a field name does not start with a letter, or a flag lacks `<field>=<value>`
- **THEN** the process exits 2, writes no JSON payload, and the session is unchanged

#### Scenario: Non-identifier set value names set-path
- **WHEN** a `--set` value for a field, such as a branch with a space or a directory path, does not match `ID_PATTERN`
- **THEN** the process exits 2 with no stdout, the session is unchanged, and the stderr message names `--set-path <field>="<value>"` for that field and states that no transition occurred

#### Scenario: Rejected path names the input file
- **WHEN** a `--set-path` value holds `"`, `$`, a backtick, or a control character
- **THEN** the process exits 2, the session is unchanged, and the stderr message names `--input-file` as the alternative

#### Scenario: Flags refuse every other event source
- **WHEN** the flags are combined with `--input-file`, stdin `-`, `--progress`, or `--ready-to-propose`, or one field is set twice with `--set`, or named by both `--set` and `--add`
- **THEN** the process exits 2 and the session is unchanged

#### Scenario: Flag form runs through both supported shells
- **WHEN** the flag form is run through Bash and through PowerShell 7
- **THEN** both runs apply the same event with no quoting or escaping beyond the double-quoted `--set-path` value

### Requirement: Session ids are validated before any file operation

A session id SHALL be accepted only in the lowercase UUID form that `spawn` derives from its key (`^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$`), so it can hold no path separator and no `..`. The `emit`, `reset`, `close`, and `block` verbs (with or without `--export`) SHALL check the id through one shared helper before their first file operation, and any other value SHALL exit 2 with a usage error on stderr naming the rejected id, before any session file is read, renamed, written, or deleted, and with no JSON payload on stdout. The function that builds a session file path SHALL refuse an id that fails the same check, as a second guard, and that refusal SHALL also exit 2 with the message on stderr. `spawn` SHALL keep deriving the id from its key, so every id it returns passes the check.

#### Scenario: A path-like id deletes nothing
- **WHEN** the caller invokes `sai-state close ../x`
- **THEN** the process exits 2 with a usage error on stderr and no file outside or inside the store is deleted

#### Scenario: An uppercase or non-UUID id is refused by every session verb
- **WHEN** the caller invokes `emit`, `reset`, `close`, or `block` with `not-a-uuid`, an uppercase UUID, or an empty id
- **THEN** each call exits 2 before touching any file

#### Scenario: A spawned id still works
- **WHEN** the caller closes the id that `spawn --key <key>` returned
- **THEN** the close succeeds with exit code 0
