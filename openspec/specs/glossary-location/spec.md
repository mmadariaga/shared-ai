# Spec: Glossary canonical location at project root

## Purpose

Keep one canonical `GLOSSARY.md` at the project root that every SAI phase reads and writes.

## Requirements

### Requirement: Canonical single-root location

The glossary SHALL have exactly one canonical location, the directory `docs/glossary/`, holding the index `0000-INDEX.md` and one definitions file per domain context. `sai/policies/glossary-format.md` SHALL state this as the single, explicit canonical location. No SAI instruction or spec SHALL describe a location for the glossary that contradicts `docs/glossary/`.

#### Scenario: glossary-format states the single canonical root

- **WHEN** `sai/policies/glossary-format.md` is read
- **THEN** it explicitly names `docs/glossary/` (the index `0000-INDEX.md` and its context files) as the single canonical location of the glossary
- **AND** no statement in the file places the glossary inside `openspec/changes/{name}/` or at the old root `GLOSSARY.md` as the canonical location

### Requirement: Spec command writes GLOSSARY.md at project root

The spec worker's write surface in `sai/commands/spec/worker.md` SHALL identify the glossary index and context files under `docs/glossary/`. When the spec phase writes a domain term, it SHALL write into `docs/glossary/` following `sai/policies/glossary-format.md`, and SHALL migrate an existing root `GLOSSARY.md` first under `sai/policies/glossary-migration.md`.

#### Scenario: MAY-modify list points to project root

- **WHEN** the write surface of `sai/commands/spec/worker.md` is read
- **THEN** it names the index `docs/glossary/0000-INDEX.md` and its context files, and does not reference `openspec/changes/{name}/GLOSSARY.md`

#### Scenario: bootstrap writes to root

- **WHEN** the spec phase resolves the first domain term with no existing glossary
- **THEN** it creates `docs/glossary/0000-INDEX.md` and its context file, and creates no root `GLOSSARY.md`

### Requirement: Reader phases resolve GLOSSARY.md at project root

The implement and review phases SHALL resolve the glossary at `docs/glossary/`, reading the index first and opening only the context files it matches, and SHALL read the old root `GLOSSARY.md` only while no index exists. The GREEN step file `sai/commands/implement/steps/green-step.md` SHALL direct the GREEN worker to follow the glossary terms where the index exists; the worker runs from the project root, so that relative path resolves to the project-root `docs/glossary/` and never to the change folder. `sai/commands/review/steps/resolve-review-analysis.md` SHALL continue to resolve the glossary at the repo root under `docs/glossary/`.

#### Scenario: implement resolves at root

- **WHEN** `sai/commands/implement/steps/green-step.md` is read
- **THEN** its production-code step directs the worker to follow the glossary terms where the index exists
- **AND** that relative path resolves to the project-root `docs/glossary/`, not the change folder

#### Scenario: review resolves at root

- **WHEN** `sai/commands/review/steps/resolve-review-analysis.md` is read
- **THEN** its Domain Language Consistency pass resolves the glossary index under `docs/glossary/` at the repo root

### Requirement: One-way migration with no backward-compat shim

The SAI tooling SHALL look at the index `docs/glossary/0000-INDEX.md` going forward. It SHALL NOT read from `openspec/changes/{name}/GLOSSARY.md`, and no backward-compatibility shim SHALL be added for projects that previously bootstrapped a glossary inside a change folder. An old root `GLOSSARY.md` SHALL be migrated into the index structure on the first term write under `glossary-migration`, which replaces any fallback to the old file once the index exists.

#### Scenario: change-folder glossary is ignored

- **WHEN** a `GLOSSARY.md` exists only inside `openspec/changes/{name}/` and neither an index nor a root `GLOSSARY.md` exists
- **THEN** the SAI phases treat the glossary as absent
- **AND** no instruction directs the agent to fall back to the change-folder copy

### Requirement: Boot Request vocabulary tracks the active envelope

The glossary context file under `docs/glossary/` that defines **Boot Request** SHALL use the active envelope vocabulary: `command_name`, `arguments_value`, and any optional harness-owned continuation reference, without the retired wrapper-echo value. The spec phase SHALL record this as a downstream documentation consequence; this change run SHALL not edit the glossary.

#### Scenario: glossary update is verifiable downstream

- **WHEN** the implementation updates the glossary context file that defines Boot Request
- **THEN** the **Boot Request** definition no longer names the retired wrapper-echo value
- **AND** it names the remaining command, argument, and continuation concepts consistently with the active envelope requirements
