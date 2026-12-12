# legacy-orchestration-retirement Specification

## Purpose
TBD - created by archiving change retire-legacy-orchestration. Update Purpose after archive.

## Requirements

### Requirement: Utility commands enter their card directly

The Claude Code and opencode wrappers of `/sai-explore`, `/sai-retire-docs`, `/sai-status`, and `/sai-worktree` SHALL take the form of the goal-driven wrappers: the harness fetch skill, then one fetch of `sai/commands/{name}/body.md` that forwards the InvocationEnvelope block. They SHALL NOT fetch a boot adapter or a `command-bootstrap.md`, and SHALL carry no `Required capability profile` line. The explore wrappers SHALL keep their `Receipt:` line before the fetch skill. The `commit`, `archive`, and `backfill` wrappers SHALL keep their existing direct form. No wrapper of either harness SHALL carry the retired clean-start line. Claude Code and opencode SHALL stay in parity.

#### Scenario: A utility wrapper fetches its body directly

- **WHEN** `commands/claude/sai-status.md` or `commands/opencode/sai-status.md` is read
- **THEN** its body is the harness fetch skill, `Fetch @sai/commands/status/body.md and follow it exactly, forwarding the InvocationEnvelope block below.`, and the envelope, with no capability-profile line, no boot adapter or `command-bootstrap.md` fetch, and no clean-start line

#### Scenario: The explore wrapper keeps its receipt line

- **WHEN** either harness's `sai-explore.md` wrapper is read
- **THEN** it carries the `Receipt:` line first, then the fetch skill and the `sai/commands/explore/body.md` fetch, with no capability-profile line and no clean-start line

### Requirement: Utility cards carry the loads the boot adapter provided

The body cards `sai/commands/{explore,retire-docs,status,worktree}/body.md` SHALL each load the shared `sai/policies/public-chat.md`; SHALL fetch `sai/policies/verified-precondition-handback.md` only before sending the user to another command because a precondition looks unmet; and SHALL fetch `sai/policies/obstacle-escalation.md` and close the stop with its § Escalate to the user when a run stops on an error or an unexpected condition. No card SHALL run a capability-profile check or an OpenSpec prerequisite check: a denied or absent tool surfaces at first use and `sai/policies/obstacle-escalation.md` § Permission denial handles it. `/sai-retire-docs`, `/sai-status`, and `/sai-worktree` SHALL otherwise behave as before, reading the request from the wrapper's `arguments_value`.

#### Scenario: A utility card runs no capability check

- **WHEN** `sai/commands/worktree/body.md` is read
- **THEN** it fetches `sai/policies/public-chat.md`, names no capability-profile check, and fetches `sai/policies/obstacle-escalation.md` for a stop on an error or an unexpected condition

#### Scenario: Explore runs no prerequisite check

- **WHEN** `sai/commands/explore/body.md` is read
- **THEN** it runs no `prereqs.js` check and no capability-profile check before its load

### Requirement: Legacy orchestration surfaces are deleted

The source tree SHALL NOT contain `sai/adapters/claude/boot.md`, `sai/adapters/opencode/boot.md`, `sai/orchestration/command-runner.md`, `sai/orchestration/worker-core.md`, `sai/orchestration/workers/bindings/claude/worker-template.md`, `sai/orchestration/workers/bindings/opencode/worker-template.md`, `sai/commands/{explore,retire-docs,status,worktree}/command-bootstrap.md`, `sai/policies/stop-options.md`, `sai/policies/bounded-recovery.md`, `sai/policies/unattended-runtime-recovery.md`, or `sai/policies/todo-structure.md`. No wrapper, card, binding, policy, or installer source SHALL reference a deleted file, apart from the retirement entries of `sai/install-manifest.json` that name its installed destination. A candidate surface that still has a consumer SHALL stay: `sai/policies/bounded-dispatch-retry.md`, `sai/policies/change-picker.md`, `sai/policies/verified-precondition-handback.md`, and the two `standalone-worker-template.md` binding templates.

#### Scenario: The retired files are absent

- **WHEN** the source tree is inspected
- **THEN** none of the deleted boot adapters, orchestration contracts, routed binding templates, utility command bootstraps, recovery policies, or `sai/policies/todo-structure.md` exists

#### Scenario: Surfaces with consumers stay

- **WHEN** the source tree is inspected
- **THEN** `bounded-dispatch-retry.md`, `change-picker.md`, `verified-precondition-handback.md`, and both `standalone-worker-template.md` files still exist

### Requirement: Recovery pointers name the obstacle policy

`sai/policies/implementation-closing-report.md`, `sai/policies/no-commit-guard.md`, and `sai/policies/bounded-dispatch-retry.md` SHALL reference `sai/policies/obstacle-escalation.md` where they referenced `stop-options.md`, `unattended-runtime-recovery.md`, or `bounded-recovery.md`. The Direct Build closing report SHALL keep the escalation decision as a separate prompt after Execution details, and worker-result failures outside a dispatch retry SHALL belong to the obstacle policy.

#### Scenario: The closing report defers to the obstacle policy

- **WHEN** `sai/policies/implementation-closing-report.md` is read
- **THEN** an unplanned stop names the required decision in Next step, and the escalation options of `sai/policies/obstacle-escalation.md` follow Execution details as a separate decision prompt

#### Scenario: Dispatch retry hands worker-result failures to the obstacle policy

- **WHEN** `sai/policies/bounded-dispatch-retry.md` is read
- **THEN** it states that worker-result failures belong to `sai/policies/obstacle-escalation.md` and names no deleted recovery policy

### Requirement: Retired files leave installs through retirement entries

The manifest SHALL project none of the deleted files and SHALL retain retirement entries with historical hashes for deleted installed command bootstraps, boot adapters, orchestration contracts, and recovery policies. Rendered, never-installed worker-template.md bindings SHALL need no retirement entry. Installation and project refresh SHALL delete an exact retired regular file only when its content matches a managed variant of the record, and SHALL unlink an exact retired file symlink without touching its target; an unrecognized regular retired copy SHALL be preserved with a notice. Linked parent directories below the harness root SHALL be traversed, and a destination that is a directory or other non-regular, non-link entry SHALL be skipped. Doctor SHALL remain read-only and guarded uninstall SHALL retain historical recognition and modified-file protection.

#### Scenario: An upgrade removes managed retired copies
- **WHEN** upgrade installation finds an unmodified retired file on either supported harness
- **THEN** it deletes the exact retired file without migration

#### Scenario: A customized retired copy stays
- **WHEN** upgrade installation finds a customized declared retired regular file whose content matches no managed variant
- **THEN** it preserves that exact file with a notice; guarded uninstall remains the operation preserving unrecognized customized copies

#### Scenario: A fresh install carries no retired file
- **WHEN** a fresh install runs on Claude Code or opencode
- **THEN** none of the retired files is installed
