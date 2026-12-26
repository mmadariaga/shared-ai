'use strict';

const { decodeEntities } = require('./azure-markdown');

function fault(reason, message) { return Object.assign(new Error(message), { reason }); }
const positive = value => /^[1-9][0-9]*$/.test(String(value)) && Number.isSafeInteger(Number(value));
const segment = value => typeof value === 'string' && !!value.trim() && !/[\x00-\x1f\x7f/\\]/.test(value) && !['.', '..'].includes(value);

function address(value) {
  let url;
  try { url = new URL(value); } catch { return null; }
  if (/[\x00-\x1f\x7f\\]/.test(value)) throw fault('invalid-reference', 'Malformed Azure DevOps URL');
  if (/(?:^|\/)(?:\.|%2e){1,2}(?:\/|$)/i.test(value) || /%2f|%5c/i.test(url.pathname)) throw fault('invalid-reference', 'Malformed Azure DevOps path');
  let organization, parts;
  try { parts = url.pathname.split('/').filter(Boolean).map(part => decodeURIComponent(part)); }
  catch { throw fault('invalid-reference', 'Malformed Azure DevOps path encoding'); }
  if (url.hostname.toLowerCase() === 'dev.azure.com') organization = parts.shift();
  else {
    const match = /^([a-z0-9][a-z0-9-]*)\.visualstudio\.com$/i.exec(url.hostname);
    if (!match) return null;
    organization = match[1];
    if (parts[0] === 'DefaultCollection') parts.shift();
  }
  if (url.protocol !== 'https:' || url.port || url.password || !/^[a-z0-9][a-z0-9-]*$/i.test(organization || '')) throw fault('invalid-reference', 'Use an Azure DevOps Services HTTPS link without credentials or a custom port');
  return { organization: `https://dev.azure.com/${organization}`, parts, username: url.username };
}

// The identity of the work item a relation URL names: its lowercased organization and number, whether or not
// the URL carries a project segment (GUID or name) before `/_apis/`. A URL that names no work item has none (null).
function workItemIdentity(value) {
  const match = /\/_apis\/wit\/workItems\/([1-9][0-9]*)$/i.exec(typeof value === 'string' ? value : '');
  let parsed;
  try { parsed = match && address(value); } catch { return null; }
  if (!parsed || parsed.username || !positive(match[1])) return null;
  return { organization: parsed.organization.toLowerCase(), number: Number(match[1]) };
}

function classify(value) {
  if (positive(value)) return 'match';
  try {
    const host = new URL(value).hostname.toLowerCase();
    return host === 'dev.azure.com' || /^[a-z0-9][a-z0-9-]*\.visualstudio\.com$/.test(host) ? 'match' : null;
  } catch { return null; }
}

async function execute(io, args) {
  try { return await io.run('az', args); }
  catch (error) {
    const message = error.message || '';
    const reason = error.reason === 'tool-unavailable' || /ENOENT|not recognized|not found|cannot find.*az/i.test(message) ? 'tool-unavailable'
      : /extension.*not installed|az extension add|not in the.*command group/i.test(message) ? 'extension-unavailable'
        : /az login|az devops login|authentication|credentials|token.*expired/i.test(message) ? 'authentication-failed' : 'inaccessible-item';
    throw fault(reason, `Azure DevOps read failed (${reason}). ${message}`);
  }
}

async function context(io) {
  const organizations = new Map();
  const add = (organization, project) => {
    const key = organization.toLowerCase();
    if (!organizations.has(key)) organizations.set(key, { organization, projects: new Set() });
    if (project) organizations.get(key).projects.add(project);
  };
  const defaults = await execute(io, ['devops', 'configure', '--list', '--only-show-errors']);
  const organization = /^\s*organization\s*=\s*(.+?)\s*$/im.exec(defaults)?.[1];
  const project = /^\s*project\s*=\s*(.+?)\s*$/im.exec(defaults)?.[1];
  if (organization) {
    const parsed = address(organization);
    if (!parsed || parsed.parts.length || parsed.username) throw fault('invalid-reference', 'Existing organization context is not Azure DevOps Services');
    add(parsed.organization, project);
  }
  let remotes = '';
  try { remotes = await io.run('git', ['remote', '-v']); } catch { /* No repository context is available. */ }
  for (const line of remotes.split('\n')) {
    const value = line.trim().split(/\s+/)[1];
    if (!value) continue;
    const ssh = /^(?:git@ssh\.dev\.azure\.com:v3\/|ssh:\/\/git@ssh\.dev\.azure\.com\/v3\/)([^/]+)\/([^/]+)\/[^/]+$/.exec(value);
    const parsed = ssh ? address(`https://dev.azure.com/${ssh[1]}/${ssh[2]}/_git/repository`) : address(value);
    if (parsed && parsed.parts.length === 3 && parsed.parts[1] === '_git' && segment(parsed.parts[0])) add(parsed.organization, parsed.parts[0]);
  }
  if (organizations.size !== 1) return null;
  const selected = [...organizations.values()][0];
  return { organization: selected.organization, ...(selected.projects.size === 1 ? { project: [...selected.projects][0] } : {}) };
}

// A complete work-item link names its organization and project, so reading it needs no command and no context.
function resolveLink(value) {
  const parsed = address(value);
  if (!parsed || parsed.username || parsed.parts.length !== 4 || !segment(parsed.parts[0]) || parsed.parts[1] !== '_workitems' || parsed.parts[2] !== 'edit' || !positive(parsed.parts[3]) || /\/\/{1,}/.test(new URL(value).pathname)) throw fault('invalid-reference', 'Supply a complete Azure DevOps Services project/_workitems/edit/ID link');
  const project = parsed.parts[0], number = Number(parsed.parts[3]);
  return { status: 'resolved', organization: parsed.organization, project, number, url: `${parsed.organization}/${encodeURIComponent(project)}/_workitems/edit/${number}` };
}


async function resolve(value, io) {
  if (positive(value)) {
    const selected = await context(io);
    return selected ? { status: 'resolved', ...selected, number: Number(value) }
      : { status: 'needs_input', reason: 'context-ambiguous', message: 'Supply a complete Azure DevOps work-item link; no unambiguous organization is available' };
  }
  return resolveLink(value);
}

const REPRO_STEPS = 'Microsoft.VSTS.TCM.ReproSteps';

// The field's own `multilineFieldsFormat` entry decides when the response carries it. Without that key the
// deterministic HTML detector decides, and Markdown is the answer when it is in doubt.
function descriptionFormat(multiline, key, text) {
  if (multiline && typeof multiline === 'object') return String(multiline[key]).toLowerCase() === 'markdown' ? 'markdown' : 'html';
  return require('./change-document').isHtmlDescription(text) ? 'html' : 'markdown';
}

// One tag, whose quoted attribute values may hold a >.
const tagPattern = name => new RegExp(`<${name}\\b(?:"[^"]*"|'[^']*'|[^>"'])*>`, 'gi');
const IMAGE_TAG = tagPattern('img');
const LINK_TAG = new RegExp(`(${tagPattern('a').source})([\\s\\S]*?)</a\\s*>`, 'gi');
// The markup that is empty on its own in a Markdown field; any other tag there may be literal text, such as <T>.
const EMPTY_MARKUP = /<!--[\s\S]*?-->|<\/?(?:p|div|span|br|ul|ol|li|b|strong|i|em|u|h[1-6])\b[^>]*>/gi;

function attribute(tag, name) {
  const match = new RegExp(`\\s${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s"'>]+))`, 'i').exec(tag);
  return match ? match[1] ?? match[2] ?? match[3] : '';
}

// An address as a Markdown destination: a space or a parenthesis would end it early, and a bracket would read as a tag.
const destination = url => url.trim().replace(/[\s()<>]/g, character => ({ '(': '%28', ')': '%29', '<': '%3C', '>': '%3E' })[character] || '%20');

function imagesToMarkdown(text) {
  return text.replace(IMAGE_TAG, tag => {
    const src = attribute(tag, 'src');
    return src ? `![${attribute(tag, 'alt').replace(/</g, '&lt;').replace(/>/g, '&gt;')}](${destination(src)})` : '';
  });
}

// A field has content when it holds visible text or an image; empty markup such as `<div><br></div>` holds none.
function hasContent(text, format) {
  const visible = format === 'markdown' ? text.replace(EMPTY_MARKUP, '') : imagesToMarkdown(text).replace(/<!--[\s\S]*?-->|<[^>]*>/g, '');
  return decodeEntities(visible).replace(/&nbsp;|[\s\u200b-\u200d\u2060]/gi, '') !== '';
}

// Markdown of one field for a titled description: Markdown is entity-decoded, HTML keeps its images and links
// as Markdown before the shared conversion runs.
function markdownOf(text, format) {
  if (format === 'markdown') return decodeEntities(text).trim();
  const linked = imagesToMarkdown(text).replace(LINK_TAG, (match, tag, inner) => {
    const href = attribute(tag, 'href');
    // A line break inside a link text would split the Markdown link.
    return href ? `[${inner.replace(/<\/?(?:p|div|br|h[1-6]|ul|ol|li)\b[^>]*>|\s+/gi, ' ').trim()}](${destination(href)})` : match;
  });
  // The format is already known to be HTML: the wrapper and the encoded # keep the shared detector from reading
  // text without block tags, or a line such as `# npm test`, as Markdown, which would leave its tags unconverted.
  const html = `<div>${linked.replace(/^#/gm, '&#35;')}</div>`;
  return require('./change-document').issueToMarkdown(html).replace(/\n{3,}/g, '\n\n').trim();
}

async function read(reference, io) {
  let item;
  const comments = [];
  try {
    const data = JSON.parse(await execute(io, ['boards', 'work-item', 'show', '--id', String(reference.number), '--organization', reference.organization, '--expand', 'relations', '--detect', 'false', '--output', 'json', '--only-show-errors']));
    const fields = data.fields;
    const isBug = fields?.['System.WorkItemType'] === 'Bug';
    if (data.id !== reference.number || !fields || !segment(fields['System.TeamProject']) || ['System.Title', 'System.State', 'System.WorkItemType'].some(key => typeof fields[key] !== 'string') || (fields['System.Description'] != null && typeof fields['System.Description'] !== 'string') || (isBug && fields[REPRO_STEPS] != null && typeof fields[REPRO_STEPS] !== 'string')) throw fault('retrieval-failed', 'Incomplete Azure DevOps work-item response');
    const project = fields['System.TeamProject'];
    if (reference.project && reference.project.toLowerCase() !== project.toLowerCase()) throw fault('retrieval-failed', 'Work-item project does not match the resolved project');
    const stored = fields['System.Description'] ?? '';
    const format = descriptionFormat(data.multilineFieldsFormat, 'System.Description', stored);
    const storedRepro = isBug ? (fields[REPRO_STEPS] ?? '') : '';
    const reproFormat = isBug ? descriptionFormat(data.multilineFieldsFormat, REPRO_STEPS, storedRepro) : null;
    // A Bug with Repro Steps content is titled: each field with content follows under its own title, and the
    // Description text and format stay in `description_field` for the slice marker reader.
    const titled = isBug && hasContent(storedRepro, reproFormat);
    let description, descriptionOut, missing;
    if (titled) {
      const sections = [];
      if (hasContent(stored, format)) sections.push(`## Description\n\n${markdownOf(stored, format)}`);
      sections.push(`## Repro Steps\n\n${markdownOf(storedRepro, reproFormat)}`);
      description = sections.join('\n\n');
      descriptionOut = 'markdown';
      missing = false;
    } else {
      description = format === 'markdown' ? decodeEntities(stored) : stored;
      descriptionOut = format;
      missing = isBug ? !hasContent(stored, format) : !description.trim();
      if (isBug && missing) description = '';
    }
    item = { provider: 'azuredevops', organization: reference.organization, project, number: data.id, url: `${reference.organization}/${encodeURIComponent(project)}/_workitems/edit/${data.id}`, title: fields['System.Title'], state: fields['System.State'], type: fields['System.WorkItemType'], description, description_format: descriptionOut, description_missing: missing };
    if (titled) item.description_field = { text: format === 'markdown' ? decodeEntities(stored) : stored, format };
    Object.assign(item, planningFields(data, reference));
    const seenTokens = new Set(), seenComments = new Set();
    let token, total;
    for (;;) {
      const args = ['devops', 'invoke', '--organization', item.organization, '--area', 'wit', '--resource', 'comments', '--route-parameters', `project=${project}`, `workItemId=${item.number}`, '--query-parameters', '$top=100'];
      if (token !== undefined) args.push(`continuationToken=${token}`);
      args.push('--http-method', 'GET', '--api-version', '7.1-preview', '--detect', 'false', '--output', 'json', '--only-show-errors');
      const page = JSON.parse(await execute(io, args));
      if (!Array.isArray(page.comments) || !Number.isSafeInteger(page.count) || page.count !== page.comments.length || !Number.isSafeInteger(page.totalCount) || page.totalCount < 0 || (total !== undefined && page.totalCount !== total)) throw fault('retrieval-failed', 'Incomplete or changing Azure DevOps comments response');
      total = page.totalCount;
      for (const comment of page.comments) {
        if (!positive(comment?.id) || typeof comment.text !== 'string' || (comment.workItemId !== undefined && comment.workItemId !== item.number) || seenComments.has(comment.id) || (comment.createdBy != null && typeof comment.createdBy.displayName !== 'string')) throw fault('retrieval-failed', 'Incomplete or repeated Azure DevOps comment');
        seenComments.add(comment.id);
        comments.push({ id: comment.id, body: comment.text, format: comment.format || 'html', author: comment.createdBy?.displayName ?? null, url: `${item.url}#comment-${comment.id}` });
      }
      const next = page.continuationToken;
      if (next == null || next === '') {
        if (comments.length !== total) throw fault('retrieval-failed', 'Azure DevOps comments ended before the available total');
        return { status: 'complete', item, comments };
      }
      if (!['string', 'number'].includes(typeof next) || !String(next).length || /[\x00-\x1f]/.test(String(next)) || seenTokens.has(String(next)) || !page.comments.length) throw fault('retrieval-failed', 'Invalid or repeated Azure DevOps comments continuation');
      token = String(next);
      seenTokens.add(token);
    }
  } catch (error) {
    return { status: item ? 'incomplete' : 'error', reason: error.reason || 'retrieval-failed', message: error.message, ...(item ? { item, comments } : {}) };
  }
}

function planningFields(row, reference) {
  if (row.relations != null && !Array.isArray(row.relations)) throw fault('retrieval-failed', 'Incomplete work-item relations');
  const parents = (row.relations || []).filter(link => link.rel === 'System.LinkTypes.Hierarchy-Reverse');
  if (parents.length > 1) throw fault('retrieval-failed', 'Multiple work-item parents');
  const link = parents[0], identity = link && workItemIdentity(link.url);
  if (link && (!identity || identity.organization !== reference.organization.toLowerCase())) throw fault('retrieval-failed', 'Invalid parent identity');
  const assigned = row.fields['System.AssignedTo'], iteration = row.fields['System.IterationPath'];
  if (assigned != null && (typeof assigned.id !== 'string' || !assigned.id)) throw fault('retrieval-failed', 'Incomplete Azure assignee identity');
  if (iteration != null && typeof iteration !== 'string') throw fault('retrieval-failed', 'Invalid iteration path');
  return { parent: link ? { id: identity.number, url: link.url } : null, iteration: iteration ?? null,
    assignment: assigned ? { id: assigned.id, ...(typeof assigned.displayName === 'string' ? { displayName: assigned.displayName } : {}), ...(typeof assigned.uniqueName === 'string' ? { uniqueName: assigned.uniqueName } : {}) } : null };
}

async function nativeRelations(reference, io) {
  const row = JSON.parse(await execute(io, ['boards', 'work-item', 'show', '--id', String(reference.number), '--organization', reference.organization, '--expand', 'relations', '--detect', 'false', '--output', 'json', '--only-show-errors']));
  if (row.id !== reference.number || !row.fields || !segment(row.fields['System.TeamProject']) || (reference.project && row.fields['System.TeamProject'].toLowerCase() !== reference.project.toLowerCase()) || (row.relations != null && !Array.isArray(row.relations))) throw fault('retrieval-failed', 'Incomplete work-item relations');
  const related = new Map();
  const urls = async rel => {
    const found = [];
    for (const link of (row.relations || []).filter(link => link.rel === rel)) {
      const identity = workItemIdentity(link.url);
      if (!identity || identity.organization !== reference.organization.toLowerCase()) throw fault('retrieval-failed', 'Invalid native work-item relation identity');
      const number = identity.number;
      if (!related.has(number)) {
        // Relation IDs are organization-wide; the selected item's project is not evidence.
        const item = JSON.parse(await execute(io, ['boards', 'work-item', 'show', '--id', String(number), '--organization', reference.organization, '--detect', 'false', '--output', 'json', '--only-show-errors']));
        if (item.id !== number || !item.fields || !segment(item.fields['System.TeamProject'])) throw fault('retrieval-failed', 'Related work-item project could not be verified');
        related.set(number, `${reference.organization}/${encodeURIComponent(item.fields['System.TeamProject'])}/_workitems/edit/${number}`);
      }
      found.push(related.get(number));
    }
    return found;
  };
  const parents = await urls('System.LinkTypes.Hierarchy-Reverse');
  if (parents.length > 1) throw fault('retrieval-failed', 'Multiple work-item parents');
  const assigned = row.fields['System.AssignedTo'];
  if (assigned != null && (typeof assigned.id !== 'string' || !assigned.id)) throw fault('retrieval-failed', 'Incomplete Azure assignee identity');
  return { row, ...planningFields(row, reference), parent: parents[0] || null, children: await urls('System.LinkTypes.Hierarchy-Forward'), dependencies: await urls('System.LinkTypes.Dependency-Reverse'), assignees: assigned ? [assigned.id] : [] };
}
const readSet = require('./backlog-provider-import').bind('azuredevops', async (url, io, initial) => {
  const ref = url ? await resolve(url, io) : initial, result = await read(ref, io);
  if (result.status !== 'complete') return result;
  try {
  const { row, ...relations } = await nativeRelations({ ...ref, project: result.item.project }, io);
  return { ...result, item: { ...result.item, ...relations } };
  } catch (error) { return { ...result, status: 'incomplete', reason: error.reason || 'retrieval-failed', message: error.message }; }
});
// Pure route shape of a complete work-item link (`.../_workitems/edit/N`), with no context lookup.
function issueRoute(value) {
  try { resolveLink(value); return true; } catch { return false; }
}

// The state of a blocker work item by its state category, read from its work-item type: Completed is delivered,
// Removed is closed without delivery, every other category is open. A state the type does not list is unknown.
async function issueState(url, io) {
  try {
    const reference = await resolve(url, io);
    if (reference.status !== 'resolved') throw fault('invalid-reference', 'A complete Azure DevOps work-item link is required');
    const result = await read(reference, io);
    if (!result.item) throw fault(result.reason || 'retrieval-failed', result.message || 'Azure DevOps work item could not be read');
    const { item } = result;
    const { api } = require('./azure-publication');
    const type = await api({ organization: item.organization }, 'wit', 'workitemtypes', { project: item.project, type: item.type }, io);
    const entry = (Array.isArray(type.states) ? type.states : []).find((state) => state?.name === item.state);
    if (typeof entry?.category !== 'string') throw fault('retrieval-failed', `the state ${item.state} has no category in ${item.type}`);
    if (entry.category === 'Completed') return { state: 'closed', reason: null };
    if (entry.category === 'Removed') return { state: 'closed-undelivered', reason: 'the work item was removed' };
    return { state: 'open', reason: null };
  } catch (error) {
    return { state: 'unknown', reason: error.message };
  }
}

module.exports = { classify, issueRoute, resolve, resolveLink, read, issueState, readSet, nativeRelations, address, segment, workItemIdentity };
