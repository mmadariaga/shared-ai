# block-integrity-verification Specification

## Purpose
Define the hash recomputation that every worker receiving a stored block performs before any work, so a block truncated or altered in transit is refused instead of implemented.

## Requirements

### Requirement: Hash sub-command recomputes one block's hash

`node sai/tools/ready-to-propose.js hash` SHALL read stdin, extract its `Ready to Propose` blocks, and, when exactly one block is present, print `{ok: true, hash}` with the same sha256 the dispatchable verdict reports for that block and exit 0, ignoring text around the block. Any other block count SHALL print `{ok: false, blocks, error}` and exit 1. Unreadable stdin SHALL exit 2. The printed hash SHALL be a diagnostic hash for investigating a mismatch: it SHALL NOT be the transport verification of a stored block, which is `verify-file` on the exported block file per `sai/policies/ready-to-propose-format.md` § Stored block transport, and its result SHALL NOT authorize a dispatch.

#### Scenario: Single block prints its hash

- **WHEN** one block, optionally surrounded by other text, is piped to the `hash` sub-command
- **THEN** the process exits 0 and prints the sha256 that the dispatchable verdict reports for that block

#### Scenario: Truncated or altered block hashes differently

- **WHEN** a block is truncated or altered after its hash was stored
- **THEN** the `hash` sub-command prints a hash that differs from the stored one

#### Scenario: Other block counts exit 1

- **WHEN** stdin carries no block or more than one block
- **THEN** the process prints `ok: false` with the block count and exits 1

### Requirement: Receiving workers verify the block hash before any work

The Direct Build implementer after `--direct-build` and the backfill prepare worker after `--direct-build-prepare` SHALL require paired `--document-file <absolute path>` and `--document-hash <sha256>` lines. The `/sai-direct-build` coordinator SHALL obtain the pair from the caller, a pasted document or an imported issue. Before dependent work each Direct Build receiver SHALL verify the pair using `change-document.js` file verification. The supervised spec worker after `--supervised` SHALL retain its existing paired file and hash verification contract. Verification SHALL require a safe regular transfer file containing exactly one document and matching the existing LF-normalized hash; it SHALL reject missing, unreadable, unsafe, or mismatched files. Each receiving worker SHALL return `failed` with no changes and identify the problem before repository reads or writes when verification fails. On a caller-supplied file verification failure the `/sai-direct-build` coordinator SHALL print `Cannot start /sai-direct-build: the document file does not verify against --document-hash ({problem}).`, write nothing, and dispatch no worker. After success the verified file SHALL supply the sole document input. Receivers SHALL never reconstruct, complete, or repair a stored document from chat, and SHALL NOT compute a replacement hash in place of verification.

#### Scenario: Hash mismatch fails without changes

- **WHEN** a receiving worker's `verify-file` run on its envelope `--document-file` and `--document-hash` reports that the file does not match the hash
- **THEN** it returns `failed` with a summary stating that the received document does not match its hash, and it changes nothing

#### Scenario: Missing required hash line fails

- **WHEN** a Direct Build implementer, backfill prepare, or supervised spec envelope carries no required hash line
- **THEN** the worker returns `failed` with no changes and a summary naming the missing line

#### Scenario: Missing or unreadable file fails before work

- **WHEN** a required file line is absent or the supplied file cannot be read
- **THEN** the worker returns failed without changes or dependent work and names the missing line or file problem.

#### Scenario: Direct Build command refuses a mismatched block

- **WHEN** `/sai-direct-build` receives a `--document-file` that does not match its `--document-hash`
- **THEN** the command prints the verification stop line naming the problem, writes nothing, and dispatches no worker

### Requirement: Unstored blocks carry no hash check

The Manual route SHALL have no store and no hash. In the spec worker, a `--block-hash` line outside an Explore-supervised envelope SHALL be request content, and a pasted block SHALL be validated on its own merits with the dispatchable contract. The pinned `--no-specs` POC profile SHALL have no stored block: its implementer envelope's first line SHALL be `--direct-build --no-specs`, it SHALL carry no hash line, and nothing SHALL be verified.

#### Scenario: Pasted block is validated on its own merits

- **WHEN** a user pastes a block into `/sai-1-spec` outside an Explore-supervised envelope
- **THEN** no hash comparison applies and the block is validated with the dispatchable contract alone

#### Scenario: No-specs POC dispatch verifies nothing

- **WHEN** Direct Build dispatches the implementer with the `--direct-build --no-specs` marker line
- **THEN** the envelope carries no hash line and the implementer runs no hash verification

### Requirement: A change document hash covers the whole file

`sai/tools/change-document.js hash --document-file <path>` SHALL print the sha256 of the whole document file with line endings normalized to LF, so a CRLF copy hashes like its LF text, and SHALL exit 1 naming the reason when the file is not one change document.

#### Scenario: CRLF hashes like LF

- **WHEN** the same document is hashed with CRLF and with LF line endings
- **THEN** both hashes are equal, and a change anywhere in the file changes the hash.

### Requirement: verify-file verifies an exported change document

`sai/tools/change-document.js verify-file --document-file <path> --document-hash <sha256>` SHALL require an absolute path to a regular file in a transfer directory, SHALL fail naming the reason when the first line is not `# <title>`, the title is empty, or the file holds more than one document, SHALL fail when the file does not match its hash, and SHALL change nothing in every case.

#### Scenario: A file without a title line fails

- **WHEN** `verify-file` receives a document file whose first line is not `# <title>`
- **THEN** it exits 1 naming the missing title line and changes nothing.

#### Scenario: Two documents in one file fail

- **WHEN** a document file holds a second `# ` heading outside a fenced code block
- **THEN** `verify-file` exits 1 naming the second document.
