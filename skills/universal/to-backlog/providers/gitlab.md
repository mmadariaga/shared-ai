# GitLab issue creation

`repository` is the project address accepted by `glab`; resolution uses the
existing glab configuration and authentication. Ask for missing destination
information; report glab errors without substituting another provider or
project, and without installing tools or changing authentication.

Run `query` (`--help`). Show the complete proposal and ask: **"Create this exact
issue in this GitLab project?"** GitLab creation has no board or Project
insertion, labels, or assignments.

After confirmation, run `publish` with the same fields, the unchanged
`confirmation` token, and the prepared `receipt`. Recovery follows
`publication-recovery.md`. If `recover` returns candidates, have the user
identify the actual created issue, then pass that confirmed canonical `issueUrl`
to `recover`. Similar content alone is not proof. No verified issue means
uncertainty remains; keep the receipt and stop rather than retry creation.
Report the verified issue link or concrete blocker.

## Slice sets

Ordinary GitLab issues use disclosed written parent/child references, not a
claimed native hierarchy. Immediate dependencies use separately verified native
`is_blocked_by` issue links. Recover pending relations before consulting about a
permission or tier limitation; the explicitly approved written fallback preserves
created issues and discloses existing native links. GitLab has no conditional
description PUT: a reread protects known changes but not a concurrent edit
between that read and the PUT. Disclose this interval before approval.
