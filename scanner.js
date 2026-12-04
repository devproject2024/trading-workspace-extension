// Runs in Chrome's isolated content-script world. The editor stays in an extension page.
const turnSelector = '[data-turn="user"], [data-turn="assistant"], section[data-turn-id], article[data-turn-id], [data-testid^="conversation-turn"]';
const roleSelector = '[data-message-author-role="user"], [data-message-author-role="assistant"]';
const renderedSelector = '.markdown, .user-message-bubble, [data-testid="user-message"], [data-testid="assistant-message"]';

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
  const scope = document.querySelector('main, [role="main"]') || document;
  const selector = `${turnSelector}, ${roleSelector}, [data-message-id], ${renderedSelector}`;
  const nodes = [...new Set([...scope.querySelectorAll(selector)].map(node => {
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

chrome.runtime.onMessage.addListener((message, sender, reply) => {
  if (sender.id !== chrome.runtime.id) return;
  if (message.type === 'scan') {
    scanWhenReady().then(reply, error => reply({error:error.message}));
    return true;
  }
  if (message.type === 'extract') {
    if (message.source !== location.origin + location.pathname) {
      reply({error:'The active tab changed. Refresh the chat before exporting.'});
      return;
    }
    if (message.page) {
      const main = document.querySelector('main, [role="main"]');
      const content = main && (main.textContent.trim() || main.querySelector('img, svg, canvas, iframe')) ? main : document.body;
      exportNote([{role:'page', content}], message.title, message.batchId, message.id)
        .then(value => reply({value}), error => reply({error:error.message}));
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
  return {value: {source:location.origin + location.pathname, title:document.title, messages:messages.map(({content, ...item}) => item)}};
}

const launcher = document.createElement('button');
launcher.textContent = '↗ Trading Notes';
launcher.type = 'button';
launcher.setAttribute('aria-label', 'Open Trading Notes side panel');
Object.assign(launcher.style, {position: 'fixed', right: '24px', bottom: '110px', zIndex: '2147483000', background: '#202020', color: '#fcfcfc', border: '1px solid #646464', borderRadius: '999px', padding: '10px 16px', cursor: 'pointer', font: '14px Segoe UI, sans-serif'});
launcher.addEventListener('click', () => chrome.runtime.sendMessage({type: 'openPanel'}));
document.documentElement.append(launcher);
function positionLauncher() {
  const anchor = document.querySelector('#prompt-textarea')?.closest('form')?.getBoundingClientRect();
  if (anchor?.height && anchor.height < 450) {
    launcher.style.right = Math.max(12, innerWidth - anchor.right) + 'px';
    launcher.style.bottom = Math.max(12, innerHeight - anchor.top + 10) + 'px';
  }
}
setInterval(positionLauncher, 1000);
positionLauncher();
