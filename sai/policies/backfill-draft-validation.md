# Pre-write backfill draft validation

Applies equally to Claude Code and opencode, to standalone backfill and Direct
Build, including corrected drafts. `validate-backfill-drafts.js` runs every
check of a draft set; its `--help` holds the order of the checks, the canonical
forms, the reasons, and the outputs. Receiver-side validation is authoritative;
the worker's own `validate` run before it hands the references over is
preliminary.

Resolve `validate-backfill-drafts.js` per `@sai/policies/tool-resolution.md`.
Its input is the draft set `{change_name, transfer_dir, draft_references}`
holding every latest reference (`.openspec.yaml`, `proposal.md`, and every
capability spec), on standard input or in an `--input-file`.

**Validate.** Before any repository write or execute authorization, run
`node <tool-path> validate --harness <claude|opencode> --cwd <project-root>` on
the complete set. It verifies every reference and the destination allow-list,
checks the canonical form, compares the spec drafts' requirement headers and
MODIFIED scenarios with the current main specs (the receiver boundary of
`scenario-preservation.md`), and runs `openspec validate` in a private project
outside the repository. Only exit 0 with `ok: true` accepts the set: retain the
returned `fingerprint`, `project_dir`, diagnostic, and exact reference set as
validation evidence. Any other result authorizes no write: return it verbatim
to the same worker for correction under the owning obstacle budget and validate
the complete corrected set again. Review-round exhaustion cannot accept failed
validation. Two reasons are not draft failures, so they request no correction
and spend no `draft` attempt:

- `openspec-cli-unavailable`: the CLI cannot launch, checked before the drafts
  so it wins even when they are also invalid. It is force majeure (an
  unavailable external service, per `@sai/policies/obstacle-escalation.md`):
  the receiver escalates at once, because correcting drafts cannot restore the
  executable, writes nothing, and keeps the evidence.
- `delta-headers-incomplete`: the header comparison could not complete, a
  tooling failure; report its diagnostic and write nothing.

**Write.** Immediately before the first repository write, run
`node <tool-path> write --fingerprint <accepted fingerprint> --cwd <project-root>`
with the same input. It re-fingerprints the draft bytes, the reference set, the
current specifications, configuration, and schemas, verifies every reference
and destination, and only then writes each draft byte-for-byte, printing the
`written` destinations. A failure before the first write writes nothing:
repeat receiver validation. A failure after it lists the `written` and
`unwritten` destinations. The coordinator's ordinary route and the backfill
worker's execute order write drafts only through `write`.

In Direct Build, the receiver runs
`node <tool-path> check --fingerprint <accepted fingerprint> --cwd <project-root>`
with the same input before authorizing each execute or correction order and
supplies the accepted fingerprint with the order. The fingerprint is evidence,
not an additional draft reference or repository artifact. Execution orders
still contain only the already validated draft references, plus this evidence.

Keep temporary projects and diagnostics while correction or recovery needs them.
At accepted closure, remove only those projects (each returned `project_dir`)
through `temp-root.js remove --harness <claude|opencode> --dir <project_dir>`,
following existing evidence-retention rules; a failed or escalated closure keeps
them as evidence. This check
does not replace spec/design CLI validation, independent pre-archive checks, or
`openspec archive` and its validation controls.
