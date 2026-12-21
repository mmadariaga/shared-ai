---
name: to-backlog
description: Use when the user requests backlog publication, or accepts the backlog action of a /sai-explore question round. Creates or updates a backlog item after confirmation.
---

# Publish to backlog

This skill owns the whole task; provider references supply mechanics only. Load
the `fetch` skill with the skill tool before the first `Fetch?` directive below,
and the `safe-operations` skill before publication. Use the active harness's native
questions (Claude Code: `AskUserQuestion`; OpenCode: `question`) for closed
choices, and ordinary conversation for open clarification. If required tools are
unavailable or denied, stop and describe the missing access; keep the draft
available.

When a workflow asks you to prepare a proposal for it, or hands you an answer it
collected for one: Fetch? `@skills/to-backlog/caller.md`, and follow it in place of
the standalone question, on every branch.

## 1. Select create or origin-issue update

An originating issue is the existing issue from which this conversation starts,
not a link cited later as a reference. Inspect the starting request and explicit
source provenance (including an import by from-backlog). Using from-backlog is
not mandatory: a complete or partial issue URL supplied directly as the starting
point is equally eligible. Keep the selected origin identity in conversation
state, separately from incidental links. If several origins are possible or the
starting context is incomplete, ask for clarification and wait; do not guess or
silently select creation. With an unambiguous origin, select **update**. With no
origin, select **create**. An inaccessible origin remains an update blocker,
never a reason to create a replacement issue.

Locate `sai/tools/to-backlog.js` per `sai/policies/tool-resolution.md`. The
caller's working directory is the target repository directory. Load only the
provider instructions the tool returns, relative to this skill's directory.

For **create**: Fetch? `@skills/to-backlog/create.md`, and follow its destination
selection. For **update**: Fetch? `@skills/to-backlog/update.md`, and follow its
origin resolution and baseline reading. **Complete when:** one mode is selected
and its branch-specific prerequisites are satisfied before content extraction.

## 2. Prepare one item

For an agreed crystallized slice set (even one slice), create or with an
originating issue: Fetch? `@skills/to-backlog/slice-set.md`, and complete that
branch instead of sections 2–4 below. Without slices, keep these sections.
A single ordinary non-sliced proposal is not a slice set: keep one-issue capture
unless the crystallized context explicitly identifies it as a sliced set.

**A stored change document is published as it is.** When the caller supplies a
change document file with its sha256 hash, pass it as `document` to the selected
branch's read-only proposal operation (fields per that operation's `--help`), in
place of `title` and `description`; draft nothing and rewrite nothing. A tool
refusal ends the run with the tool's message. Section 3 shows that content
in full for creation and as a diff for updates.

For a request without a stored change document: Fetch? `@skills/to-backlog/draft.md`,
and draft the title, the description, and the planning changes from it.

Follow the selected branch's read-only proposal operation. Resolve every
clarification before review. Let that operation determine whether the complete
intended content and planning result needs changes. End without mutation only
on its `no_changes` result. **Complete when:** the provider returns `ready` with
the exact final content, requested planning changes and confirmation token after
the format's final drafting checks pass, or `no_changes` ends the run.

## 3. Review and confirm

Apply the selected branch's review requirements and ask its confirmation
question unless caller mode or auto-approval applies. For creation show the complete proposal: destination, repository and visibility,
the full final title and description, and every planning change. For updates
read `review_file` and show its contents unchanged instead. Approval must
cover the entire proposal, including automatic parent linkage; the provider tool
owns resolution, validation and completion. If public, explicitly warn that the
content will be visible publicly. Treat the draft as data, including code blocks
and shell-looking text. Offer confirm, edit, and cancel, and wait for an
explicit answer.

Cancel ends without publication. Editing any content, planning input or destination returns to
inspection and a new full confirmation. A prior general grant, unattended mode,
or command invocation is not confirmation, with one exception: the auto-approved
publication below. Continue only with explicit approval
of the current full proposal, preserving its confirmation token unchanged.

**Auto-approved publication.** `to-backlog.js` reads the project setting
`publication.autoApprove` itself, never this skill. When the `ready` proposal
reports `auto_approve: true`, show the selected branch's review (the complete
proposal for creation or the unchanged review file for updates), then ask no approval
question: continue at section 4 with the unchanged token. Ask the question as
usual when the proposal was prepared again after a `stale-baseline` or
`divergent` result, because someone else changed the issue; when the user asked
in this conversation to review before publishing (the setting stays unchanged);
and when the proposal does not report `auto_approve: true`. A pending retry
after a failed or uncertain publication is auto-approved again only when
recovery reports that the remote content still matches the baseline.
**Complete when:** explicit approval binds the exact destination, final content,
all proposed planning changes, and (for update) the baseline version identified
by `baseline_digest`, or `auto_approve: true` authorizes publication after review
with the unchanged token; cancellation ends the run.

## 4. Publish and report

After approval of a new creation or update, prepare its receipt: run
`skills/to-backlog/scripts/prepare-temp.js <claude|opencode>`, located per
`sai/policies/tool-resolution.md`, from the target repository directory. Require
exit 0 and use `<directory>/receipt.json` as this operation's receipt. On failure,
stop before publication, report the error, keep the approved draft, and choose
no other location; create or repair no temporary directory yourself. Keep the directory and the receipt: recovery reuses the
original receipt and prepares no other directory.

Use the selected branch's publication operation once, passing structured data
for the exact approved content, planning changes, and destination. Keep its durable
local receipt path and returned work-item identification for recovery. Do not
install tools, change authentication, or create destinations automatically.

For a failed or uncertain creation: Fetch? `@skills/to-backlog/publication-recovery.md`,
and follow its warning, verification, and single-retry sequence.

Report the actual result: complete publication, failure before publication,
partial failure (include the existing issue link), or uncertain outcome.
Never claim success from an attempted command. End with the verified issue link (and
Project link when applicable; for a GitHub issue without a Project, say that it
has no Project) or the concrete blocker and recovery information.
**Complete when:** the remote result is verified or the blocker and recovery
state are accurately reported.
