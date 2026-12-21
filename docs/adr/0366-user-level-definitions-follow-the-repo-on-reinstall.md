# ADR 0366: User-level definitions follow the repo on reinstall

<!-- adr-index: amends 0088; amends 0077 -->

## Status

Accepted. Amends ADR 0088 and ADR 0077: the tunable-seed lifecycle that kept `model` and `variant` no longer applies to user-level definitions; both records stay in force for project-level installs and are not edited.

## Context

User-level agent and command definitions in the global opencode and Claude Code roots kept the `model`, `variant` (opencode), and `effort` (Claude Code) lines from earlier installs. The installer treated these keys as user-owned, so a reinstall never delivered repo defaults to an existing user-level installation. ADR 0088 and ADR 0077 describe that tunable-seed lifecycle as preserving destination tunables, which is correct for project-level definitions, where the user chooses a model per project. For a user-level installation, the same preservation means repo defaults and model changes never reach the installed definition.

## Decision

1. **User-level definitions follow the repo on reinstall.** Agent and command definitions in the user-level root (opencode and Claude Code) take the full repo copy, including `model`, `variant`, and `effort`.
2. **Only customizations below the marker survive.** The text below `<!-- User customizations below this line -->` is kept. When that text is empty or the marker is absent, the full repo copy is used.
3. **Project-level installs keep tunable-seed.** `setup` and the project-local overrides keep the `model`, `variant`, and `effort` lines of the installed file, so the project-level behavior of ADR 0088 and ADR 0077 is unchanged.
4. **`doctor` and `uninstall` compare all user-level frontmatter.** `doctor` ignores only text below the marker; `uninstall` keeps files with local customizations. When a user-level `model`, `variant`, or `effort` differs from the repo, `doctor` reports the drift and suggests a reinstall. Project-level comparisons keep ignoring the tunable keys.
5. **The strategy name is kept.** The projection strategy stays `tunable-seed`. Only its user-level behavior changes.

## Alternatives Considered

- **Keep preserving user-level tunables.** Rejected: repo defaults would never reach existing user-level installations, which is the defect this decision fixes.
- **Keep `doctor` silent on user-level `model` and `variant` drift.** Rejected: a full-file comparison makes the difference a real drift that the next reinstall would silently overwrite, so reporting it is the accurate behavior.
- **Rename the strategy for user-level definitions.** Rejected as a non-goal: the strategy name is part of the manifest contract, and the change only alters its user-level behavior.

## Consequences

- A model chosen with the post-setup menu on a user-level definition is overwritten by the next reinstall. Project-level choices survive. Users who need a durable model choice should make it at project level.
- A user-level file without the customization marker loses its legacy tunables on reinstall, with no backup of other edits, as the existing retirement flow already does for retired definitions.
- Removal of a definition that no longer exists in the repo (E1) relies on the existing retirement flow, which is unchanged by this decision.

## Provenance

Change `after-reinstall-user-level-agent`, decision "User-level definitions follow the repo on reinstall".
