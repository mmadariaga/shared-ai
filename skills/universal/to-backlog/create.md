# Creation branch

## Destination selection — before extraction

Run `node <tool> resolve <registry> --input-file <path>` with JSON in the input file: `{"explicit":{"provider":"...","repository":"...","project":"...","organization":"..."}}`. Write each input file as UTF-8 with the native file-write tool in a directory from `node <transfer-path> open --note "open the input directory" --harness <claude|opencode>`, one unique file per call, per `sai/policies/tool-resolution.md` § Invocation (structured input is an input file); never use a stdin pipe or heredoc.
Include only user-supplied fields. The tool reads the project's `backlog.*`
settings (`provider`, `repository`, `project`, `organization`) from
`.sai/settings.jsonc` in the working directory; the work-item type has no
setting. Resolution applies explicit input, then those settings, then Git
remotes; hosting never overrides a backlog choice. Print the tool's `warnings`
and `notices` verbatim, one line each.
For `needs_input`, ask for the missing choice using returned candidates and
resolve again. When the user asks in the conversation for no GitHub Project, add
`"project":"none"` to `explicit`. On `unsupported`, keep the draft and stop. On errors, request
correction of missing tools, access or destination rather than inventing one.
Read the returned `instructions` relative to this skill's directory.
**Complete when:** one provider and repository are resolved and creation
mechanics are loaded.

## Proposal — after extraction

Run the provider's read-only query with the draft. Follow clarification until
one verified destination, visibility, exact proposal and token are available.
For GitHub `project-ambiguous`, ask which Project and offer a "no Project" choice
next to the returned Projects; the picker is Claude Code's `AskUserQuestion` or
opencode's `question`, and when the Projects plus "no Project" exceed its 4
options, list each Project's title and URL and "no Project" as a numbered
plain-text list and take the answer as text. A chosen Project queries again with
its URL as `project`; a "no Project" answer queries again with `project: none`.
Linked destinations are candidates only; explicit or configured choices take
precedence. **Complete when:** query returns `ready`.

## Publication — after common confirmation

Use the provider's publish operation and creation recovery from its instructions.
**Complete when:** issue and any provider-required Project insertion are verified, or a concrete
failure or uncertain outcome and receipt are available for common reporting.
