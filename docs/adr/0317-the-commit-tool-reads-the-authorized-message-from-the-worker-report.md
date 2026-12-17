# ADR 0317: The commit tool reads the authorized message from the worker report

<!-- adr-index: refs 0209a; refs 0273; refs 0288 -->

## Status

Accepted. Refines ADR 0209a for `commit.js apply`: the message no longer travels in an input file the coordinator writes. ADR 0209a stays unedited.

## Context

Under ADR 0209a the `/sai-commit` coordinator delivered the authorized message to `commit.js apply` through `command-execution.md` § Deliver literal commit messages: open a transfer directory, write the message with the native write tool, run `apply --input-file`, close the directory. The message, the amend flag, and the sensitive-file list the user confirmed reached the coordinator as free text in the worker's `summary`, which a haiku coordinator had to parse and copy, and the coordinator loaded `command-execution.md` (5.1k) for that procedure alone. The `commit` report role carried no field, so the validator checked none of it. `apply --help` listed only its usage and examples, so the card restated every outcome.

## Decision

The `commit` role of `worker-report-validator.js` gains three optional `completed`-only fields: `commit_message`, `amend`, and `acknowledged_sensitive_files`; `amend` is required beside `commit_message`, so an authorized amend cannot silently become a new commit. After `yes` or `Allow on this session` the worker returns them; its `summary` is user-facing prose only. `commit.js apply --report <path>` validates the accepted report as a `commit` report and reads the message, the amend flag, and the acknowledged list from it; an explicit `--acknowledge-secrets` replaces the report's list for the one sensitive-file rerun, and `--allow-attribution` stays the coordinator's own flag. A report that cannot be read, does not validate, or carries no `commit_message` is refused with exit 2 and a closed reason. `apply --input-file` is retired: no caller remained, and stdin stays for test fixtures. `apply --help` lists every output and exit, `collect --help` lists its JSON fields, and help-drift tests pin both. The commit coordinator no longer loads `command-execution.md`; that policy keeps the `git commit -F -` procedure for the archive gate and Direct Build.

## Alternatives Considered

- Keep the input-file delivery and only move the outcomes to `--help`: the coordinator would still parse free text and spend four calls per commit.
- Have the coordinator pass the message as an argument: a command string carries shell quoting risks on both harnesses, which ADR 0209a removed.

## Consequences

The message reaches `git commit` byte-for-byte from validated JSON on both shells with one call and no message file. A change to the commit report shape edits the validator table and its `--help` example, which the help-drift test runs through `apply`.

## Provenance

Change `commit-prompt-standard`, decisions "C.10 — `commit.js apply --report` reads the authorized message from validated report fields", "C.15 — `apply`'s outcomes move to `apply --help`", and "C.17 — `collect`'s output contract moves to `collect --help`".
