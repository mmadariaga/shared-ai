# ADR 0269: Explore's issue import is one tool call

<!-- adr-index: refs 0209a -->

## Status

Accepted.

## Context

Importing an issue URL in `/sai-explore` took four model steps: resolve the tools and the registry, `transfer.js open`, write `request.json`, and run `issue-import.js explore`. Its outcome had five cases, two of them identical, and the card printed the closed and missing-description lines itself. ADR 0209a sends structured input through an input file.

## Decision

`issue-import.js explore --reference <url> --harness <claude|opencode>` opens its own transfer directory only once an issue was read, defaults its registry to the one installed beside it, returns `detect-failed` for its own failures, and lists the closed issue and the missing description in `notices`. The URL travels as an argument: it is one value the script validates itself, not free text, so ADR 0209a's reason for input files does not apply. The `--input-file`/`--dir` form stays for compatibility, and `plan` is unchanged.

## Alternatives Considered

- **Keep the request file.** Rejected: three extra model steps for one validated value.

## Consequences

- The step file shrinks to Import and Outcome; the user sees the same messages and pickers.
- Card text keeps double quotes around the URL so shells pass it as one argument.

## Provenance

Change `explore-load-pruning`, decision "Make the issue URL import one call".
