# GitHub adapter

## Requirements

This adapter requires Node, an installed `gh`, authentication on github.com, and
permission to create repository issues. A GitHub Project is optional; when one
is used, write access to it is also required. Explain missing tools,
authentication, or permissions and ask the user to correct them. No credential
storage, automatic installation, or authentication changes.

## Prepare and approve

Repository input is `owner/name` or a github.com remote URL. Project input is its
full URL: `https://github.com/users/OWNER/projects/N` or
`https://github.com/orgs/OWNER/projects/N`. Other GitHub hosts are not
implemented. Request no Project explicitly with `project: none`;
`backlog.project` in project settings does not accept `none`.

Run `query` (`--help`). A `ready` proposal with `project: null` means the issue
will have no Project. On `needs_input` with reason `project-ambiguous`, ask which
of the returned `projects` to use and offer a "no Project" choice beside them.
When the Projects plus "no Project" exceed the native question's 4 options, list
each Project's title and URL and "no Project" as a numbered plain-text list and
take the answer as text. A chosen Project queries again with its URL as
`project`; a "no Project" answer queries again with `project: none`. An explicit
Project URL that is missing, closed, or not writable is an error; it never falls
back to no Project.

For creation with a Project, show its name and link and ask:
**"Create this exact issue and add it to this Project?"** For a proposal with
`project: null`, ask **"Create this exact issue?"** and name no Project.

## Publish and recover

After confirmation, run `publish` with the same fields, the returned
`confirmation` token, and the prepared `receipt`. Keep this receipt path in
conversation state and show it if recovery is needed.

- `complete`: verified issue and Project insertion; report both links. With
  `project: null`, report the issue link and state that the issue has no Project.
- `failure_before_publication`: no creation was attempted; report the cause.
- `partial_failure`: an issue exists but insertion could not be confirmed;
  report its link and preserve it.
- `uncertain`: creation may have happened; retain the receipt and recover.

Recovery follows `publication-recovery.md`. If the creation response was lost,
`recover` reports candidate issues matching approved content and author which
were absent before the attempt. Show those links and ask the user which, if any,
belongs to this attempt; a concurrent matching issue is not proof. Supply the
confirmed `issueUrl` in another `recover` request. If no issue can be
established, stop uncertain and request manual verification; never repeat
creation.
