'use strict';

// Shared by test/flow-diagrams.test.js and its writer (node test/helpers/flow-diagrams.js --write).
// The Load tree of every page comes from skills/universal/fetch/fetch.js itself, run against an installed
// mirror of this checkout, so the tree and every size are the harness's own view of the instructions.
// Conventions: docs/internal/flow-diagrams/README.md.

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const fetchTool = require('../../skills/universal/fetch/fetch.js');

const ROOT = path.join(__dirname, '..', '..');
const DIAGRAMS = path.join(ROOT, 'docs', 'internal', 'flow-diagrams');
const HARNESS = 'claude';

// Names that identify a node with its own page. A flowchart box whose label names one of them (other than
// the page it is drawn on) opens with 🔗 (README § Diagram legend). A new page adds its names here.
const PAGE_NAMES = [
  [/sai-direct-build-worker/, 'workers/sai-direct-build-worker.md'],
  [/sai-1-spec-proposal-worker/, 'workers/sai-1-spec-proposal-worker.md'],
  [/sai-2-design-worker/, 'workers/sai-2-design-worker.md'],
  [/sai-2-red-worker/, 'workers/sai-2-red-worker.md'],
  [/sai-backfill-worker/, 'workers/sai-backfill-worker.md'],
  [/sai-archive-worker/, 'workers/sai-archive-worker.md'],
  [/sai-merge-worker|merge\/worker\.md/, 'workers/sai-merge-worker.md'],
  [/sai-commit-worker|(?<![\w-])commit\/worker\.md/, 'workers/sai-commit-worker.md'],
  [/sai-expert-worker/, 'workers/sai-expert-worker.md'],
  [/sai-3-red-worker|implement\/red-worker\.md/, 'workers/sai-3-red-worker.md'],
  [/sai-3-green-worker|implement\/green-worker\.md/, 'workers/sai-3-green-worker.md'],
  [/sai-4-review-worker|(?<![\w-])review\/worker\.md/, 'workers/sai-4-review-worker.md'],
  [/sai-5-security-worker|security\/worker\.md/, 'workers/sai-5-security-worker.md'],
  [/sai-6-performance-worker|performance\/worker\.md/, 'workers/sai-6-performance-worker.md'],
  [/sai-7-accessibility-worker|accessibility\/worker\.md/, 'workers/sai-7-accessibility-worker.md'],
  [/budget-explorer/, 'workers/budget-explorer.md'],
  [/budget-executor/, 'workers/budget-executor.md'],
  [/budget-subagent/, 'workers/budget-subagent.md'],
  [/sai-plan-coordinator|plan\/coordinator\.md/, 'coordinators/sai-plan.md'],
  [/direct-build-coordinator\.md/, 'coordinators/explore-direct-build.md'],
  [/spec\/coordinator\.md/, 'coordinators/plan-spec-segment.md'],
  [/design\/coordinator\.md/, 'coordinators/plan-design-segment.md'],
  [/plan segment cycle|plan-cycle|plan\/cycle\.md/, 'coordinators/plan-cycle.md'],
  [/(?<![\w-])build\/coordinator\.md|build\/expert-checkpoint\.md|sai-build coordinator/, 'coordinators/sai-build.md'],
  [/implement\/coordinator\.md|implement segment/i, 'coordinators/implement-segment.md'],
  [/deep-review\/coordinator\.md|sai-deep-review coordinator/, 'coordinators/sai-deep-review.md'],
  [/(?<![\w-])review\/coordinator\.md|review segment/i, 'coordinators/review-segment.md'],
  [/audit\/coordinator\.md|audit cycle/i, 'coordinators/audit-cycle.md'],
  [/build\/publication\.md|build publication/, 'shared/build-publication.md'],
  [/publication-answer\.md/, 'shared/publication-answer.md'],
  [/implement-ownership\.md/, 'shared/implement-ownership.md'],
  [/fetch skill/, 'skills/fetch.md'],
  [/from-backlog/, 'skills/from-backlog.md'],
  [/to-backlog/, 'skills/to-backlog.md'],
  [/to-pr\b/, 'skills/to-pr.md'],
  [/new-change-branch/, 'skills/new-change-branch.md'],
  [/safe-operations/, 'skills/safe-operations.md'],
  [/token-efficient-languages/, 'skills/token-efficient-languages.md'],
  [/(?<![\w-])budget(?:-ro)?(?![\w.-])/, 'skills/budget.md'],
  [/\/sai-explore\b|explore\/body\.md/, 'commands/sai-explore.md'],
  [/\/sai-plan\b/, 'commands/sai-plan.md'],
  [/\/sai-build(?![\w-])/, 'commands/sai-build.md'],
  [/\/sai-deep-review(?![\w-])/, 'commands/sai-deep-review.md'],
  [/\/sai-direct-build(?![\w-])|direct-build\/coordinator\.md/, 'commands/sai-direct-build.md'],
  [/\/sai-backfill(?![\w-])|backfill\/coordinator\.md/, 'commands/sai-backfill.md'],
  [/\/sai-archive(?![\w-])|archive\/coordinator\.md/, 'commands/sai-archive.md'],
  [/\/sai-merge(?![\w-])|merge\/coordinator\.md/, 'commands/sai-merge.md'],
  [/\/sai-commit(?![\w-])|(?<![\w-])commit\/coordinator\.md/, 'commands/sai-commit.md'],
  [/sai-cache-warmer/, 'skills/sai-cache-warmer.md'],
  [/sai-context-cache-ttl-benchmark/, 'skills/sai-context-cache-ttl-benchmark.md'],
  [/from-next-backlog-item/, 'skills/from-next-backlog-item.md'],
  [/\/sai-worktree(?![\w-])|worktree\/body\.md/, 'commands/sai-worktree.md'],
  [/\/sai-status(?![\w-])|status\/body\.md/, 'commands/sai-status.md'],
  [/\/sai-retire-docs(?![\w-])|retire-docs\/body\.md/, 'commands/sai-retire-docs.md'],
  [/\/sai-retrospective(?![\w-])|retrospective\/body\.md/, 'commands/sai-retrospective.md'],
];

// The installed instruction file each page maps: the root of its Load tree. A new page adds its root here.
const PAGE_ROOTS = {
  'commands/sai-explore.md': 'commands/claude/sai-explore.md',
  'commands/sai-plan.md': 'commands/claude/sai-plan.md',
  'commands/sai-build.md': 'commands/claude/sai-build.md',
  'commands/sai-deep-review.md': 'commands/claude/sai-deep-review.md',
  'commands/sai-direct-build.md': 'commands/claude/sai-direct-build.md',
  'commands/sai-backfill.md': 'commands/claude/sai-backfill.md',
  'commands/sai-archive.md': 'commands/claude/sai-archive.md',
  'commands/sai-merge.md': 'commands/claude/sai-merge.md',
  'commands/sai-commit.md': 'commands/claude/sai-commit.md',
  'commands/sai-worktree.md': 'commands/claude/sai-worktree.md',
  'commands/sai-status.md': 'commands/claude/sai-status.md',
  'commands/sai-retire-docs.md': 'commands/claude/sai-retire-docs.md',
  'commands/sai-retrospective.md': 'commands/claude/sai-retrospective.md',
  'coordinators/explore-direct-build.md': 'sai/commands/explore/direct-build-coordinator.md',
  'coordinators/sai-plan.md': 'sai/commands/plan/coordinator.md',
  'coordinators/plan-cycle.md': 'sai/commands/plan/cycle.md',
  'coordinators/plan-spec-segment.md': 'sai/commands/spec/coordinator.md',
  'coordinators/plan-design-segment.md': 'sai/commands/design/coordinator.md',
  'coordinators/sai-build.md': 'sai/commands/build/coordinator.md',
  'coordinators/implement-segment.md': 'sai/commands/implement/coordinator.md',
  'coordinators/sai-deep-review.md': 'sai/commands/deep-review/coordinator.md',
  'coordinators/review-segment.md': 'sai/commands/review/coordinator.md',
  'coordinators/audit-cycle.md': 'sai/commands/audit/coordinator.md',
  'workers/sai-direct-build-worker.md': 'sai/commands/explore/direct-build-worker.md',
  'workers/sai-1-spec-proposal-worker.md': 'sai/commands/spec/worker.md',
  'workers/sai-2-design-worker.md': 'sai/commands/design/worker.md',
  'workers/sai-2-red-worker.md': 'sai/commands/design/red-worker.md',
  'workers/sai-backfill-worker.md': 'sai/commands/backfill/worker.md',
  'workers/sai-archive-worker.md': 'sai/commands/archive/worker.md',
  'workers/sai-merge-worker.md': 'sai/commands/merge/worker.md',
  'workers/sai-commit-worker.md': 'sai/commands/commit/worker.md',
  'workers/sai-expert-worker.md': 'sai/commands/expert/worker.md',
  'workers/sai-3-red-worker.md': 'sai/commands/implement/red-worker.md',
  'workers/sai-3-green-worker.md': 'sai/commands/implement/green-worker.md',
  'workers/sai-4-review-worker.md': 'sai/commands/review/worker.md',
  'workers/sai-5-security-worker.md': 'sai/commands/security/worker.md',
  'workers/sai-6-performance-worker.md': 'sai/commands/performance/worker.md',
  'workers/sai-7-accessibility-worker.md': 'sai/commands/accessibility/worker.md',
  'workers/budget-explorer.md': 'agents/claude/budget-explorer.md',
  'workers/budget-executor.md': 'agents/claude/budget-executor.md',
  'workers/budget-subagent.md': 'agents/claude/budget-subagent.md',
  'skills/fetch.md': 'skills/claude/fetch/SKILL.md',
  'skills/from-backlog.md': 'skills/universal/from-backlog/SKILL.md',
  'skills/to-backlog.md': 'skills/universal/to-backlog/SKILL.md',
  'skills/to-pr.md': 'skills/universal/to-pr/SKILL.md',
  'skills/new-change-branch.md': 'skills/universal/new-change-branch/SKILL.md',
  'skills/safe-operations.md': 'skills/universal/safe-operations/SKILL.md',
  'skills/budget.md': 'skills/universal/budget/SKILL.md',
  'skills/token-efficient-languages.md': 'skills/universal/token-efficient-languages/SKILL.md',
  'skills/sai-cache-warmer.md': 'skills/universal/sai-cache-warmer/SKILL.md',
  'skills/sai-context-cache-ttl-benchmark.md': 'skills/universal/sai-context-cache-ttl-benchmark/SKILL.md',
  'skills/from-next-backlog-item.md': 'skills/universal/from-next-backlog-item/SKILL.md',
  'shared/build-publication.md': 'sai/commands/build/publication.md',
  'shared/publication-answer.md': 'sai/policies/publication-answer.md',
  'shared/implement-ownership.md': 'sai/policies/implement-ownership.md',
};

// Pages of architecture/ draw a cross-cutting contract, not a node: they have no Load tree root, and the
// writer refreshes only their file sizes and link marks.
const ARCHITECTURE_DIR = 'architecture';

function architecturePages() {
  const dir = path.join(DIAGRAMS, ARCHITECTURE_DIR);
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir).filter((name) => name.endsWith('.md')).sort().map((name) => `${ARCHITECTURE_DIR}/${name}`);
}

// Every page the writer renders: the pages with a Load tree root, then the architecture pages.
function renderedPages() {
  return [...Object.keys(PAGE_ROOTS), ...architecturePages()];
}

// Card folder of a command page, where its bare file names (body.md, steps/common.md) resolve.
const PAGE_DIRS = {
  'commands/sai-explore.md': 'sai/commands/explore',
  'commands/sai-plan.md': 'sai/commands/plan',
  'commands/sai-build.md': 'sai/commands/build',
  'commands/sai-deep-review.md': 'sai/commands/deep-review',
  'commands/sai-direct-build.md': 'sai/commands/direct-build',
  'commands/sai-backfill.md': 'sai/commands/backfill',
  'commands/sai-archive.md': 'sai/commands/archive',
  'commands/sai-merge.md': 'sai/commands/merge',
  'commands/sai-commit.md': 'sai/commands/commit',
  'commands/sai-worktree.md': 'sai/commands/worktree',
  'commands/sai-status.md': 'sai/commands/status',
  'commands/sai-retire-docs.md': 'sai/commands/retire-docs',
  'commands/sai-retrospective.md': 'sai/commands/retrospective',
};

// Worker agent each materialized binding creates.
const BINDING_WORKERS = {
  'spec-worker.md': 'sai-1-spec-proposal-worker',
  'design-worker.md': 'sai-2-design-worker',
  'design-red-worker.md': 'sai-2-red-worker',
  'direct-build-worker.md': 'sai-direct-build-worker',
  'backfill-worker.md': 'sai-backfill-worker',
  'archive-worker.md': 'sai-archive-worker',
  'merge-worker.md': 'sai-merge-worker',
  'commit-worker.md': 'sai-commit-worker',
  'expert-worker.md': 'sai-expert-worker',
  'red-worker.md': 'sai-3-red-worker',
  'green-worker.md': 'sai-3-green-worker',
  'review-worker.md': 'sai-4-review-worker',
  'security-worker.md': 'sai-5-security-worker',
  'performance-worker.md': 'sai-6-performance-worker',
  'accessibility-worker.md': 'sai-7-accessibility-worker',
};

// One line on what each always-loaded instruction file is for.
const ROLES = {
  'policies/verified-precondition-handback.md': 'no improvised hand-backs',
  'policies/public-chat.md': 'chat voice and language',
  'policies/chat-language.md': 'chat language read and hand-off',
  'policies/remember.md': 'standing session rules',
  'policies/question-context.md': 'question shape',
  'policies/tool-resolution.md': 'locate sai/tools copies',
  'policies/tool-call-notes.md': '--note on tool calls',
  'policies/stage-machine.md': 'sai-state store and verbs',
  'policies/stage-machine-documents.md': 'document emit and export',
  'policies/stage-machine-steps.md': 'step machines',
  'policies/explore-agent.md': 'explorer contract',
  'policies/executor-agent.md': 'executor contract',
  'policies/budget-agent.md': 'single-task contract',
  'policies/subagent-coordinator.md': 'run, receive, and dispose workers',
  'policies/subagent-worker.md': 'save a report and end the turn',
  'policies/tool-results.md': 'meaning of tool outputs',
  'policies/obstacle-escalation.md': 'obstacles and escalation',
  'policies/investigation-batch.md': 'command-runner batches before crystallization',
  'policies/issue-origin-preservation.md': 'Backlog and Explore origin',
  'policies/command-execution.md': 'command mutation points',
  'policies/no-commit-guard.md': 'HEAD-immobility guard',
  'policies/repository-artifact-scope.md': 'protected surfaces',
  'policies/opencode-dispatch.md': 'opencode-routed agents',
  'policies/slice-path-scope.md': 'slice path coverage',
  'policies/test-execution.md': 'choose, run, classify tests',
  'policies/implementation-closing-report.md': 'closing report format',
  'policies/adr-ddr-criteria.md': 'decision-record routing',
  'policies/decision-record-creation.md': 'write ADR and DDR',
  'policies/change-telemetry.md': 'telemetry.md',
  'policies/cache-warming.md': 'prompt-cache warming',
  'commands/explore/steps/backlog-assignment.md': 'backlog assignment at slice start',
  'policies/publication-answer.md': 'publication choice and target authorization',
  'policies/implement-ownership.md': 'verified Build and Deep Review ownership conflict',
  'policies/bounded-dispatch-retry.md': 'subagent dispatch retries',
  'policies/glossary-format.md': 'GLOSSARY.md format',
  'policies/code-quality-priority-stack.md': 'quality rule priority',
  'policies/issue-format.md': 'backlog issue format',
  'policies/change-document-format.md': 'change document format',
  'skills/to-backlog/caller.md': 'caller mode',
  'skills/to-backlog/create.md': 'creation branch',
  'skills/to-backlog/update.md': 'origin-issue update branch',
  'skills/to-backlog/slice-set.md': 'slice-set branch',
  'skills/to-backlog/draft.md': 'drafting overlay',
  'skills/to-backlog/publication-recovery.md': 'verify and retry once',
  'skills/to-pr/unattended.md': 'unattended publication overlay',
  'skills/to-pr/risk-overflow.md': 'ratings block overflow',
  'policies/block-hygiene-judgment.md': 'flagged-line verdicts',
  'policies/commit-rules.md': 'commit message rules',
  'policies/foreign-index-preservation.md': 'keep foreign staged entries',
  'policies/scenario-preservation.md': 'MODIFIED scenario completeness',
  'policies/backfill-draft-validation.md': 'draft CLI validation',
  'policies/expert.md': 'expert checkpoint',
  'commands/explore/body.md': 'explore card',
  'commands/explore/instructions.md': 'explore contract, step loading',
  'commands/explore/steps/common.md': 'stage rules',
  'commands/explore/steps/issue-intake.md': 'issue intake',
  'commands/explore/steps/resume.md': 'resume-explore',
  'commands/explore/steps/stage-selectors.md': 'native stage selectors',
  'commands/explore/steps/poc-entry.md': 'POC go/no-go',
  'commands/explore/steps/issue-url-import.md': 'issue URL import',
  'commands/explore/direct-build-resume.md': 'resume a parked slice',
  'commands/explore/direct-build-expert.md': 'Step 6c expert stage',
  'commands/plan/coordinator.md': 'plan card',
  'commands/plan/cycle.md': 'segment cycle',
  'commands/plan/stage.md': 'expert and final Plan commit',
  'commands/plan/validation.md': 'validation ownership and proof',
  'commands/plan/issue-import.md': 'issue URL import',
  'commands/plan/publication.md': 'draft PR publication',
  'commands/build/publication.md': 'PR publication',
  'policies/finding-state.md': 'open, fixed, excluded findings',
  'policies/incremental-review.md': 'review passes and deltas',
  'policies/artifact-review-contract.md': 'finding shape',
  'policies/inherent-risk.md': 'inherent-risk ratings',
  'policies/sai-learnings-format.md': 'SAI_LEARNINGS.md format',
  'policies/sai-learnings-consumption.md': 'SAI_LEARNINGS.md consumption',
  'commands/build/coordinator.md': 'build card',
  'commands/build/expert-checkpoint.md': 'expert and review stages',
  'commands/implement/coordinator.md': 'implement segment',
  'commands/implement/proof.md': 'worker test runs with execution proof',
  'commands/deep-review/coordinator.md': 'deep-review card',
  'commands/direct-build/coordinator.md': 'direct-build card',
  'commands/backfill/coordinator.md': 'backfill card',
  'commands/explore/direct-build-coordinator.md': 'Direct Build run',
  'commands/explore/direct-build-explore.md': 'explore route additions',
  'commands/review/coordinator.md': 'review segment',
  'commands/audit/coordinator.md': 'audit cycle',
  'commands/audit/worker-common.md': 'audit worker rules',
  'commands/security/steps/common.md': 'security step rules',
  'commands/performance/steps/common.md': 'performance step rules',
  'commands/accessibility/steps/common.md': 'accessibility step rules',
  'commands/review/steps/common.md': 'review rules',
  'commands/spec/coordinator.md': 'spec segment',
  'commands/design/coordinator.md': 'design segment',
  'commands/implement/expert-change-list.md': 'verdicts on the expert\'s changes',
  'commands/implement/worker-common.md': 'shared worker rules',
  'commands/plan/worker-common.md': 'plan worker rules',
  'commands/spec/steps/common.md': 'spec step rules',
  'commands/design/steps/common.md': 'design step rules',
  'commands/backfill/instructions.md': 'backfill phases',
  'commands/backfill/steps/delta-header-fix.md': 'archive header fix',
  'commands/backfill/steps/direct-build-execute.md': 'Direct Build execute order',
  'commands/archive/steps/commit-message.md': 'archive commit message',
  'commands/archive/steps/direct-build-execute.md': 'Direct Build archive order',
  'commands/archive/coordinator.md': 'archive card',
  'commands/archive/archive-commit-gate.instructions.md': 'post-archive commit gate',
  'policies/change-picker.md': 'resolve the change name',
  'commands/merge/coordinator.md': 'merge card',
  'commands/commit/coordinator.md': 'commit card',
  'commands/worktree/body.md': 'worktree card',
  'commands/worktree/instructions.md': 'worktree selector loop',
  'commands/status/body.md': 'status card',
  'policies/status-picker.md': 'change name or See all',
  'commands/retire-docs/body.md': 'retire-docs card',
  'commands/retrospective/body.md': 'retrospective card',
};

// The trigger of a conditional (Fetch?) edge, keyed "parent|child" by display name; "*|child" applies to
// every parent. A Fetch? edge with no entry is labeled "on demand".
const TRIGGERS = {
  '*|policies/tool-results.md': 'before reading a tool result',
  '*|policies/stage-machine-steps.md': 'progress report to a step machine',
  '*|policies/stage-machine-documents.md': 'document registration, amendment, or export',
  '*|policies/opencode-dispatch.md': 'route query answers opencode',
  '*|policies/subagent-coordinator.md': 'dispatching a budget agent',
  'commands/spec/steps/common.md|policies/glossary-format.md': 'before a GLOSSARY.md write',
  'commands/spec/steps/common.md|policies/bounded-dispatch-retry.md': 'first explorer dispatch',
  'commands/explore/body.md|policies/obstacle-escalation.md': 'a stop on an error',
  'commands/explore/body.md|policies/investigation-batch.md': 'first command-runner dispatch',
  '*|policies/verified-precondition-handback.md': 'before an improvised hand-back',
  'commands/explore/body.md|policies/subagent-coordinator.md': 'live workers of a parked slice',
  'commands/explore/body.md|commands/explore/steps/issue-url-import.md': 'request is one https URL',
  'commands/explore/steps/common.md|commands/explore/steps/issue-intake.md': 'an issue enters',
  'commands/explore/steps/common.md|commands/explore/steps/resume.md': 'resume-explore',
  'commands/explore/steps/common.md|commands/explore/steps/stage-selectors.md': 'maturity question selector',
  'commands/explore/steps/common.md|commands/explore/steps/poc-entry.md': 'POC trigger or poc-lane',
  'commands/backfill/worker.md|commands/backfill/instructions.md': 'no marker or --direct-build-prepare',
  'commands/backfill/worker.md|commands/backfill/steps/delta-header-fix.md': '--fix-delta-headers',
  'commands/backfill/worker.md|commands/backfill/steps/direct-build-execute.md': '--direct-build-execute',
  'commands/backfill/instructions.md|policies/issue-origin-preservation.md': '6a, an origin is known',
  'commands/explore/direct-build-coordinator.md|policies/test-execution.md': 'Step 2b test runs',
  'commands/explore/direct-build-coordinator.md|policies/implementation-closing-report.md': 'terminal close',
  'commands/explore/direct-build-explore.md|commands/explore/direct-build-resume.md': 'intent=resume-direct-build',
  'commands/explore/direct-build-explore.md|policies/stage-machine-documents.md': 'first export',
  'commands/explore/direct-build-coordinator.md|policies/expert.md': 'Start 3b answer',
  'commands/explore/direct-build-coordinator.md|policies/obstacle-escalation.md': 'first obstacle',
  'commands/explore/direct-build-explore.md|commands/explore/steps/backlog-assignment.md': 'Step 1',
  'commands/explore/direct-build-coordinator.md|policies/issue-origin-preservation.md': 'Step 3',
  'commands/explore/direct-build-coordinator.md|orchestration/workers/bindings/backfill-worker.md': 'Step 3, worker route',
  'commands/explore/direct-build-coordinator.md|policies/backfill-draft-validation.md': 'Step 4',
  'commands/explore/direct-build-coordinator.md|policies/adr-ddr-criteria.md': 'Step 5',
  'commands/explore/direct-build-coordinator.md|policies/decision-record-creation.md': 'Step 5, a decision qualifies',
  'commands/explore/direct-build-coordinator.md|commands/explore/direct-build-expert.md': 'Step 6c',
  'commands/explore/direct-build-explore.md|policies/change-telemetry.md': 'clean archive',
  'commands/explore/direct-build-explore.md|commands/build/publication.md': 'set answer yes',
  'commands/explore/direct-build-expert.md|orchestration/workers/bindings/expert-worker.md': 'creating the expert',
  'commands/plan/coordinator.md|commands/plan/issue-import.md': 'request is one https URL',
  'commands/plan/coordinator.md|policies/expert.md': 'expert agent answer, plan stage',
  '*|policies/publication-answer.md': 'when publication choice or target needs it',
  '*|policies/implement-ownership.md': 'verified ownership conflict',
  'commands/plan/coordinator.md|commands/spec/coordinator.md': 'spec segment runs',
  'commands/plan/coordinator.md|commands/design/coordinator.md': 'design segment starts',
  'commands/plan/coordinator.md|commands/plan/stage.md': 'both segments completed',
  '*|commands/plan/validation.md': 'prepare or accept Plan proof',
  'commands/plan/coordinator.md|policies/change-telemetry.md': 'close',
  'commands/plan/coordinator.md|commands/plan/publication.md': 'answer yes, both segments done',
  'commands/spec/coordinator.md|policies/block-hygiene-judgment.md': 'check flags lines',
  'commands/build/coordinator.md|policies/expert.md': 'expert agent answer',
  'commands/build/coordinator.md|commands/implement/coordinator.md': 'accepted verdict, ownership and answers',
  'commands/build/coordinator.md|skills/safe-operations': 'discard an interrupted Deep Review run',
  'commands/deep-review/coordinator.md|commands/implement/coordinator.md': 'startable plan and findings left to fix',
  'commands/deep-review/coordinator.md|commands/audit/coordinator.md': 'triage activates an audit',
  'commands/deep-review/coordinator.md|policies/expert.md': 'expert question pending, or an expert pass',
  'commands/deep-review/coordinator.md|commands/build/expert-checkpoint.md': 'applied auto or ask after the fix segment',
  'commands/deep-review/coordinator.md|policies/decision-record-creation.md': 'segment 5 ran',
  'commands/deep-review/coordinator.md|commands/build/coordinator.md': 'final verification, segment 5 ran',
  'commands/build/coordinator.md|commands/build/expert-checkpoint.md': 'answer auto or ask, stages not handled',
  'commands/build/coordinator.md|commands/implement/proof.md': 'a correction round runs the failed tests',
  'commands/implement/green-worker.md|commands/implement/expert-change-list.md': 'an expert-change list arrives',
  'commands/implement/coordinator.md|commands/implement/proof.md': 'first worker run of a step\'s tests',
  'commands/build/expert-checkpoint.md|orchestration/workers/bindings/review-worker.md': 'review stage',
  'commands/build/coordinator.md|policies/decision-record-creation.md': 'before the final verification',
  'commands/build/coordinator.md|policies/change-telemetry.md': 'after the final commit',
  'commands/build/coordinator.md|commands/build/publication.md': 'answer yes or draft, build completed',
  'commands/implement/coordinator.md|orchestration/workers/bindings/red-worker.md': 'a step first needs a test written or corrected',
  'commands/implement/coordinator.md|policies/inherent-risk.md': 'Close 1, audit finding fixed',
  'commands/implement/coordinator.md|policies/sai-learnings-format.md': 'Close 2, a deviation qualifies',
  'commands/implement/coordinator.md|policies/decision-record-creation.md': 'Close 3, invoked directly',
  'commands/direct-build/coordinator.md|policies/expert.md': 'Start 2, no argument or setting',
  'commands/archive/coordinator.md|orchestration/workers/bindings/backfill-worker.md': 'CLI content failure with a cited header',
  'commands/archive/coordinator.md|commands/archive/archive-commit-gate.instructions.md': 'CLI archive succeeded',
  'commands/archive/coordinator.md|policies/no-commit-guard.md': 'first worker about to be created',
  'commands/archive/coordinator.md|policies/obstacle-escalation.md': 'first obstacle, permission denial, or force majeure',
  'commands/commit/coordinator.md|policies/obstacle-escalation.md': 'first obstacle, permission denial, or force majeure',
  'commands/archive/worker.md|commands/archive/steps/commit-message.md': '--archive-commit-message',
  'commands/archive/worker.md|commands/archive/steps/direct-build-execute.md': '--direct-build-execute',
  'commands/merge/coordinator.md|orchestration/workers/bindings/merge-worker.md': 'first judgment step needs the worker',
  'commands/merge/coordinator.md|policies/incremental-review.md': 'first review pass of a stop (step 3 or 6)',
  'commands/merge/coordinator.md|policies/test-execution.md': 'Final 2, conflicted or corrected files',
  'commands/worktree/body.md|policies/obstacle-escalation.md': 'a stop on an error',
  'commands/status/body.md|policies/obstacle-escalation.md': 'a stop on an error',
  'commands/retire-docs/body.md|policies/obstacle-escalation.md': 'a stop on an error',
  'commands/retrospective/body.md|policies/obstacle-escalation.md': 'a stop on an error',
  'commands/worktree/body.md|policies/tool-resolution.md': 'chat language read',
  'commands/retire-docs/body.md|policies/tool-resolution.md': 'chat language read or Step 5 tool resolution',
  'skills/to-backlog/SKILL.md|skills/to-backlog/caller.md': 'a workflow prepares or hands an answer',
  'skills/to-backlog/SKILL.md|skills/to-backlog/create.md': 'no originating issue',
  'skills/to-backlog/SKILL.md|skills/to-backlog/update.md': 'one originating issue',
  'skills/to-backlog/SKILL.md|skills/to-backlog/slice-set.md': 'crystallized slice set',
  'skills/to-backlog/SKILL.md|skills/to-backlog/draft.md': 'no stored change document',
  'skills/to-backlog/SKILL.md|skills/to-backlog/publication-recovery.md': 'failed or uncertain creation',
  'skills/to-backlog/slice-set.md|skills/to-backlog/publication-recovery.md': 'partial, uncertain, or interrupted set',
  'skills/to-pr/SKILL.md|skills/to-pr/unattended.md': 'a SAI coordinator holds a recorded publication answer',
  'skills/to-pr/SKILL.md|policies/inherent-risk.md': 'stored ratings stale or absent',
  'skills/to-pr/SKILL.md|skills/to-pr/risk-overflow.md': 'description over the provider limit',
  'policies/issue-format.md|policies/change-document-format.md': 'compose, amend, or verify a change document',
  'policies/change-document-format.md|policies/block-hygiene-judgment.md': 'a check flags a line',
};

// --- installed mirror -------------------------------------------------------------------------------

let mirrorCache = null;

function bindingNames() {
  const names = new Set();
  const scan = (dir) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) scan(full);
      else if (entry.name.endsWith('.md')) {
        for (const m of fs.readFileSync(full, 'utf8').matchAll(/sai\/orchestration\/workers\/bindings\/([\w-]+\.md)/g)) names.add(m[1]);
      }
    }
  };
  scan(path.join(ROOT, 'sai'));
  return names;
}

// A Claude Code root built from this checkout: commands/, sai/ (bindings materialized from the standalone
// template), skills/ (claude copies win over universal ones), agents/.
function mirror() {
  if (mirrorCache) return mirrorCache;
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'flow-diagrams-mirror-'));
  const root = path.join(dir, 'root');
  fs.cpSync(path.join(ROOT, 'sai'), path.join(root, 'sai'), { recursive: true });
  const template = fs.readFileSync(path.join(ROOT, 'sai/orchestration/workers/bindings/claude/standalone-worker-template.md'), 'utf8');
  for (const name of bindingNames()) {
    const target = path.join(root, 'sai/orchestration/workers/bindings', name);
    if (!fs.existsSync(target)) fs.writeFileSync(target, template);
  }
  for (const source of ['universal', 'claude']) {
    const base = path.join(ROOT, 'skills', source);
    for (const name of fs.readdirSync(base)) {
      fs.cpSync(path.join(base, name), path.join(root, 'skills', name), { recursive: true, force: true });
    }
  }
  fs.cpSync(path.join(ROOT, 'commands', HARNESS), path.join(root, 'commands'), { recursive: true });
  fs.cpSync(path.join(ROOT, 'agents', HARNESS), path.join(root, 'agents'), { recursive: true });
  mirrorCache = { dir, root };
  return mirrorCache;
}

function disposeMirror() {
  if (mirrorCache) fs.rmSync(mirrorCache.dir, { recursive: true, force: true });
  mirrorCache = null;
}

// The installed subpath of a repository path.
function installed(repoPath) {
  return repoPath
    .replace(/^commands\/(claude|opencode)\//, 'commands/')
    .replace(/^agents\/(claude|opencode)\//, 'agents/')
    .replace(/^skills\/(universal|claude|opencode)\//, 'skills/');
}

function runFetch(subpaths) {
  const { dir, root } = mirror();
  const result = fetchTool.evaluate({
    harness: HARNESS,
    subpaths,
    cwd: dir,
    home: dir,
    env: { ...process.env, CLAUDE_CONFIG_DIR: root },
  });
  const prefix = `${root.split(path.sep).join('/')}/`;
  return result.text.split('\n').map((line) => line.split('\\').join('/').split(prefix).join(''));
}

const size = (chars) => `${(chars / 1000).toFixed(1)}k`;

function fileSize(installedPath) {
  return size(fs.readFileSync(path.join(mirror().root, installedPath), 'utf8').length);
}

// --- Load tree --------------------------------------------------------------------------------------

// Tree lines of one root, as fetch.js prints them (already-listed repeats dropped). A root fetch.js does
// not take as an entry (an agent file, a skill) is printed by itself and its directives become entries.
function loadTree(repoRoot) {
  const sub = installed(repoRoot);
  const accepted = /^(sai|commands)\//.test(sub);
  if (accepted) {
    const out = runFetch([sub]);
    if (!out[0].startsWith('graph:')) return { summary: null, lines: [`${sub}  (${fileSize(sub)})`] };
    return { summary: out[0], lines: out.slice(2).filter((line) => line.trim() && !line.includes('(already listed)')) };
  }
  const text = fs.readFileSync(path.join(mirror().root, sub), 'utf8');
  const directives = fetchTool.parseDirectives(text);
  const lines = [`${sub}  (${size(text.length)})`];
  const skills = directives.filter((d) => d.skill);
  for (const d of skills) lines.push(`  ${d.conditional ? '? ' : ''}[skill] ${d.skill}`);
  const files = [...new Set(directives.filter((d) => !d.skill).map((d) => d.subpath))];
  if (files.length) {
    const out = runFetch(files);
    // A single file with no directives of its own prints its content, not a graph.
    if (!out[0].startsWith('graph:')) {
      for (const file of files) lines.push(`  ${file}  (${fileSize(file)})`);
      return { summary: null, lines };
    }
    // An entry the root reaches only through Fetch? directives is conditional with its whole subtree, as
    // fetch.js marks a node reached only through marked edges.
    const marked = new Set(files.filter((file) => directives.filter((d) => d.subpath === file).every((d) => d.conditional)));
    let entryMarked = false;
    for (const line of out.slice(2)) {
      if (!line.trim() || line.includes('(already listed)')) continue;
      const indent = line.match(/^ */)[0];
      const body = line.slice(indent.length);
      if (!indent) entryMarked = marked.has(body.replace(/^\? /, '').split(/\s+/)[0]);
      lines.push(`  ${indent}${entryMarked && !body.startsWith('? ') ? '? ' : ''}${body}`);
    }
  }
  return { summary: null, lines };
}

function parseTreeLine(line) {
  const depth = (line.match(/^ */)[0].length) / 2;
  let rest = line.trim();
  const conditional = rest.startsWith('? ');
  if (conditional) rest = rest.slice(2);
  const skill = rest.match(/^\[skill\] (\S+)/);
  if (skill) return { depth, conditional, kind: 'skill', name: skill[1], key: `skill:${skill[1]}` };
  const file = rest.match(/^(\S+)\s+\(([\d.]+k)\)/);
  return { depth, conditional, kind: 'file', path: file[1], size: file[2], key: file[1] };
}

function display(installedPath) {
  return installedPath.replace(/^sai\//, '');
}

function nodeLabel(node) {
  if (node.kind === 'skill') return `${node.name} skill`;
  const name = display(node.path);
  const binding = name.match(/^orchestration\/workers\/bindings\/([\w-]+\.md)$/);
  if (binding) {
    const worker = BINDING_WORKERS[binding[1]];
    return `${name} (${node.size})${worker ? `<br/>binding: creates ${worker}` : '<br/>binding'}`;
  }
  const role = ROLES[name];
  return `${name} (${node.size})${role ? `<br/>${role}` : ''}`;
}

function edgeConditional(parent, child) {
  if (!parent || parent.kind !== 'file') return child.conditional;
  const text = fs.readFileSync(path.join(mirror().root, parent.path), 'utf8');
  const target = child.kind === 'skill' ? `skills/${child.name}/SKILL.md` : child.path;
  const found = fetchTool.parseDirectives(text).filter((d) => d.subpath === target);
  if (!found.length) return child.conditional && !parent.conditional;
  return found.every((d) => d.conditional);
}

function trigger(parent, child) {
  const p = parent.kind === 'file' ? display(parent.path) : parent.key;
  const c = child.kind === 'file' ? display(child.path) : `skills/${child.name}`;
  return TRIGGERS[`${p}|${c}`] || TRIGGERS[`*|${c}`] || 'on demand';
}

function linkTargets(label, page) {
  return [...new Set(PAGE_NAMES.filter(([name, target]) => target !== page && name.test(label)).map(([, t]) => t))];
}

function relLink(page, target) {
  return path.posix.relative(path.posix.dirname(page), target);
}

// Thousands of characters always loaded, and with every on-demand file, of a parsed tree.
function totals(nodes) {
  const sum = (list) => list.reduce((acc, n) => acc + Number(n.size.slice(0, -1)), 0);
  const files = nodes.filter((n) => n.kind === 'file');
  return { always: sum(files.filter((n) => !n.conditional)), all: sum(files) };
}

// The header-table value of a page's size, the same totals its Load tree states.
function sizeLine(page) {
  const { always, all } = totals(loadTree(PAGE_ROOTS[page]).lines.map(parseTreeLine));
  return `Always loaded: ${always.toFixed(1)}k; with every on-demand file: ${all.toFixed(1)}k.`;
}

// Writes the "| Size | … |" row right after the "| Kind | … |" row of the header table.
function withSizeRow(page, text) {
  const lines = text.split('\n').filter((line) => !/^\| Size \|/.test(line));
  const kind = lines.findIndex((line) => /^\| Kind \|/.test(line));
  if (kind < 0) return lines.join('\n');
  lines.splice(kind + 1, 0, `| Size | ${sizeLine(page)} |`);
  return lines.join('\n');
}

const LAZY_STYLE = 'stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px';

// The full "## Load tree" section of a page.
function loadSection(page) {
  const repoRoot = PAGE_ROOTS[page];
  const { summary, lines } = loadTree(repoRoot);
  const nodes = lines.map(parseTreeLine);
  const { always, all } = totals(nodes);

  const ids = new Map();
  nodes.forEach((n, i) => ids.set(i, `N${i}`));
  const label = (n, i) => {
    const text = nodeLabel(n);
    return i > 0 && linkTargets(text, page).length ? `🔗 ${text}` : text;
  };
  const out = ['```mermaid', 'flowchart LR'];
  out.push(`    N0["${label(nodes[0], 0)}"]`);
  const frame = (title, id, pick) => {
    const members = nodes.map((n, i) => [n, i]).filter(([n, i]) => i > 0 && pick(n));
    if (!members.length) return;
    out.push(`    subgraph ${id}["${title}"]`);
    for (const [n, i] of members) out.push(`        ${ids.get(i)}["${label(n, i)}"]`);
    out.push('    end');
  };
  frame('Always loaded', 'ALWAYS', (n) => !n.conditional);
  frame('On demand (Fetch?)', 'ONDEMAND', (n) => n.conditional);
  const stack = [];
  nodes.forEach((n, i) => {
    stack[n.depth] = i;
    if (n.depth === 0 || i === 0) return;
    const parentIndex = stack[n.depth - 1];
    const parent = nodes[parentIndex];
    if (edgeConditional(parent, n)) out.push(`    ${ids.get(parentIndex)} -.->|"${trigger(parent, n)}"| ${ids.get(i)}`);
    else out.push(`    ${ids.get(parentIndex)} --> ${ids.get(i)}`);
  });
  const lazy = nodes.map((n, i) => [n, i]).filter(([n, i]) => i > 0 && n.conditional).map(([, i]) => ids.get(i));
  if (nodes.some((n, i) => i > 0 && n.conditional)) {
    out.push(`    classDef lazy ${LAZY_STYLE}`);
    out.push(`    class ${lazy.join(',')} lazy`);
    out.push(`    style ONDEMAND ${LAZY_STYLE}`);
  }
  out.push('```');

  const targets = [...new Set(nodes.flatMap((n, i) => (i > 0 ? linkTargets(nodeLabel(n), page) : [])))].sort();
  const section = [
    '## Load tree',
    '',
    `Root: \`${repoRoot}\`, installed as \`${installed(repoRoot)}\`. Always loaded: ${always.toFixed(1)}k;`
      + ` with every on-demand file: ${all.toFixed(1)}k.`,
    '',
    'Raw `fetch.js` output:',
    '',
    '```text',
    ...(summary ? [summary] : []),
    ...lines,
    '```',
    '',
    ...out,
  ];
  if (targets.length) {
    section.push('', `> **Links:** ${targets.map((t) => `[${path.posix.basename(t, '.md')}](${relLink(page, t)})`).join(' ·\n> ')}`);
  }
  return `${section.join('\n')}\n`;
}

// --- file sizes in diagrams ----------------------------------------------------------------------------

let instructionFiles = null;

function allInstructionFiles() {
  if (instructionFiles) return instructionFiles;
  const { root } = mirror();
  const list = [];
  const walk = (dir) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (entry.name.endsWith('.md')) list.push(path.relative(root, full).split(path.sep).join('/'));
    }
  };
  walk(root);
  instructionFiles = list;
  return list;
}

// The installed file a diagram token names: a path suffix, narrowed by the word before it and the page root.
// Bare names of the artifacts a run writes into a change or the repository. A diagram that names one means
// the artifact, never the instruction file that happens to share its name (design/steps/tasks.md).
const RUNTIME_ARTIFACTS = new Set([
  'proposal.md', 'design.md', 'tasks.md', 'review.md', 'security.md', 'performance.md', 'accessibility.md',
  'document.md', 'assumptions.md', 'telemetry.md', 'deviations.md', 'overrides.md', 'findings.md',
  'selection.md', 'run-state.md', 'GLOSSARY.md', 'SAI_LEARNINGS.md',
]);

function resolveToken(token, before, page) {
  if (RUNTIME_ARTIFACTS.has(token)) return undefined;
  const wanted = installed(token.replace('{harness}/', 'claude/'));
  let candidates = allInstructionFiles().filter((f) => f === wanted || f.endsWith(`/${wanted}`));
  if (candidates.length > 1 && before) {
    const narrowed = candidates.filter((f) => f.includes(`/${before}/`));
    if (narrowed.length) candidates = narrowed;
  }
  if (candidates.length > 1) {
    const rootDir = PAGE_DIRS[page] || path.posix.dirname(installed(PAGE_ROOTS[page] || ''));
    const narrowed = candidates.filter((f) => f.startsWith(`${rootDir}/`));
    if (narrowed.length) candidates = narrowed;
  }
  if (candidates.length === 0) return undefined; // not an instruction file: a runtime artifact
  return candidates.length === 1 ? candidates[0] : null;
}

const FILE_TOKEN = /([\w{}.-]+(?:\/[\w{}.-]+)*\.md)(?: \((\d+\.\dk)\))?/g;

// Rewrites (or checks) every instruction-file name in the flow diagrams of a page so it carries its size.
// Returns { text, problems }.
function sizeFileNames(page, text) {
  const problems = [];
  const parts = text.split('```');
  for (let i = 1; i < parts.length; i += 2) {
    if (!parts[i].startsWith('mermaid')) continue;
    parts[i] = parts[i].split('\n').map((line) => line.replace(FILE_TOKEN, (whole, token, current, offset) => {
      if (token.includes('*')) return whole;
      const before = (line.slice(0, offset).match(/([\w-]+)[ /]*$/) || [])[1];
      const file = resolveToken(token, before, page);
      if (file === undefined) return token; // a runtime artifact or an unknown name: no size
      if (!file) {
        problems.push(`${page}: cannot resolve "${token}" to one instruction file`);
        return whole;
      }
      const real = fileSize(file);
      if (current !== real) problems.push(`${page}: "${token}" is ${real}, diagram says ${current || 'nothing'}`);
      return `${token} (${real})`;
    })).join('\n');
  }
  return { text: parts.join('```'), problems };
}

// --- prompt lines -------------------------------------------------------------------------------------

// Sections that never get a Prompts line: the generated Load tree and the closing link index.
const NO_PROMPTS = new Set(['## Load tree', '## Links']);
const PROMPTS_LINE = /^\*\*Prompts:\*\* /;

// Node labels of one Mermaid line: the box id and its quoted label ("id" null for a participant or a note).
const NODE_DEF = /(\w+)\s*(?:\[\[|\[\(|\(\[|\[|\(|\{|>)"([^"]*)"/g;

// The files the boxes, frames, participants, and notes of one section name, each with whether it is on demand:
// a box or frame whose border is lazy or lazysub, or a box inside a lazy frame. Edge labels are not boxes.
function sectionBoxFiles(page, lines) {
  const files = new Map(); // file -> on demand (true only when every box naming it is)
  const blocks = [];
  let current = null;
  for (const line of lines) {
    if (line.startsWith('```')) {
      if (current) { blocks.push(current); current = null; } else if (line.startsWith('```mermaid')) current = [];
      continue;
    }
    if (current) current.push(line);
  }
  const add = (text, lazy, line) => {
    for (const m of text.matchAll(FILE_TOKEN)) {
      if (!m[2] || m[1].includes('*')) continue;
      const before = (line.slice(0, line.indexOf(m[0])).match(/([\w-]+)[ /]*$/) || [])[1];
      const file = resolveToken(m[1], before, page);
      if (!file) continue;
      files.set(file, files.has(file) ? files.get(file) && lazy : lazy);
    }
  };
  for (const block of blocks) {
    const lazyIds = new Set();
    for (const line of block) {
      const cls = line.match(/^\s*class\s+([\w,]+)\s+(lazy|lazysub)\s*$/);
      if (cls) cls[1].split(',').forEach((id) => lazyIds.add(id));
      const style = line.match(/^\s*style\s+(\w+)\s+(.*)$/);
      if (style && style[2].includes('stroke:#d97706')) lazyIds.add(style[1]);
    }
    const frames = [];
    for (const line of block) {
      const frame = line.match(/^\s*subgraph\s+(\w+)\s*\["([^"]*)"\]/);
      if (frame) {
        const lazy = lazyIds.has(frame[1]) || frames.some((f) => f.lazy);
        frames.push({ id: frame[1], lazy });
        add(frame[2], lazy, line);
        continue;
      }
      if (/^\s*end\s*$/.test(line)) { frames.pop(); continue; }
      const seq = line.match(/^\s*(?:participant|actor)\s+\w+\s+as\s+(.*)$/) || line.match(/^\s*note\s+[^:]*:\s*(.*)$/i);
      if (seq) { add(seq[1], false, line); continue; }
      const inLazyFrame = frames.some((f) => f.lazy);
      for (const m of line.matchAll(NODE_DEF)) add(m[2], inLazyFrame || lazyIds.has(m[1]), line);
    }
  }
  return files;
}

// The load of the boxes of one section: always loaded (boxes with no on-demand border) and every file.
function promptsLine(files) {
  let always = 0;
  let all = 0;
  for (const [file, lazy] of files) {
    const chars = fs.readFileSync(path.join(mirror().root, file), 'utf8').length;
    all += chars;
    if (!lazy) always += chars;
  }
  return `**Prompts:** Always loaded: ${size(always)}; with every on-demand file: ${size(all)}.`;
}

// Opens every section (any heading below the title) whose own diagrams name a prompt with a "**Prompts:**" line: the sum
// of the files its boxes name, so the reader sees the cost of a section before its diagrams. Generated, never by hand.
function withPromptLines(page, text) {
  const lines = text.split('\n');
  const heads = [];
  let fence = false;
  lines.forEach((line, i) => {
    if (line.startsWith('```')) fence = !fence;
    if (!fence && /^#{2,} /.test(line)) heads.push(i);
  });
  const out = [];
  let cursor = 0;
  heads.forEach((start, k) => {
    const end = k + 1 < heads.length ? heads[k + 1] : lines.length;
    out.push(...lines.slice(cursor, start + 1));
    let body = lines.slice(start + 1, end);
    if (body[0] === '' && PROMPTS_LINE.test(body[1] || '')) body = body.slice(2);
    const files = NO_PROMPTS.has(lines[start]) ? new Map() : sectionBoxFiles(page, body);
    if (files.size) out.push('', promptsLine(files));
    out.push(...body);
    cursor = end;
  });
  if (!heads.length) return text;
  return out.join('\n');
}

// --- link marks ---------------------------------------------------------------------------------------

// "section N" in a box label points to a numbered section of the same page ("its section N" is another
// page's section, linked through that page's name).
const OWN_SECTION = /(?<!its )\bsection (\d+(?:\.\d+)?)\b/;
const BOX_LABEL = /(?<=[[({>])"([^"]*)"/g;
const NOT_A_BOX = /^\s*(subgraph|classDef|class |style )/;

// Quoted node labels of a flowchart; edge labels (|"…"|) and frame titles are not boxes.
function flowchartBoxLabels(block) {
  if (!/^\s*flowchart\b/.test(block)) return [];
  return block.split('\n').filter((line) => !NOT_A_BOX.test(line))
    .flatMap((line) => [...line.matchAll(BOX_LABEL)].map((m) => m[1]));
}

function boxLinks(label, page) {
  return linkTargets(label, page).length > 0 || OWN_SECTION.test(label);
}

// Opens with 🔗 exactly the flowchart boxes that link somewhere (README § Diagram legend).
function markLinks(page, text) {
  if (page === 'README.md') return text;
  const parts = text.split('```');
  for (let i = 1; i < parts.length; i += 2) {
    if (!/^mermaid\s*\n\s*flowchart\b/.test(parts[i])) continue;
    parts[i] = parts[i].split('\n').map((line) => (NOT_A_BOX.test(line) ? line : line.replace(BOX_LABEL, (whole, label) => {
      const marked = label.startsWith('🔗 ');
      const bare = marked ? label.slice(3) : label;
      return `"${boxLinks(bare, page) ? '🔗 ' : ''}${bare}"`;
    }))).join('\n');
  }
  return parts.join('```');
}

// --- page rewrite --------------------------------------------------------------------------------------

function sectionBounds(text, heading) {
  const lines = text.split('\n');
  let fence = false;
  let start = -1;
  let end = lines.length;
  for (let i = 0; i < lines.length; i += 1) {
    if (lines[i].startsWith('```')) fence = !fence;
    if (fence) continue;
    if (start < 0 && lines[i] === heading) start = i;
    else if (start >= 0 && /^## /.test(lines[i])) { end = i; break; }
  }
  return { lines, start, end };
}

function withLoadSection(page, text) {
  const section = loadSection(page).trimEnd().split('\n');
  const { lines, start, end } = sectionBounds(text, '## Load tree');
  if (start >= 0) return [...lines.slice(0, start), ...section, '', ...lines.slice(end)].join('\n');
  const links = sectionBounds(text, '## Links');
  if (links.start >= 0) return [...lines.slice(0, links.start), ...section, '', ...lines.slice(links.start)].join('\n');
  return `${text.trimEnd()}\n\n${section.join('\n')}\n`;
}

function render(page) {
  const original = fs.readFileSync(path.join(DIAGRAMS, page), 'utf8');
  const sized = sizeFileNames(page, original);
  const prompted = withPromptLines(page, sized.text);
  const withTree = PAGE_ROOTS[page] ? withSizeRow(page, withLoadSection(page, prompted)) : prompted;
  return { text: markLinks(page, withTree), problems: sized.problems };
}

module.exports = {
  DIAGRAMS, PAGE_NAMES, PAGE_ROOTS, ARCHITECTURE_DIR, renderedPages, OWN_SECTION, PROMPTS_LINE, NO_PROMPTS, flowchartBoxLabels, linkTargets, markLinks, loadSection, sizeFileNames, sectionBounds, render, mirror, disposeMirror,
};

if (require.main === module) {
  const write = process.argv.includes('--write');
  let problems = [];
  try {
    for (const page of renderedPages()) {
      const result = render(page);
      problems = problems.concat(result.problems.filter((p) => p.includes('cannot resolve')));
      if (write) fs.writeFileSync(path.join(DIAGRAMS, page), result.text);
    }
  } finally {
    disposeMirror();
  }
  for (const p of problems) process.stderr.write(`${p}\n`);
  process.exitCode = problems.length ? 1 : 0;
}
