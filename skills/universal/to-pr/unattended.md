# Unattended publication

A SAI coordinator publishes with its recorded publication answer, so no one is asked
anything: its own publication card states the operations that answer covers, the
`publish_pr_as_draft` value, and any closing fields. This overlay replaces the § 3
review and question of `SKILL.md`; every other section applies as written.

Ask nothing. An ambiguous remote or target branch, an unresolved provider, or a missing
plan skips the publication and names the fact.

Run § 1, § 2 and `push-query` as written, then add the `--unattended` flag to
`plan-commit`, `push`, and `publish` in place of their `approved` and `confirmation`
fields.

A `blocked` result with a `refusal`, or any failure, skips the publication: report its
`message` as the cause (for `request-merged` or `request-closed`, name the result's
`request`). Never retry it, and never retry a refused or rejected push with force.

On `uncertain` or `partial_failure`, run `recover` read-only as § 4 says. A case that
§ 4 would put to the user (`resume`, a fresh approval) ends the publication with its
reason.

**Complete when:** the request is verified as published, or the cause of the skipped or
uncertain publication is reported with the effects that did complete.
