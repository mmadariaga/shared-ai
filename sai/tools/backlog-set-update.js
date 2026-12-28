'use strict';

const fs = require('node:fs');
const documents = require('./change-document');
const identity = require('./backlog-slice-identity');
const digest = value => require('./to-backlog-github').digest(value);
const receiptPath = value => require('./to-backlog-github').receiptPath(value);
const save = (file, receipt) => require('./to-backlog-github').save(file, receipt);

// Only the single-issue content adapters can write in this lane. No creation or relation operation is reachable.
function bind(provider, adapter, same = (a, b) => a === b) {
  const correspondence = value => digest({ ...value, slices: [...identity.slicesOf(value, value.parent)].map(slice => ({ ...slice, depends_on: [...slice.depends_on].sort() })).sort((a, b) => a.change_name.localeCompare(b.change_name)) });
  // Each Azure work item is published in its own description format: a Markdown one in Markdown, any other in HTML.
  const markdownItem = current => provider === 'azuredevops' && current.format === 'markdown';
  // The relations are written into the Markdown before an Azure HTML description is converted to HTML.
  function render(description, value, markdown) {
    const text = require('./backlog-set-origin').relate(description, { parent: value.parent, slices: value.slices, index: value.role === 'child' ? 1 : 0, upper: value.role === 'parent' ? value.child_of ?? null : null });
    if (markdown) return `${text}\n\n${identity.encodeMarkdown(value)}`;
    return provider === 'azuredevops' ? `${require('./azure-markdown').convert(text)}\n${identity.encodeHtml(value)}`
      : `${text}\n\n${identity.encode(value)}`;
  }
  async function query(request, io) {
    const texts = Array.isArray(request.documents) ? request.documents : [];
    let validation = documents.readSet(texts);
    if (!validation.ok) return { status: 'blocked', reason: 'invalid-dependencies', validation };
    const api = adapter();
    const parent = await api['read-update']({ reference: request.origin }, io);
    const marker = identity.decode(parent.baseline.description, parent.issue.url);
    if (!marker || marker.role !== 'parent' || marker.platform !== provider || marker.parent !== parent.issue.url) return { status: 'blocked', reason: 'unverifiable-correspondence' };
    // The marker names each part's issue, so a URL of a part on Depends on counts as its name.
    validation = documents.readSet(texts, { slices: identity.slicesOf(marker, parent.issue.url) });
    if (!validation.ok) return { status: 'blocked', reason: 'invalid-dependencies', validation };
    const names = validation.documents.map(row => row.name), previous = identity.slicesOf(marker, parent.issue.url).map(slice => slice.change_name);
    const added = names.filter(name => !previous.includes(name)), removed = previous.filter(name => !names.includes(name));
    const dependencies = validation.documents.filter(row => digest([...row.dependencies].sort()) !== digest([...(marker.slices.find(slice => slice.change_name === row.name)?.depends_on || [])].sort())).map(row => row.name);
    if (added.length || removed.length || dependencies.length) return { status: 'blocked', reason: 'composition-changed', added, removed, dependencies };
    if (typeof request.title !== 'string' || !request.title.trim() || typeof request.description !== 'string') throw new Error('Complete parent title and description required');
    const items = [];
    const inputs = [{ current: parent, title: request.title, description: request.description, marker }];
    // Resolve the complete correspondence before preparing any write, independent of document order.
    for (const slice of identity.slicesOf(marker, parent.issue.url)) {
      const current = await api['read-update']({ reference: slice.issue }, io);
      const child = identity.decode(current.baseline.description, slice.issue), upper = identity.upper(child);
      const expected = { ...marker, role: 'child', change_name: slice.change_name };
      delete expected.child_of;
      if (current.issue.url !== slice.issue || !upper || correspondence(upper) !== correspondence(expected)) throw new Error('Child correspondence is missing, ambiguous, or incompatible; no updates were written');
      if (current.repository !== parent.repository) throw new Error('Child destination differs from the parent');
      const document = validation.documents.find(row => row.name === slice.change_name);
      if (document.backlog_origin && document.backlog_origin !== slice.issue) throw new Error('Document origin conflicts with the published child correspondence; no updates were written');
      // An adopted parent keeps its own descendants and child_of; upper verifies only its place in this set.
      inputs.push({ current, title: document.title, description: document.description, marker: child });
    }
    for (const input of inputs) input.body = render(input.description, input.marker, markdownItem(input.current));
    // Every body is checked as it will be written, before any update is queued.
    const problems = require('./backlog-set-origin').bodyProblems(inputs.map(input => ({ title: input.title, description: input.body, issue: input.current.issue.url })));
    if (problems.length) return { status: 'blocked', reason: 'invalid-body', problems };
    for (const input of inputs) {
      const content = { reference: input.current.issue.url, baseline: input.current.baseline, title: input.title, description: input.body };
      const ready = await api['query-update'](content, io);
      if (!['ready', 'no_changes'].includes(ready.status)) return ready;
      const { baseline_digest, ...current } = input.current;
      items.push({ issue: current.issue, current, request: content, changed: ready.status === 'ready', state: ready.status === 'ready' ? 'pending' : 'complete', ...(ready.status === 'ready' ? { proposal: ready.proposal, confirmation: ready.confirmation } : {}) });
    }
    const proposal = { provider, operation: 'set-update', correspondence: marker, items, ...(io?.autoApprove === true ? { auto_approve: true } : {}) };
    return { status: items.some(item => item.changed) ? 'ready' : 'no_changes', proposal, confirmation: digest(proposal) };
  }
  function load(request) {
    const file = receiptPath(request.receipt), receipt = JSON.parse(fs.readFileSync(file, 'utf8'));
    if (receipt.version !== 1 || receipt.proposal?.provider !== provider || receipt.proposal.operation !== 'set-update' || !Array.isArray(receipt.proposal.items)) throw new Error('Invalid set-update receipt');
    return { file, receipt };
  }
  function report(receipt, message) {
    const items = receipt.proposal.items;
    return { status: message || items.some(item => item.state !== 'complete') ? 'partial_failure' : 'complete',
      updated: items.filter(item => item.changed && item.state === 'complete').map(item => item.issue),
      unchanged: items.filter(item => !item.changed && item.state === 'complete').map(item => item.issue),
      pending: items.filter(item => item.state !== 'complete').map(item => ({ issue: item.issue, state: item.state })),
      correspondence: receipt.proposal.correspondence, ...(message ? { message } : {}) };
  }
  async function inspect(receipt, io) {
    const errors = [];
    for (const item of receipt.proposal.items) {
      try {
        const current = await adapter()['read-update']({ reference: item.issue.url }, io);
        const fixed = value => { const { baseline, baseline_digest, ...rest } = value; return rest; };
        if (digest(fixed(current)) !== digest(fixed(item.current))) throw new Error('Issue identity, destination, visibility or actor changed; renew comparison and confirmation');
        if (current.baseline.title === item.request.title && same(item.request.description, current.baseline.description, current.format)) item.state = 'complete';
        else if (digest(current.baseline) === digest(item.request.baseline)) item.state = 'pending';
        else { item.state = 'divergent'; throw new Error('Remote content changed; renew comparison and confirmation before pending writes'); }
      } catch (error) { if (item.state !== 'divergent') item.state = 'unverified'; errors.push(error.message); }
    }
    if (errors.length) throw new Error(errors.join('; '));
  }
  async function recover(request, io) {
    const { file, receipt } = await load(request);
    try {
      await inspect(receipt, io); save(file, receipt);
      return { ...report(receipt), continuation: digest(receipt) };
    } catch (error) { return interrupted(file, receipt, error); }
  }
  function interrupted(file, receipt, error) {
    let message = error.message;
    try { save(file, receipt); } catch (saving) { message += `; recovery record could not be saved: ${saving.message}`; }
    return report(receipt, message);
  }
  async function perform(file, receipt, io) {
    try {
      // Validate the whole frontier before each write; a later edit stops all pending operations.
      for (const item of receipt.proposal.items) {
        await inspect(receipt, io); save(file, receipt);
        if (item.state === 'complete') continue;
        if (item.attempted) {
          const recovered = await adapter()['recover-update']({ receipt: item.receipt }, io);
          if (!['complete', 'pending'].includes(recovered.status)) throw new Error('Previous update outcome requires renewed comparison and confirmation');
        }
        const ready = await adapter()['query-update'](item.request, io);
        if (ready.status !== 'ready' || ready.confirmation !== item.confirmation) throw new Error('Issue changed before update; renew comparison and confirmation');
        item.receipt = `${file}.item-${receipt.proposal.items.indexOf(item)}-${item.attempts || 0}.json`;
        item.attempted = true; item.attempts = (item.attempts || 0) + 1; save(file, receipt);
        const result = await adapter().update({ ...item.request, confirmation: item.confirmation, receipt: item.receipt }, io);
        await inspect(receipt, io); save(file, receipt);
        if (item.state !== 'complete') throw new Error(result.message || 'Update did not complete; recover before continuing');
      }
      return report(receipt);
    } catch (error) { return interrupted(file, receipt, error); }
  }
  async function update(request, io) {
    let file, receipt;
    try {
      file = receiptPath(request.receipt);
      const ready = await query(request, io);
      if (ready.status !== 'ready') return ready;
      if (request.confirmation !== ready.confirmation) throw new Error('Exact combined set content and baseline confirmation required');
      receipt = { version: 1, proposal: ready.proposal };
      fs.writeFileSync(file, JSON.stringify(receipt), { flag: 'wx', mode: 0o600 });
    } catch (error) { return { status: 'failure_before_publication', message: error.message }; }
    return await perform(file, receipt, io);
  }
  async function continueUpdate(request, io) {
    const verified = await recover(request, io);
    if (verified.status === 'complete' || !verified.continuation) return verified;
    if (request.confirmation !== verified.continuation) throw new Error('Exact verified pending set-update confirmation required');
    const { file, receipt } = await load(request);
    require('./backlog-publication-retry').authorize(request, receipt, file, save);
    return await perform(file, receipt, io);
  }
  return { 'query-set-update': query, 'update-set': update, 'recover-set-update': recover, 'continue-set-update': continueUpdate };
}
module.exports = { bind };
