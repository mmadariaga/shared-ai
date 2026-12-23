# tasks-routing-metadata Specification

## Purpose
TBD - created by archiving change tasks-routing-metadata. Update Purpose after archive.

## Requirements

### Requirement: Glossary defines the routing vocabulary

The glossary under `docs/glossary/` SHALL define `Routing Category`, `Routing Context` and `Routing Difficulty`, and SHALL define `Routing Line` with the `category`/`context`/`difficulty` key=value form. It SHALL NOT define `Routing Layer`, `Routing Discipline` or `Routing Complexity`. Its relationships SHALL state that a Routing Line contains exactly one Routing Category, one Routing Context and one Routing Difficulty token in that order, is judged by purpose rather than derived from paths, and measures difficulty against the implementer. They SHALL NOT grant `sai-3-implement` permission to refine or split steps.

#### Scenario: Legacy routing terms are replaced
- **WHEN** the glossary is read after this change
- **THEN** it carries `Routing Category`, `Routing Context` and `Routing Difficulty` entries and no `Routing Layer`, `Routing Discipline` or `Routing Complexity` entry

### Requirement: The model capability funnel is documented

`README.md` SHALL document, in its model customization section, the capability funnel `sai-2` >= `sai-3`, in which the design phase is at least as capable as the `/sai-3-implement` coordinator, and the coordinator is at least as capable as its GREEN worker. It SHALL state that decisions belong in the earlier phases and that cheaper implementers execute them.

#### Scenario: Funnel note is present
- **WHEN** a reader consults the README model customization section
- **THEN** it finds the `sai-2` >= `sai-3` funnel note naming the `/sai-3-implement` coordinator and its GREEN worker
