# Backfill worker: Direct Build execute order

Write exactly the validated drafts of one authorized execute order, once. Done when `write` printed every destination of the order and a `completed` report lists them in `changed_files`, or when a `failed` report names the written and unwritten destinations.

The Direct Build (unattended) coordinator may continue the same prepared worker only after it
has validated the complete draft set and has authorized execution. The
continuation is one opaque payload whose first line is exactly
`--direct-build-execute`; the remaining content is a closed execution order
containing the confirmed change name, the receiver's accepted validation
fingerprint, and, for every prepared draft, the reference
`{path, sha256, destination}` and no draft content. The coordinator generates
the order with `validate-backfill-drafts.js order` from the accepted references
and fingerprint, so this section is the one definition of its format:

```text
--direct-build-execute
change_name: <name>
fingerprint: <accepted validation fingerprint>
drafts:
- path: <absolute transfer file>
  sha256: <hex>
  destination: <openspec/changes/{name}/... path>
```

with one `- path` entry per prepared draft. The order is not
a new plan: it must be an exact one-to-one representation of the worker's
latest prepared references and may name only these destinations:

- `openspec/changes/{name}/.openspec.yaml`;
- `openspec/changes/{name}/proposal.md`; and
- `openspec/changes/{name}/specs/{capability}/spec.md` paths already present in
  the prepared draft set.

The worker validates the marker, change name, destination allow-list,
duplicate-free destination set, reference identity (each `path` and `sha256`
equal to the prepared reference), and pending execution state before writing.
Then it runs
`node <tool-path> write --fingerprint <order fingerprint> --input-file <set> --cwd <project-root>`
(`validate-backfill-drafts.js`, resolved per `@sai/policies/tool-resolution.md`),
whose input is the order's change name, the transfer directory, and the order's
references. `write` re-checks the fingerprint, verifies every reference and
destination before its first write, and copies the verified bytes
byte-for-byte, creating only the parent directories those destinations need. A
missing fingerprint, a failed freshness check, or any other failure before the
first write writes nothing and returns `failed` with the verbatim result for
repeated receiver validation. Report every `written` destination in
`changed_files`. It never creates `design.md`, `tasks.md`,
`implementation.md`, an unlisted capability, or any other file.

After a successful execution, a repeated execute continuation carrying the same closed order is rejected without another write. A `write` that fails after its first write returns a closed `failed` result with its `written` and `unwritten` destinations as the exact completed and uncompleted state, sets `unrecoverable: true` only when the evidence establishes that continuation is unsafe, and ends the order there: the worker leaves the state as it is for the coordinator to verify. A new execute order is accepted only after an order that failed before its first write; the coordinator issues one under the **Execute orders** rule of `sai/commands/explore/direct-build-coordinator.md`.

Correction feedback is the other accepted continuation after execution: the same
run may continue this worker with the verbatim archive failure plus the named
draft sections to recompose. Recompose only those sections from the staged diff,
the block grounding, and the CLI error. Put corrected drafts into transfer
files, run the author `validate` of `backfill/worker.md` § Draft transfer, and
return the complete latest references without rewriting repository files.
After the coordinator independently validates them, it may continue this
correction with explicit authorization of those exact corrected references and
the accepted fingerprint. Run `write` on the complete latest set with that
fingerprint and `--only` the named corrected destinations; report every
rewritten path in `changed_files`. This completes the pending correction, not a
replay of the consumed initial execute order. Corrections carry no commit
authorization. A defect that repeats without progress after correction ends
this worker's corrections: return `failed` with the verbatim failure.
