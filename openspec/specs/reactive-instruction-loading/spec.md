# reactive-instruction-loading Specification

## Purpose
TBD - created by archiving change spec-standalone-state-machine. Update Purpose after archive.

## Requirements

### Requirement: Per-state follow mapping

The machine SHALL map `prereqs-and-change` to `follow: none` with a no-fetch hint, each of `research`, `proposal`, `specs`, and `validation` to its step file under the spec steps directory, and `done` to `follow: none` with an all-complete hint. Next SHALL stay pointer-only with no state or snapshot fields.

#### Scenario: Startup and done carry follow none

- **WHEN** the caller projects the initial state and the terminal done stage
- **THEN** both carry follow none with the no-fetch and all-complete hints respectively

### Requirement: Per-event consult with byte-identical wire

Standalone runs SHALL consult the sidecar per progress event and wrap next follow in the unchanged two-line continuation with the step id and path, and with every step marked emit the exact Active step none literal. The shared command-runner contract SHALL stay untouched. The supervised adapter SHALL consult this same machine as a routing-only declaration. No shared sessions or state SHALL exist.

#### Scenario: Happy-path walk ends with the none literal

- **WHEN** the caller marks the five steps in order through the sidecar
- **THEN** each step points at its successor file and marking validation returns done with follow none

### Requirement: No-whitelist follow-load with stop-on-failure

After each emit the coordinator SHALL fetch whatever next follow names with no file whitelist. A machine-named unknown file or a path outside the steps directory SHALL stop with an error and fetch nothing. A follow-load failure or emit failure SHALL stop, show the error, and wait with nothing guessed and never routed through Bounded Recovery. The one exception is an emit delivery failure (`reason: "EVENT_UNPARSEABLE"` or an `emit` usage error): it first runs the stage-machine policy's bounded corrective retry, up to 2 retries without asking, each correcting the delivery form. It stops, shows the error, and waits only when those retries are exhausted.

#### Scenario: Unknown follow target stops without fetching

- **WHEN** the machine names an unknown file or a path outside the steps directory
- **THEN** the run stops with an error and no file is fetched

#### Scenario: Delivery failure is retried before stopping

- **WHEN** an emit answers `INVALID_EVENT` with `reason: "EVENT_UNPARSEABLE"`
- **THEN** the coordinator retries the emit in the canonical stdin form up to twice without asking, and stops and shows the error only if every retry fails

### Requirement: Loaded-set skip with hint wording

An already-loaded follow path SHALL not be re-fetched. The hint SHALL carry the loaded-set skip wording so the coordinator skips fetching when the path is already loaded.

#### Scenario: Already-loaded path is skipped

- **WHEN** the next follow path is already in the chat loaded set
- **THEN** the coordinator skips the re-fetch per the hint wording

### Requirement: Session lifecycle with parked machine and clean close

The spec segment SHALL reset `spec-steps@1` at segment start so a new invocation never reuses prior step marks. It SHALL use Plan's open session and leave closing to Plan. Needs input, failed, and cancelled outcomes SHALL park progression until the next progress event; the machine SHALL NOT auto-retry.

#### Scenario: Parked machine holds pointer across feedback

- **WHEN** the caller emits an empty signal while parked at research
- **THEN** the state and pointer stay unchanged with no rejection

### Requirement: Design per-state follow targets
The machine SHALL map `prereqs-resolution` to follow none with a no-fetch hint, each of `research`, `design`, `tasks`, and `interfaces` to its step file under `sai/commands/design/steps/`, and `done` to follow none with the all-complete hint. Next SHALL stay pointer-only with no state or snapshot fields, and the hint SHALL carry loaded-set skip wording so an already-loaded follow path is not re-fetched.

#### Scenario: Research pointer carries skip hint
- **WHEN** the caller completes prereqs-resolution on a design run
- **THEN** the next follow names the research step file with skip-if-already-loaded wording

### Requirement: The design segment consults its step machine
The design segment SHALL reset `design-steps@1` at segment start and consult it per progress event, wrapping its next follow in the continuation carrying the step id and path. Feedback and recovery continuations SHALL carry no pointer line so the worker active step file persists across them. The step machine SHALL never write artifacts. The segment SHALL use Plan's open session.

#### Scenario: Progress event delivers machine pointer
- **WHEN** the design worker reports research complete
- **THEN** the continuation wraps the next design step pointer

### Requirement: Design follow-load failure handling
After each emit the coordinator SHALL fetch whatever next follow names with no file whitelist. A machine-named unknown file or a path outside the steps directory SHALL stop with an error and fetch nothing. A follow-load failure or emit failure SHALL stop, show the error, and wait with nothing guessed and never routed through Bounded Recovery. The one exception is an emit delivery failure (`reason: "EVENT_UNPARSEABLE"` or an `emit` usage error): it first runs the stage-machine policy's bounded corrective retry, up to 2 retries without asking, each correcting the delivery form. It stops, shows the error, and waits only when those retries are exhausted.

#### Scenario: Unknown follow target stops without fetching
- **WHEN** the machine names an unknown file or a path outside the steps directory
- **THEN** the run stops with an error and no file is fetched

#### Scenario: Design emit delivery failure is retried before stopping
- **WHEN** the design coordinator's emit answers `INVALID_EVENT` with `reason: "EVENT_UNPARSEABLE"` or an `emit` usage error
- **THEN** the coordinator retries the emit in the canonical stdin form up to twice without asking, and stops and shows the error only if every retry fails
