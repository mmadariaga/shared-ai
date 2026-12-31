# Unattended run

Applies when `/sai-plan`, `/sai-build`, `/sai-archive`, or `/sai-direct-build` runs with `--unattended`. The run asks no question: where a card, a policy, or a skill it follows would ask, this file answers, or the run stops with a report.

- **Answers.** Each answer comes from its first source, in this order: an explicit flag; the answer recorded by the run being resumed; a project setting of `yes` or `no` (for the expert, `no` or `auto`); the default below. A setting that is absent, invalid, unreadable, or `ask` gives the default. Record an applied default like any other answer, so a retry reuses it. A recorded `ask` stays recorded and applies as `auto`. `/sai-direct-build` has no store: it holds these answers in the conversation and lists them at close.
- **Publication.** The default is `yes`: a draft request for `/sai-plan`, a request ready for review for `/sai-build` and `/sai-direct-build`. Treat it as a fresh positive answer: resolve and hold its target per `publication-answer.md` § Hold the authorization. With a detached HEAD, record no default and publish nothing. On the default branch the `to-pr.js` guard refuses the push and the request, and the commits stay local. Report each skipped publication with its cause.
- **Expert.** The default is `auto`.
- **Archive.** `/sai-build` only: the default is `no`, so an unattended build does not archive the change and it stays reviewable with `/sai-deep-review`. A recorded `yes` of the resumed run still applies.
- **Archive push.** `archive-plan.js push --unattended` settles the answer.
- **Start-up questions.** For an issue URL, `/sai-plan` and `/sai-direct-build` follow `issue-import.md` § Unattended, with the branch rule of their own command. Any other input (a change document, or a change name) stays on the current branch. `/sai-direct-build` never assigns the issue.
- **Escalation.** Take the path of a dismissed escalation question: record the escalation as the card does, leave it unanswered, close with the outcome the card gives that case, keep the work, and publish nothing. Name the escalation in one line and give as recovery the same command without `--unattended`, which can answer it.
- **Pending escalation.** An escalation that an earlier run left pending stops this run before any worker starts and stays pending. Report it as above.
- **Start check.** Every unattended start of `/sai-plan` or `/sai-direct-build` follows § Start check, whatever its input.
- **Conflict.** An interrupted run of another command stops this one and nothing is discarded.
- **Close.** The closing report lists each default and each automatic answer applied, one line each, with every `ask` applied as `auto`.

## Start check

An unattended `/sai-plan` or `/sai-direct-build` starts its change from an up-to-date base. Run this check once, after the branch rule picks a new or a kept branch and before the branch is created, the publication authorization is held, or any agent starts. A resumed `/sai-plan` run follows only **Resumed run** below.

1. **Check.** Run `new-change-branch.js upstream` (resolved per `tool-resolution.md`; fields in its `--help`) with `action` `create` for a new branch or `keep` for a kept one. It fetches and compares, and moves no branch. When it fails or cannot run, continue from the local `HEAD` with the notice that the base could not be confirmed and the cause.
2. **Save.** `/sai-plan` writes the result, its `notices` and, on `pending: true`, the pending update (the complete `fast-forward` input of step 4) to `start-round.json` before it changes any branch. `/sai-direct-build` holds the notices in the conversation.
3. **New branch.** Create it with the returned `base` as its base.
4. **Kept branch.** On `pending: true`, run `upstream` with `{"action": "fast-forward", "branch": <current>, "sha": <upstream_sha>}`. `/sai-plan` then writes the returned `base` to `base.txt`, adds the returned `notices` to `start-round.json`, and marks the update complete there. On `updated: false` or a failure, which adds its cause as a notice, the run continues from the local `HEAD`.
5. **Report.** The closing report carries every notice, one line each.

**Resumed run.** Skip steps 1 to 3. Run step 4 only for an update that `start-round.json` records as pending, and repeat the recorded notices in the closing report.
