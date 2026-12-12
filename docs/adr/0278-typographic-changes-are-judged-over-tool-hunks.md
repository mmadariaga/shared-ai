# ADR 0278: Typographic document changes are judged over hunks the tool returns

## Status

Accepted.

## Context

Whether a change document "really changed" decides two things: whether a stored amendment voids a slice's route authorization (`amend_kind`), and whether the backlog question is omitted because the set equals its last publication. `change-document.js compare` compared field text exactly, so an extra inner space, a case change, or a fixed accent counted as content: a typo fix reopened the route and asked to republish.

## Decision

The comparison is hybrid. `change-document.js` collapses whitespace and, when a field still differs, returns only its word-level hunks with context and a `comparison_hash`; metadata lines (`Backlog origin`, `Explore origin`) never produce hunks. The agent judges each hunk `typographic` or `content` in a change verdicts file `{comparison_hash, verdicts}` that the tool validates. Any `content` verdict makes the change content; only metadata lines or typographic hunks keep `amend_kind: metadata`. `sai-state emit --amend` takes `--change-verdicts-file` and refuses with `AMEND_CHANGE_VERDICTS_REQUIRED`, returning the hunks, when they need verdicts. The new `change-document.js compare-set` applies the same rule to the published state of the whole set and returns `unchanged | content | membership | verdicts_required`.

## Alternatives Considered

- **Pure inference by the model.** Rejected: whole documents in context on every batch, small hunks such as `must` to `must not` are easy to miss, the result is not deterministic, and it cannot run inside `sai-state`.
- **Pure deterministic normalization.** Rejected: it only covers the typos someone foresaw.

## Consequences

- A typographic fix neither reopens a route nor triggers republication.
- The model sees only the differing words, and the tool decides from its verdicts.
- The change verdicts file is a closed format owned by `change-document.js --help`.

## Provenance

Change `explore-route-selection-pruning`, decision "D14 — How did the document really change is decided", with "D13 — Backlog omission rule".
