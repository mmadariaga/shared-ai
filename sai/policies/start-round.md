# Start round

Single source for the start-up questions of `/sai-plan` and `/sai-direct-build`, asked in one interruption. `sai/policies/question-rounds.md` presents the round. The round carries every pending question of the run, including those whose answer applies only later, and then the run acts unattended. Callers load this policy at their Start: `/sai-plan` (`sai/commands/plan/coordinator.md` § Start round) and `/sai-direct-build` (`sai/commands/direct-build/coordinator.md` Start 5). `/sai-build` keeps its own round.

In the question texts, the braces choose the caller's wording: `planning` and `Every plan commit` for `/sai-plan`, `building` and `Every commit of the build` for `/sai-direct-build`.

## When the round runs

After the input is validated, and after the blocker gate of `blocked-by.md` when the run holds a document. A run that fails validation asks nothing and writes nothing in the repository. Plan's round runs after its spec segment's document check and before the first worker. Direct Build's round runs after its document check.

## Gathering

Fetch `@sai/policies/question-rounds.md` for presentation. Resolve the expert and publication sources in the caller's answer sections now; queue their unanswered questions instead of asking separately.

Before the round, and without writing to the repository or the issue, the coordinator gathers what the questions need:

- **Branch preparation.** Check eligibility below first. Read the current branch with `git symbolic-ref --quiet --short HEAD`. Load the installed `new-change-branch` skill in § Prepare for a caller mode. Its one `inspect` may refresh remote-tracking references, the only Git effect allowed. Preserve the actual work-item id when present. For a known type, compare `preview` with the current branch and check availability with `name` without prompting; for an unknown type show `<type pending>` in the proposed name and defer availability to the chosen type. Keep the bases, exact references and fetch warnings for all pages.
- **Assignees.** For the URL form, `to-backlog.js inspect-assignment` with `{provider, reference: <url>}`.
- **Settings.** `expert` (the argument, then the recorded answer, then the `expert.*` setting, per `expert.md` § The answer) and `publish` (the argument, then the recorded choice, then `pr.publishAfterRun`, per `publication-answer.md` § Resolve the answer).

Omit only the affected offer on failed branch preparation or assignment inspection; report the cause and continue. Unreadable settings reach their questions. Gather the publication context per `publication-answer.md` before asking.

## The questions

A question is in the round only when no source already settles it: a flag, a project setting, or a recorded answer leaves it out. When none remains, the round is not shown.

1. **Branch.** Asked for a new change in each of the three input forms: a URL, a pasted document, or a document file. Omitted when the change folder `openspec/changes/{name}/` already exists, when `/sai-plan` receives only a change name, when HEAD is detached (say so in one line), when the current branch already is the proposed one, or when the branch cannot be prepared (an unfinished merge or rebase, or the proposed name taken by another branch: report the cause and continue).
   Text: `Create and switch to a local change branch for {name} before {planning|building}? Current branch {branch}. {Every plan commit|Every commit of the build} and the publication question use the new branch.` Options: `Create and switch branch` (`yes`), `Keep current branch` (`no`).
2. **Base.** Conditional on the branch answer `yes`. Options are the first page of the suggested bases from `new-change-branch` § Prepare for a caller, with `More` when there are more than four, plus the free-text entry. A `More` choice shows the next page of this same question.
3. **Type.** Conditional on the branch answer `yes`, and asked only when the change type cannot be derived from the discussion or the imported work item. Options `feat`, `fix`, `docs`, `chore`. While it is pending, the publication question shows the type as pending.
4. **Assignment.** Only for the URL form, and omitted when the user is already the sole assignee (record `keep`, no write). Text: `Assign issue {url} to {actor}? Current assignees: {assignees, or none}.` When occupied, add `Yes replaces the listed assignees with {actor}.` Options: `Yes`, `No`.
5. **Expert agent.** Only when `expert.md` § The answer leaves the answer open. Ask whether an expert agent should check and correct this run's draft, with the options of § The Start question.
6. **Publication.** Only when `publication-answer.md` § Resolve the answer leaves the choice open. Its text and options are the caller's (`plan/coordinator.md` § Publication answer, `direct-build/coordinator.md` Start 5). When the round carries the branch question, it names both possible sources (`publication-answer.md` § Resolve the answer, step 4).

## Presentation and answers

- Presentation follows `question-rounds.md`: Claude Code `AskUserQuestion` and opencode `question`, with the same text and options on both harnesses. More than four questions take consecutive picker calls that count as one round, and nothing acts until every answer is in.
- Each answer authorizes only its own action. Cancelled or missing answers (including expert) count as `no`, as do questions that cannot be presented. Only an undeliverable Direct Build expert question stops the run, even if the picker fails after earlier calls; follow the caller's stop before applying anything.
- Present base and any needed type alongside the branch offer, without waiting for `yes`. Apply them only after `yes`. A missing or cancelled required answer makes the effective branch decision `no`; continue on the current branch.
- Only for an applicable base, `More` repeats just that question with the next page. A nonexistent base, occupied name or changed assignees repeats only the affected question. Apply the same missing-answer rules to corrections.

## After the round

Apply the answers in this order. Nothing runs before the round is complete.

1. **Branch `yes`.** Check `name` with the resolved type, change name and optional id, and `base` with the exact selected reference or free text as an already supplied answer. Re-ask only type for a name collision or base for a rejected base, then recheck. Run `create` once per `new-change-branch` § 3 with those inputs and the verified base SHA. A creation failure shows the error and stops the run: it creates no agent, assigns no issue, and publishes nothing.
   - `/sai-plan` writes the exact `sha` of a verified `create` to the run's `base.txt`. Direct Build keeps no such file.
2. **Branch `no`.** Step 1 is skipped. The base and type answers do not apply.
3. **Publication.** Hold the authorization of the branch that is active after step 1, per `publication-answer.md` § Hold the authorization. The authorization is never resolved for a branch that does not exist yet.
4. **Assignment `Yes`.** Apply it with `to-backlog.js apply-assignment` per `plan/issue-import.md` § Start-up questions, using the approved provider, reference, actor and assignees.
5. **Expert agent.** Keep the answer for the run: `plan-run@1`'s `expert_answer` for `/sai-plan`, the conversation for `/sai-direct-build`.

## Resumed runs

Plan asks a pending escalation first and separately. Before gathering, read the run's `start-round.json` if present. Save decisions there after collection and each correction, before action: effective branch choice, original branch, type, name, id and base; assignment choice, provider, URL, actor and displayed assignees. Track pending and applied steps separately; save the verified base SHA before `create` and mark completion after each step, including the `base.txt` write. Direct Build holds these facts in conversation.

On resume skip settled questions and completed actions. Finish pending approvals in order from their saved inputs, even on a name-only continuation (load the URL write rules for a pending assignment). If interrupted during creation, verify the expected active branch and HEAD against the saved name and SHA before recording success; never retry an uncertain creation. Recheck assignment through the tool and treat an already satisfied sole assignment as complete.
