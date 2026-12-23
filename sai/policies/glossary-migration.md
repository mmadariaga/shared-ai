# Glossary Migration

Followed only to write a term while the old single-file glossary `GLOSSARY.md` exists at the project root, with or without an index beside it. The target structure and the cases that write no term are those of `sai/policies/glossary-format.md`, and those cases come first.

When the index already exists (for example after merging an old branch), it prevails: a term it lists keeps its current definition, and only the old terms it lacks are absorbed.

## Steps

1. **Snapshot.** Copy `GLOSSARY.md` and, if it exists, `docs/glossary/` into your report directory, outside the repository. Step 6 restores from it.
2. **Read every term.** Read the term entries of every block of `GLOSSARY.md`, not only its first `## Language` section. An entry has the form `**{Term}**: "{definition}"`, usually followed by an `*Avoid*:` line.
3. **Assign contexts.** Group the terms by domain context, not by change, because change names expire and terms do not. Reuse an existing context when one fits, else create one. When several definitions of a term fall in one context, keep one per `glossary-format.md` § Rules and note the resolved conflict. A name that means different things in two contexts keeps both.
4. **Write.** Write the context files and the index in the form of `glossary-format.md`: one sentence per definition, `*Avoid*: none` for an entry without aliases. Carry the relationships, example dialogues, and ambiguities still current for their terms, and leave superseded content out. Then write the term that triggered the migration, steps 2 to 5 of § Adding or updating a term.
5. **Check and delete.** Resolve `lint.js` per `tool-resolution.md` and run `node <tool-path> glossary-index docs/glossary/0000-INDEX.md --old GLOSSARY.md --cwd <project-root>`, which also checks that every old term is in the index. Correct what you wrote and run it again while a finding is yours to fix. Delete `GLOSSARY.md` only when it passes, and list the deletion in `changed_files`.
6. **Failed migration.** When a step cannot finish, or the check reports an old entry it cannot read (`OLD_ENTRY_UNREADABLE`), restore `docs/glossary/` from the snapshot and remove every file the migration created, the directory included when it did not exist, so that no partial index prevails over the old glossary. Leave `GLOSSARY.md` as it was, never edited to pass the check, write no term in this run, and report the failed migration with its cause and the terms as pending. The rest of your work goes on.
