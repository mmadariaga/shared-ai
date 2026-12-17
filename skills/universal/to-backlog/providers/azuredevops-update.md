# Azure Boards origin update

Use `provider:"azuredevops"`. Require the existing CLI, extension, authentication
and project access; report failures without altering the environment. Load
`azuredevops-content.md` before editing descriptions. Require a complete cloud
`project/_workitems/edit/ID` origin URL; missing components require
clarification. Inaccessible origins never become replacement creations.

Run `read-update` and `query-update` per their `--help`. Omit `description` for a
title-only change. Ordinary updates accept the `parent`, `iteration`, `team` and
`assignToMe` inputs under the rules of `azuredevops.md`; read its planning
proposal and recovery rules when any is intended. Include every planning change
in the exact publication approval.

Before common approval show exact baseline and outgoing content and explain:
**"This update tests the confirmed Boards revision inside the same request as
the title and description changes. A changed revision requires new approval."**
When the update carries planning changes, ask **"Apply this exact work-item
content and these planning changes?"** Complete when that exact proposal and
unchanged token have explicit approval.

`update` takes the same fields, the token and the prepared `receipt`. Confirmed
rejection (including revision conflict) stops: reread and obtain renewed
approval, never auto-retry. `recover-update`
takes the saved receipt for read-only verification. Follow the planning recovery of `azuredevops.md` for
explicitly approved pending-only continuation.
