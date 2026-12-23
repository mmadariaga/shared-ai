# ADR 0369: Group glossary definitions by domain context

## Status

Accepted.

## Context

The project glossary was one root file, `GLOSSARY.md`, that only grew: every change added entries and nothing replaced superseded ones. Every step that consulted it loaded the whole file, so the token cost of each run rose with the number of terms and per-change blocks. Agents need only the terms a task touches.

## Decision

The glossary lives in `docs/glossary/`: an index `docs/glossary/0000-INDEX.md` and one definitions file per domain context, `docs/glossary/{context-slug}.md`. The format is defined in `sai/policies/glossary-format.md`.

- Definitions are grouped by domain context, not by term and not by change, because change names expire and terms do not.
- Each index entry carries the term, its rejected aliases, a one-sentence definition, and a link to its context file. The aliases and sentence are copied from the context file, and one write updates both.
- Each term has one current definition per context; a redefinition replaces it. A name that means different things in different contexts has one index entry per context.
- Readers consult the index first and open only the matching context files.
- `node sai/tools/lint.js glossary-index` checks the index against the context files and, with `--old`, that every term of the old glossary is indexed. Writers run it before they report.

The spec segment and Direct Build write terms into this structure. The root `GLOSSARY.md` of this repository was not migrated by the change that introduced this record, so its terms remain in the old file.

## Alternatives Considered

- **One file per term.** Finer lookup, but hundreds of small files and more writes per change.
- **Keep one file and only prune it.** Simpler, but no progressive loading: every reader still loads the whole glossary.

## Consequences

- A reader loads the index and the few context files a task matches instead of the whole glossary.
- A wrongly placed context or term is caught only at pull request review.
- Projects keep their old glossary until a term is written; the migration is decided in ADR 0370.

## Provenance

Change `glossary-by-context`, decision "Group glossary definitions by domain context".
