# DDR 0165: The overview-language option and setting are retired, not kept as no-ops

<!-- ddr-index: supersedes 0164, supersedes 0123c -->

## Status

Accepted

## Context

DDR 0123c made `--overview-lang` an invocation-scoped selection for the change overview. DDR 0164 made the committed `explore.overviewLanguage` setting a read-only source for gate 9 of Plan (unattended) activation. The change overview has since been retired, because the draft pull request is the review surface of a plan. No command reads the setting and nobody passes the option, yet both still appeared in command cards, documentation, flow diagrams, tests, and live specs.

## Decision

- `--overview-lang` is removed as if it had never existed. `/sai-explore`, `/sai-plan`, and `/sai-2-design` keep their existing handling of a flag they do not know. No command gets a rule for the option.
- `explore.overviewLanguage` leaves the project-settings catalogue, the settings screen, and `docs/project-settings.md`. A settings file that still holds the key keeps loading: the reader ignores the key with the unknown-setting warning and the key has no effect.
- The transcript reader of `sai/tools/opencode-db.js` no longer skips the value that followed the option.
- DDR 0164 and DDR 0123c are superseded by this record. Their text stays as written, as history.

## Alternatives Considered

- An explicit rejection of `--overview-lang` kept in `/sai-explore`. Rejected: it adds a rule for a flag that nobody passes.
- Amending 0164 and 0123c in place. Rejected: existing records are historical and are not edited.

## Consequences

- An old transcript that contains the option may read its value as a change name. This limitation is accepted.
- A project whose settings still hold `explore.overviewLanguage` sees the unknown-setting warning until it removes the key.
- Installed copies under the user-global root change only after a reinstall.

## Provenance

Change `retire-overview-language-option`, decision "Retire the --overview-lang option and the explore.overviewLanguage setting".
