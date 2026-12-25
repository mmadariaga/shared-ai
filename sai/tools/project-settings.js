'use strict';

// Read-only reader for the project settings files: the committed base file and
// the optional hand-created local file that overrides it key by key. It runs
// from the installed copy, so it uses only Node built-ins. No function here writes.
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const usageKit = require('./usage');

// Keep the repo-relative display path stable across platforms. `path.join`
// normalizes it when resolving the actual filesystem path below.
const SETTINGS_FILE = '.sai/settings.jsonc';
const LOCAL_SETTINGS_FILE = '.sai/settings.local.jsonc';
const BACKLOG_FIELDS = ['provider', 'repository', 'project', 'organization'];
// The code host of `/to-pr`: its own keys, because the backlog provider and the code host can differ.
const PR_FIELDS = ['provider', 'repository', 'organization', 'project'];
const nonEmptyString = value => (typeof value === 'string' && value.trim() ? null : 'must be a nonempty string');

const isKeyword = (value, keyword) => value.trim().toLowerCase() === keyword;
// Language values are free strings; the two literals reach the gates in canonical form.
const languageName = value => (isKeyword(value, 'english') ? 'English' : value.trim());

// The `warming` setting: how long an agent keeps its prompt cache warm between continuations.
// `defaults` holds one entry per role; `rules` hold entries keyed by provider, an optional model, and a role.
// The value may instead hold one block per harness (`claude`, `opencode`) with that same shape. A harness
// without a block reads the top-level `defaults`/`rules`, so an existing global value keeps applying until
// that harness is edited, and the global keys stay in the file after both blocks exist.
// An entry is `{ interval, max }` in minutes (defaults also accept `false`) or, in a rule, `enabled: false`.
const WARMING_ROLES = ['agent', 'subagent'];
const WARMING_HARNESSES = ['claude', 'opencode'];
const WARMING_BLOCK_KEYS = ['defaults', 'rules'];
const WARMING_KEYS = [...WARMING_BLOCK_KEYS, ...WARMING_HARNESSES];
const RULE_KEYS = ['provider', 'model', 'role', 'interval', 'max', 'enabled'];
const positiveNumber = value => typeof value === 'number' && Number.isFinite(value) && value > 0;
const join = (prefix, key) => (prefix ? `${prefix}.${key}` : key);

function warmingTimings(entry, label) {
  if (!positiveNumber(entry.interval) || !positiveNumber(entry.max)) return `${label} needs a positive number of minutes for interval and max`;
  return entry.max < entry.interval ? `${label} needs max to be at least interval` : null;
}

function warmingDefaultsProblem(defaults, prefix = '') {
  const label = join(prefix, 'defaults');
  if (!isObject(defaults)) return `${label} must be an object`;
  for (const [role, entry] of Object.entries(defaults)) {
    if (!WARMING_ROLES.includes(role)) return `${label}.${role} is not a role (${WARMING_ROLES.join(', ')})`;
    if (entry !== false && !isObject(entry)) return `${label}.${role} must be false or an object with interval and max`;
    if (entry !== false) { const problem = warmingTimings(entry, `${label}.${role}`); if (problem) return problem; }
  }
  return null;
}

function warmingRuleProblem(rule, index, prefix = '') {
  const label = `${join(prefix, 'rules')}[${index}]`;
  if (!isObject(rule)) return `${label} must be an object`;
  const unknown = Object.keys(rule).find(key => !RULE_KEYS.includes(key));
  if (unknown) return `${label} has the unknown key ${unknown}`;
  if (nonEmptyString(rule.provider)) return `${label}.provider must be a nonempty string`;
  if (rule.model !== undefined && nonEmptyString(rule.model)) return `${label}.model must be a nonempty string`;
  if (!WARMING_ROLES.includes(rule.role)) return `${label}.role must be one of ${WARMING_ROLES.join(', ')}`;
  if (rule.enabled !== undefined) {
    return rule.enabled === false && rule.interval === undefined && rule.max === undefined ? null : `${label} turns warming off only as enabled: false with no interval or max`;
  }
  return warmingTimings(rule, label);
}

function warmingRulesProblem(rules, prefix = '') {
  if (!Array.isArray(rules)) return `${join(prefix, 'rules')} must be a list`;
  for (const [index, rule] of rules.entries()) { const problem = warmingRuleProblem(rule, index, prefix); if (problem) return problem; }
  return null;
}

// One `{defaults, rules}` block, global or per harness.
function warmingBlockProblem(block, prefix) {
  if (!isObject(block)) return `${prefix} must be an object with defaults and rules`;
  const unknown = Object.keys(block).find(key => !WARMING_BLOCK_KEYS.includes(key));
  if (unknown) return `${prefix} has the unknown key ${unknown}`;
  if (block.defaults !== undefined) { const problem = warmingDefaultsProblem(block.defaults, prefix); if (problem) return problem; }
  if (block.rules !== undefined) { const problem = warmingRulesProblem(block.rules, prefix); if (problem) return problem; }
  return null;
}

function validateWarming(value) {
  if (!isObject(value)) return 'must be an object with defaults and rules, optionally one block per harness';
  const unknown = Object.keys(value).find(key => !WARMING_KEYS.includes(key));
  if (unknown) return `has the unknown key ${unknown}`;
  if (value.defaults !== undefined) { const problem = warmingDefaultsProblem(value.defaults); if (problem) return problem; }
  if (value.rules !== undefined) { const problem = warmingRulesProblem(value.rules); if (problem) return problem; }
  for (const harness of WARMING_HARNESSES) {
    if (value[harness] === undefined) continue;
    const problem = warmingBlockProblem(value[harness], harness);
    if (problem) return problem;
  }
  return null;
}

// The `expert.*` keys: the expert agent mode of the command that owns
// each key. `no`, `auto`, and `ask` are all real values, so a key with `askIsValue` keeps
// `ask` as its value instead of reading it as the absence marker.
const EXPERT_COMMANDS = ['explore', 'plan', 'build', 'deepReview'];
const EXPERT_MODES = ['no', 'auto', 'ask'];
const expertMode = value => (typeof value === 'string' && EXPERT_MODES.includes(value.trim().toLowerCase())
  ? null
  : 'must be no, auto, or ask');
// Splits a camel-case key into words: `deepReview` reads as `Deep review`.
const expertLabel = command => {
  const words = command.replace(/([A-Z])/g, ' $1').toLowerCase().trim();
  return words.charAt(0).toUpperCase() + words.slice(1);
};

// The model family of an Anthropic runtime id: `claude-opus-5-5` belongs to `opus`. It is derived by pattern, so a new
// model version needs no change here; an id of another shape, or another provider, has no family.
const ANTHROPIC_FAMILY = /^claude-([a-z]+)(?:-|$)/;
const modelFamily = (provider, model) => (provider === 'anthropic' && typeof model === 'string' ? ANTHROPIC_FAMILY.exec(model)?.[1] : undefined);

// The value one harness resolves: its own block when present, the top-level `defaults`/`rules` otherwise.
function harnessWarmingValue(value, harness) {
  return isObject(value) && Object.hasOwn(value, harness) ? value[harness] : value;
}

// The effective warming of one agent: the model rule, then the model-family rule, then the provider rule, then the role default; `off` when none applies.
// Rules match their provider and role exactly; a rule without `model` is the provider rule. The first matching rule wins.
function resolveWarmingValue(value, { provider, model, role, harness }) {
  const scoped = harnessWarmingValue(value, harness);
  const entries = [];
  const rules = (scoped?.rules ?? []).filter(rule => rule.provider === provider && rule.role === role);
  const modelRule = model === undefined ? undefined : rules.find(rule => rule.model === model);
  if (modelRule) entries.push(['model', modelRule]);
  const family = modelFamily(provider, model);
  const familyRule = family === undefined ? undefined : rules.find(rule => rule.model === family);
  if (familyRule) entries.push(['family', familyRule]);
  const providerRule = rules.find(rule => rule.model === undefined);
  if (providerRule) entries.push(['provider', providerRule]);
  const roleDefault = scoped?.defaults?.[role];
  if (roleDefault !== undefined) entries.push(['defaults', roleDefault]);
  const [origin, entry] = entries[0] ?? ['none', false];
  return entry === false || entry.enabled === false ? { warming: 'off', origin } : { warming: { interval: entry.interval, max: entry.max }, origin };
}

// The setting id catalogue: the single source of known ids, their validation, and
// their presentation. An entry may add `normalize`, which maps a valid value to the one
// the gates compare. `label` names a key in the post-setup menu, whose grouping is fixed in `bin/project-settings-screen.js`; `absent` is
// the text the menu shows for a key with no value, where `ask` does not fit. `askIsValue` makes `ask` a stored value of the key
// instead of the absence marker. `fallback` words what an invalid value
// leads to in its warning, for a key with no question.
const CATALOGUE = {
  warming: { validate: validateWarming, label: 'Cache warming', absent: 'off' },
  ...Object.fromEntries(BACKLOG_FIELDS.map(field => [`backlog.${field}`, {
    validate: field === 'provider'
      ? (value, { providerIds }) => nonEmptyString(value) || (providerIds && !providerIds.includes(value) ? `must be one of ${providerIds.join(', ')}` : null)
      : nonEmptyString,
    ...(field === 'provider' ? { label: 'Provider' } : {}),
  }])),
  ...Object.fromEntries(PR_FIELDS.map(field => [`pr.${field}`, {
    validate: field === 'provider'
      ? (value, { prProviderIds }) => nonEmptyString(value) || (prProviderIds && !prProviderIds.includes(value) ? `must be one of ${prProviderIds.join(', ')}` : null)
      : nonEmptyString,
    ...(field === 'provider' ? { label: 'Provider' } : {}),
  }])),
  // The answer to the publication question of `/sai-plan`, `/sai-build`, and `/sai-direct-build`; `ask` and an absent key leave the question normal. It is
  // not a destination field of `/to-pr`, so `readPr` never returns it. The Backlog and PR settings menu lists it as a three-value row.
  // A `yes` from either file is the answer; the local file wins key by key.
  'pr.publishAfterRun': {
    validate: value => (typeof value === 'string' && ['yes', 'no'].some(answer => isKeyword(value, answer)) ? null : 'must be yes, no, or ask'),
    normalize: value => value.trim().toLowerCase(),
    label: 'Auto-publish PR/MR',
  },
  // The push answer of `/sai-archive` after its archive commit; `ask` and an absent key keep the push question. `--push` on the
  // command line wins over it. The Backlog and PR settings menu lists it as a three-value row.
  'archive.pushAfterRun': {
    validate: value => (typeof value === 'string' && ['yes', 'no'].some(answer => isKeyword(value, answer)) ? null : 'must be yes, no, or ask'),
    normalize: value => value.trim().toLowerCase(),
    label: 'Push after archiving',
  },
  // The language of the PR/MR title subject and the SAI-drafted description. Like `pr.publishAfterRun`, it is not a destination
  // field of `/to-pr`, so `readPr` never returns it; `to-pr.js collect` reads it. `none` has no meaning for a request language.
  'pr.language': {
    validate: value => nonEmptyString(value) || (isKeyword(value, 'none') ? 'must name a language, not none' : null),
    normalize: languageName,
    label: 'PR/MR language',
    absent: 'English',
    fallback: 'the draft falls back to English',
  },
  // A standing publication grant: with `true` in either settings file (the local file wins key by key), `/to-pr` and `/to-backlog`
  // publish right after showing their complete proposal, with no approval question. Their tools read it themselves, bind it
  // into the confirmation token, and keep every safety refusal.
  // An absent key reads as false, and a non-boolean value is dropped with a warning that names the key.
  'publication.autoApprove': {
    validate: value => (typeof value === 'boolean' ? null : 'must be true or false'),
    label: 'Publish without human review of the PR message',
    absent: 'off',
    fallback: 'it reads as false and every publication approval is asked',
  },
  // The expert agent mode of `/sai-explore`, `/sai-plan`, and `/sai-build`.
  // A real `ask` value (`askIsValue`) makes a configured ask mode distinguishable from an
  // unset key; an absent key keeps the command's current behavior (E1, E2).
  ...Object.fromEntries(EXPERT_COMMANDS.map(command => [`expert.${command}`, {
    validate: expertMode,
    normalize: value => value.trim().toLowerCase(),
    askIsValue: true,
    label: expertLabel(command),
    absent: 'Ask me before running (default)',
    fallback: 'the command behaves as if the key were absent',
  }])),
  // An absent key reads as false.
  'experimental.changeTelemetry': {
    validate: value => (typeof value === 'boolean' ? null : 'must be true or false'),
    label: 'Telemetry',
    absent: 'off',
  },
  // The context tokens above which the GREEN worker of `/sai-build` and `/sai-deep-review` is rotated at a step's close.
  // It has no menu row. `askIsValue` lets `ask` reach the validator, so it warns like any other invalid value.
  'implement.greenHandoffTokens': {
    validate: value => (Number.isInteger(value) && value > 0 ? null : 'must be a positive integer'),
    askIsValue: true,
    fallback: 'the threshold stays at 200000 tokens',
  },
  // The context tokens above which the Plan RED worker of `/sai-plan` is rotated between two steps of `tasks.md`.
  // It has no menu row; the same rules as the GREEN threshold apply.
  'plan.redHandoffTokens': {
    validate: value => (Number.isInteger(value) && value > 0 ? null : 'must be a positive integer'),
    askIsValue: true,
    fallback: 'the threshold stays at 200000 tokens',
  },
  'explore.readyToProposeLanguage': {
    validate: value => nonEmptyString(value) || (isKeyword(value, 'none') ? 'must name a language, not none' : null),
    normalize: languageName,
    label: 'Ready to Propose language',
  },
  'explore.chatPublicLanguage': {
    validate: value => nonEmptyString(value) || (isKeyword(value, 'none') ? 'must name a language, not none' : null),
    normalize: languageName,
    label: 'Chat language',
    absent: 'follow my language',
  },
};

// Replace comments with spaces and drop trailing commas, leaving string
// contents and every character position untouched, then parse as JSON.
function parseJsonc(text) {
  const out = [];
  let comma = -1;
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (ch === '"') {
      let end = i + 1;
      while (end < text.length && text[end] !== '"') end += text[end] === '\\' ? 2 : 1;
      out.push(text.slice(i, end + 1));
      comma = -1;
      i = end;
    } else if (ch === '/' && text[i + 1] === '/') {
      while (i < text.length && text[i] !== '\n') { out.push(' '); i += 1; }
      i -= 1;
    } else if (ch === '/' && text[i + 1] === '*') {
      const end = text.indexOf('*/', i + 2);
      if (end === -1) throw new Error('Unterminated block comment');
      for (; i < end + 2; i += 1) out.push(/[\r\n]/.test(text[i]) ? text[i] : ' ');
      i -= 1;
    } else {
      if (ch === '}' || ch === ']') { if (comma !== -1) out[comma] = ' '; }
      if (!/\s/.test(ch)) comma = ch === ',' ? out.length : -1;
      out.push(ch);
    }
  }
  return JSON.parse(out.join(''));
}

function readFile(file) {
  try { return { exists: true, text: fs.readFileSync(file, 'utf8') }; }
  catch (error) { return error.code === 'ENOENT' ? { exists: false } : { exists: true, error: error.message }; }
}

const isObject = value => value !== null && typeof value === 'object' && !Array.isArray(value);

function flatten(value, prefix = '') {
  return Object.entries(value).flatMap(([key, item]) => {
    const id = prefix ? `${prefix}.${key}` : key;
    return isObject(item) && !CATALOGUE[id] ? flatten(item, id) : [[id, item]];
  });
}

// What an unusable file means for its readers, worded in the warning that names it.
const BASE_EFFECT = 'every setting asks its normal question';
const LOCAL_EFFECT = 'the local overrides are ignored and the base values apply';

// E5/E6: an unknown id or an invalid value drops only that key, with a warning.
// `present` lists every known id the file holds, whether its value is usable, `ask`, or invalid.
function validate(parsed, label, ids, effect = BASE_EFFECT) {
  const values = {};
  const warnings = [];
  const present = new Set();
  if (!isObject(parsed)) return { values, present, warnings: [`${label} must contain a JSON object; ${effect}.`] };
  for (const [id, value] of flatten(parsed)) {
    if (!CATALOGUE[id]) { warnings.push(`Unknown setting id ${id} in ${label} is ignored.`); continue; }
    present.add(id);
    if (typeof value === 'string' && isKeyword(value, 'ask') && !CATALOGUE[id].askIsValue) continue;
    const problem = CATALOGUE[id].validate(value, ids);
    if (problem) warnings.push(`Setting ${id} in ${label} ${problem}; ${CATALOGUE[id].fallback ?? 'its question stays normal'}.`);
    else values[id] = CATALOGUE[id].normalize ? CATALOGUE[id].normalize(value) : value;
  }
  return { values, present, warnings };
}

function load(file, label, parse, effect = BASE_EFFECT) {
  const read = readFile(file);
  if (read.error) return { warnings: [`Cannot read ${label}: ${read.error}; ${effect}.`] };
  try { return { parsed: parse(read.text) }; }
  catch (error) { return { warnings: [`Cannot parse ${label}: ${error.message}; ${effect}.`] }; }
}

const readable = file => readFile(file).exists;

// One settings file: { values, present, warnings }. A missing file holds nothing and warns of nothing.
function readLayer(file, label, ids, effect) {
  const empty = { values: {}, present: new Set(), warnings: [] };
  if (!readable(file)) return empty;
  const loaded = load(file, label, parseJsonc, effect);
  return loaded.parsed === undefined ? { ...empty, warnings: loaded.warnings } : validate(loaded.parsed, label, ids, effect);
}

function git(cwd, args) {
  const result = spawnSync('git', args, { cwd, encoding: 'utf8', shell: false });
  return result.error || result.status !== 0 ? null : result.stdout.trim();
}

/**
 * E9-E11: the project root that holds the settings file. The git top-level directory of the cwd;
 * the main worktree, from `git rev-parse --git-common-dir`, when a linked worktree has no file of
 * its own; the cwd outside git. A notice names a main-worktree fallback.
 */
function projectRoot(cwd = process.cwd()) {
  const top = git(cwd, ['rev-parse', '--show-toplevel']);
  if (!top) return { root: cwd, notices: [] };
  const root = path.resolve(top);
  if (readable(path.join(root, SETTINGS_FILE))) return { root, notices: [] };
  const common = git(root, ['rev-parse', '--git-common-dir']);
  const dir = common && path.resolve(root, common);
  const main = dir && path.basename(dir) === '.git' ? path.dirname(dir) : null;
  if (main && main !== root && readable(path.join(main, SETTINGS_FILE))) {
    return { root: main, notices: [`Project settings are read from the main worktree ${main}; ${root} has no ${SETTINGS_FILE}.`] };
  }
  return { root, notices: [] };
}

/**
 * Read every catalogue value: { values: {id: value}, origins: {id: base|local}, baseValues, localValues, source: setting|absent, warnings, root, notices? }.
 * `.sai/settings.local.jsonc`, beside the base file, overrides the base file key by key: a key the local file holds
 * replaces the base value even when its own value is `ask` or invalid, which leaves the question normal (except in a
 * key whose catalogue entry sets `askIsValue`, where `ask` is a value).
 * `providerIds` validates `backlog.provider`, `prProviderIds` validates `pr.provider`; `locate: false` reads the cwd itself.
 */
function readSettings({ cwd = process.cwd(), providerIds, prProviderIds, locate = true } = {}) {
  const { root, notices } = locate ? projectRoot(cwd) : { root: cwd, notices: [] };
  const note = notices.length ? { notices } : {};
  const ids = { providerIds, prProviderIds };
  const base = readLayer(path.join(root, SETTINGS_FILE), SETTINGS_FILE, ids);
  const local = readLayer(path.join(root, LOCAL_SETTINGS_FILE), LOCAL_SETTINGS_FILE, ids, LOCAL_EFFECT);
  const baseValues = { ...base.values };
  const values = { ...baseValues };
  for (const id of local.present) delete values[id];
  Object.assign(values, local.values);
  const origins = {};
  for (const id of Object.keys(values)) origins[id] = Object.hasOwn(local.values, id) ? 'local' : 'base';
  return {
    values,
    origins,
    baseValues,
    localValues: local.values,
    source: Object.keys(values).length ? 'setting' : 'absent',
    warnings: [...base.warnings, ...local.warnings],
    root,
    ...note,
  };
}

/** One setting: { value, source, warnings, notices? }. */
function get(id, options) {
  const { values, source, warnings, notices = [] } = readSettings(options);
  const value = Object.hasOwn(values, id) ? values[id] : null;
  return { value, source: value === null ? 'absent' : source, warnings, ...(notices.length ? { notices } : {}) };
}

/** The standing publication grant of `/to-pr` and `/to-backlog`: true only for a stored boolean `true`, from either file, the local file winning key by key. */
function autoApprove(options) {
  return readSettings(options).values['publication.autoApprove'] === true;
}

/**
 * The effective warming of one agent, resolved from the merged settings: { warming, origin, warnings, notices? }.
 * `warming` is `{ interval, max }` in minutes or `off`; `origin` is `model`, `family`, `provider`, `defaults`, or `none`.
 * `harness` is required: the resolver reads that harness's block, or the global value when it has none.
 * Nothing warms until the user enables it, so an absent or unusable setting resolves to `off`.
 */
function warming(query, options) {
  if (!WARMING_HARNESSES.includes(query.harness)) throw new Error(`warming needs --harness <${WARMING_HARNESSES.join('|')}>`);
  const { values, warnings, notices = [] } = readSettings(options);
  return { ...resolveWarmingValue(values.warming, query), warnings, ...(notices.length ? { notices } : {}) };
}

function readGroup(group, fields, options) {
  const { values, source, warnings, root, notices = [] } = readSettings(options);
  const config = {};
  for (const field of fields) if (Object.hasOwn(values, `${group}.${field}`)) config[field] = values[`${group}.${field}`];
  return { config, source, warnings, root, ...(notices.length ? { notices } : {}) };
}

/** The destination fields of `backlog.*`, shaped as the to-backlog `config` input. */
function readBacklog(options) {
  const { root, ...rest } = readGroup('backlog', BACKLOG_FIELDS, options);
  return rest;
}

/** The destination fields of `pr.*`, shaped as the to-pr `config` input; `providerIds` are the to-pr provider ids. */
function readPr({ providerIds, ...options } = {}) {
  return readGroup('pr', PR_FIELDS, { ...options, prProviderIds: providerIds });
}

const notice = (field, value, group = 'backlog') => `Project setting ${group}.${field}: ${value}`;

/**
 * E4: one line per configured field whose value the destination result took from
 * the settings. An explicit field wins; `addressProvider` is the provider that an
 * explicit repository address selected, which also outranks the setting.
 */
function notices(config, explicit, result, addressProvider, group = 'backlog') {
  const given = explicit || {};
  return Object.entries(config).filter(([field, value]) => {
    if (given[field] !== undefined) return false;
    if (field === 'provider') return !addressProvider && result.status !== 'unsupported' && result.provider === value;
    return result.status === 'resolved' && result[field] !== undefined;
  }).map(([field, value]) => notice(field, value, group));
}

/**
 * One line per configured field that an explicit value outranked with a different value.
 * `addressProvider` is the provider that an explicit repository address selected.
 */
function overrides(config, explicit, addressProvider, group = 'backlog') {
  const given = explicit || {};
  return Object.entries(config).flatMap(([field, value]) => {
    if (given[field] !== undefined) return given[field] === value ? [] : [`${notice(field, value, group)} is overridden by the explicit ${field} ${given[field]}`];
    if (field === 'provider' && addressProvider && addressProvider !== value) return [`${notice(field, value, group)} is overridden by the explicit repository address, which selects ${addressProvider}`];
    return [];
  });
}

/** Attach warnings and notices to a tool result; empty lists leave it unchanged. */
function report(result, { warnings = [], notices: lines = [] } = {}) {
  return { ...result, ...(warnings.length ? { warnings } : {}), ...(lines.length ? { notices: lines } : {}) };
}

/** Add warnings to a tool result that may carry its own, without repeating one. */
function addWarnings(result, extra = []) {
  const merged = [...new Set([...(result.warnings || []), ...extra])];
  return merged.length ? { ...result, warnings: merged } : result;
}

const PS = 'node sai/tools/project-settings.js';
const ONCE = { once: true };

const USAGE = {
  subcommands: {
    get: {
      usage: [`${PS} get <setting> [--json] [--cwd <root>] [--providers <id,id>] [--pr-providers <id,id>]`],
      notes: [`<setting> is one of: ${Object.keys(CATALOGUE).join(', ')}.`],
      examples: [`${PS} get ${Object.keys(CATALOGUE)[0]} --json --cwd /path/to/project`],
      flags: { '--json': false, '--cwd': ONCE, '--providers': ONCE, '--pr-providers': ONCE },
      positionals: { min: 1, max: 1, names: ['setting'], values: Object.keys(CATALOGUE) },
    },
    warming: {
      usage: [`${PS} warming --provider <provider> [--model <model>] --role <${WARMING_ROLES.join('|')}> --harness <${WARMING_HARNESSES.join('|')}> [--json] [--cwd <root>]`],
      examples: [`${PS} warming --provider anthropic --model claude-sonnet-4-5 --role ${WARMING_ROLES[0]} --harness claude --json`],
      flags: { '--provider': ONCE, '--model': ONCE, '--role': { values: WARMING_ROLES, once: true }, '--harness': { values: WARMING_HARNESSES, once: true }, '--json': false, '--cwd': ONCE },
      required: ['--provider', '--role', '--harness'],
    },
  },
};

function parseWarmingArguments(args) {
  const options = {};
  const query = {};
  for (let i = 0; i < args.length; i += 1) {
    if (args[i] === '--json') continue;
    if (args[i] === '--cwd' && args[i + 1]) options.cwd = args[i += 1];
    else if (args[i] === '--provider' && args[i + 1]) query.provider = args[i += 1];
    else if (args[i] === '--model' && args[i + 1]) query.model = args[i += 1];
    else if (args[i] === '--role' && args[i + 1]) query.role = args[i += 1];
    else if (args[i] === '--harness' && args[i + 1]) query.harness = args[i += 1];
    else throw new Error(`Unknown argument: ${args[i]}`);
  }
  if (!query.provider || !WARMING_ROLES.includes(query.role) || !WARMING_HARNESSES.includes(query.harness)) throw new Error(`Usage: node project-settings.js warming --provider <provider> [--model <model>] --role <${WARMING_ROLES.join('|')}> --harness <${WARMING_HARNESSES.join('|')}> [--json] [--cwd <root>]`);
  return { query, options };
}

function main(argv) {
  const guarded = usageKit.handle(USAGE, argv, {
    json: info => (info.help ? { usage: info.usage, ...(info.notes.length ? { notes: info.notes } : {}), examples: info.examples } : { status: 'error', message: info.cause, usage: info.usage, examples: info.examples }),
  });
  if (guarded !== null) return guarded;
  try {
    const [command, id, ...rest] = argv;
    if (command === 'warming') {
      const { query, options } = parseWarmingArguments(argv.slice(1));
      process.stdout.write(`${JSON.stringify(warming(query, options))}\n`);
      return 0;
    }
    const options = {};
    for (let i = 0; i < rest.length; i += 1) {
      if (rest[i] === '--json') continue;
      if (rest[i] === '--cwd' && rest[i + 1]) options.cwd = rest[i += 1];
      else if (rest[i] === '--providers' && rest[i + 1]) options.providerIds = rest[i += 1].split(',');
      else if (rest[i] === '--pr-providers' && rest[i + 1]) options.prProviderIds = rest[i += 1].split(',');
      else throw new Error(`Unknown argument: ${rest[i]}`);
    }
    if (command !== 'get' || !CATALOGUE[id]) throw new Error(`Usage: node project-settings.js get <${Object.keys(CATALOGUE).join('|')}> [--json] [--cwd <root>] [--providers <id,id>] [--pr-providers <id,id>]; or warming --provider <provider> [--model <model>] --role <${WARMING_ROLES.join('|')}> --harness <${WARMING_HARNESSES.join('|')}> [--json] [--cwd <root>]`);
    process.stdout.write(`${JSON.stringify(get(id, options))}\n`);
    return 0;
  } catch (error) {
    process.stdout.write(`${JSON.stringify({ status: 'error', message: error.message })}\n`);
    return 2;
  }
}

if (require.main === module) process.exitCode = main(process.argv.slice(2));
module.exports = { USAGE, CATALOGUE, SETTINGS_FILE, LOCAL_SETTINGS_FILE, WARMING_ROLES, WARMING_HARNESSES, isKeyword, parseJsonc, projectRoot, readSettings, get, autoApprove, addWarnings, warming, resolveWarmingValue, readBacklog, readPr, notices, overrides, notice, report, main };
