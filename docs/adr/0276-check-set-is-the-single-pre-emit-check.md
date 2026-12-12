# ADR 0276: `check-set` is the single pre-emit check of a change document set

<!-- adr-index: amends 0237 -->

## Status

Accepted. Amends 0237.

## Context

Before registering a crystallized set, Explore ran `change-document.js check` on each document, `issue-precheck.js check` on each document, and `change-document.js check-set` on the whole set: 2N+1 calls per round, repeated after every correction, with the slice `I` coverage rules left to prose. ADR 0237 kept the reference precheck in a separate tool because `change-document.js` read no repository and took no `--cwd`. The expert checkpoint and the single-slice amendment repeated the same pair of calls on each corrected copy.

## Decision

`change-document.js check-set` takes each document with its paired `--verdicts-file`, an optional `--cwd`, and `--slice` for one member checked alone, whose `Depends on:` is neither read nor judged because its dependencies live in the rest of the set. Per document it returns what `check` returns plus `references: {missing, unchecked[, error]}`, computed with the precheck logic and honoring `Creates:`; references never flip `ok`, so the precheck still informs and never decides. For a set of two or more documents it also enforces the slice `I` coverage: each document covers the set's `I` identifiers exactly once across `Implementation notes` and `Out-of-scope implementation notes`, in global order, with identical text across documents. The crystallization close, the expert document mode, and the route amendments run `check-set`, then emit. `issue-precheck.js` stays the intake's CLI.

## Alternatives Considered

- **Keep three tools per document.** Rejected: 2N+1 calls per round and the coverage rules left to prose.
- **Have `compose` return the check.** Rejected: only the fast path composes, and the close needs the same check for every path.

## Consequences

- One call per correction round instead of 2N+1.
- `change-document.js` reads the repository when `--cwd` is given.
- The prose keeps only the judgments: hygiene verdicts, reference corrections, and which `I` items a slice needs.

## Provenance

Change `explore-crystallize-stage-pruning`, decision "D14 — check-set is the single pre-emit check".
