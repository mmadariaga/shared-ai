# direct-build-backfill-start-facade Specification

## Purpose

TBD - created by archiving change direct-build-backfill-start-facade. Update Purpose after archive.

## Requirements

### Requirement: Backfill prepare validates the owned paths before staging

The `backfill-prepare` subcommand of `sai/tools/direct-build.js` SHALL validate the whole `--paths-file` list against the slice snapshot and `baseline-dirty.txt` before any `git add`. When one path is in the dirty baseline or did not change since the slice snapshot, it SHALL refuse the whole list with a `reason` and stage nothing.

#### Scenario: A dirty path refuses the whole list

- **WHEN** one listed owned path is covered by an entry of `baseline-dirty.txt`
- **THEN** `backfill-prepare` exits 1 with a `reason` and no path of the list is staged

#### Scenario: An unchanged path refuses the whole list

- **WHEN** one listed owned path did not change since the slice snapshot
- **THEN** `backfill-prepare` exits 1 with a `reason` and no path of the list is staged

### Requirement: Backfill prepare returns the backfill route

The `backfill-prepare` subcommand SHALL return `backfill_route` with the value `no-specs` or `worker`, decided by `backfill-no-specs.js compose`, together with the `transfer_dir`.

#### Scenario: An eligible document takes the no-specs route

- **WHEN** `compose` answers eligible for the change document
- **THEN** `backfill_route` is `no-specs`, the result carries `draft_references` and `warnings`, and `backfill-launch` refuses to run

#### Scenario: An ineligible document takes the worker route

- **WHEN** `compose` answers not eligible
- **THEN** `backfill_route` is `worker`

### Requirement: Backfill prepare retry reuses the prepared state

A retry of `backfill-prepare` SHALL reuse the prepared transfer directory and the stored `backfill_route` without opening a new transfer directory.

#### Scenario: A retry on the worker route

- **WHEN** `backfill-prepare` runs again after a successful run that returned `backfill_route` `worker`
- **THEN** it returns the same `transfer_dir` and the same `backfill_route` and opens no new transfer directory

### Requirement: Backfill launch requires a successful prepare

The `backfill-launch` subcommand SHALL refuse with reason `backfill-not-prepared` until `backfill-prepare` has succeeded for the run, and SHALL refuse with reason `no-specs-route` when the stored `backfill_route` is `no-specs`. Neither refusal SHALL open a report directory.

#### Scenario: Launch before prepare

- **WHEN** `backfill-launch` runs for a run whose `backfill-prepare` has not succeeded
- **THEN** it exits 1 with reason `backfill-not-prepared` and opens no report directory

#### Scenario: Launch on the no-specs route

- **WHEN** `backfill-launch` runs for a run whose stored `backfill_route` is `no-specs`
- **THEN** it exits 1 with reason `no-specs-route` and creates no worker

### Requirement: Backfill launch writes the creation message before the guard snapshot

The `backfill-launch` subcommand SHALL open the backfill report directory, write the creation message to `message-1.txt` in that directory, and take the no-commit-guard snapshot as its last action. The message SHALL carry the envelope lines, `--transfer-dir`, `--direct-build-prepare`, the document file and hash, and `--fast-track --staged`.

#### Scenario: Successful launch

- **WHEN** `backfill-launch` runs on the worker route
- **THEN** the result carries `run_dir`, `report_dir`, `report_file`, `route`, and the `message`, `message-1.txt` exists in the report directory, and the guard snapshot is the last action

### Requirement: Backfill start records the route in explore mode only

In explore mode the facade SHALL record the `route` field and the backfill records in `direct-build-run@1`. In document mode, used by `/sai-direct-build`, the facade SHALL emit no store record and SHALL keep the transfer directory and `backfill_route` in the attempt state inside `--run-dir`.

#### Scenario: Document mode emits nothing

- **WHEN** `/sai-direct-build` runs `backfill-prepare` with `--run-dir` and no session
- **THEN** no store record is written and the transfer directory and `backfill_route` are kept in the attempt state of `--run-dir`
