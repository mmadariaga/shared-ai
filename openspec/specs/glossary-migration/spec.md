# glossary-migration Specification

## Purpose
TBD - created by archiving change glossary-by-context. Update Purpose after archive.

## Requirements

### Requirement: Lazy migration on the first term write

When a term is written while the old single-file glossary `GLOSSARY.md` exists at the project root and no index exists, the writer SHALL migrate every term of the old file into the index structure, write the triggering term, and then delete `GLOSSARY.md`, with the deletion entering the change's commit.

#### Scenario: Old glossary migrated on first term write

- **WHEN** a change adds or updates a term in a project whose only glossary is the root `GLOSSARY.md`
- **THEN** every term of the old file is written into the context files and index, the triggering term is written, and `GLOSSARY.md` is deleted

#### Scenario: Change without a term leaves the old glossary untouched

- **WHEN** a change adds or updates no term
- **THEN** the old glossary is neither migrated nor deleted

### Requirement: Index prevails over a coexisting old glossary

When `docs/glossary/0000-INDEX.md` and `GLOSSARY.md` coexist, the index SHALL prevail, the next term write SHALL absorb the terms the index lacks, and the old glossary SHALL then be deleted.

#### Scenario: Old glossary coexists with the index

- **WHEN** a term is written while both the index and the root `GLOSSARY.md` exist
- **THEN** the term is written into the index structure, the missing terms of the old file are absorbed, and `GLOSSARY.md` is deleted

### Requirement: Old glossary deleted only after a complete check

The old glossary SHALL be deleted only when the glossary-index check with the old file passes, which confirms that every term of the old file appears in the index.

#### Scenario: Check passes before deletion

- **WHEN** the glossary-index check with the old file reports that every old term is indexed
- **THEN** the writer deletes `GLOSSARY.md`

#### Scenario: Unreadable old entry blocks deletion

- **WHEN** an entry of the old file cannot be read
- **THEN** the migration fails and `GLOSSARY.md` is not deleted

### Requirement: Failed migration restores the glossary

When a migration step fails, the writer SHALL restore `docs/glossary/` to its state before the migration, SHALL leave `GLOSSARY.md` intact, SHALL leave the triggering term unwritten, and SHALL report the term as pending in the closing report.

#### Scenario: Migration fails midway

- **WHEN** a migration step fails after files under `docs/glossary/` were created
- **THEN** the files the migration created are removed, changed files are restored from the snapshot, `GLOSSARY.md` remains, and the term is listed as pending with the failed migration

### Requirement: Migration waits for a clean glossary

When git ignores `docs/glossary/`, or when `GLOSSARY.md` or `docs/glossary/` has uncommitted changes as the run starts, the writer SHALL NOT migrate and SHALL report the terms as pending.

#### Scenario: Dirty glossary at run start

- **WHEN** `GLOSSARY.md` has uncommitted changes as the run starts
- **THEN** the writer does not migrate, writes no term, and lists the terms as pending

#### Scenario: Glossary directory ignored by git

- **WHEN** git ignores `docs/glossary/`
- **THEN** the writer does not migrate, keeps the old glossary, and lists the terms as pending

### Requirement: Migration carries only current content

Each context file SHALL receive the relationships, example dialogues, and ambiguities of the old glossary that are still current for its terms. Superseded content SHALL NOT be migrated.

#### Scenario: Superseded relationship left out

- **WHEN** the old glossary holds a relationship of a definition that a later block superseded
- **THEN** no context file contains that relationship, and the relationships still current for the kept definition are in its context file
