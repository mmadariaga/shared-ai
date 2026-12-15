# worker-active-step-execution Specification

## Purpose
TBD - created by archiving change spec-step-gated-instructions. Update Purpose after archive.

## Requirements

### Requirement: Worker executes only the coordinator-named active step

The spec-proposal worker SHALL execute only the step file named by the coordinator's most recent `Active step:` pointer line, following that file exactly, and SHALL never prefetch, open, or follow any other step instruction file; step-file paths exist solely as coordinator continuation lines, making the worker contract plus `steps/common.md` the sealed initial surface.

#### Scenario: no prefetch is possible

- **WHEN** the worker begins a run
- **THEN** its initial surface references only `sai/commands/spec/steps/common.md`, and every other step path first appears inside a coordinator continuation line

#### Scenario: steps execute in pointer order

- **WHEN** consecutive progress continuations name different active steps
- **THEN** the worker executes each named step exactly when its pointer arrives, without loading future step files early

### Requirement: spec-intake runs before any pointer

The `spec-intake` step SHALL have no step file of its own: it runs from the worker card plus `common.md` before the worker follows any pointer, and the first delivered pointer targets `research`. That pointer SHALL arrive in the creation message, as the first line after its envelope lines, before `arguments_value`. The worker SHALL run no OpenSpec prerequisite check. The worker SHALL report `spec-intake` and `research` together in its first progress event.

#### Scenario: first delivered pointer targets research

- **WHEN** the spec worker receives its creation message
- **THEN** that message's first line after the envelope lines is the first pointer line of the run, naming the `research` step, and once intake and research complete, the worker's first progress event carries `spec-intake` and `research`

### Requirement: The design worker executes only the coordinator-named active step

The design worker SHALL execute only the step file named by the coordinator's most recent `Active step:` pointer line, following that file exactly, and SHALL never prefetch, open, or follow any other step instruction file. Step-file paths exist solely as coordinator continuation lines, and a continuation without a pointer line SHALL leave the active step unchanged in the continuous session. The first pointer, naming `research`, SHALL arrive as the first line of the task-disclosure continuation.

#### Scenario: steps execute in pointer order

- **WHEN** consecutive progress continuations name different design steps
- **THEN** the worker executes each named step exactly when its pointer arrives, without loading future step files early

#### Scenario: design-intake precedes the first pointer

- **WHEN** the `design-intake` step completes on the design worker's sealed initial surface, with no OpenSpec prerequisite check
- **THEN** the worker follows the `research` pointer from the task-disclosure continuation and returns one progress event carrying `design-intake` and `research`

### Requirement: The review worker executes only the coordinator-named active step

The review worker SHALL execute only the step file named by the coordinator's most recent `Active step:` pointer, following it exactly, and SHALL never prefetch, open, or follow other step instructions. Worker contract plus common.md SHALL be the sealed initial surface. The fileless `review-intake` SHALL pass before following `establish-diff-scope`, whose pointer arrives with task disclosure. The first event SHALL carry both ids; later pointers SHALL name analysis then close, with no mutation step or replacement gate. Non-pointer continuations SHALL preserve the active step. Coordinator state, replacement reconstruction, and just-in-time delivery SHALL remain unchanged.

#### Scenario: review steps execute in pointer order
- **WHEN** consecutive progress continuations name different review steps
- **THEN** review executes each named step when its pointer arrives without loading future steps early

#### Scenario: legitimately skipped gated stage advances the pointer
- **WHEN** review completes passes 1–11 after mutation-analysis retirement
- **THEN** it reports `resolve-review-analysis` and receives `close-review-outcome` directly without a mutation milestone or protocol

### Requirement: The security worker executes only the coordinator-named active step

The security worker SHALL execute only the step file named by the coordinator's most recent `Active step:` pointer line, following that file exactly, and SHALL never prefetch, open, or follow any other step instruction file; step-file paths exist solely as coordinator continuation lines, making the worker contract plus `sai/commands/security/steps/common.md` the sealed initial surface. `resolve-security-scope` SHALL have no step file of its own and SHALL run from that sealed surface before the first progress event, with the first delivered pointer targeting `discover-module-map`. A gated stage resolved by legitimate skip SHALL still report its milestone, and the next delivered pointer advances past it without that step file executing.

#### Scenario: legitimately skipped gated stage advances the pointer

- **WHEN** the manifest-change gate resolves SCA as a legitimate skip
- **THEN** the worker reports the `resolve-sca` milestone completed and the next delivered pointer names `close-security-outcome` without `resolve-sca.md` executing

### Requirement: The performance worker executes only the coordinator-named active step

The performance worker SHALL execute only the step file named by the coordinator's most recent `Active step:` pointer line, following that file exactly, and SHALL never prefetch, open, or follow any other step instruction file; step-file paths exist solely as coordinator continuation lines, making the worker contract plus `sai/commands/performance/steps/common.md` the sealed initial surface. `resolve-performance-scope` SHALL have no step file of its own and SHALL run from that sealed surface before the first progress event, with the first delivered pointer targeting `map-stack-hot-paths`.

#### Scenario: performance steps execute in pointer order

- **WHEN** consecutive progress continuations name different performance steps
- **THEN** the worker executes each named step exactly when its pointer arrives, without loading future step files early

### Requirement: The accessibility worker executes only the coordinator-named active step

The accessibility worker SHALL execute only the step file named by the coordinator's most recent `Active step:` pointer line, following that file exactly, and SHALL never prefetch, open, or follow any other step instruction file; step-file paths exist solely as coordinator continuation lines, making the worker contract plus `sai/commands/accessibility/steps/common.md` the sealed initial surface. `resolve-accessibility-scope` SHALL have no step file of its own and SHALL run from that sealed surface before the first progress event, with the first delivered pointer targeting `map-ui-framework`.

#### Scenario: accessibility steps execute in pointer order

- **WHEN** consecutive progress continuations name different accessibility steps
- **THEN** the worker executes each named step exactly when its pointer arrives, without loading future step files early
