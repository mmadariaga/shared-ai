<glossary_format>

# Glossary Format

Domain language lives in `docs/glossary/`: the index `0000-INDEX.md` and one file per domain context.

## Index

```markdown
# Glossary Index

- **{Term}** ({context-slug}) — *Avoid*: {aliases, or none}. {One-sentence definition.} [{context-slug}](./{context-slug}.md)
```

One entry per term and context, sorted by term, as in the context file.

## Context file

`docs/glossary/{context-slug}.md` (slug in `a-z0-9-`): `# {Context}`, a one-or-two-sentence description, then these sections, the first two always present:

```markdown
## Language

**{Term}**: "{One sentence: what the term IS.}"
*Avoid*: {rejected aliases, or none}

## Relationships

- **{Term A}** has many **{Term B}** ({cardinality})

## Example dialogue

> **Dev:** {question}
> **Domain expert:** {answer}

## Flagged ambiguities

- **{Conflict}** — {candidates}. **Resolution:** {chosen term and why}.
```

## Rules

- Domain terms only. Pick one term and reject its aliases in `*Avoid*`.
- One current definition per term and context; a redefinition replaces it. Of several, keep the one declared as superseding, else the last in the file, and report the conflict. A name with different meanings keeps one definition per context.
- Readers consult the index first and open only the context files it matches; without an index, they read the old `GLOSSARY.md`.

## Adding or updating a term

Write no term, leave every glossary file as it is, and report the terms as pending when `git check-ignore -q docs/glossary/0000-INDEX.md` exits 0, or when a glossary file, the old one included, had uncommitted changes at run start. Otherwise, one term per write:

1. While the old `GLOSSARY.md` exists, even beside an index, follow `glossary-migration.md`. Else create a missing index.
2. Reuse a listed context when one fits; else create one. Ask no confirmation.
3. Write the definition in the context file.
4. Update its relationships and flagged ambiguities when they apply.
5. Copy the aliases and sentence to the index entry.
6. After the last write, resolve `lint.js` per `tool-resolution.md` and run `node <tool-path> glossary-index docs/glossary/0000-INDEX.md --cwd <project-root>`. Fix every finding before you report.

Report, when present: new and redefined terms with context, created contexts, resolved conflicts with the kept definition, pending terms with reason, failed migration.

</glossary_format>
