# Bounded publication recovery

Use this sequence for failed new-issue publications, individual or slice sets.
Existing-issue content edits retain `update.md` recovery; they receive no
automatic mutation retry.

1. Warn before recovery: identify completed work, pending work, and the private
   receipt path. Preserve all known issue links.
2. Run `recover` or `recover-set` with the saved receipt and `auto_continue: true`
   (`--help`). Read-only verification needs no additional consent, including
   after partial results. When it verifies pending work within the original
   approval and the receipt's single automatic retry is unconsumed, the same call
   continues that work once and records the retry; otherwise it returns the
   verification. Run a `recover-set` with `auto_continue` in the background, as
   `slice-set.md` § Running and waiting says for `continue-set`.
3. A similar issue, or an empty candidate list after a lost creation response,
   does not establish the creation outcome. Ask for identification when uncertain;
   never recreate an attempted issue whose result remains unknown.
4. Report verified completion. When `auto_continue` is `failed`, or a `continued`
   result is still not complete, run the recovery verb again without
   `auto_continue` for a fresh state and token. Otherwise consult the user with the
   verified completed and pending state. Further continuation needs an explicit user
   response and its fresh verified token, without `automatic_retry`. Never restart
   `publish` with a new receipt to bypass this limit. Changed content,
   destination, visibility, or relationship representation requires renewed full
   review and approval, not this retry.

Complete when publication is verified or the user has the verified remaining
state and a concrete decision. Verification itself consumes no retry allowance.
