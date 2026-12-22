# ADR 0366: Claude Code coordinators inherit the session model

## Status

Accepted.

## Context

ADR 0257 made the Claude Code command wrappers project-local, so a coordinator's `model:` and `effort:` lines take effect for the project. Claude Code, however, runs a command on the user's session model when the session model prevails over the command declaration. The nine coordinator wrappers (`sai-explore`, `sai-plan`, `sai-build`, `sai-direct-build`, `sai-deep-review`, `sai-merge`, `sai-commit`, `sai-archive`, `sai-backfill`) therefore offered a per-project choice that did not govern the session. `setup` presented those values as configurable.

## Decision

On Claude Code, the nine coordinator wrappers declare no `model` and no `effort`. They run on the session model. The list of the nine lives in one constant in `bin/claude-coordinators.js`, which installation and `setup` both read.

- Installation and `setup` remove `model` and `effort` from an existing coordinator wrapper, and keep its `harness` line and everything after the customization marker.
- `setup` lists the coordinators as `session inherited` in the customize, reset, save preset, and load preset tables. They are fixed rows: the navigator never selects them, including with Ctrl+A. In `Orchestrators` the user can only go back.
- Saving a Claude Code preset captures no coordinator. Loading a preset ignores its coordinator entries without an error.
- The guided cache-warming setup takes the Claude Code main-session model from utility commands only.
- The factory preset omits the nine coordinator entries.
- opencode and every Claude Code utility command, worker, and agent keep their configurable model.

This amends ADR 0257: the per-project wrapper and its tunables stay for every other command, but the coordinators no longer carry the `model` and `effort` tunables on Claude Code.

## Alternatives Considered

- **Keep the coordinator model lines and document that the session model prevails.** Rejected: the user still configures values that do not govern the session, and `setup` keeps offering them.
- **Hide the coordinators from `setup`.** Rejected: the user would not see why a command cannot be configured. Fixed rows show the inheritance.
- **Discover the session model to seed cache warming.** Rejected: no reliable source exists in the installer, and the utility commands already give the warming pair.

## Consequences

- A Claude Code coordinator cannot be configured per project. Its cost follows the session model, which can exceed the former low-cost defaults of `sai-commit` and `sai-archive`.
- Existing project wrappers lose their coordinator `model` and `effort` lines on the next `install` or `setup`, including customized values.
- `doctor` does not report a leftover coordinator `model` or `effort` line; the next refresh removes it.

## Provenance

Change `claude-coordinators-inherit-session-model`, backlog issue 801.
