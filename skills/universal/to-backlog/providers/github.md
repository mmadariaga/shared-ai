# GitHub adapter

For a crystallized set, `slice-set.md` owns the branch and calls `query-set`,
`publish-set`, `recover-set`, and `continue-set`. Assignment is separate:
`inspect-assignment`, `propose-assignment`, `assign`, `verify-assignment` are
used only by the implementation-start owner after explicit authorization.

## Requirements and read-only operations

Use the common `to-backlog.js` tool with this skill's registry. This adapter
requires Node, an installed `gh`, authentication on github.com, and permission to
create repository issues. A GitHub Project is optional; when one is used, write
access to it is also required.
Explain missing tools, authentication, or permissions; ask the user to correct
them. No credential storage, automatic installation, or authentication changes.

Repository input is `owner/name` or a github.com remote URL resolved by the
common tool. Project input is its full URL:
`https://github.com/users/OWNER/projects/N` or
`https://github.com/orgs/OWNER/projects/N`. The Project owner is independent
of the repository owner. Other GitHub hosts are not implemented. Request no
Project explicitly with `project: none`; `backlog.project` in project settings
does not accept `none`.

Run `node <tool> query <registry>`; the input file is YAML (a `.yaml` file; JSON is still accepted) with `provider: github`,
`repository`, optional `project` (a Project URL or `none`), a quoted `title`, and `description: |` as a block scalar
holding the Markdown, indented consistently under it (a less-indented line is rejected with
its line number). This checks gh
availability and authentication, reads repository visibility and issue support,
and resolves the selected Project. Without a selected Project it exhausts all
linked Project pages and excludes closed or non-writable Projects. Zero candidates
yield a `ready` proposal with `project: null`: the issue has no Project. Several
candidates return `needs_input` with reason `project-ambiguous` and the `projects`
list; the common skill adds a "no Project" choice, which is answered by querying
again with `project: none`. An explicit Project URL that is missing, closed, or
not writable is an error; it never falls back to no Project. A failed or
incomplete query returns an error, never an empty candidate list. `ready` returns
a complete `proposal` and `confirmation` token; `proposal.project` is the
selected Project, or `null` for no Project. The common skill owns review and
confirmation; this file defines no extra gate. For creation with a Project, show
its name and link and ask: **"Create this exact issue and add it to this Project?"**
For a proposal with `project: null`, ask **"Create this exact
issue?"** and name no Project.

## Publication operation

After the common skill's confirmation, run
`node <tool> publish <registry>` with the same fields, the returned
`confirmation` token, and `receipt`: a new unique absolute path in an existing
private local temporary directory. Use the common skill's prepared directory and
receipt path. Keep this receipt path in conversation state and show it if recovery is needed. Receipts
contain the approved description; use a private directory, not the repository.
The tool creates the receipt with restrictive permissions and refuses to
overwrite an existing receipt for a new publication.

The tool rechecks the exact proposal and confirmation token before writing.
It invokes gh without a shell, with separate arguments and JSON API input;
Markdown is preserved as data. It creates one issue, records its id, number and
URL, then adds it to the verified Project; with `project: null` it adds nothing
and makes no Project call. No labels, assignees, priority,
estimation, sprint assignment, or Project creation are added.

Membership is verified with direct reads because the Project items index can
take minutes to reflect changes. For `publish`, `publish-set`, and `continue-set`,
the shared tool handles a concurrent auto-add workflow's `Content already exists`
response by querying membership again. Only confirmed membership in the requested
Project counts as success. If the query fails or membership remains unconfirmed,
retain the partial result and receipt with the existing issue identities for
recovery. Other insertion errors keep their failure behavior. This rule applies
to both Claude Code and opencode; it adds no publication or continuation approval.

## Results and recovery operation

- `complete`: verified issue and Project insertion; report both links. With
  `project: null`, `complete` means the verified issue alone: report the link and
  state that the issue has no Project.
- `failure_before_publication`: no creation was attempted; report the cause.
- `partial_failure`: an issue exists but insertion could not be confirmed;
  report its link and preserve it. An insertion response can itself be lost.
- `uncertain`: creation may have happened; retain the receipt and verify.

Run `node <tool> recover <registry>` with
`{"provider":"github","receipt":"<saved path>"}`. Recovery verifies the same
authenticated identity and destinations and reads all relevant issue pages and
the issue's Project items. It never creates an issue. If the creation response was
lost, it reports candidate issues matching approved content and author which
were absent before the attempt. Show those links and ask the user to verify
which, if any, belongs to this attempt; a concurrent matching issue is not
proof. Supply the confirmed `issueUrl` in another recover request. If no issue
can be established, stop uncertain and request manual verification; never
automatically repeat creation. For a known issue, recovery checks membership
without modifying the Project. A pending insertion returns `continuation`.
Follow `../publication-recovery.md`: call `recover` with that token as
`confirmation` and `automatic_retry: true` for the single covered retry.
Subsequent insertion requires an explicit user response and a fresh token without
that flag. Keep the receipt for any failed recovery. Read-only verification
requires no additional permission.
