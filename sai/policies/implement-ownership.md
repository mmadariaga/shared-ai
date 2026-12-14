# Shared Implement ownership conflict

Resolve a verified conflict before either caller processes answers. Done when the command holds the fresh discard verdict or stops.

Ask first, through Claude Code's `AskUserQuestion` or opencode's `question`: `An interrupted /sai-{owner} of {name} holds its build state, with temporary commits since {build_base, or an unrecorded base}. Discard it and start /sai-{caller}?` Substitute `build` or `deep-review` and offer `Discard and start` and `Stop`. Under `--unattended`, without a native picker, on cancellation, or on `Stop`, say `Cannot start /sai-{caller}: an interrupted /sai-{owner} of {name} holds its build state; rerun /sai-{owner} {name} to finish it.` and stop.

Only `Discard and start` confirms retirement. Fetch? `@skills/safe-operations/SKILL.md` on that answer, then call `sai-state implement-discard --help`'s operation once with the inspected id and token, plus the same Build flags when applicable. On failure print the detail and stop. On success use its new inspection verdict; print any cleanup warnings and carry its unsquashed commits into the report.
