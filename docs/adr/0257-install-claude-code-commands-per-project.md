# ADR 0257: Install Claude Code commands per project only

## Status

Accepted.

## Context

Claude Code resolves same-named commands as enterprise, then personal (user-global), then project. The installer wrote every Claude Code command wrapper into the user-global root, so a project wrapper with the same name never ran, and its `model:` and `effort:` lines had no effect. Per-project model customization of command coordinators was therefore broken on Claude Code. Agents and opencode resolve project definitions first, so they were not affected.

## Decision

On Claude Code, the command wrappers of the `claude-commands` projection are installed only in each project's `.claude/commands/`. The manifest marks that projection `scope: "project"`. The user-global installer never writes it and removes any user-global copy of it. `setup <dir>`, and the installer when it runs inside a git repository, create every missing project wrapper and refresh every existing one, keeping each wrapper's tunables (`model`, `effort`, `harness`, and everything after the customization marker). opencode keeps its global commands and project overrides.

## Alternatives Considered

- **A user-level router wrapper that dispatches a per-project coordinator subagent.** Rejected: it changes the card architecture, adds a relay for every user question, and keeps the router session on the user-global model.
- **Removing `model:` from the user-global wrappers and selecting the model per project through `.claude/settings.json`.** Rejected: one model for every command of a project, not one per command.
- **Installing everything (`sai/`, skills, commands) per project.** Rejected: only commands carry the model, and copying the rest into every repository multiplies files and updates.
- **Moving the retired user-global wrappers to a non-discovered user-level defaults store that seeds new project wrappers.** Rejected: the customizations worth preserving are the project ones, not the user-level ones.

## Consequences

- A repository without `setup <dir>` has no shared-ai commands on Claude Code.
- Tunables set in user-global Claude Code wrappers are lost at their retirement and are not migrated.
- `doctor` reports a user-global command left behind as an error and reports missing project wrappers; `uninstall` lists the project wrappers it keeps.

## Provenance

Change `claude-project-only-commands`, backlog issue 646.
