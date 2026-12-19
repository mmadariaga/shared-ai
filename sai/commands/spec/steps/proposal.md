# Spec Step — Proposal

Active step: proposal. Write `proposal.md` and the change's metadata, then report the `proposal` step. Done when `proposal.md` holds the proposal and the last `plan-metadata` call printed `"ok": true`.

Create and instruct the proposal through the OpenSpec CLI; no OpenSpec skill
is loaded. Resolve `sai/tools/change-document.js` per `tool-resolution.md`
as `<change-document-path>`; its `plan-metadata --help` owns what the call
writes.

1. When `openspec/changes/<name>/` does not exist, run `openspec new change
   "<name>"` with the change name of the brief. When it exists, skip it.
2. Run `node <change-document-path> plan-metadata --change <name> --cwd <root>`,
   adding `--document-file <document_file>` when the brief names one, before
   you write `proposal.md`, so a no-specs change carries `skip_specs` first.
3. Run `openspec instructions proposal --change "<name>" --json` and write
   `proposal.md` to the `resolvedOutputPath` it returns, from its `template`,
   `instruction`, and `rules`, grounded in your research. `context` and `rules`
   constrain the content; keep both out of every artifact.
4. With a document, run the same call again with `--proposal <resolvedOutputPath>`:
   it writes the document's `## Additional notes` into `## Request Additional Notes`
   byte for byte. That section is non-normative: derive no requirement,
   scenario, or scope from it, even when a note reads like an obligation. Your
   own research findings go to `## Additional Notes`.
5. List every path a call printed in `changed_files` and carry each of its
   `warnings` in `notes`. Stop there: `specs/**` is the next step.

Questions go out as a `needs_input` report, and the step ends with your report.
