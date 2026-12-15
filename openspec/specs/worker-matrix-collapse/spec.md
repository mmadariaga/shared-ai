# worker-matrix-collapse Specification

## Purpose

TBD

## Requirements

### Requirement: Canonical worker matrix contents

The canonical worker matrix SHALL define exactly thirteen entries: the nine canonical phase identities (spec, design, security, performance, accessibility, commit, archive, backfill, merge), followed by one Direct Build implementer identity, the RED then GREEN `/sai-3-implement` identities, and the `/sai-4-review` identity. The Direct Build identity SHALL be `sai-direct-build-worker`, use binding stem `direct-build`, and use contract `sai/commands/explore/direct-build-worker.md`. The implement RED identity SHALL be `sai-3-red-worker`, use phase and binding stem `red`, and use contract `sai/commands/implement/red-worker.md`; the implement GREEN identity SHALL be `sai-3-green-worker`, use phase and binding stem `green`, and use contract `sai/commands/implement/green-worker.md`. The review identity SHALL be `sai-4-review-worker`, use phase and binding stem `review`, and use contract `sai/commands/review/worker.md`. The former auto-fast implement and hands roles are retired; no hands worker or autofast identity SHALL remain active. Materializing the matrix SHALL project exactly one binding and one managed agent per worker per harness, including `orchestration/workers/bindings/merge-worker.md` and the `sai-merge-worker` managed agent.

#### Scenario: Manifest expansion yields the seventeen-worker roster

- **WHEN** the install manifest expands for either harness
- **THEN** the roster holds thirteen worker bindings, not seventeen, and no retired identity such as `sai-4-red-worker`, `sai-4-green-worker`, `sai-3-implementation-worker`, or `sai-5-review-worker` materializes

#### Scenario: Manifest expansion yields the thirteen-worker roster

- **WHEN** the install manifest expands for either harness
- **THEN** exactly thirteen active worker bindings and thirteen managed agents materialize, with the merge phase bound to `sai-merge-worker`, the Direct Build phase bound to `sai-direct-build-worker`, and the `red` and `green` phases bound to `sai-3-red-worker` and `sai-3-green-worker`.

### Requirement: Materialized worker behavior preserves canonical lifecycle contracts

Each materialized worker agent SHALL preserve its harness-specific frontmatter identity and user-tunable fields while its managed body begins with the harness-specific fetch-skill bootstrap and remains a thin Fetch wrapper for the canonical worker contract. Each materialized binding SHALL carry the harness-specific create and continue calls, with the caller's first message on creation (the `<first message>` placeholder, which carries the `--report-dir` line, any envelope line, and the task) and every later message sent to the captured handle, and SHALL state the generic coordinator cycle (fetch `sai/policies/worker-report-receiver.md`, take the guard snapshot first when a guard window runs, create the worker with its first task and launch its report watch with that message, `receive` every response, recover invalid and undelivered reports, dispose per `sai/policies/worker-lifecycle.md`) once, leaving the coordinator card that fetches it only its own data (report `--command`, envelope lines, writable paths, report names, run-state records, hand-overs, dispose points, and exceptions). Direct Build materialization SHALL use the `sai-direct-build-worker` contract without exposing the retired auto-fast or hands identities. No worker template or generated worker payload SHALL expose continuation identifiers, dispatch metadata, or artifact contents. Every matrix binding SHALL render from the harness's `standalone-worker-template.md`: `bin/worker-matrix.js` SHALL keep no `STANDALONE_PHASES` set and no routed-binding branch, and the worker-matrix templates declared in `sai/install-manifest.json` and required by `bin/install-manifest.js` SHALL be exactly `claudeStandaloneBinding`, `opencodeStandaloneBinding`, `claudeAgent`, and `opencodeAgent`, with no `claudeBinding` or `opencodeBinding` template. A worker-matrix entry SHALL NOT declare `dispatchPrompt`: the field is retired, and `bin/worker-matrix.js` SHALL reject an entry that declares it.

#### Scenario: Thin agent wrappers resolve the canonical contract

- **WHEN** a managed worker agent is inspected after matrix materialization
- **THEN** it has exactly one harness-valid frontmatter block, its managed body begins with the harness fetch bootstrap, and it fetches exactly the canonical phase worker contract without duplicating the contract text or leaving a placeholder.

#### Scenario: Retired dispatchPrompt is rejected

- **WHEN** a worker-matrix entry declares `dispatchPrompt`
- **THEN** matrix validation fails naming the entry and stating that a worker is created with the caller's first message

#### Scenario: worker matrix renders the harness bootstrap

- **WHEN** the worker matrix materializes a managed worker for either supported harness
- **THEN** the generated body begins with that harness's fetch bootstrap and then fetches exactly the canonical worker contract.

#### Scenario: Worker continuation and replacement remain bounded

- **WHEN** a coordinator continues a worker or creates a replacement worker
- **THEN** the binding sends the message to the captured handle or reuses its single create call for the replacement, and the coordinator that fetched the binding decides when to continue or replace.

#### Scenario: Standalone bindings leave the lifecycle to their coordinator

- **WHEN** any matrix binding, such as the `direct-build`, `red`, `green`, `review`, `merge`, `commit`, `archive`, or `backfill` binding, is materialized for either harness
- **THEN** it renders from that harness's `standalone-worker-template.md`, carries only the create and continue calls, and names neither `sai/orchestration/command-runner.md`, guard windows, nor `replacement_reconstruction_fields`.

### Requirement: Projection lifecycle integrity covers matrix replacement and retirements

The manifest and expansion layer SHALL represent the parameterized templates as deterministic managed projections whose materialized bytes remain available to install, doctor, and uninstall. The change SHALL retire every removed per-phase binding and managed-agent source destination with a complete `managedHashes` record in the same manifest revision, including the former auto-fast implementer and hands projections, while preserving existing retirement records. The removed `idea-list-render` and `panel-render` adapters and their support-agent projections SHALL be retired through the same machinery. The retired `sai/commands/apply/body.md` utility-card destination SHALL be covered by the same retirement machinery.

#### Scenario: Re-projection removes obsolete managed files safely

- **WHEN** install is run against a prior installation containing a removed per-phase source file or the retired apply body destination
- **THEN** the obsolete file is recognized through its retirement record and removed only when its bytes match a permitted managed hash, while user-modified content is preserved and reported as drift.

#### Scenario: Doctor and uninstall agree with installation

- **WHEN** doctor and uninstall are run after matrix projection
- **THEN** both enumerate the same active materialized worker projections and retirement records, report no orphan or phantom worker destinations, preserve user tuning, and complete without treating historical retired files as active projections.

### Requirement: Canonical tests enforce cross-harness matrix parity

The test suite SHALL verify every routed phase and both implement workers across both harnesses, including parameter substitution, exact worker-contract Fetch targets, frontmatter and tuning preservation, phase-flag isolation, absence of unresolved placeholders, and install/doctor/uninstall retirement integrity. The tests SHALL verify the thirteen-entry roster, the Direct Build phase, `sai-direct-build-worker`, the `red` and `green` phases with `sai-3-red-worker` and `sai-3-green-worker`, the `review` phase with `sai-4-review-worker`, the retired hands role, and the absence of active auto-fast identities. The tests SHALL retain the established thin-agent Fetch-wrapper behavior precedent rather than accepting duplicated worker contract bodies.

#### Scenario: Matrix regression is detected before installation

- **WHEN** a phase parameter, model, or Fetch target is missing, duplicated, or assigned to the wrong phase or worker
- **THEN** the canonical matrix tests fail with the phase, worker, and harness identified.

#### Scenario: Historical files remain covered

- **WHEN** a removed binding, managed-agent destination, or retired apply body destination has any previously managed byte variant
- **THEN** the retirement-integrity tests require every known hash to remain registered and reject incomplete retirement or a duplicate active destination.
