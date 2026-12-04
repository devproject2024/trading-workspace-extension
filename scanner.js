// Runs in Chrome's isolated content-script world. The editor stays in an extension page.
const turnSelector = '[data-turn="user"], [data-turn="assistant"], section[data-turn-id], article[data-turn-id], [data-testid^="conversation-turn"]';
const roleSelector = '[data-message-author-role="user"], [data-message-author-role="assistant"]';
const renderedSelector = '.markdown, .user-message-bubble, [data-testid="user-message"], [data-testid="assistant-message"]';
const messageSelector = `${turnSelector}, ${roleSelector}, [data-message-id], ${renderedSelector}`;
const activeThreadSelector = '[data-app-shell-active-page="true"][data-rail-home-surface="chatgpt-thread"]';

function activeThread() {
  const shell = [...document.querySelectorAll(activeThreadSelector)]
    .find(node => !node.closest('[hidden], [aria-hidden="true"], [inert]'));
  if (!shell) return null;
  const surface = shell.querySelector('[data-app-shell-page-surface="true"]') || shell;
  return surface.querySelector('main, [role="main"]') || surface;
}

function readableThreadScopes() {
  const root = activeThread() || document;
  const scopes = [root];
  for (const scope of scopes) {
    for (const frame of scope.querySelectorAll('iframe')) {
      if (frame.closest('[hidden], [aria-hidden="true"], [inert], aside, nav')) continue;
      const frameDocument = frame.contentDocument;
      if (frameDocument?.body) scopes.push(frameDocument);
    }
  }
  return scopes;
}

function roleFor(node) {
  const role = node.getAttribute('data-message-author-role') || node.getAttribute('data-turn') || node.getAttribute('data-author-role') ||
    node.querySelector(roleSelector)?.getAttribute('data-message-author-role');
  if (role === 'user' || role === 'assistant') return role;
  const heading = node.querySelector('h5,h6,[data-message-role]')?.textContent || '';
  return /^(you said|you:|user:)/i.test((node.getAttribute('aria-label') || heading).trim()) ||
    node.matches('.user-message-bubble,[data-testid="user-message"]') ||
    node.querySelector('.user-message-bubble,[data-testid="user-message"]') ? 'user' : 'assistant';
}

function readConversation() {
  const nodes = [...new Set(readableThreadScopes().flatMap(scope => [...scope.querySelectorAll(messageSelector)]).map(node => {
    const turn = node.closest(turnSelector);
    if (turn && turn.querySelectorAll(roleSelector).length <= 1) return turn;
    return node.closest(roleSelector) || node.closest('[data-message-id]') || node;
  }))].filter(node => !node.closest('[hidden], [aria-hidden="true"], aside, nav, #prompt-textarea') &&
    !(node.matches(turnSelector) && node.querySelectorAll(roleSelector).length > 1));
  const seen = new Set();
  return nodes.flatMap((node, index) => {
    const role = roleFor(node);
    const authored = node.matches(roleSelector) ? node : node.querySelector(roleSelector);
    const root = node;
    const text = (root.innerText || root.textContent || '').trim().replace(/\s+/g, ' ');
    if (!text && !root.querySelector('img, svg, canvas, iframe, table')) return [];
    let key = authored?.getAttribute('data-message-id') || node.getAttribute('data-turn-id') || node.getAttribute('id') || node.getAttribute('data-testid') || String(index);
    if (seen.has(key)) key += ':' + index;
    seen.add(key);
    return [{key, role, content: root, text}];
  });
}

function captureSelection(message) {
  const selection = window.getSelection();
  if (!selection?.rangeCount || selection.isCollapsed) {
    throw Object.assign(new Error('Highlight the text in the ChatGPT tab, then click Capture highlighted text again.'), {code:'no_selection'});
  }
  const range = selection.getRangeAt(0);
  const ancestor = range.commonAncestorContainer;
  const container = ancestor.nodeType === Node.ELEMENT_NODE ? ancestor : ancestor.parentElement;
  if (container?.closest('input, textarea, [contenteditable="true"]')) {
    throw Object.assign(new Error('Highlight a posted message instead of text in the composer.'), {code:'composer_selection'});
  }
  const content = document.createElement('div');
  content.append(range.cloneContents());
  return exportNote([{role:'page', content}], message.title, message.batchId, message.id);
}

function conversationScroller() {
  const thread = activeThread();
  const anchor = readableThreadScopes().map(scope => scope.querySelector(messageSelector)).find(Boolean);
  const isScroller = node => node.clientHeight > 0 && node.scrollHeight > node.clientHeight + 4 &&
    /auto|scroll|overlay/.test(node.ownerDocument.defaultView.getComputedStyle(node).overflowY);
  if (anchor) {
    for (let node = anchor.parentElement; node; node = node.parentElement) {
      if (isScroller(node)) return node;
    }
    return anchor.ownerDocument.scrollingElement;
  }
  const scopes = thread ? [thread] : [...document.querySelectorAll('main, [role="main"]')];
  const candidates = scopes.flatMap(scope => [scope, ...scope.querySelectorAll('div, section')]).filter(node =>
    !node.closest('[hidden], [aria-hidden="true"], [inert], aside, nav, form') && isScroller(node));
  candidates.sort((a, b) => b.clientWidth * b.clientHeight - a.clientWidth * a.clientHeight);
  if (candidates.length) return candidates[0];
  for (let node = thread?.parentElement; node; node = node.parentElement) if (isScroller(node)) return node;
  return document.scrollingElement;
}

async function captureConversation(message) {
  const source = location.origin + location.pathname;
  const scroller = conversationScroller();
  const originalTop = scroller?.scrollTop;
  const originalAnchor = scroller?.style.getPropertyValue('overflow-anchor');
  const originalPriority = scroller?.style.getPropertyPriority('overflow-anchor');
  const collect = async () => {
    const turns = new Set();
    const doc = document.implementation.createDocument(null, 'notes');
    const budget = {remaining: 5_000_000, page: false};
    // Snapshot each mounted turn before a virtualized list can detach it.
    const remember = async () => {
      for (const turn of readConversation()) {
        const stable = turn.content.getAttribute('data-turn-id') ||
          turn.content.getAttribute('data-message-id') ||
          turn.content.querySelector('[data-message-id]')?.getAttribute('data-message-id');
        const identity = stable ? turn.role + ':' + stable : turn.role + ':' + turn.text + ':' + turn.key;
        if (turns.has(identity)) continue;
        turns.add(identity);
        await appendTurns(doc, [turn], budget);
      }
    };
    if (scroller && scroller.scrollHeight > scroller.clientHeight + 4) {
      scroller.scrollTo({top: 0, behavior: 'instant'});
      await new Promise(resolve => setTimeout(resolve, 350));
      // Older turns can be prepended after the first scroll to the top.
      for (let attempt = 0; attempt < 4 && scroller.scrollTop > 4; attempt++) {
        scroller.scrollTo({top: 0, behavior: 'instant'});
        await new Promise(resolve => setTimeout(resolve, 350));
      }
      for (let step = 0; step < 150; step++) {
        if (source !== location.origin + location.pathname) throw new Error('The conversation changed during capture.');
        await remember();
        if (scroller.scrollTop + scroller.clientHeight >= scroller.scrollHeight - 4) break;
        const before = scroller.scrollTop;
        scroller.scrollTo({top: before + Math.max(100, scroller.clientHeight * 0.8), behavior: 'instant'});
        await new Promise(resolve => setTimeout(resolve, 100));
        if (scroller.scrollTop === before) break;
        if (step === 149) throw new Error('The chat exceeded the scroll capture limit. Export it in sections.');
      }
    } else await remember();
    if (turns.size) return finishNote(doc, message.title, message.batchId, message.id);
    const thread = activeThread();
    const main = document.querySelector('main, [role="main"]');
    const content = thread || (main && (main.textContent.trim() || main.querySelector('img, svg, canvas, iframe')) ? main : document.body);
    return exportNote([{role:'page', content}], message.title, message.batchId, message.id);
  };
  try {
    scroller?.style.setProperty('overflow-anchor', 'none', 'important');
    const note = await collect();
    if (source !== location.origin + location.pathname) throw new Error('The conversation changed during capture.');
    return note;
  } finally {
    if (scroller) {
      if (source === location.origin + location.pathname) scroller.scrollTo({top: originalTop, behavior: 'instant'});
      if (originalAnchor) scroller.style.setProperty('overflow-anchor', originalAnchor, originalPriority);
      else scroller.style.removeProperty('overflow-anchor');
    }
  }
}

chrome.runtime.onMessage.addListener((message, sender, reply) => {
  if (sender.id !== chrome.runtime.id) return;
  if (message.type === 'scan') {
    scanWhenReady().then(reply, error => reply({error:error.message}));
    return true;
  }
  if (message.type === 'visual') {
    captureVisualPage(message).then(value => reply({value}), error => reply({error:error.message, code:error.code}));
    return true;
  }
  if (message.type === 'extract') {
    if (message.source !== location.origin + location.pathname) {
      reply({error:'The active tab changed. Refresh the chat before exporting.'});
      return;
    }
    if (message.page || message.selection) {
      Promise.resolve().then(() => message.selection ? captureSelection(message) : captureConversation(message))
        .then(value => reply({value}), error => reply({error:error.message, code:error.code}));
      return true;
    }
    const selected = new Set(message.keys);
    const messages = readConversation().filter(item => selected.has(item.key));
    if (messages.length !== selected.size) { reply({error: 'Conversation changed. Refresh and review the selected messages.'}); return; }
    exportNote(messages, message.title, message.batchId, message.id).then(value => reply({value}), error => reply({error: error.message}));
    return true;
  }
});

async function scanWhenReady() {
  let messages = readConversation();
  // ChatGPT can mount the turn list after the side panel has already opened.
  for (let attempt = 0; !messages.length && attempt < 4; attempt++) {
    await new Promise(resolve => setTimeout(resolve, 250));
    messages = readConversation();
  }
  const landmarks = [...document.querySelectorAll('main, [role="main"]')];
  const diagnostics = {
    route: /^\/(?:g\/[^/]+\/)?c\//.test(location.pathname) ? 'conversation' : location.pathname.startsWith('/share/') ? 'shared' : 'other',
    ready: document.readyState,
    visible: document.visibilityState,
    landmarks: landmarks.length,
    activeThread: Boolean(activeThread()),
    readableFrames: readableThreadScopes().length - 1,
    candidatesInLandmarks: [...document.querySelectorAll(messageSelector)].filter(node => node.closest('main, [role="main"]')).length,
    turnMarkers: document.querySelectorAll(turnSelector).length,
    roleMarkers: document.querySelectorAll(roleSelector).length,
    renderedBlocks: document.querySelectorAll(renderedSelector).length,
    frames: document.querySelectorAll('iframe').length,
    composer: Boolean(document.querySelector('#prompt-textarea'))
  };
  return {value: {source:location.origin + location.pathname, title:document.title, diagnostics, messages:messages.map(({content, ...item}) => item)}};
}

const launcher = document.createElement('button');
launcher.textContent = '↗ Trading Notes';
launcher.type = 'button';
launcher.setAttribute('aria-label', 'Open Trading Notes side panel');
Object.assign(launcher.style, {position: 'fixed', right: '24px', bottom: '110px', zIndex: '2147483000', background: '#202020', color: '#fcfcfc', border: '1px solid #646464', borderRadius: '999px', padding: '10px 16px', cursor: 'pointer', font: '14px Segoe UI, sans-serif'});
launcher.addEventListener('click', () => chrome.runtime.sendMessage({type: 'openPanel'}));
if (chrome.runtime.getManifest().name !== 'Trading Workspace Diagnostics') document.documentElement.append(launcher);
function positionLauncher() {
  const anchor = document.querySelector('#prompt-textarea')?.closest('form')?.getBoundingClientRect();
  if (anchor?.height && anchor.height < 450) {
    launcher.style.right = Math.max(12, innerWidth - anchor.right) + 'px';
    launcher.style.bottom = Math.max(12, innerHeight - anchor.top + 10) + 'px';
  }
}
setInterval(positionLauncher, 1000);
positionLauncher();
