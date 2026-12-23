# ADR 0370: Migrate the old glossary on the first term write

## Status

Accepted.

## Context

Projects that use the pipeline may hold an old single-file `GLOSSARY.md`. Moving it into the per-context structure of ADR 0369 is a large one-off change, and unattended runs have nobody to answer a question about the new contexts or terms.

## Decision

Migration is lazy. `sai/policies/glossary-migration.md` runs only when a term is written while the old `GLOSSARY.md` exists, and the migration is part of that write's commit.

- The migration reads every term entry of the old file, assigns each term to a context (reusing an existing one when it fits), writes the context files and the index, and runs `glossary-index --old`. Only a passing check deletes `GLOSSARY.md`.
- A failed migration restores `docs/glossary/` to its state before the migration, leaves `GLOSSARY.md` intact, leaves the triggering term unwritten, and reports it as pending.
- When both the index and the old file exist, the index prevails and the next write absorbs the missing terms.
- No step asks the user to confirm a term or a new context. The agent decides the terms and contexts, and the user reviews them in the pull request. The closing report lists the new, redefined, and pending terms, the created contexts, the resolved conflicts, and a failed migration.
- Git-ignored `docs/glossary/` and a glossary with uncommitted changes at run start mean the writer does not migrate and reports the terms as pending.

This repository's own root `GLOSSARY.md` was not migrated by the change that introduced this record. Its terms stay pending until a term is written here.

## Alternatives Considered

- **Ask the user to confirm new contexts.** Rejected: unattended runs have no one to answer, and the pull request review already covers the result.
- **Migrate eagerly, as a standalone step.** Excluded from the change: a standalone migration is not needed for projects that never write a term again.

## Consequences

- The first change that writes a term in an old project carries the whole migration, so its pull request is much larger to review.
- A wrongly placed context or term is caught only at pull request review.

## Provenance

Change `glossary-by-context`, decision "Migrate the old glossary on the first term write".
