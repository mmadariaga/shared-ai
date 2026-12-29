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
- **Conflict.** An interrupted run of another command stops this one and nothing is discarded.
- **Close.** The closing report lists each default and each automatic answer applied, one line each, with every `ask` applied as `auto`.
