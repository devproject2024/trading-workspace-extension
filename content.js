const host = document.body;
document.body.style.margin = '0';
function element(tag, text, className) {
  const item = document.createElement(tag);
  if (text) item.textContent = text;
  if (className) item.className = className;
  return item;
}
function action(text, callback, className) {
  const button = element('button', text, className);
  button.type = 'button';
  button.addEventListener('click', async () => {
    try { await callback(); }
    catch (error) { setStatus(error.message); }
  });
  return button;
}
const style = new CSSStyleSheet();
style.replaceSync(`
  @font-face { font-family:Inter; src:url('fonts/Inter-Regular.ttf'); font-weight:400; }
  @font-face { font-family:Inter; src:url('fonts/Inter-SemiBold.ttf'); font-weight:600; }
  @font-face { font-family:'Bricolage Grotesque'; src:url('fonts/BricolageGrotesque-Bold.ttf'); font-weight:700; }
  body { margin: 0; position: fixed; inset: 0;
    color: #f5efff; font: 14px/1.45 "Segoe UI", system-ui, sans-serif; }
  * { box-sizing: border-box; }
  button, input, select { font: inherit; color: inherit; }
  button, select, input:not([type=checkbox]) { border: 1px solid #4a3f5f; background: #2c243d; border-radius: 9px; padding: 8px 11px; }
  button, select, input[type=checkbox] { cursor: pointer; }
  button:hover, button:focus-visible, select:focus-visible, input:focus-visible { border-color: #c3a0ff; outline: 1px solid #c3a0ff; outline-offset: 1px; }
  button:active { transform: scale(.97); }
  button:disabled { opacity: .48; cursor: default; }
  .launcher { display: none; }
  .launcher[hidden], .drawer[hidden] { display: none; }
  .drawer { position: absolute; right: 14px; top: 14px; bottom: 14px; width: min(440px, calc(100vw - 28px));
    border: 1px solid #4a3f5f; border-radius: 22px; padding: 20px; background: #211a31; pointer-events: auto;
    box-shadow: 0 12px 60px #100a1d88; display: flex; flex-direction: column; gap: 12px;
    animation: enter 250ms cubic-bezier(.16,1,.3,1) both; }
  @keyframes enter { from { opacity: 0; transform: translateX(14px); } to { opacity: 1; transform: translateX(0); } }
  @media (prefers-reduced-motion:reduce) { .drawer { animation: none; } button:active { transform: none; } }
  .row { display: flex; gap: 7px; align-items: center; flex-wrap: wrap; }
  .header { justify-content: space-between; }
  h2 { margin: 0; font-size: 23px; letter-spacing: -.4px; }
  .muted, summary, .status { color: #c9bddc; }
  label { display: grid; gap: 4px; }
  input:not([type=checkbox]), select { width: 100%; min-width: 0; }
  .grow { flex: 1; min-width: 0; }
  .messages { overflow: auto; flex: 1; min-height: 90px; padding: 3px; display: grid; align-content: start; gap: 6px; }
  .message { display: grid; grid-template-columns: 22px 65px 1fr; align-items: center; padding: 9px;
    background: #2b223b; border: 1px solid #423553; border-radius: 10px; }
  .message:has(input:checked) { border-color: #8b62c5; }
  .excerpt { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  input[type=checkbox] { accent-color: #ab80fa; }
  .status { min-height: 19px; }
  .primary { background: #ac85ee; border-color: #ac85ee; color: #211136; font-weight: 700; }
  details > .row { margin-top: 7px; }
  summary { cursor: pointer; }
`);
style.replaceSync(style.cssRules.length ? [...style.cssRules].map(rule => rule.cssText).join('\n') + `
  body { background:#f9f7f3; color:#202020; font-family:Inter,"Segoe UI",sans-serif; }
  .drawer { inset:0; width:100%; border:0; border-radius:0; background:#f9f7f3; box-shadow:none; padding:20px; }
  button, select, input:not([type=checkbox]) { color:inherit; background:#fff; border-color:#dcd9d4; border-radius:999px; min-height:40px; }
  .message { background:#fff; border-color:#dcd9d4; border-radius:10px; grid-template-columns:22px 60px 1fr; }
  .muted, summary, .status { color:#646464; }
  .primary { background:#ea2804; color:#fff; border-color:#ea2804; }
  button:hover, button:focus-visible, input:focus-visible, select:focus-visible { border-color:#202020; outline-color:#3b82f680; }
  .message:has(input:checked) { border-color:#202020; }
  input[type=checkbox] { accent-color:#202020; }
  .excerpt { white-space:normal; display:-webkit-box; -webkit-line-clamp:3; -webkit-box-orient:vertical; }
  h2 { font-family:"Bricolage Grotesque","Segoe UI",sans-serif; font-size:30px; line-height:1; }
  @media(prefers-color-scheme:dark) {
    body,.drawer { background:#1a1614; color:#fcfcfc; }
    button,select,input:not([type=checkbox]),.message { background:#2b2622; border-color:#48413c; }
    .muted,summary,.status { color:#bdb8b4; }
    .primary { background:#ea2804; }
    input[type=checkbox] { accent-color:#fcfcfc; }
    .message:has(input:checked) { border-color:#bdb8b4; }
  }
` : '');
const drawer = element('section', '', 'drawer');
drawer.setAttribute('aria-label', 'Trading Notes export');
drawer.hidden = true;
document.adoptedStyleSheets = [style];
host.append(drawer);

const header = element('div', '', 'row header');
header.append(element('h2', 'Select messages'));

const title = element('input');
title.maxLength = 200;
title.placeholder = 'Note title';
const titleLabel = element('label', 'Note title');
titleLabel.append(title);

const pairDetails = element('details');
const pairInput = element('input', '', 'grow');
pairInput.type = 'text';
pairInput.autocomplete = 'off';
pairInput.spellcheck = false;
pairInput.placeholder = 'Pairing key from Windows Settings';
pairInput.setAttribute('aria-label', 'Windows pairing key');
const pairRow = element('div', '', 'row');
pairRow.append(pairInput, action('Pair', async () => {
  try {
    setStatus('Connecting…');
    showBatches(await request('pair', {key: pairInput.value.trim()}));
    pairInput.value = '';
    pairDetails.open = false;
    setStatus('Connected to Windows.');
  } catch (error) { setStatus(error.message); }
}));
pairDetails.append(element('summary', 'Connect Windows app'), pairRow);

const batch = element('select');
const batchLabel = element('label', 'Destination batch', 'grow');
batchLabel.append(batch);
const batchRow = element('div', '', 'row');
const newBatch = element('input');
newBatch.placeholder = 'New batch name';
newBatch.setAttribute('aria-label', 'New batch name');
newBatch.maxLength = 80;
const createDetails = element('details');
const createRow = element('div', '', 'row');
createRow.append(newBatch, action('Create batch', async () => {
  const name = newBatch.value.trim();
  if (!name) { newBatch.focus(); return; }
  try {
    const created = await request('newBatch', {name});
    showBatches(await request('batches'), created.id);
    newBatch.value = '';
    createDetails.open = false;
    setStatus('Batch ready.');
  } catch (error) { setStatus(error.message); }
}));
createDetails.append(element('summary', '+ New batch'), createRow);
batchRow.append(batchLabel, action('Refresh', loadBatches));

const selection = element('div', '', 'row');
const pageMode = element('input');
pageMode.type = 'checkbox';
const pageLabel = element('label', '', 'row');
pageLabel.append(pageMode, document.createTextNode('Capture full chat page'));
const messageList = element('div', '', 'messages');
const status = element('div', '', 'status');
status.setAttribute('role', 'status');
const count = element('span', '', 'muted');
const format = element('select', '', 'grow');
format.setAttribute('aria-label', 'Export format');
for (const [value, label] of [['notes', 'Send to Notes'], ['md', 'Markdown'], ['pdf', 'PDF']]) format.add(new Option(label, value));
format.add(new Option('HTML file', 'html'));
const footer = element('div', '', 'row');
const exportButton = action('Export', runExport, 'primary');
footer.append(count, format, exportButton);
drawer.append(header, titleLabel, pairDetails, batchRow, createDetails, pageLabel, selection, messageList, status, footer);

let messages = [];
let source = '';
let retry = null;
let busy = false;
let captureMode = 'all';
let preferredBatch = 'inbox';

function setStatus(message) { status.textContent = message; }
async function request(type, values = {}) {
  const windowId = ['scan', 'extract', 'archive', 'visual', 'probe_visual'].includes(type) ? (await chrome.windows.getCurrent()).id : undefined;
  const reply = await chrome.runtime.sendMessage({type, windowId, ...values});
  if (!reply || reply.error) {
    recordDiagnostic('request_failed', {request: type, code: reply?.code || 'no_response'});
    throw Object.assign(new Error(reply?.error || 'The extension is unavailable. Reload this chat and try again.'), {code: reply?.code});
  }
  return reply.value;
}

function showBatches(items, preferred = batch.value || preferredBatch) {
  batch.replaceChildren();
  for (const item of items) batch.add(new Option(item.name, item.id));
  if (items.some(item => item.id === preferred)) batch.value = preferred;
  preferredBatch = batch.value || preferredBatch;
}
async function loadBatches() {
  try { showBatches(await request('batches')); }
  catch (error) {
    batch.replaceChildren(new Option('Connect Windows to choose a batch', ''));
    if (!drawer.hidden) setStatus(error.message);
  }
}
batch.addEventListener('change', () => {
  preferredBatch = batch.value;
  chrome.storage.local.set({preferredBatch});
});

pageMode.addEventListener('change', updateCount);
format.addEventListener('change', updateCount);

function updateCount() {
  const selected = messages.filter(message => message.check?.checked).length;
  count.textContent = pageMode.checked ? (format.value === 'notes' ? 'Visual capture' : 'Full page') : selected + '/' + messages.length;
  exportButton.disabled = busy || (!pageMode.checked && (!source || selected === 0));
}

function setSelection(mode) {
  if (mode !== 'invert') {
    captureMode = mode;
    chrome.storage.local.set({captureMode: mode});
  }
  for (const message of messages) {
    message.check.checked = mode === 'invert' ? !message.check.checked :
      mode === 'all' || (mode === 'questions' && message.role === 'user') ||
      (mode === 'answers' && message.role === 'assistant');
  }
  updateCount();
}
for (const [mode, label] of [['all', 'All'], ['questions', 'Prompts'], ['answers', 'Answers'], ['none', 'None'], ['invert', 'Invert']])
  selection.append(action(label, () => setSelection(mode)));

async function refreshMessages(keepSelection = false) {
  messageList.setAttribute('aria-busy', 'true');
  setStatus('Reading the active conversation…');
  const previous = messages;
  const oldSource = source;
  let scan;
  try { scan = await request('scan'); }
  catch (error) { source = ''; updateCount(); setStatus(error.message); return; }
  finally { messageList.removeAttribute('aria-busy'); }
  source = scan.source;
  messages = scan.messages;
  recordDiagnostic('scan_complete', {messages: messages.length, ...scan.diagnostics});
  const sameConversation = oldSource === source;
  const earlier = new Map(keepSelection && sameConversation ? previous.map(message => [message.key, message.check.checked]) : []);
  if (!sameConversation) {
    title.value = scan.title.replace(/\s*[-–]\s*ChatGPT$/, '').slice(0,200) || 'ChatGPT lesson';
    retry = null;
  }
  messageList.replaceChildren();
  for (const message of messages) {
    const label = element('label', '', 'message');
    const check = element('input');
    check.type = 'checkbox';
    check.checked = earlier.get(message.key) ?? (captureMode === 'all' ||
      captureMode === 'questions' && message.role === 'user' || captureMode === 'answers' && message.role === 'assistant');
    check.addEventListener('change', updateCount);
    message.check = check;
    const excerpt = element('span', message.text || 'Rich content', 'excerpt');
    excerpt.title = message.text.slice(0, 500);
    label.append(check, element('span', message.role === 'user' ? 'You' : 'ChatGPT', 'muted'), excerpt);
    messageList.append(label);
  }
  if (!messages.length) messageList.append(element('p', 'Turn markers unavailable. Visual capture uses the page as it appears on screen.', 'muted'));
  updateCount();
  setStatus(messages.length ? 'Found ' + messages.length + ' loaded messages. Review your selection.' : 'No individual turns detected. Send entire chat to Notes uses the rendered page.');
}
selection.append(action('Send entire chat to Notes', () => runExport({fullPage:true, destination:'notes'}), 'primary'));
selection.append(action('Refresh chat', () => refreshMessages(true)));
selection.append(action('Download full page HTML', () => runExport({fullPage:true, destination:'html'})));
selection.append(action('Export page as text', () => runExport({fullPage:true, text:true})));
selection.append(action('Capture highlighted text', () => runExport({destination:'notes', captureSelection:true})));
selection.append(action('Download log', downloadLog));

let pendingLog = Promise.resolve();
function recordDiagnostic(event, details = {}) {
  pendingLog = pendingLog.then(async () => {
    const {diagnostics = []} = await chrome.storage.local.get('diagnostics');
    const entry = {time: new Date().toISOString(), event, ...details};
    diagnostics.push(entry);
    await chrome.storage.local.set({diagnostics: diagnostics.slice(-200)});
    publishDiagnostic(entry);
  }).catch(() => {});
}

async function downloadLog() {
  await pendingLog;
  const {diagnostics = []} = await chrome.storage.local.get('diagnostics');
  const version = chrome.runtime.getManifest().version;
  const lines = [JSON.stringify({extension: 'Trading Workspace', version}), ...diagnostics.map(entry => JSON.stringify(entry))];
  const url = URL.createObjectURL(new Blob([lines.join('\n') + '\n'], {type: 'text/plain'}));
  const link = element('a');
  link.href = url;
  link.download = 'trading-workspace-diagnostics.log';
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}

async function openDrawer() {
  recordDiagnostic('panel_opened');
  const saved = await chrome.storage.local.get(['captureMode', 'preferredBatch']);
  captureMode = saved.captureMode || 'all';
  preferredBatch = saved.preferredBatch || preferredBatch;
  const sameChat = !!messages.length;
  if (!sameChat) {
    title.value = 'ChatGPT lesson';
    retry = null;
  }
  drawer.hidden = false;
  setStatus('');
  await refreshMessages(sameChat);
  await loadBatches();
}

function downloadHtml(note) {
  const xml = new DOMParser().parseFromString(note.rich, 'application/xml');
  const html = document.implementation.createHTMLDocument(note.title);
  const policy = html.createElement('meta');
  policy.httpEquiv = 'Content-Security-Policy';
  policy.content = "default-src 'none'; img-src data:; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'";
  html.head.prepend(policy);
  const styles = html.createElement('style');
  styles.textContent = 'body{max-width:860px;margin:3rem auto;padding:0 1rem;font:16px/1.6 system-ui;color:#202020}img{max-width:100%}pre,.callout{background:#f3f0e8;padding:1rem;border-radius:8px}pre{white-space:pre-wrap}td,th{border:1px solid #bbb;padding:.35rem}table{border-collapse:collapse}';
  html.head.append(styles);
  const heading = html.createElement('h1');
  heading.textContent = note.title;
  html.body.append(heading);
  // Content has already been normalized to the export allowlist by the reader.
  function appendNode(parent, node) {
    if (node.nodeType === Node.TEXT_NODE) { parent.append(node.textContent); return; }
    if (!allowed.has(node.localName)) return;
    const item = html.createElement(node.localName);
    if (node.getAttribute('data-callout') === 'true') item.className = 'callout';
    for (const name of ['href', 'src', 'alt']) {
      const value = node.getAttribute(name);
      if (value !== null && (name === 'alt' || (name === 'href' ? /^https?:\/\//i.test(value) : /^data:image\/(png|jpeg);base64,/.test(value)))) item.setAttribute(name, value);
    }
    for (const child of node.childNodes) appendNode(item, child);
    parent.append(item);
  }
  for (const child of xml.documentElement.childNodes) appendNode(html.body, child);
  const url = URL.createObjectURL(new Blob(['<!doctype html>\n', html.documentElement.outerHTML], {type:'text/html;charset=utf-8'}));
  const link = element('a');
  link.href = url;
  link.download = (note.title.replace(/[<>:"/\\|?*]/g, '-').slice(0, 120) || 'chat') + '.html';
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
  recordDiagnostic('html_downloaded');
}

async function runExport({fullPage = false, destination, captureSelection = false, text = false} = {}) {
  if (busy) return;
  if (captureSelection && !source) {
    await refreshMessages();
    if (!source) return;
  }
  const capturePage = !captureSelection && (fullPage || pageMode.checked);
  const chosenFormat = destination || format.value;
  const visual = capturePage && chosenFormat === 'notes' && !text;
  const useArchive = !visual && capturePage && (text || !messages.length || !source);
  const scan = capturePage || captureSelection ? {source, messages: []} : await request('scan');
  const live = new Map(scan.messages.map(message => [message.key, message]));
  if (source !== scan.source) {
    await refreshMessages();
    setStatus('Conversation changed. Review the selection before exporting.');
    return;
  }
  const checked = messages.filter(message => message.check.checked);
  const selected = checked.map(message => live.get(message.key)).filter(Boolean);
  if (!capturePage && !captureSelection && (!selected.length || selected.length !== checked.length)) {
    refreshMessages(true);
    setStatus('Messages changed. Review the selection and export again.');
    return;
  }
  const name = title.value.trim() || 'ChatGPT lesson';
  const fingerprint = JSON.stringify([source, capturePage, captureSelection, useArchive, visual, name, batch.value, selected.map(item => [item.key, item.text])]);
  if (retry?.fingerprint !== fingerprint) retry = {fingerprint, id: crypto.randomUUID()};
  busy = true;
  updateCount();
  setStatus(captureSelection ? 'Preparing highlighted text…' : capturePage ? 'Preparing full chat page…' : 'Preparing selected messages…');
  recordDiagnostic('export_started', {mode: captureSelection ? 'highlight' : capturePage ? 'page' : 'messages', method: visual ? 'visual' : useArchive ? 'chrome_snapshot' : 'dom', format: chosenFormat, selected: selected.length});
  let stage = 'capture';
  let note;
  try {
    if (visual) {
      setStatus('Capturing the page as shown. Keep the ChatGPT tab active.');
      note = await request('visual', {source, title:name, batchId:batch.value, id:retry.id});
      recordDiagnostic('visual_capture_complete', {images:note.images, incomplete:note.incomplete});
    } else if (useArchive) {
      setStatus('Reading Chrome’s page snapshot…');
      const snapshot = await request('archive', {source});
      note = await archiveNote(snapshot, name, batch.value, retry.id);
    } else {
      note = await request('extract', {source, page:capturePage, selection:captureSelection, keys: selected.map(item => item.key), title:name, batchId:batch.value, id:retry.id});
    }
    recordDiagnostic('capture_complete', {characters: note.rich.length});
    stage = chosenFormat;
    if (chosenFormat === 'notes') {
      if (!note.batchId) throw Object.assign(new Error('Windows has no available destination batch. Pair or refresh the batch list.'), {code:'no_batch'});
      await request('send', {note});
      recordDiagnostic('notes_saved');
      await chrome.storage.local.set({preferredBatch: note.batchId});
      retry = null;
      const outcome = note.incomplete ? 'Partial visual capture saved to ' : visual ? 'Visual capture saved to ' : 'Saved to ';
      setStatus(outcome + (batch.selectedOptions[0]?.textContent || 'Notes') + '.');
    } else if (chosenFormat === 'html') {
      downloadHtml(note);
      setStatus('HTML downloaded.');
    } else if (chosenFormat === 'pdf') {
      await request('print', {note});
      setStatus('Choose Save as PDF in Chrome’s print dialog.');
    } else {
      const parsed = new DOMParser().parseFromString(note.rich, 'application/xml');
      const content = '# ' + name + '\n\n' + markdown(parsed.documentElement) + '\n[Source chat](' + note.source + ')\n';
      const url = URL.createObjectURL(new Blob([content], {type: 'text/markdown;charset=utf-8'}));
      const link = element('a');
      link.href = url;
      link.download = (name.replace(/[<>:"/\\|?*]/g, '-').slice(0, 120) || 'lesson') + '.md';
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 30_000);
      setStatus('Markdown exported.');
    }
  } catch (error) {
    recordDiagnostic('export_failed', {stage, code: error.code || 'unclassified'});
    if ((capturePage || captureSelection) && stage === 'notes' && note) {
      downloadHtml(note);
      setStatus(error.message + ' The capture was downloaded as HTML.');
    } else setStatus(error.message);
  }
  finally { busy = false; updateCount(); }
}

openDrawer();
installDiagnostics();
