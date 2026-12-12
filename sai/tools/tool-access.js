#!/usr/bin/env node
'use strict';

// Evidence is supplied by the live harness, never inferred from rendered text.
function verifyAccess(required, evidence) {
  if (!Array.isArray(required) || !Array.isArray(evidence)) throw new Error('Required operations and live evidence must be arrays');
  const operations = required.map(operation => {
    if (typeof operation.action !== 'string' || typeof operation.resource !== 'string') throw new Error('Each operation requires action and resource');
    const observed = evidence.find(item => item.action === operation.action && item.resource === operation.resource);
    const status = !observed ? 'unverified'
      : observed.available === false ? 'unavailable'
      : observed.effect === 'allow' && observed.available === true ? 'allowed'
      : ['ask', 'deny'].includes(observed.effect) ? 'permission-blocked' : 'unverified';
    return { ...operation, status,
      ...(status === 'allowed' ? {} : { remediation: status === 'permission-blocked'
        ? `Enable ${operation.action} for ${operation.resource} in the selected agent's native permissions, subject to policy.`
        : status === 'unavailable' ? `Install or enable the harness integration providing ${operation.action}.`
          : `Evaluate ${operation.action} for ${operation.resource} in the live harness before claiming effective access.` }),
    };
  });
  return { verdict: operations.every(operation => operation.status === 'allowed') ? 'pass' : 'incomplete', operations };
}

function missingNotices(discards) {
  if (!Array.isArray(discards)) throw new Error('ladder_discards must be an array');
  return discards.filter(item => item.classification === 'unavailable' && item.granted === true && item.applicable === true
    && typeof item.tool === 'string' && item.tool.length > 0 && typeof item.reason === 'string'
    && typeof item.remediation === 'string' && item.remediation.trim().length > 0)
    .map(item => `> Research tool unavailable: ${item.tool} — ${item.reason}. ${item.remediation}`);
}

const usage = require('./usage');

const INPUT_FLAGS = { '--input-file': true };
const VERIFY_EXAMPLE = JSON.stringify({
  required: [{ action: 'edit', resource: 'src/app.js' }],
  evidence: [{ action: 'edit', resource: 'src/app.js', effect: 'allow', available: true }],
}, null, 2);
const NOTICES_EXAMPLE = JSON.stringify({
  ladder_discards: [{
    tool: 'codegraph',
    classification: 'unavailable',
    granted: true,
    applicable: true,
    reason: 'No index is installed for this repository.',
    remediation: 'Install the index, or continue without it.',
  }],
}, null, 2);
const USAGE = {
  subcommands: {
    verify: {
      usage: ['node sai/tools/tool-access.js verify --input-file <path>'],
      examples: ['node sai/tools/tool-access.js verify --input-file verify-input.json'],
      content: [{ invocation: 'node sai/tools/tool-access.js verify --input-file verify-input.json', text: VERIFY_EXAMPLE }],
      flags: INPUT_FLAGS,
    },
    notices: {
      usage: ['node sai/tools/tool-access.js notices --input-file <path>'],
      examples: ['node sai/tools/tool-access.js notices --input-file notices-input.json'],
      content: [{ invocation: 'node sai/tools/tool-access.js notices --input-file notices-input.json', text: NOTICES_EXAMPLE }],
      flags: INPUT_FLAGS,
    },
  },
};

/** The production request parse and payload check of one subcommand: the CLI and the help-example test share it. */
function parseRequest(subcommand, text) {
  const input = JSON.parse(text);
  if (subcommand === 'notices') return { notices: missingNotices(input.ladder_discards) };
  if (subcommand === 'verify') return verifyAccess(input.required, input.evidence);
  throw new Error(usage.error(USAGE, null, 'subcommand required'));
}

module.exports = { verifyAccess, missingNotices, parseRequest, USAGE };

if (require.main === module) {
  const guarded = usage.handle(USAGE, process.argv.slice(2));
  if (guarded !== null) process.exitCode = guarded;
  else try {
    const { extractInputFile, readInput } = require('./input-reader');
    const { argv, inputFile } = extractInputFile(process.argv.slice(2));
    const report = parseRequest(argv[0], readInput(inputFile));
    process.stdout.write(JSON.stringify(report) + '\n');
    if (report.verdict === 'incomplete') process.exitCode = 1;
  } catch (error) {
    process.stderr.write(error.message + '\n');
    process.exitCode = 2;
  }
}
