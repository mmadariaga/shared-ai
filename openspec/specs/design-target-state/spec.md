# design-target-state Specification

## Purpose

Define the target-state design artifact and its derived Architecture Snapshot and File Manifest contracts.

## Requirements

### Requirement: File Manifest is a deterministic net fold over Files Affected

The `### File Manifest` subsection SHALL be a flat, git-status-style list produced by a deterministic net fold over the `**Files Affected**` entries of the steps without tests of the same change's Tasks. A step with tests carries no `**Files Affected**`, so the manifest lists the documentation, prompts, configuration, and glue code that never pass through the plan RED; the tests and stubs of the steps with tests are shown by the plan's pull request and by the `path :: signature` entries. Each non-empty generated manifest entry SHALL be a Markdown bullet prefixed with `- `. Ordinary exact-file entries SHALL yield exactly one line per file those steps create, modify, delete, or rename, using the A/M/D/R tokens and R source-to-destination form defined by tasks-scaffold-format. One exact path SHALL have one net line rather than concatenated per-Step entries.

Bounded generated A families SHALL be the sole exception to the individual-file line contract. The manifest SHALL retain one derivative family line as `- A <directory>/<prefix>*<suffix> — generated count=<positive integer> (Step <n>)`, preserving the declaration's directory, family, expected count, and attribution. This line SHALL not be an executable path or independently authorize writes. Apply SHALL resolve the authoritative task declaration to exact paths before close. Overlapping generated families and generated-family collisions recognized by the fold SHALL be rejected rather than silently merged.

For ordinary exact paths, the fold SHALL process Step sections in ascending order and entries in file order. State SHALL be keyed by path, with net token and touched Steps seeded empty. Empty SHALL cover both untouched paths and paths whose earlier touches netted to ∅.

A rename SHALL migrate the accumulator to the destination key and leave a moved-away marker at the source recording whether it existed at the change baseline. A source whose pre-rename state was A or a prior rename destination did not exist at that baseline; a source whose state was M or empty existed. A later resurrection SHALL use that marker and dissolve the rename, with the destination emitting its own A arc.

Ordinary exact-path transitions SHALL remain:

| prior net | incoming token | new net |
|-----------|----------------|---------|
| (empty, or ∅) | A | A |
| (empty) | M | M |
| (empty) | D | D |
| (empty, or ∅) | R | R source -> destination, with a new destination and no later source resurrection |
| A | M | A |
| A | D | ∅ |
| A | R | A destination |
| M | M | M |
| M | D | D |
| M | R | R source -> destination |
| D | A | M |
| D | R as destination | D source and M destination; no rename merge |
| R moved away, source existed at baseline | A | M source and A destination; rename dissolves |
| R moved away, source created by this change | A | A source and A destination; rename dissolves |
| R | M | R source -> destination |
| R | D | D original source |
| R | R | R original source -> final destination |

Existence-based ordinary token derivation SHALL retain the table's reachable pairs: a path absent at a Step's baseline is touched only by A or as an R destination; a present path is never A and is touched only by M, D, R, or as an R source. Content rewrites after R SHALL remain described by the Step's `**What Changes**` rather than alter the rename token.

An exact path whose final state is ∅ SHALL be omitted even though it appears in tasks. Intermediate ∅ SHALL not suppress later recreation or renaming onto that path. Final ∅ SHALL remain the only omission asymmetry for ordinary exact entries; every other touched exact path SHALL appear in both surfaces. Generated declarations SHALL appear as bounded derivatives rather than individual unresolved paths.

Every Step whose entry folds into a line SHALL appear in its attribution list in ascending order, including every touch rather than only the Step fixing the net token. A rename SHALL contribute source and destination arcs to their corresponding lines. Dissolved or collapsed renames SHALL retain the appropriate Steps: R then D carries both on D source; R then source A carries the rename Step on A destination and source-arc Steps other than the rename on the resurrected source; chained R carries all rename Steps.

Ordinary lines SHALL use `- <net token> <path> (Step <n>[, Step <n>]*)`; renamed lines SHALL use `- R <src> -> <dst> (Step <n>…)`. Generated derivative lines SHALL retain the count suffix before the attribution. Token/path and pre-parenthesis separators SHALL be single spaces; Step separators SHALL be comma-plus-space; R separators SHALL be single spaces around the arrow. Lines SHALL not be aligned or padded.

Lines SHALL be path-sorted, using R destination paths and generated declaration paths as their respective keys. The manifest SHALL remain a concise derivative review surface. Tasks SHALL remain authoritative for per-Step tokens, declarations, and attribution; downstream phases SHALL not parse the manifest as authoritative executable input.

The bullet prefix SHALL change presentation only. Verification SHALL continue to accept legacy unbulleted manifest entries without rewriting them; explicit regeneration SHALL emit bullets. Empty markers, net-fold transitions, ordering, generated-family counts, and Step attribution SHALL remain unchanged.

#### Scenario: a path touched by several steps yields one net line
- **WHEN** tasks list `A src/lib/util.ts` in Step 1 and `M src/lib/util.ts` in Step 3
- **THEN** the manifest contains exactly `- A src/lib/util.ts (Step 1, Step 3)` without per-Step duplicate lines

#### Scenario: a path created and later deleted is omitted
- **WHEN** tasks list `A docs/tmp.md` in Step 2 and `D docs/tmp.md` in Step 6
- **THEN** the manifest contains no line for docs/tmp.md, retaining final cancellation as the ordinary exact-path omission case

#### Scenario: a rename folds to the destination path
- **WHEN** tasks list `M src/lib/old.ts` in Step 2 and `R src/lib/old.ts -> src/lib/new.ts` in Step 5
- **THEN** the manifest contains `- R src/lib/old.ts -> src/lib/new.ts (Step 2, Step 5)` without a separate old-path line

#### Scenario: a path deleted and recreated folds to M
- **WHEN** tasks list `D src/lib/util.ts` in Step 2 and `A src/lib/util.ts` in Step 5
- **THEN** the manifest contains `- M src/lib/util.ts (Step 2, Step 5)` because the path exists before and after the change

#### Scenario: a resurrected source path dissolves the rename
- **WHEN** tasks list `R a.md -> b.md` in Step 2 and `A a.md` in Step 5
- **THEN** the manifest contains `- A b.md (Step 2)` and `- M a.md (Step 5)` without an R line

#### Scenario: a change-created source resurrected after its rename folds to A
- **WHEN** tasks list `A a.md` in Step 1, `R a.md -> b.md` in Step 2, and `A a.md` in Step 5
- **THEN** the manifest contains `- A a.md (Step 1, Step 5)` and `- A b.md (Step 2)` with no M line

#### Scenario: a rename followed by a deletion emits the baseline path
- **WHEN** tasks list `R a.md -> b.md` in Step 2 and `D b.md` in Step 5
- **THEN** the manifest contains `- D a.md (Step 2, Step 5)`, sorted by a.md, and no line names b.md

#### Scenario: a second rename collapses to the original source and the final destination
- **WHEN** tasks list `R a.md -> b.md` in Step 2 and `R b.md -> c.md` in Step 4
- **THEN** the manifest contains `- R a.md -> c.md (Step 2, Step 4)` and no line mentions b.md

#### Scenario: a move onto a path deleted earlier in the change dissolves the rename
- **WHEN** tasks list `D b.md` in Step 1 and `R a.md -> b.md` in Step 3
- **THEN** the manifest contains `- D a.md (Step 3)` and `- M b.md (Step 1, Step 3)` without an R line because b.md existed at the change baseline

#### Scenario: R lines are sorted by destination path
- **WHEN** a change renames z-old.ts to a-new.ts and modifies b-mid.ts
- **THEN** its R line sorts by a-new.ts before the M line for b-mid.ts rather than sorting by the source

#### Scenario: step attribution lists every touching step
- **WHEN** a path is touched in Steps 2 and 5 with net token M
- **THEN** its attribution reads `(Step 2, Step 5)` without hiding the Step 2 touch

#### Scenario: separators are single spaces, no alignment
- **WHEN** two design agents emit the manifest for the same tasks
- **THEN** both use single-space separators without column padding and produce byte-identical lines

#### Scenario: the fold is reproducible from tasks.md alone
- **WHEN** a second design agent receives the same tasks and normative fold rules
- **THEN** it produces a byte-identical File Manifest

#### Scenario: Generated count remains a derivative declaration
- **WHEN** Step 1 declares `A generated/migration-*.sql — generated count=2`
- **THEN** the manifest contains `- A generated/migration-*.sql — generated count=2 (Step 1)` rather than inventing filenames or authorizing wildcard staging

#### Scenario: steps with tests contribute no manifest line
- **WHEN** Step 1 lists `**Scenarios**` and Step 2, a step without tests, lists `M docs/guide.md`
- **THEN** the manifest contains only `- M docs/guide.md (Step 2)` and no line for the tests or stubs of Step 1

### Requirement: File Manifest has an independent None sentinel

When the net fold produces no lines, File Manifest SHALL carry the exact sentinel `None — no files affected` followed by a one-line reason. An empty fold SHALL be valid when every ordinary touched path cancels to ∅ or when recognized None declarations explicitly identify no affected files. Explicit empty declarations SHALL not be confused with missing declarations.

For the cancellation case, a conforming reason SHALL remain `None — no files affected (every touched path is created and deleted within the change, so nothing remains at target state)`.

When no step of Tasks carries `**Files Affected**` because every step has tests, File Manifest SHALL carry the sentinel `None — every file passes through the plan RED` instead, and that sentinel SHALL never be replaced by `None — no files affected`.

A change without public surfaces but with affected files SHALL still emit its full manifest.

#### Scenario: docs-only change emits snapshot None and a full manifest
- **WHEN** a change touches only documentation and plans no public surfaces
- **THEN** the File Manifest carries the full folded file list, with no Architecture Snapshot sentinel beside it

#### Scenario: empty fold emits the manifest sentinel
- **WHEN** a change creates docs/tmp.md in Step 2, deletes it in Step 6, and touches no other file
- **THEN** the manifest carries `None — no files affected (every touched path is created and deleted within the change, so nothing remains at target state)`

#### Scenario: Explicit None produces an intentional empty manifest
- **WHEN** recognized task declarations explicitly identify no affected files
- **THEN** the empty manifest carries its own no-files-affected sentinel and one-line reason

#### Scenario: every step has tests
- **WHEN** every step of Tasks lists `**Scenarios**` and none carries `**Files Affected**`
- **THEN** the manifest carries the sentinel `None — every file passes through the plan RED`, not `None — no files affected`

### Requirement: File Manifest glossary term

The Language section of the glossary context file that holds the term, under `docs/glossary/`, SHALL retain exactly one File Manifest entry defining the flat design subsection beneath Target State that lists net created, modified, deleted, or renamed files, sorted by path in Git-status form with Step attribution and derived by deterministic folding of the Tasks Files Affected of the steps without tests. The manifest SHALL remain distinct from the literal per-Step Files Affected selected by the overview; the overview SHALL exclude the manifest rather than project it.

The entry SHALL retain its Avoid aliases for file list, file inventory, and change file list. Relationships SHALL link File Manifest to Target State, as the answer to which files will change, and to File Change Type, as the consumer of per-Step change-type tokens. The glossary SHALL define no Architecture Snapshot, External Surface, or Internal Public Surface entry. Flagged ambiguities SHALL distinguish the per-Step Files Affected, which only a step without tests carries, from the aggregated design File Manifest.

#### Scenario: File Manifest entry present in Language with Avoid aliases
- **WHEN** the glossary's File Manifest entry is read
- **THEN** exactly one Language entry and its existing Avoid aliases identify the aggregated design subsection folded from the steps without tests

#### Scenario: File Manifest linked to Target State and File Change Type in Relationships
- **WHEN** glossary relationships are read
- **THEN** they link File Manifest to Target State and File Change Type and name no Architecture Snapshot sibling

#### Scenario: Files Affected vs File Manifest ambiguity resolved in Flagged ambiguities
- **WHEN** the glossary distinction is read
- **THEN** Files Affected denotes the per-Step Tasks field of a step without tests and File Manifest denotes the aggregated design subsection, not an overview file list

### Requirement: No artifact carries a Target State section
No artifact of a change SHALL carry a `## Target State` section. The stubs and tests of the change are the only source of truth for its interfaces.

#### Scenario: Plan produces no Target State
- **WHEN** a change is planned with `/sai-plan`
- **THEN** neither `design.md` nor `tasks.md` contains a `## Target State` section
