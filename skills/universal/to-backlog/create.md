# Creation branch

## Destination selection — before extraction

Run `resolve` with the user-supplied destination fields (`explicit`, per
`resolve --help`); include only user-supplied fields. Print the tool's
`warnings` and `notices` verbatim, one line each.
For `needs_input`, ask for the missing choice using returned candidates and
resolve again. When the user asks in the conversation for no GitHub Project, add
`"project":"none"` to `explicit`. On `unsupported`, keep the draft and stop. On errors, request
correction of missing tools, access or destination rather than inventing one.
Load the returned `instructions`.
**Complete when:** one provider and repository are resolved and creation
mechanics are loaded.

## Proposal — after extraction

Run the provider's read-only query with the draft. Follow clarification until
`ready`, with one verified destination, visibility, exact proposal and token.
Linked destinations are candidates only; explicit or configured choices take
precedence. **Complete when:** query returns `ready`.

## Publication — after common confirmation

Use the provider's publish operation and creation recovery from its instructions.
**Complete when:** issue and any provider-required Project insertion are verified, or a concrete
failure or uncertain outcome and receipt are available for common reporting.
