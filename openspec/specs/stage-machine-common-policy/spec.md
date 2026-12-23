# stage-machine-common-policy Specification

## Purpose
Post-hoc record of the implemented centralization of `sai-state` stage-machine operations into one common policy with per-command inclusion and `AGENTS.md` cleanup.

## Requirements

### Requirement: Common operational policy source

The stage machine policy family SHALL own what a consumer decides and does with the store; the tool SHALL own its own contract. `sai/policies/stage-machine.md` SHALL keep the one-writer rule of the store, the `spawn`, `emit`, `reset`, and `close` verbs with the key and close rules, `machineId` handling, the handling of a rejection, a store conflict, and a corrupt session file, Event delivery, Corrective retry, `next.follow` loading, and degraded-mode handling, and SHALL point to `node <sai-state-path> --help` and `--help <machineId>`. `sai/policies/stage-machine-documents.md` SHALL hold Document emit, Document amend, Block, and document-emit delivery, and its Document amend SHALL be the single amend procedure (the `check-set` check, the hygiene judgment, the typographic change verdicts, the `--amend` emit, and the print of the stored document, which is omitted while the explore expert checkpoint is pending and for a metadata-only origin write-back) that every amending caller points to; `sai/policies/stage-machine-steps.md` SHALL hold Progress emit and Step machines. Each moved contract SHALL live only in its section file, and each section file SHALL fetch `sai/policies/stage-machine.md`. The verb syntax, response shapes, flag rules, and error codes SHALL live in the `sai-state` usage, and each machine's intents, events, and rejections in the `HELP` descriptor its module exports, rendered by `sai-state --help <machineId>`.

#### Scenario: Operations resolve through the single source

- **WHEN** a consuming command needs spawn, emit, reset, close, machine identity, error, quoting, pointer, degraded-mode handling, a document verb, a progress emit, or step machine consumption rules
- **THEN** it fetches `sai/policies/stage-machine.md` and the section file that owns the verb form or rule it needs, instead of restating the contract

#### Scenario: A moved contract stays in its section file

- **WHEN** a reader opens `sai/policies/stage-machine.md`
- **THEN** it holds no Document emit, Document amend, Block, Document-emit delivery, Progress emit, or Step machines section, and each of those contracts is found in its own section file

#### Scenario: A machine contract is read from the tool

- **WHEN** a consumer needs the intents, events, or rejections of a machine, such as the `goto` of `explore-idea@1` or the run state rules of `direct-build-run@1`
- **THEN** it runs `node <sai-state-path> --help <machineId>`, and no policy file restates that contract

### Requirement: Command policy inclusion

Every command that mentions `sai-state` SHALL fetch the stage machine policy file that owns the contract it uses and SHALL NOT restate it inline: `sai/policies/stage-machine.md` for the store, the shared verbs, the responses, event delivery, corrective retry, pointers, and degraded mode, and the matching section file for a moved verb form — `sai/policies/stage-machine-documents.md` for a document emit, a document amendment, a `block` call, or the document-emit delivery, and `sai/policies/stage-machine-steps.md` for a progress emit or the reset of a step machine. Each consuming command SHALL keep exactly its own event table, progress_plan, and step-routing specifics.

#### Scenario: Consuming prompt keeps only its event table

- **WHEN** a prompt references the stage machine for its own machine and stage progression
- **THEN** the prompt carries a fetch line to each policy file whose verbs it runs, plus its owned event table, progress_plan ids, and step files, with no duplicated operational block

### Requirement: AGENTS cleanup
`AGENTS.md` SHALL NOT contain a stage-machine section or HTTP, token, port, or health-check remains. The `bin/sai-state.js` index line SHALL read as the `spawn / emit / close` CLI.
#### Scenario: Repository docs carry no stale machine model
- **WHEN** a reader searches `AGENTS.md` for the stage machine
- **THEN** no stage-machine section and no HTTP or token model is found

### Requirement: Operations-only boundary and change negatives

The common policy SHALL cover operations and shared step machine consumption rules only and SHALL NOT contain per-machine event catalogs or per-command step definitions. The change SHALL NOT alter runtime behavior beyond adding step machine consumption rules, add a shim, change `PATH`, rewrite `GLOSSARY.md`, create or modify ADR or DDR records, or rewrite archived specs.

#### Scenario: Negatives hold on the implemented diff

- **WHEN** the staged diff is inspected for runtime, shim, path, glossary, record, or archive changes
- **THEN** only docs, prompt inclusions, the updated policy file, and tests are present

### Requirement: Step machine consumption rules

When a coordinator drives a step machine from its own card, `sai/policies/stage-machine-steps.md` SHALL define: session initialization (spawn plus immediate per-machine reset), progress-event emission with reported step ids, pointer delivery in the coordinator's two-line continuation format, machine state parking on non-progress-event continuations (questions, feedback, recovery), replacement worker re-resolution from surviving session state, run-close cleanup (per-machine reset), and store-failure handling (stop, report, wait with no degraded fallback or static-map bypass).

#### Scenario: Coordinator consults step machine per progress event

- **WHEN** a coordinator driving its step machine emits a progress event with reported step ids
- **THEN** that section file defines the emit invocation, pointer wrapping, and state parking behavior for that emission

#### Scenario: Store failure stops step machine coordinator

- **WHEN** the sai-state store fails (unreachable, corrupt file, version mismatch, unknown machine)
- **THEN** the policy directs the coordinator to stop, surface the error, and wait; no degraded continuation or static fallback occurs

### Requirement: A moved verb form without its section file fails the test

`test/stage-machine-section-fetches.test.js` SHALL fail when a file under `sai/commands/` or `sai/policies/` runs a `sai-state` form that a section file owns without that section file in its fetch closure, naming the file and the form. The owned forms SHALL be a document emit (`--document-file`), a document amendment (`--amend`), a `block` call, a progress emit (`--progress`), and a step-machine reset.

#### Scenario: A moved verb without its section file fails the test

- **WHEN** a card runs `sai-state emit … --progress` and its fetch closure lacks `sai/policies/stage-machine-steps.md`
- **THEN** the test fails, naming that card and the progress-emit form

#### Scenario: A document file passed to another tool does not trigger the check

- **WHEN** a file passes `--document-file` to a tool other than `sai-state`
- **THEN** the test requires no section file for that line

### Requirement: The test pins the core's shared sections

The test SHALL assert that `sai/policies/stage-machine.md` keeps the store, verbs, responses, event delivery, corrective retry, `next.follow`, and degraded-mode headings, points to the per-machine help, and holds none of the moved headings; and that the retired `stage-machine-explore.md` and `stage-machine-direct-build.md` are gone and named by no instruction.

#### Scenario: The core keeps the shared sections and drops the moved ones

- **WHEN** the test reads `sai/policies/stage-machine.md`
- **THEN** it requires the shared headings and rejects every moved heading

### Requirement: The test pins each section file's moved contract

The test SHALL assert that `sai/policies/stage-machine-documents.md` holds the document-emit, document-amend, and block verb bullets and the document-emit delivery section, and `sai/policies/stage-machine-steps.md` holds the progress-emit verb and the step machines section.

#### Scenario: Each section file holds its moved contract

- **WHEN** the test reads a section file
- **THEN** it requires that file's moved verb bullets and section heading

### Requirement: The test asserts each section file fetches the core

The test SHALL assert that each of the two section files opens with a fetch directive for `sai/policies/stage-machine.md`.

#### Scenario: A section file without the core fetch fails the test

- **WHEN** a section file lacks the `Fetch` directive for the core policy
- **THEN** the test fails, naming that section file

### Requirement: The test asserts both harness projections

The test SHALL assert that the install manifest projects `stage-machine-documents.md` and `stage-machine-steps.md` into the Claude Code and opencode projections.

#### Scenario: Section files install in both harnesses

- **WHEN** the install manifest projections are expanded for Claude Code and opencode
- **THEN** each of the two section files is projected into both harnesses
