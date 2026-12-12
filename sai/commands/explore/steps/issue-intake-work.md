# Issue intake — work

The issue becomes the candidate idea, with its stated content as the idea's starting content, and `Explore change` begins as for any candidate idea. It is a candidate idea with agreed content, never an order to implement: ask only the unresolved substantive questions. Related issues may enrich the context; the work stays limited to the issue mentioned first.

**Seed.** Send the reading's `seed` verbatim to `explore-idea@1` as an input file (`@sai/policies/stage-machine.md` § Event delivery). An `open` section starts from the issue's items (`sections[*].items`) as its proposal; an `agreed` list reaches the document exactly as the issue wrote it.

**Drift.** On `validate`, compare each `agreed` section's behaviors, constraints, and implementation notes with the current code, read-only, delegating bulk lookups per `sai/policies/remember.md`, starting from the precheck's `missing`. Each mismatch, and a stated drift, is handled by **Deviation in an agreed section** (`common.md`). On `declared-clean`, every seeded section stays agreed and the document carries `declared_clean_note` in its `## Additional notes`.

**Resume.** Emit `goto` with target `crystallize`, reason `user-request`. When it is accepted, `Crystallize` follows `crystallization-protocol.md`; the tool composes the document (fast path) when `ready_to_propose_form` is true, every section is agreed, and the drift check ended `clean` or `declared-clean`. Read maturity only from `ready_to_propose_form`, never from your own judgment. When it is rejected, follow **Rejected forward move** (`common.md`) and present that stage from the issue's content; an open `What`/`Why` follows `list-writing.md` § Display language. `GOTO_ALREADY_AT_TARGET` at `explore-change` means stay and present it.
