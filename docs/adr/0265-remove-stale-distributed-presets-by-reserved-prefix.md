# ADR 0265: Remove stale distributed presets by reserved prefix

## Status

Accepted.

## Context

The installer refreshed the current distributed preset defaults but kept every preset it no longer shipped, so the Load preset picker offered obsolete entries beside the current defaults. The existing hash-gated retirement mechanism is manifest-driven, and the manifest validator rejects retirement paths that contain `[` or `]`, so a retirement entry cannot name a preset file. Maintaining the historical hash corpus for every renamed preset would leave an untouched stale copy behind whenever a hash is missing.

## Decision

`install` runs a dedicated cleanup after projecting the distributed defaults: it recursively removes every regular JSON file under the harness `sai/presets` library whose basename starts with `[sai-default]-` and whose path is not a current distributed destination. It matches by filename, never by file contents, and leaves personal presets, non-JSON files, directories, and symbolic links untouched. The cleanup runs only in `install`, not in `install setup`, `uninstall`, or the preset-key migration. A linked `sai`, library, or destination path is followed when it resolves outside the other harness's root, so roots of the same harness can share one library; a link that does not resolve or that reaches the other harness's root, an unreadable directory, or an unremovable file fails `install` with the affected path named. `install` prints one line per harness when its removed count is above zero.

## Alternatives Considered

- **Hash-gated manifest retirements.** Rejected because the path validator rejects bracketed names, every historical content variant would need a managed hash, and a missing hash would leave an untouched stale copy behind.
- **Prefix cleanup in `install setup`.** Rejected because setup configures one project and writes no global preset.
- **Warn and leave stale files in place.** Rejected because the installer must clean the library.

## Consequences

- A hand-made `[sai-default]-*.json` file is deleted; the reserved prefix no longer guarantees preservation.
- The preset-install preservation requirements change: reserved-prefix files that SAI did not distribute are no longer preserved.
- The cleanup is idempotent: a repeated install removes nothing.

## Provenance

Change `remove-stale-distributed-presets`, decision "Remove stale presets by reserved prefix instead of hash-gated manifest retirements".
