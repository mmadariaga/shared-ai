'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const explorerStepsDir = path.join(__dirname, '..', 'sai', 'commands', 'explore', 'steps');
const nucleusFile = path.join(__dirname, '..', 'sai', 'commands', 'explore', 'instructions.md');
const cardFile = path.join(__dirname, '..', 'sai', 'commands', 'explore', 'body.md');

function findFetchDirectives(filePath) {
  try {
    const content = fs.readFileSync(filePath, 'utf8');
    const fetchRegex = /Fetch\?? `?@sai\/commands\/explore\/steps\/([a-z-]+\.md)/g;
    const fetches = [];
    let match;
    while ((match = fetchRegex.exec(content)) !== null) {
      fetches.push(match[1]);
    }
    return fetches;
  } catch (err) {
    return [];
  }
}

// Files named by the explore machines' `next.follow`, read from the machine sources.
const machinesDir = path.join(__dirname, '..', 'sai-state', 'machines');
const FOLLOW_LOADED = [...new Set(
  ['explore-idea.js', 'explore-slice.js'].flatMap(machine => {
    const source = fs.readFileSync(path.join(machinesDir, machine), 'utf8');
    return [...source.matchAll(/'sai\/commands\/explore\/steps\/([a-z-]+\.md)'/g)].map(m => m[1]);
  }),
)];

// Files the explore instructions load directly, outside any machine stage.
const DIRECT_LOADED = ['review-loop.md'];

function getReachableStepFiles() {
  const reachable = new Set();
  const toProcess = new Set();
  const filesBeingProcessed = new Set();

  // Start with the nucleus and the card that dispatches explorers
  const bootFetches = [...findFetchDirectives(nucleusFile), ...findFetchDirectives(cardFile)];
  bootFetches.forEach(file => {
    if (file.startsWith('..')) {
      // This is a relative path like ../../ which shouldn't happen for steps
      return;
    }
    toProcess.add(file);
  });

  // Follow-loaded files are named by sidecar next.follow, not by nucleus Fetch.
  FOLLOW_LOADED.forEach(file => toProcess.add(file));
  DIRECT_LOADED.forEach(file => toProcess.add(file));

  // Process all reachable files
  while (toProcess.size > 0) {
    const file = [...toProcess][0];
    toProcess.delete(file);

    if (reachable.has(file) || filesBeingProcessed.has(file)) {
      continue;
    }

    filesBeingProcessed.add(file);
    const filePath = path.join(explorerStepsDir, file);

    const fetches = findFetchDirectives(filePath);
    fetches.forEach(fetchedFile => {
      if (!reachable.has(fetchedFile)) {
        toProcess.add(fetchedFile);
      }
    });

    reachable.add(file);
    filesBeingProcessed.delete(file);
  }

  return reachable;
}

function getAllStepFiles() {
  try {
    const files = fs.readdirSync(explorerStepsDir);
    return new Set(files.filter(f => f.endsWith('.md')));
  } catch (err) {
    return new Set();
  }
}

test('should have common.md reachable directly from nucleus', () => {
  const nucleusFetches = findFetchDirectives(nucleusFile);
  assert.ok(nucleusFetches.includes('common.md'),
    'common.md should be directly reachable from nucleus');
});

test('boot pack does not fetch follow-loaded step files', () => {
  const nucleusFetches = findFetchDirectives(nucleusFile);
  const commonFetches = findFetchDirectives(path.join(explorerStepsDir, 'common.md'));
  const bootFetches = new Set([...nucleusFetches, ...commonFetches]);
  // common.md is both the boot fetch and the `explore-change` stage file.
  for (const file of FOLLOW_LOADED.filter(name => name !== 'common.md')) {
    assert.ok(!bootFetches.has(file), `boot must not fetch ${file}`);
  }
});

test('common.md does not fetch nested crystallization files', () => {
  const commonFetches = findFetchDirectives(path.join(explorerStepsDir, 'common.md'));
  for (const file of [
    'slicing-assessment.md',
    'artifact-review-language-gate.md',
    'crystallization-language-gates.md',
    'crystallization-protocol.md',
  ]) {
    assert.ok(!commonFetches.includes(file), `common.md must not fetch ${file}`);
  }
});

test('loaded sibling instructions and orientation cannot bypass optional pre-route actions', () => {
  const slice = fs.readFileSync(path.join(explorerStepsDir, 'slice.md'), 'utf8');
  assert.match(slice, /authoritative shared crystallization close in `crystallization-protocol\.md`/);
  assert.match(slice, /`route-selector\.md`'s optional pre-route actions and completion gate before presenting its native route picker/);
  // Inspect the whole selector-loaded sibling closure, not just the selector itself.
  for (const file of getReachableStepFiles()) {
    const source = fs.readFileSync(path.join(explorerStepsDir, file), 'utf8');
    assert.doesNotMatch(source,
      /(?:present(?:s)?|open(?:s)?) (?:its |the selector's |the )?(?:native (?:three-option |route )?)?picker at the end of (?:that|the) same assistant turn/i,
      `${file} must not restore the block-display-turn picker requirement`);
    assert.doesNotMatch(source, /picker is the immediate action after the printed blocks/i,
      `${file} must not skip the optional actions`);
  }
  const selector = fs.readFileSync(path.join(explorerStepsDir, 'route-selector.md'), 'utf8');
  assert.match(selector, /start the optional actions after the printed documents in that same assistant turn/);
  assert.match(selector, /Present the native three-option picker \(round 3\) only after rounds 1 and 2 have finished or been skipped; the user's route answer arrives in a later turn/);
});

test('next.follow delivers optional actions and the route picker together, never at startup', () => {
  const machine = require('../sai-state/machines/explore-slice.js');
  const before = machine.project(machine.initialState);
  assert.equal(before.next.follow, 'none');
  const waiting = machine.transition(machine.initialState, { recordedList: ['proposal'] });
  assert.equal(waiting.next.follow, 'sai/commands/explore/steps/route-selector.md');
  const selector = fs.readFileSync(path.join(explorerStepsDir, 'route-selector.md'), 'utf8');
  const backlog = selector.indexOf('1. **Backlog question:**');
  const branch = selector.indexOf('2. **Branch question:**');
  const picker = selector.indexOf('\n## Native route picker');
  assert.ok(backlog >= 0 && branch > backlog && picker > branch);
  for (const startup of [nucleusFile, path.join(explorerStepsDir, 'common.md'),
    path.join(__dirname, '..', 'sai', 'commands', 'explore', 'body.md')]) {
    const source = fs.readFileSync(startup, 'utf8');
    assert.doesNotMatch(source, /Fetch `?@skills\/(?:to-backlog|new-change-branch)\/SKILL\.md/);
    assert.doesNotMatch(source, /Would you like to (?:create or update a backlog item|create and switch to a local change branch)/);
  }
  for (const intent of ['plan', 'direct-build']) {
    assert.equal(machine.transition(waiting.state, { intent }).rejected, 'ROUTE_CHOICE_REQUIRED');
  }
});

test('optional backlog wording retains backlog across languages without changing authorization', () => {
  const selector = fs.readFileSync(path.join(explorerStepsDir, 'route-selector.md'), 'utf8');
  const backlog = selector.slice(selector.indexOf('1. **Backlog question:**'), selector.indexOf('2. **Branch question:**'));
  assert.match(backlog, /Retain the word `backlog` in the question and option descriptions in every language/);
  assert.match(backlog, /¿Quieres crear o actualizar el backlog con esta propuesta\?/);
  assert.match(backlog, /Describe the two publish options as creating or updating the backlog and `skip-continue` as skipping the backlog action/);
  assert.match(selector, /Offer \*\*Yes\*\* and \*\*No\*\* in that order, with stable values `yes` and `no`, except for the backlog question/);
  assert.match(selector, /Claude Code's `AskUserQuestion`[\s\S]*opencode's `question`/);
  assert.match(selector, /Do not duplicate its rules or treat the optional Yes as a publication confirmation or base selection/);
});

test('crystallization-protocol.md fetches assessment and language gates', () => {
  const fetches = findFetchDirectives(path.join(explorerStepsDir, 'crystallization-protocol.md'));
  assert.ok(fetches.includes('slicing-assessment.md'),
    'crystallization-protocol.md should fetch slicing-assessment.md');
  assert.ok(fetches.includes('artifact-review-language-gate.md'),
    'crystallization-protocol.md should fetch artifact-review-language-gate.md');
  assert.ok(fetches.includes('crystallization-language-gates.md'),
    'crystallization-protocol.md should fetch crystallization-language-gates.md');
});

test('crystallization-protocol.md detects open decisions before loading the slicing assessment', () => {
  const protocol = fs.readFileSync(path.join(explorerStepsDir, 'crystallization-protocol.md'), 'utf8');
  const fetches = findFetchDirectives(path.join(explorerStepsDir, 'crystallization-protocol.md'));
  assert.equal(fetches[0], 'open-decisions.md', 'the open-decision step is the first fetch of the file');
  assert.ok(protocol.indexOf('open-decisions.md') < protocol.indexOf('slicing-assessment.md'),
    'detection precedes the slicing assessment load');
  assert.match(protocol, /Only when at least one exists, Fetch\? `@sai\/commands\/explore\/steps\/open-decisions\.md` and complete that step before loading anything below/);
  assert.match(protocol, /With none, continue below and show nothing about this check/);

  const slicing = fs.readFileSync(path.join(explorerStepsDir, 'slicing-assessment.md'), 'utf8');
  assert.match(slicing, /first run the open-decision reconfirmation when an open decision exists[\s\S]{0,80}then run the slicing assessment \(size and friction\)/);
  for (const file of ['common.md', 'slicing-assessment.md']) {
    assert.ok(!findFetchDirectives(path.join(explorerStepsDir, file)).includes('open-decisions.md'),
      file + ' must not fetch open-decisions.md');
  }
});

test('follow-load is driven by next.follow with no whitelist and a stop-on-failure rule', () => {
  const instructions = fs.readFileSync(nucleusFile, 'utf8');
  const policy = fs.readFileSync(path.join(__dirname, '..', 'sai', 'policies', 'stage-machine.md'), 'utf8');
  assert.match(instructions, /Fetch `@sai\/policies\/stage-machine\.md`/);
  assert.match(policy, /fetch whatever `next\.follow` names/);
  assert.match(policy, /There is no file whitelist/);
  assert.match(policy, /show the error and wait for the user/);
  assert.match(policy, /Guess no other file/);
  assert.match(policy, /never route the failure through worker Bounded/);
  assert.match(policy, /A follow-load failure or an emit error stops the run/);
  assert.match(policy, /`rejected` field[\s\S]{0,200}fetch nothing and give the\s+acknowledgement the owning command defines/);
  assert.match(policy, /conversation loaded-set already contains that path/);
  assert.match(policy, /Never parse `next\.hint` to decide whether to/);
  assert.doesNotMatch(instructions, /5\. \*\*Crystallization protocol \(single change\)\*\*/);
});

test('sidecar STAGE_FILES still name the follow-loaded step files', () => {
  const idea = fs.readFileSync(path.join(__dirname, '..', 'sai-state', 'machines', 'explore-idea.js'), 'utf8');
  const slice = fs.readFileSync(path.join(__dirname, '..', 'sai-state', 'machines', 'explore-slice.js'), 'utf8');
  assert.match(idea, /const CRYSTALLIZATION_STEP = 'sai\/commands\/explore\/steps\/crystallization-protocol\.md'/);
  assert.match(idea, /crystallize: CRYSTALLIZATION_STEP/);
  assert.match(idea, /const POC_LANE_STEP = 'sai\/commands\/explore\/steps\/poc-lane\.md'/);
  assert.match(slice, /const SLICE_STEP = 'sai\/commands\/explore\/steps\/slice\.md'/);
  assert.match(slice, /const DIRECT_BUILD_STEP = 'sai\/commands\/explore\/steps\/pipeline-direct-build\.md'/);
  assert.match(slice, /const PLAN_STEP = 'sai\/commands\/explore\/steps\/pipeline-plan-unattended\.md'/);
});

test('the POC lane is a follow-loaded conditional stage entered from the stage-1 close', () => {
  const common = fs.readFileSync(path.join(explorerStepsDir, 'common.md'), 'utf8');
  const entry = fs.readFileSync(path.join(explorerStepsDir, 'poc-entry.md'), 'utf8');
  const protocol = fs.readFileSync(path.join(explorerStepsDir, 'crystallization-protocol.md'), 'utf8');
  const lane = fs.readFileSync(path.join(explorerStepsDir, 'poc-lane.md'), 'utf8');

  // common.md keeps the compact trigger and loads the ask when it fires; poc-entry.md routes into the lane.
  assert.match(common, /\*\*POC trigger \(evaluated at the close of stage 1/);
  assert.match(common, /Fetch\? `@sai\/commands\/explore\/steps\/poc-entry\.md` and follow it before the go\/no-go/);
  assert.match(entry, /--set intent=poc-lane`/);
  assert.match(entry, /follow the returned `next\.follow` \(`poc-lane\.md`\)/);
  assert.match(entry, /Yes, run a POC before continuing/);
  assert.match(entry, /No, continue without a POC/);
  assert.ok(!findFetchDirectives(path.join(explorerStepsDir, 'common.md')).includes('poc-lane.md'),
    'poc-lane.md is follow-loaded, never nested-fetched');

  // Crystallization no longer holds any part of the lane.
  assert.doesNotMatch(protocol, /\{"intent":"poc-lane"\}/);
  assert.doesNotMatch(protocol, /crystallize-resume/);
  assert.doesNotMatch(protocol, /go\/no-go/);

  // The lane owns candidate agreement, the verdict, and the return advancement.
  assert.match(lane, /conditional stage/);
  assert.match(lane, /`C1\.\.Cn`/);
  assert.match(lane, /`<Cn> wins` or `none`/);
  assert.match(lane, /--set intent=next-step`/);
  assert.doesNotMatch(lane, /crystallize-resume/);
});

test('the late explicit lane entry is owned by poc-entry.md and routes to the same step', () => {
  const common = fs.readFileSync(path.join(explorerStepsDir, 'common.md'), 'utf8');
  const entry = fs.readFileSync(path.join(explorerStepsDir, 'poc-entry.md'), 'utf8');
  const protocol = fs.readFileSync(path.join(explorerStepsDir, 'crystallization-protocol.md'), 'utf8');
  const lane = fs.readFileSync(path.join(explorerStepsDir, 'poc-lane.md'), 'utf8');

  // The explicit gate, its emit, and its stage range live in poc-entry.md only.
  assert.match(entry, /\*\*Late explicit POC entry \(stages 2 through 4\)\.\*\*/);
  assert.match(entry, /--set intent=poc-lane-late`/);
  assert.match(entry, /follow the returned `next\.follow` \(`poc-lane\.md`\)/);
  assert.match(entry, /Nothing enters the lane automatically after stage 1/);
  assert.match(entry, /never skips, weakens, or re-opens an already agreed/);
  // common.md keeps the recognition of the token and loads the entry rules.
  assert.match(common, /the user asks for `poc-lane` in stages 2 through 4/);

  // The lane accepts both entries and always returns to stage 2.
  assert.match(lane, /--set intent=poc-lane-late`/);

  // Crystallization points at the shared gate instead of restating the emit.
  assert.doesNotMatch(protocol, /\{"intent":"poc-lane-late"\}/);
  assert.match(protocol, /Late explicit POC entry/);
});

test('should have all step files reachable through fetch chain', () => {
  const allStepFiles = getAllStepFiles();
  const reachableFiles = getReachableStepFiles();

  const unreachableFiles = Array.from(allStepFiles)
    .filter(file => !reachableFiles.has(file))
    .sort();

  assert.deepEqual(unreachableFiles, [],
    `The following step files are unreachable through the fetch chain: ${unreachableFiles.join(', ')}`
  );
});

test('should have all reachable files present in steps directory', () => {
  const allStepFiles = getAllStepFiles();
  const reachableFiles = getReachableStepFiles();

  const missingFiles = Array.from(reachableFiles)
    .filter(file => !allStepFiles.has(file))
    .sort();

  assert.deepEqual(missingFiles, [],
    `The following fetched files are missing from the steps directory: ${missingFiles.join(', ')}`
  );
});

test('each directly loaded step file is named by the explore instructions load exception', () => {
  const nucleus = fs.readFileSync(nucleusFile, 'utf8');
  for (const file of DIRECT_LOADED) {
    assert.match(nucleus, new RegExp(`The one exception is \`steps/${file.replace('.', '\\.')}\``),
      `${file} must be named by the explicit load exception`);
  }
});

test('the slice branch chain is reachable from the selector, the slice step and automatic continuation', () => {
  const read = file => fs.readFileSync(path.join(explorerStepsDir, file), 'utf8');
  const selector = read('route-selector.md');
  const chain = selector.indexOf('## Slice branch chain');
  assert.ok(chain > selector.indexOf('2. **Branch question:**') && chain < selector.indexOf('\n## Native route picker'));
  assert.match(selector, /as defined in `## Slice branch chain`/);
  assert.match(read('slice.md'), /`route-selector\.md` `## Slice branch chain`/);
  assert.match(read('pipeline-direct-build.md'), /`route-selector\.md` `## Slice branch chain`/);
  assert.match(read('route-selector.md'), /for Manual, before the handoff/);
  assert.match(selector, /When the user closes a slice with `next-slice`, tell them that `next-slice` confirms the slice is implemented and committed/);
  const machine = fs.readFileSync(path.join(machinesDir, 'explore-slice.js'), 'utf8');
  // The machine records the branch strategy of the set (`branch-strategy`), never the chain of slice branches.
  assert.doesNotMatch(machine, /slice_branches|sliceBranches/);
  assert.match(selector, /`slice_branches` and the chain live in conversation state only/);
});

test('every context-settled question lives in the file that owns it and adds no step', () => {
  const owned = {
    'route-selector.md': ['**Published state.**', '**Settled decisions notice.**', '**Omitted when the context settles it.**'],
    'review-loop.md': ['start it directly as on the token path and ask nothing'],
    'stage-selectors.md': ['is never answered with the maturity question or this selector'],
    'artifact-review-language-gate.md': ['**Explicit language statement**'],
  };
  for (const [file, markers] of Object.entries(owned)) {
    const text = fs.readFileSync(path.join(explorerStepsDir, file), 'utf8');
    for (const marker of markers) assert.ok(text.includes(marker), `${file}: ${marker}`);
  }
  const policy = fs.readFileSync(path.join(__dirname, '..', 'sai', 'policies', 'question-rounds.md'), 'utf8');
  assert.match(policy, /A no-op answer recorded from the surrounding context resolves its question/);
  assert.ok(fs.readFileSync(path.join(__dirname, '..', 'sai', 'policies', 'backlog-implementation-start.md'), 'utf8').includes('sole-self-assignee no-op keep'));
});
