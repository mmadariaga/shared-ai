# supervised-pipeline-forwarding Specification

## Purpose

*To be determined — brief description of what this capability does and why it exists.*

## Requirements

### Requirement: Forward Plan envelopes unchanged

Plan - Unattended SHALL preserve the one-string supervised worker envelope and existing chained phase forwarding. Its spec request SHALL use the supervised marker followed by the paired stored-file and hash references instead of inline stored text. Design forwarding SHALL remain name-first with its existing fast-track, supervised, and optional language flags.

#### Scenario: Plan forwards a worker request

- **WHEN** Plan dispatches a supervised worker
- **THEN** the existing one-string envelope is forwarded with the spec block delivered through the paired file/hash reference and the existing chained design protocol preserved.

### Requirement: Forward supervised marker on Auto dispatches

Explore-supervised Plan requests SHALL carry `--supervised` within the sole `arguments_value` field. The spec request SHALL begin with `--supervised`, then `--block-file <absolute path>` and `--block-hash <sha256>` from a fresh stored export, without inline block text. After verification the file SHALL supply the complete request. Chained design and design-only retry requests SHALL keep `{name} --fast-track --supervised` or the equivalent inverse flag order. Manual SHALL dispatch nothing and inject no supervised or fast-track flags. No wrapper-echo or third envelope field SHALL be introduced.

#### Scenario: Auto spec dispatch carries the marker

- **WHEN** Auto starts a supervised run for a change whose spec phase has not yet converged or exhausted
- **THEN** `arguments_value` begins with the line `--supervised`, followed by the paired `--block-file` and `--block-hash` lines without inline block text
- **AND** after reference verification the file supplies the complete crystallized `Ready to Propose` block as the verbatim request

#### Scenario: Auto chained design dispatch carries the marker

- **WHEN** Auto chains design after a non-`failed`/`cancelled` spec ending
- **THEN** `arguments_value` is of the shape `{name} --fast-track --supervised` or `{name} --supervised --fast-track`
- **AND** `--supervised` need not be the first token

#### Scenario: design-phase retry carries the marker

- **WHEN** a later Auto selection retries only the design phase over existing reviewed spec artifacts
- **THEN** the design dispatch includes `--supervised` exactly as the normal chained design dispatch does
- **AND** it does not reintroduce an automatic worker-owned reviewer by omitting the marker

#### Scenario: Manual forwards no supervised marker

- **WHEN** the user selects Manual on the crystallization-close pipeline selector
- **THEN** explore dispatches no phase worker
- **AND** no `--supervised` flag is injected into any later independent invocation by that Manual selection

#### Scenario: marker is not a third envelope field

- **WHEN** any Auto dispatch envelope is constructed
- **THEN** the request consists only of `arguments_value`
- **AND** `--supervised` appears only as flag content inside that string

### Requirement: Preserve chained marker forwarding

When `sai-explore` runs selector-dispatched `Auto` supervision, the chained `sai-2-design` worker request SHALL carry the existing `--fast-track` and `--supervised` markers in the same `arguments_value` field. `Manual` SHALL forward nothing. The supervised marker forwarding defined by `Forward supervised marker on Auto dispatches` SHALL compose with this requirement: every chained design request SHALL carry `--fast-track` and `--supervised` together.

#### Scenario: The markers reach chained design

- **WHEN** Auto starts a supervised run
- **THEN** the chained design request includes `--fast-track` and `--supervised`
- **AND** the design worker runs the single design route

#### Scenario: A marker-only dispatch carries no further option

- **WHEN** Auto starts a supervised run
- **THEN** the chained design request contains no option beyond `--fast-track` and `--supervised`
- **AND** the design worker dispatches no generator and writes no additional lifecycle state

#### Scenario: Round 3 answers do not add a language

- **WHEN** Auto starts a supervised run after the round 3 answers
- **THEN** the chained design request includes `--fast-track` and `--supervised`
- **AND** the design worker runs the single design route

#### Scenario: Manual remains unforwarded

- **WHEN** the user selects Manual on the crystallization-close pipeline selector
- **THEN** explore dispatches no phase worker and forwards no invocation-scoped state to a later isolated invocation

#### Scenario: No selection leaves the existing chain unchanged
- **WHEN** Auto runs
- **THEN** the existing chained design request remains otherwise unchanged

### Requirement: Do not persist invocation options across isolated chats

The normal non-supervised explore flow SHALL not persist or inject supervised or fast-track state into a later isolated `sai-2-design` invocation. A later design invocation without the marker SHALL run its ordinary route rather than reuse an earlier invocation's state; the marker selected for an `Auto` route is forwarded only through the active chain.

#### Scenario: Normal explore transition does not carry invocation state

- **WHEN** an explore invocation runs without an `Auto` selection and the user later starts `sai-2-design` in a new isolated chat
- **THEN** the later design invocation has no supervised state
- **AND** it runs its ordinary design route

#### Scenario: No persisted invocation field is created

- **WHEN** a supervised or isolated explore invocation runs
- **THEN** no supervised option state or equivalent invocation preference is written to `.openspec.yaml` or any other change artifact

#### Scenario: Failed or cancelled design retry requires the marker again

- **WHEN** a supervised design phase fails or is cancelled and a later invocation retries the pipeline
- **THEN** the later invocation does not reuse the earlier supervised state
- **AND** it must receive `--supervised` again through the active chain

### Requirement: Forward only the supervised Auto markers

The supervised chain SHALL forward `--supervised` only from a displayed `Plan - Unattended` route. `Manual` SHALL forward nothing, and `Direct Build - Unattended` SHALL dispatch no supervised design chain.

#### Scenario: Marker forwarding follows route selection

- **WHEN** displayed supervised Auto is selected
- **THEN** the chained design envelope includes `--fast-track --supervised` and other routes receive no supervised marker

### Requirement: Preserve the marker-only retry envelope

The chained design envelope SHALL retain its existing supervised and fast-track markers and SHALL carry no further invocation-scoped option.

#### Scenario: No further option joins the design envelope

- **WHEN** supervised Auto resolves its round 3 answers
- **THEN** the design envelope contains `--fast-track --supervised` without a further option
