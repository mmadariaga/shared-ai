# to-backlog-harness-installation Specification

## Purpose
Expose and install the conversation-preserving backlog workflow and its supporting files consistently for Claude Code and OpenCode.

## Requirements

### Requirement: Conversation-preserving public invocation

Both harnesses SHALL expose `/to-backlog` through minimal invocation wrappers loading the project-local skill first and the user-global skill as fallback. The wrappers SHALL retain the current conversation. The OpenCode wrapper SHALL use subtask false.

#### Scenario: Invocation on either harness

- **WHEN** the user invokes `/to-backlog` in Claude Code or OpenCode
- **THEN** its wrapper loads the skill in the current conversation without discarding the context needed for extraction.

### Requirement: Mirrored ancillary installation

The installation manifest SHALL project the to-backlog skill, create.md and update.md branch instructions, provider Markdown instructions including GitHub update mechanics, JSON registry, invocation wrappers, and Node tools for both Claude Code and opencode. Branch and provider references SHALL use a managed recursive projection covering their Markdown and JSON files without duplicating the main skill projection. That ancillary projection SHALL also install the `draft.md` and `caller.md` overlays and the same skill-owned `scripts/prepare-temp.js` for both harnesses with managed ownership and content drift tracking, and SHALL NOT list `issue-format.md`, the repository-only provider extension contract (`docs/internal/backlog-provider-resolution.md`), or the Azure transport contract (comments of `sai/tools/azure-publication.js`); the retired installed `prepare-temp.md`, `providers/resolution.md`, and `providers/azuredevops-transport.md` SHALL be declared as retirements for both harnesses; the issue format SHALL install as `sai/policies/issue-format.md` through the managed, content-tracked `sai-policies` projection for both harnesses. JavaScript tools in `sai/tools`, including the reusable from-backlog GitHub reader, SHALL use the existing sai-tools projection; the preparation helper SHALL remain under the installed to-backlog skill rather than sai-tools. Both invocation descriptions SHALL identify creation and originating-issue update.

#### Scenario: Both harness projections expand

- **WHEN** installation projections are expanded for Claude Code and opencode
- **THEN** each includes the main skill, both branch files, creation and update GitHub instructions, registry, wrapper, common resolver, GitHub publication adapter, reusable GitHub issue reader, the issue format policy under `sai/policies/`, the drafting and caller overlays, and identical skill-owned preparation script.

### Requirement: Simulated regression coverage

Regression tests SHALL retain creation coverage for resolution precedence, ambiguity, unsupported providers, explicit confirmation binding, faithful content, pagination errors, partial and uncertain outcomes, recovery drift, receipt boundaries, and mirrored projections. Update tests SHALL cover concrete full and partial issue references, origin-selection instructions, restricted title-and-description mutation, confirmation binding, stale baselines, inaccessible origins, verified no-op results, uncertain submission reconciliation, repository identity drift, pre-approval concurrency disclosure, both harness projections, and structured CLI dispatch. Tests SHALL use simulated Git, gh, and glab rather than publishing real items. GitLab tests SHALL cover provider-owned resolution without a host catalogue, GitHub priority, complete and partial comment retrieval, missing or malformed issue-enablement responses, disabled projects, exact confirmation, literal JSON content, lost-response creation recovery, version-only baseline changes, and applied, pending, or divergent update verification. Projection tests SHALL verify GitLab references and adapters for both harnesses under existing helper-only permissions.

#### Scenario: CLI publication regression

- **WHEN** backlog CLI tests exercise creation resolve, query, and publish
- **THEN** simulated Git and gh provide destination and publication results without real credentials, network publication, or shell interpretation of content.

#### Scenario: Update adapter regression

- **WHEN** tests exercise update approval, stale content, inaccessible origins, no-op content, or lost submission responses
- **THEN** simulated gh responses verify the result and assert that only authorized id, title, and body mutation occurs without creation or Project operations.

#### Scenario: Update CLI regression

- **WHEN** the CLI receives read-update, query-update, update, and recover-update requests containing Markdown or shell-looking content
- **THEN** simulated gh exercises registry dispatch and remote verification without executing the content or publishing a real update.

#### Scenario: Review limitation regression

- **WHEN** instruction tests inspect the update review branch and provider mechanics
- **THEN** they verify that the concurrency limitation note is required before approval and is not imposed on the creation branch.

#### Scenario: Simulated GitLab workflow

- **WHEN** GitLab adapter and CLI tests exercise import, creation, origin updates, and recovery
- **THEN** simulated glab verifies literal content, conservative outcomes, publication guards, and both-harness projections without creating or changing real issues.

### Requirement: Linux preparation regression coverage

Regression tests SHALL cover distinct and concurrent receipt-directory creation under the SAI temp root on every platform, current-user ownership, mode `0700`, outside-repository boundaries, harness derivation from the installed root, invalid invocations, and, on Linux, unusable roots and missing-root failures without creation, repair, or fallback. Tests SHALL verify receipt retention, mirrored helper installation, concrete preparation invocation declarations for both harnesses, unchanged research preparation access, confirmation-before-preparation order on every platform, and consistent exploration reminders that preserve the repository-write prohibition and separately confirmed outside-repository capture exception. Existing creation and update regression fixtures SHALL use the helper for approved receipt directories.

#### Scenario: Filesystem preparation regression

- **WHEN** preparation tests exercise normal creation on every platform and, on Linux, unusable and missing roots
- **THEN** they verify private unique directories under the SAI temp root and reject unsafe or missing locations without changing existing directory permissions or deleting retained receipts.

#### Scenario: Installation and access regression

- **WHEN** tests expand installation and translate to-backlog and explore capabilities for either harness
- **THEN** they verify identical installed helper content and exact installed invocation declarations without adding preparation access to the research profile.

#### Scenario: Exploration reminder regression

- **WHEN** instruction tests inspect the normative exploration rule and common read-only reminder
- **THEN** both preserve the explicitly confirmed outside-repository to-backlog exception without allowing repository edits or treating proposal emission as write authorization.

### Requirement: Issue format source-contract regression coverage

Regression tests SHALL inspect the authoritative format policy `sai/policies/issue-format.md` and the common skill for mandatory loading before both drafting branches, section-local rules and order, empty optional-section omission, agreement and research authority boundaries, cumulative maturity and invalidation, update preservation, identifier allocation and counters, and separate publication confirmation. Projection tests SHALL verify one policy destination with identical source content for each supported harness and managed content tracking. These tests SHALL enforce source contracts rather than claim to execute or validate model-generated issue content.

#### Scenario: Instruction contract regression

- **WHEN** issue-format regression tests inspect the format policy and common drafting instructions
- **THEN** they verify the format rules, update boundaries, completion checks, and mandatory loading while retaining separate publication confirmation.

#### Scenario: Companion projection regression

- **WHEN** tests expand installation projections for Claude Code and opencode
- **THEN** each harness has exactly one installed `sai/policies/issue-format.md` destination sourced from the canonical policy under the managed content-tracked `sai-policies` projection, and the to-backlog reference projection no longer lists `issue-format.md`.
