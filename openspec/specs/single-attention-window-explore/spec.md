# single-attention-window-explore Specification

## Purpose

TBD - created by archiving change centralize-explore-question-batches. Update Purpose after archive.

## Requirements

### Requirement: Consecutive configuration batches before backlog publication

After the crystallized documents are displayed and the expert checkpoint completes, `/sai-explore` SHALL ask the shared batch (backlog, assignment, and route) and, when the route answer is `Direct build` and the backlog answer is valid and not `publish-stop`, SHALL immediately ask the Direct Build batch (branch, PR/MR publication, base, and continuation) before resolving or publishing the backlog and before resolving the branch name.

#### Scenario: Direct build asks the Direct Build batch immediately after the shared batch

- **WHEN** the expert checkpoint completes and the user answers the shared batch with a valid backlog answer other than `publish-stop` and route `Direct build`
- **THEN** `/sai-explore` asks the Direct Build batch next, before backlog approval, publication, origin transport, or branch-name resolution

### Requirement: Non-Direct-build routes omit the Direct Build batch

When the route answer is `Plan` or `Parar`, or the backlog answer is `publish-stop`, `/sai-explore` MUST NOT present the Direct Build batch; `publish-stop` publishes and closes without starting a route or asking branch or base questions.

#### Scenario: Plan route omits the Direct Build batch

- **WHEN** the user answers the shared batch with route `Plan`
- **THEN** `/sai-explore` does not present the Direct Build batch and follows the Plan hand-off

#### Scenario: publish-stop closes without route questions

- **WHEN** the user answers the shared batch with backlog `publish-stop`
- **THEN** `/sai-explore` publishes and closes without starting a route or asking branch or base questions

### Requirement: Normal path continues without further questions after both batches

After both batches are answered, the normal path SHALL resolve the backlog disposition (approval when applicable, publication, and origin transport), resolve the real branch name, create the branch, emit `route-choice`, and start the route without another question. If `Stay` after `Parar` leads to `Direct build`, `/sai-explore` SHALL reuse the settled backlog disposition and identities without publishing twice.

#### Scenario: Normal path proceeds through route start without another question

- **WHEN** the user answers both batches on the normal path for `Direct build` with publication
- **THEN** `/sai-explore` publishes the backlog, transports the origin, resolves the real branch name, creates the branch, emits `route-choice`, and starts the route without asking again

#### Scenario: Stay leading to Direct build reuses the settled disposition

- **WHEN** the backlog disposition is already settled and the user selects `Stay` and then `Direct build`
- **THEN** `/sai-explore` reuses the settled disposition and identities without publishing twice

### Requirement: Candidate bases are prepared before the Direct Build batch

`/sai-explore` SHALL prepare the first page of candidate bases with `new-change-branch` before the Direct Build batch without requiring a resolved branch name. The base question MUST show the prepared bases with the display name from `preview`, keep the free-text entry, and repaginate with `More`.

#### Scenario: Base question uses prepared bases and the display preview

- **WHEN** the branch answer leaves a branch pending in the Direct Build batch
- **THEN** the base question names the branch with the display name from `preview` and offers the prepared bases, the free-text entry, and `More` pagination

### Requirement: Non-normal-path interactions and the expert checkpoint remain unchanged

The expert checkpoint SHALL still run before the shared batch, and its Start question SHALL still run when its setting is missing. Non-auto-approved publication approval, branch-name conflicts, occupied branches, ambiguous answers, and publication or branch-creation failures MAY still ask for attention outside the two batches. The settings `publication.autoApprove` and `pr.publishAfterRun` MUST keep their existing effect.

#### Scenario: Expert checkpoint precedes the shared batch

- **WHEN** a crystallized set reaches route selection
- **THEN** the expert checkpoint runs before the shared batch

#### Scenario: Non-auto-approved publication approval is still asked

- **WHEN** backlog publication requires approval and `publication.autoApprove` does not answer it
- **THEN** `/sai-explore` asks for publication approval outside the two batches
