# Issue intake — work

The issue becomes the candidate idea, with its stated content as the idea's starting content, and `Explore change` begins as for any candidate idea. It is a candidate idea with agreed content, never an order to implement: ask only the unresolved substantive questions. Related issues may enrich the context; the work stays limited to the issue mentioned first.

**Seed.** Send the reading's `seed` verbatim to `explore-idea@1` as an input file (`@sai/policies/stage-machine.md` § Event delivery). An `open` section starts from the issue's items (`sections[*].items`) as its proposal; an `agreed` list reaches the document exactly as the issue wrote it.

**Drift.** On `validate`, compare each `agreed` section's behaviors, constraints, and implementation notes with the current code, read-only, delegating bulk lookups per `sai/policies/remember.md`, starting from the precheck's `missing`. Each mismatch, and a stated drift, is handled by **Deviation in an agreed section** (`common.md`). On `declared-clean`, every seeded section stays agreed and the document carries `declared_clean_note` in its `## Additional notes`.

**Resume.** Emit `goto` with target `crystallize`, reason `user-request`. When it is accepted, `Crystallize` follows `crystallization-protocol.md`, through the fast path below when `ready_to_propose_form` is true, every section is agreed with source `issue`, and the drift check ended with `validate` finding no mismatch or with `declared-clean`. Read maturity only from `ready_to_propose_form`, never from your own judgment. When it is rejected, follow **Rejected forward move** (`common.md`) and present that stage from the issue's content; an open `What`/`Why` follows `list-writing.md` § Display language. `GOTO_ALREADY_AT_TARGET` at `explore-change` means stay and present it.

**Fast path.** `change-document.js compose` writes the document instead of the model:

1. Skip the open-decision check.
2. Run the slicing assessment only when the reading returned no `change.name`. A `change.name` means a re-imported published change document, whose origin exploration already sliced it. When the assessment slices this single issue, fall back to the ordinary model composition, because `compose` writes one document.
3. When the reading has no `change.specs`, run the **No-specs question** of `crystallization-protocol.md`, and pass `--specs "none — <reason>"` only after a yes.
4. The document keeps the issue's language and no language question is asked; when `project-settings.js get explore.readyToProposeLanguage` returns a value, print one line saying that the setting does not apply and the document keeps the issue's language.
5. Run `compose` per its `--help` into a private `subagent-reports.js open` directory, with `--change-name` set to the work answer's `Change name`, `--backlog-origin` only when `backlog_origin.value` holds one, `--explore-origin` set to the value **Explore origin** of `crystallization-protocol.md` returns, and `--declared-clean` after a `declared-clean` answer.
6. Run the **Crystallization-turn close** of `crystallization-protocol.md` with the composed file as its single document. When `compose` exits non-zero, the emit rejects the document, or `check-set` reports a violation verdict or `ok: false`, show the cause and fall back to the ordinary model composition, open-decision check and slicing assessment included, instead of the close's retries and without stopping the run.
