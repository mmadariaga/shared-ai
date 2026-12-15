# Obstacle and Escalation

Single source for the two meanings that goal-driven command cards share: stopping on an obstacle with recovery options, and escalating to the user. A card names its own obstacles, its own force majeure, and where it keeps its counters. It restates none of the rules below.

## Obstacle

An obstacle is anything that prevents the card from closing the step or run it is working on: a failing tool, a worker whose result cannot be read, a worker that stays silent or drifts from its instruction, or a check that fails. The goal is to close the step, so respond and keep moving.

Name each obstacle with an identifier and give it a budget of 3 attempts. An attempt is one response with an approach different from the previous one, so repeating an approach is not an attempt. The approaches are:

- a corrected instruction, which includes asking the same worker again when its result is unreadable, it is silent, or it drifted;
- a different correction of the work or a different way to run the failing tool, such as a mechanical repair of a defect that is only mechanical (a repair never adds, removes, or rewrites content);
- a new worker, created when asking the same worker again did not help. It replaces the old one, is created with its first message like any new worker, and that message carries a hand-over summary the card writes itself. Never forward the old worker's history.

A card that keeps run state records each attempt there before it makes it (emitting `attempt` to its run machine), and the state reports what is spent and rejects an attempt as `exhaustion` when the budget is gone. A card without run state keeps the count in the conversation. When the budget is gone, escalate at once. Do not advance to another task first, because a skipped step can break the order the card depends on.

A card names its own obstacles, its identifiers, the approaches that suit it, and where it writes the hand-over of a new worker; the rules of this policy hold for all of them.

## Planned stops

A stop that the card's contract defines is not an obstacle: a literal stop text, an approval or authorization gate, and a stop the user chose, such as a declined confirmation. Each keeps its own text and gets no options and no escalation.

## Permission denial

A permission denial is a call the harness refuses, either because the user answered "no" to a permission prompt or because a configured `deny` rule blocks it. It is not an obstacle: it spends no attempt of the budget, and the rules below decide its handling. A failure that is not a denial, such as a missing tool, an execution error, or a failed check, keeps the ordinary obstacle handling.

When the denial concerns a path, the same tool may try another path that the contract's write scope already allows. Beyond that, the denied action is not repeated, with the same tool or another, and once no allowed path remains the rules below apply.

- **Non-essential action.** For an action without which the step can still close, the run continues without the action, and its closing report names the action as skipped.
- **Essential action.** An action without which the step cannot close escalates at once, per § Escalate to the user, with a stop report and options. The action runs again only when the user picks an option that authorizes it.
- **Worker report.** When a worker reports a denial, the card applies the rules above. It may point the worker to another allowed path, and it never asks the worker to reach the same effect through another tool or route.
- **Configured deny rule.** A denial from a `deny` rule is handled like the user's "no". The run never edits permission rules, agent files, or `model` lines to lift it.
- **Unattended route.** When nobody can answer, a denied essential action closes the run through the escalation or failure exit its card defines. A denied non-essential action follows the non-essential rule.

## Force majeure

Force majeure escalates at once, without spending an attempt:

- a change of intent for the request the user made;
- an operation that needs human authorization: push, deletion, shared-system change, a missing credential, or an unavailable external service. A shared-system change includes edits to agent files, permission rules, and `model` lines, whether or not a denial preceded them;
- an exhausted budget;
- any further case the card names.

## Escalate to the user

Escalating is a stop with recovery options. Give both parts in this order.

1. **Stop report.** In plain words, say what happened, what is done and its exact state (files written, staged, or committed), what was tried, and what is pending.
2. **Options.** Ask through the native picker, with options you write, per `@sai/policies/question-context.md`: context before the picker and a short picker. Keep the option count within the picker's capacity. Offer one or more ways to continue, each naming a different approach, and one option that stops the run and leaves everything as it is. Each option names one concrete action, its cost, its effect, and what work or decision stays with the user. Prefer an option the agent carries out over a manual correction. When the evidence favors one option, put it first as the recommended one, with a one-line reason: the safe, viable one that needs the least further human intervention. When the evidence supports only one viable path, state it as the next step with no picker and no filler options.

Base the options on the evidence the card already holds. Offering them widens no read or write scope.

## Answer

A free-text reply is the user's own instruction, not an invalid option. Choosing a way to continue resets that obstacle's counter, and the card carries out the chosen approach. Choosing to stop closes the run. A dismissed question closes the run as escalated and leaves the state as it is; the card says what its closing report holds and whether a closing line prints. A card that keeps run state records the escalation (`escalate`) and the answer (`answer`, with `continue` or `stop`) there.

## Authority

Options are proposals. Choosing one authorizes only that action, inside the gates it already carries: safe-operations confirmations, commit gates, and the card's own authority line stay in force. An option that involves a destructive operation names it so its confirmation fires. This policy grants no new retry, read, or write authority.
