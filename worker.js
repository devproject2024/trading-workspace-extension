const bridge = 'http://127.0.0.1:43871';
let previousScreenshot = 0;

chrome.sidePanel.setPanelBehavior({openPanelOnActionClick: true});

async function activeTab(message) {
  const window = Number.isInteger(message.windowId) && message.windowId >= 0 ?
    {windowId: message.windowId} : {lastFocusedWindow: true};
  const [tab] = await chrome.tabs.query({active: true, ...window});
  if (!tab?.id) throw new Error('Open a ChatGPT conversation in the active tab.');
  return tab;
}

async function conversationRequest(message) {
  const tab = await activeTab(message);
  let response;
  try { response = await chrome.tabs.sendMessage(tab.id, message, {frameId: 0}); }
  catch { throw new Error('Open ChatGPT and reload the tab after updating this extension.'); }
  if (!response) throw Object.assign(new Error('The conversation reader is unavailable. Reload the ChatGPT tab and try again.'), {code:'reader_no_response'});
  if (response.error) throw Object.assign(new Error(response.error), {code: response.code || 'reader_failed'});
  return response?.value;
}

async function visibleTabImage(sender, visual) {
  const {id, windowId} = sender.tab;
  const url = sender.url;
  const stillActive = async () => {
    const [tab] = await chrome.tabs.query({active: true, windowId});
    return tab?.id === id && tab.url === url;
  };
  if (visual) await new Promise(resolve => setTimeout(resolve, Math.max(0, 550 - (Date.now() - previousScreenshot))));
  if (!await stillActive()) throw Object.assign(new Error('Keep the ChatGPT tab active during visual capture.'), {code:'visual_tab_changed'});
  previousScreenshot = Date.now();
  let switched = false;
  const trackActivation = change => { if (change.windowId === windowId && change.tabId !== id) switched = true; };
  let data;
  chrome.tabs.onActivated.addListener(trackActivation);
  try { data = await chrome.tabs.captureVisibleTab(windowId, visual ? {format:'jpeg', quality:90} : {format:'png'}); }
  catch {
    throw Object.assign(new Error('Click the Trading Workspace icon in Chrome’s toolbar on the ChatGPT tab, then try visual capture again.'), {code:'visual_permission'});
  } finally { chrome.tabs.onActivated.removeListener(trackActivation); }
  if (switched || !await stillActive()) throw Object.assign(new Error('The active tab changed. Try again with ChatGPT in front.'), {code:'visual_tab_changed'});
  return data;
}

async function captureArchive(message) {
  const tab = await activeTab(message);
  const source = new URL(tab.url || 'about:blank');
  if (source.protocol !== 'https:' || !['chatgpt.com', 'chat.openai.com'].includes(source.hostname)) {
    throw Object.assign(new Error('Switch to the ChatGPT conversation tab before capturing.'), {code:'archive_wrong_tab'});
  }
  const url = source.origin + source.pathname;
  if (message.source && message.source !== url) throw new Error('The active chat changed. Refresh before capturing.');
  for (let attempt = 0; attempt < 3; attempt++) {
    if ((await chrome.tabs.get(tab.id)).url !== tab.url) throw new Error('The active chat changed during the snapshot.');
    let snapshot;
    try { snapshot = await chrome.pageCapture.saveAsMHTML({tabId: tab.id}); }
    catch { throw Object.assign(new Error('Chrome could not snapshot this tab. Reload the ChatGPT conversation and try again.'), {code:'archive_capture_failed'}); }
    if (!snapshot || snapshot.size > 24_000_000) {
      throw Object.assign(new Error('The Chrome snapshot is empty or too large. Capture a selection or fewer messages.'), {code:'archive_size'});
    }
    try {
      const archive = await snapshot.text();
      if ((await chrome.tabs.get(tab.id)).url !== tab.url) throw new Error('The active chat changed during the snapshot.');
      return {archive, source: url};
    } catch (error) {
      if (error.name !== 'NotFoundError' && error.name !== 'NotReadableError') throw error;
    }
  }
  throw Object.assign(new Error('Chrome’s temporary snapshot could not be read. Try again or use Send entire chat to Notes.'), {code:'archive_read_failed'});
}

async function localRequest(path, method = 'GET', body, suppliedKey) {
  const key = suppliedKey ?? (await chrome.storage.local.get('pairingKey')).pairingKey;
  if (!/^[a-f0-9]{64}$/i.test(key ?? '')) throw new Error('Pair the Windows app first.');
  let response;
  try {
    response = await fetch(bridge + path, {
      method,
      headers: {Authorization: 'Bearer ' + key, 'Content-Type': 'application/json'},
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(path === '/notes' ? 30000 : 8000)
    });
  } catch {
    throw Object.assign(new Error('The Windows app did not respond. Open Trading Workspace and try again.'), {code:'bridge_unreachable'});
  }
  const failure = message => Object.assign(new Error(message), {code:'http_' + response.status});
  if (response.status === 401) throw failure('Copy the current pairing key from Windows Settings.');
  if (response.status === 413) throw failure('This capture is too large for Notes. Export fewer messages or save it as Markdown.');
  if (response.status === 404) throw failure('The destination batch is unavailable. Refresh the batch list and select it again.');
  if (!response.ok) throw failure('Windows could not save this item (' + response.status + ').');
  return response.json();
}

async function handle(message) {
  switch (message.type) {
    case 'scan': return conversationRequest(message);
    case 'extract': return conversationRequest(message);
    case 'visual': return conversationRequest(message);
    case 'archive': return captureArchive(message);
    case 'pair': {
      const batches = await localRequest('/batches', 'GET', undefined, message.key);
      await chrome.storage.local.set({pairingKey: message.key});
      return batches;
    }
    case 'batches': return localRequest('/batches');
    case 'newBatch': return localRequest('/batches', 'POST', {name: message.name});
    case 'send': return localRequest('/notes', 'POST', message.note);
    case 'print': {
      const id = crypto.randomUUID();
      await chrome.storage.session.set({['print:' + id]: message.note});
      try { await chrome.tabs.create({url: chrome.runtime.getURL('print.html#' + id)}); }
      catch (error) { await chrome.storage.session.remove('print:' + id); throw error; }
      return true;
    }
    default: throw new Error('Unknown request.');
  }
}

chrome.runtime.onMessage.addListener((message, sender, reply) => {
  if (sender.id !== chrome.runtime.id) return;
  if (message.type === 'snapshot' && sender.frameId === 0 && sender.tab && /^https:\/\/(chatgpt\.com|chat\.openai\.com)\//.test(sender.url || '')) {
    visibleTabImage(sender, message.visual === true).then(value => reply({value}), error => reply({error:error.message, code:error.code}));
    return true;
  }
  if (message.type === 'openPanel' && sender.tab?.id) {
    chrome.sidePanel.open({tabId: sender.tab.id}).then(() => reply({value: true}), error => reply({error: error.message}));
    return true;
  }
  if (sender.url !== chrome.runtime.getURL('panel.html')) return;
  handle(message).then(value => reply({value}), error => reply({error: error.message, code: error.code}));
  return true;
});
