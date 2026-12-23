# SAI_AGENTS.md

An orientation index for the SAI documentation surfaces: where each durable documentation artifact lives, which pipeline phase writes it, and where its canonical format is defined. Read this file from the harness root; every format pointer below is relative to this directory.

## Glossary index

- **Canonical location**: `docs/glossary/0000-INDEX.md`, with one definitions file per domain context under `docs/glossary/`
- **Purpose**: the project's domain vocabulary — the terms every SAI phase uses for identifiers.
- **Writers**: the spec segment (the spec phase writes terms it resolves) and Direct Build (the implementer writes the terms of the document and those that arise during implementation).
- **Format**: sai/policies/glossary-format.md
- **Migration**: sai/policies/glossary-migration.md, for the old single-file glossary `./GLOSSARY.md`

If this file exists, it means the project's domain language is recorded for the pipeline to use. When only the old `./GLOSSARY.md` exists, it is the project's domain language until the first term write migrates it.

## SAI_LEARNINGS.md

- **Canonical location**: project root — `./SAI_LEARNINGS.md`
- **Purpose**: durable, execution-observed facts about how the repository builds, tests, and behaves.
- **Writer**: the implement segment coordinator (inside `/sai-build` and `/sai-deep-review`), which promotes learnings from the deviations of its run at run close.
- **Format**: sai/policies/sai-learnings-format.md
- **Consumption**: sai/policies/sai-learnings-consumption.md

If this file exists, it means execution-observed repository facts are recorded here.

## ADR index

- **Canonical location**: `docs/adr/0000-INDEX.md`
- **Purpose**: the relational map of the project's architecture decision records.
- **Writer**: the project's own maintainers, and the closing step of the implementing commands, which adds an entry for each record it creates (sai/policies/decision-record-creation.md).
- **Format**: sai/commands/implement/adr-index.template.md

If this file exists, it means the project maintains architecture decision records.

## DDR index

- **Canonical location**: `docs/ddr/0000-INDEX.md`
- **Purpose**: the relational map of the project's domain decision records.
- **Writer**: the project's own maintainers, and the closing step of the implementing commands, which adds an entry for each record it creates (sai/policies/decision-record-creation.md).
- **Format**: sai/commands/implement/ddr-index.template.md

If this file exists, it means the project maintains domain decision records.
