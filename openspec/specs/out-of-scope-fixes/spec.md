# out-of-scope-fixes Specification

## Purpose

TBD - created by archiving change allow-out-of-scope-fixes. Update Purpose after archive.

## Requirements

### Requirement: Fix-or-delegate decision for out-of-scope errors

A plan or build worker SHALL decide, for each out-of-scope error, whether to fix the error itself or to delegate it.

#### Scenario: Fix follows from an approved artifact

- **WHEN** the correction of an out-of-scope error follows from an approved artifact and changes no behavior that `proposal.md` or `specs/**` approve
- **THEN** the worker fixes the error and declares the fix in its report

#### Scenario: Fix would change approved behavior

- **WHEN** the correction of an out-of-scope error would change a behavior approved in `proposal.md` or `specs/**`
- **THEN** the worker leaves the file unchanged and delegates the error

### Requirement: Test and fixture protection

A worker other than a RED worker SHALL NOT modify a test or a fixture to fix an out-of-scope error.

#### Scenario: Fix needs a test or fixture change

- **WHEN** a worker that is not a RED worker needs a test or fixture change to fix an out-of-scope error
- **THEN** the worker delegates the change to RED

#### Scenario: RED declares a test or fixture fix

- **WHEN** a RED worker declares an out-of-scope fix of a test or a fixture
- **THEN** the file check accepts the fix

### Requirement: Stub signature fixes by GREEN

GREEN SHALL fix a wrong stub signature only when no test needs to change, and SHALL delegate it to RED otherwise.

#### Scenario: Signature fix needs no test change

- **WHEN** GREEN changes and declares a stub signature, the tests of the step pass with no test modified, and the tests of later steps fail only by assertion
- **THEN** the step accepts the changed signature

#### Scenario: Signature fix needs a test change

- **WHEN** a stub signature cannot be corrected without a test change
- **THEN** GREEN leaves the signature unchanged and delegates the error to RED

### Requirement: Production logic stays with the build

A `/sai-plan` worker SHALL NOT write production logic to fix an error, and a `/sai-build` RED worker SHALL NOT write the production logic that its own tests require.

#### Scenario: Plan worker finds a production logic error

- **WHEN** the correction of an error needs production logic and the worker belongs to `/sai-plan`
- **THEN** the worker leaves the production logic unwritten and reports the error

#### Scenario: Build RED needs production logic for its tests

- **WHEN** the tests of a `/sai-build` RED worker require production logic
- **THEN** the RED worker leaves that logic to GREEN

### Requirement: Files with earlier uncommitted changes

A worker SHALL NOT fix a file that had uncommitted git changes before the run.

#### Scenario: Error in a file that was already dirty

- **WHEN** a worker finds an out-of-scope error in a file that had uncommitted changes before the run
- **THEN** the worker leaves the file unchanged and delegates or reports the error

### Requirement: Declared out-of-scope fixes in worker reports

A worker that fixes an out-of-scope error SHALL declare each fix in the report field `out_of_scope_fixes` with the path, the change, and the reason, and each declared path SHALL also appear in `changed_files`.

#### Scenario: Declared fix is accepted

- **WHEN** a worker report declares an out-of-scope fix with its path, change, and reason, and lists the path in `changed_files`
- **THEN** the file check accepts the fix and the commits of the run include it

#### Scenario: Undeclared out-of-scope change

- **WHEN** a worker changes a file outside its scope and does not declare it in `out_of_scope_fixes`
- **THEN** the file check reports a mismatch when the report lists the path as changed, and an unknown path otherwise

### Requirement: Out-of-scope fixes in the final report

The final reports of `/sai-plan`, `/sai-build`, and `/sai-deep-review` SHALL list every declared out-of-scope fix with its file, change, and reason.

#### Scenario: Run with declared fixes

- **WHEN** a run of one of these commands accepted at least one declared fix
- **THEN** its final report lists each fix

#### Scenario: Run without declared fixes

- **WHEN** a run of one of these commands accepted no declared fix
- **THEN** its final report shows no such section

### Requirement: Review and audit workers report only

A review or audit worker SHALL NOT fix an error and SHALL only report it.

#### Scenario: Review finds an error outside its scope

- **WHEN** a review or audit worker finds an error in a file
- **THEN** the worker reports the error and leaves the file unchanged
