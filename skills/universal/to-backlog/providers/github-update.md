# GitHub origin update

Requires Node, gh authenticated on github.com, and permission to edit the
originating issue. Missing access stops; do not install tools or change auth.
Other hosts are unsupported. `read-update` accepts a full issue URL or
`/owner/repo/issues/123`; missing components require user clarification. Run
`read-update`, `query-update`, `update` (with the prepared `receipt`), and
`recover-update` per their `--help`; keep the receipt private and its path in
conversation state.

## Required note before approval

Before asking the user to approve an update, say once: "GitHub checks the current
content before updating, but cannot make that check and update atomic. A
concurrent edit between them can be overwritten." This note is required for
every update proposal, including renewed approval; creation does not use it.
Report this limitation if strict atomic concurrency protection is required; do
not claim it.
