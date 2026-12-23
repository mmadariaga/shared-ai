# session-state-lifecycle Specification

## Purpose
TBD - created by archiving change rename-sidecar-to-stage-machine. Update Purpose after archive.

## Requirements

### Requirement: Runtime baseline
The store CLI tool SHALL be a Node standard-library-only script (`bin/sai-state.js`) with no native dependencies. It SHALL NOT enforce a minimum Node 22 startup gate and SHALL NOT ship as a single binary via an `npx` channel; the implemented entry point is the repository script invoked with `node`.

#### Scenario: Minimum runtime check
- **WHEN** the store CLI tool starts on any supported Node runtime as a plain script `bin/sai-state.js`
- **THEN** startup proceeds without a closed-vocabulary baseline refusal and without binary distribution semantics; no minimum Node 22 gate is enforced and no single binary is shipped

### Requirement: Cross-platform and harness parity

The store SHALL behave identically on Windows and POSIX from one codebase using local CLI invocation and SAI-temp-root-relative discovery through `sai/tools/temp-root.js`, and SHALL offer identical spawn, use, and close behavior to opencode and Claude Code callers with no harness-specific transport; each harness SHALL keep its sessions in its own SAI temp root.

#### Scenario: Same flow on both harnesses and OS families

- **WHEN** the `spawn`, `emit`, and `close` sequence runs on Windows and POSIX under opencode and Claude Code
- **THEN** every step succeeds with the same envelope, discovery mechanism (deterministic id from key, session file under the harness SAI temp root), and exit behavior in all four combinations (unchanged principle, CLI-based execution)

### Requirement: Shared Implement inspection is read-only and verifies worktree ownership

`sai-state implement-inspect` SHALL take `--name <change-name> --harness <claude|opencode> --cwd <project-root> --caller <build|deep-review>` with optional parsed answer flags and a held generation. In one call it SHALL return the stable session id, an inspection token, the current `implement-run@1` run and budget view, the continuity (`new`, `retry`, `start-over`, or `conflict`), and the held generation when one exists. For an absent session it SHALL return the initial view and create no session file, temp root, or directory. It SHALL not create, rewrite, reset, quarantine, or emit state. Unreadable or inconsistent state SHALL fail with a detail that names it and leave its file in place, distinct from absence.

Run state SHALL be bound to the canonical Git worktree (real worktree path, real Git directory, and device/inode). The binding SHALL be verified before reusing answers, offering or executing discard, or recovering a run. A foreign, unverifiable, or legacy run without ownership evidence SHALL fail and be preserved; a matching key, HEAD, or path inside the temp root alone SHALL not establish ownership, and no such run SHALL be retired or replaced automatically.

For `build`, after ownership and continuity permit, the same call SHALL resolve publication and expert answers from the parsed flags, a valid recorded answer of the same run only on a `retry`, the effective settings read once only when needed, and then a pending question. It SHALL return each resolved value with its source, print warnings verbatim once per read, return differing-flag replacements and outstanding questions, and supply the saved matching `authorized_target` for a recorded positive publication answer. A `conflict` SHALL defer answer resolution. Continuity SHALL be classified before answer resolution: `new` without a recorded base, `retry` when the recorded base remains an ancestor of `HEAD` and no handled expert checkpoint differs from the recorded build head, and `start-over` otherwise; a missing build directory alone SHALL not redefine continuity.

#### Scenario: Inspection of an absent session writes nothing

- **WHEN** `implement-inspect` runs for a change with no saved session
- **THEN** it returns the initial view with continuity `new`, creates no session file or temp root, and leaves the store unchanged

#### Scenario: Unbound legacy run is preserved

- **WHEN** a saved Implement run has no verifiable worktree binding
- **THEN** inspection fails with its detail, leaves the run untouched, and offers no discard

#### Scenario: Settings warnings are read once and printed verbatim

- **WHEN** Build inspection needs both unresolved answers and the effective settings carry a warning
- **THEN** the reader is consulted once, the warning appears once, and each resolved answer carries its source

### Requirement: Implement discard requires explicit confirmation and retires only the inspected run

`sai-state implement-discard` SHALL require the held `--id`, the held `--inspection` token, and `--confirm discard`, and SHALL act only on the conflicting run matching that inspection. A changed session, Git checkout, or token SHALL fail without writes. Stop, cancellation, inability to ask, and unattended conflict SHALL never imply confirmation, and the coordinator SHALL keep the safe-operations gate.

Before retiring anything it SHALL restore every recorded swap of the run regardless of stage with the run-owned restoration contract; a restoration failure SHALL stop, identify the offending record, and write nothing further. It SHALL then retire active or escalated work as stopped, reset the build state including `expert_checkpoint`, and durably invalidate discarded answers and publication authorization in one session write before cleanup, even if cleanup is interrupted. It SHALL clean only verified run-owned directories, using the implement ownership marker and the `temp-root.js` removal and `subagent-reports.js` close safeguards for report directories. It SHALL preserve user work and earlier temporary commits, return the fresh inspection view, unsquashed commits, and cleanup warnings, and leave the next run as new. For a Build caller it SHALL accept the parsed answer flags and return the fresh view with answers resolved on the new state. It SHALL not start Implement or change ordinary retry, start-over, or unrelated reset semantics.

#### Scenario: Confirmed discard yields a fresh new run

- **WHEN** Build confirms discard of an interrupted Deep Review run
- **THEN** its swaps are restored, its state and answers are invalidated, its verified directories are cleaned, unsquashed commits are reported, and the returned view is a new run with no recorded answers

#### Scenario: Restoration failure stops before retirement

- **WHEN** a recorded swap cannot be restored
- **THEN** discard fails naming the record, writes no retirement or cleanup, and leaves the run in place

### Requirement: Run-owned swap restoration verifies the recorded swap

When run-owned recovery or retirement invokes `test-select.js restore`, it SHALL treat an already `restored` record as `clean` without rewriting files. Otherwise it SHALL require a `swapped` record whose paths are safe relative paths with no `.git`, symlink, or multi-link target. A snapshot swap SHALL require the recorded copies directory and the recorded hash of every copy; a git swap SHALL require `HEAD` to equal the recorded head. An unverifiable or unsafe record SHALL fail without writing.

#### Scenario: Already restored swap is clean

- **WHEN** run-owned restore reads a record whose state is `restored`
- **THEN** it answers `clean` and rewrites no file

#### Scenario: Changed snapshot copy is refused

- **WHEN** a snapshot copy no longer matches its recorded hash
- **THEN** run-owned restore fails without writing

### Requirement: Shared Implement opening records answers and recovers safely

After ownership and answers permit, the caller SHALL invoke one `sai-state build-open` call. With the held id and inspection token it SHALL prepare or recover Build resources, open or recover the Implement run, and record applicable Build fields, resolved answers, and matching publication evidence at that boundary before implementation work. For `build` it SHALL accept the settled publication answer and its source (`fresh` or `recorded`), and for a fresh positive answer the exact held `authorized_target`; `skip` SHALL leave publication unrecorded for a detached or unreadable HEAD with publication pending. For Deep Review it SHALL support phase `prepare` to bind ownership and base before review commits without opening Implement, and phase `fix` with the prepared generation and scoped report paths, without publication. It SHALL reuse the Implement opening logic for the review baseline, expert answer, handed-over report exclusions, and recovery.

Opening SHALL reject changed ownership, session, token, branch, or invalid target evidence before committing. Filesystem and Git effects SHALL stay outside the pure machine. A failed fresh opening SHALL retire its own incomplete new run if one was recorded, remove only resources it created, roll back target evidence it wrote, leave prior state untouched, and never leave a run looking ready; it SHALL stop before worker dispatch. Recovery SHALL preserve progress, answers, attempt budgets, and pending escalations, restore swaps, may replace safely replaceable missing resources such as a missing report directory, and SHALL stop when safe recovery is impossible. It SHALL never invent publication authorization or replace an earlier run's matching evidence with current destination data.

Structured requests to `build-open` SHALL travel through `--input-file`: the held authorization target for Build, or the scoped report list for Deep Review's fix phase. Prepare SHALL take no structured input.

#### Scenario: Failed fresh opening is not ready

- **WHEN** `build-open` fails after creating a directory
- **THEN** it removes the directory it created, leaves no ready-looking run, and dispatch stops

#### Scenario: Recovery replaces a missing report directory

- **WHEN** a valid retry recovered through `build-open` lost its report directory
- **THEN** recovery replaces that directory while preserving progress, answers, budgets, and pending escalations

#### Scenario: Deep Review prepare binds without opening Implement

- **WHEN** Deep Review calls `build-open` in phase `prepare`
- **THEN** it binds ownership and base and records its expert answer, and the Implement run remains unopened

### Requirement: Implement inspection accepts the unattended flag

`implement-inspect` SHALL accept `--unattended` and SHALL refuse it together with `--expert ask`. With `--unattended`, an absent publication or expert answer SHALL resolve to its unattended default after the flag, the recorded answer, and the setting, and an expert setting of `ask` SHALL count as absent. A recorded expert `ask` SHALL be returned as recorded with the applied value `auto`, so opening the run keeps the record.

#### Scenario: Unattended with expert ask is refused

- **WHEN** `implement-inspect` runs with `--unattended --expert ask`
- **THEN** it refuses with the message that `--unattended` takes no `--expert ask`

#### Scenario: An expert setting of ask resolves to auto

- **WHEN** `implement-inspect --unattended` runs for `build` with `expert.build` set to `ask` and no flag or recorded answer
- **THEN** the expert answer is `auto` with source `unattended` and no question is pending

#### Scenario: A recorded ask stays recorded

- **WHEN** `implement-inspect --unattended` resumes a build that recorded the expert answer `ask`
- **THEN** the answer keeps the value `ask` with source `recorded` and carries the applied value `auto`
