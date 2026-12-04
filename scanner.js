// Runs in Chrome's isolated content-script world. The editor stays in an extension page.
function readConversation() {
  const explicit = [...document.querySelectorAll('[data-message-author-role="user"], [data-message-author-role="assistant"]')];
  const candidates = explicit.length ? explicit : [...document.querySelectorAll('article[data-testid^="conversation-turn"], [data-testid^="conversation-turn-"]')];
  const seen = new Set();
  return candidates.filter(node => !candidates.some(other => other !== node && other.contains(node))).flatMap((node, index) => {
    const role = node.getAttribute('data-message-author-role') || node.querySelector('[data-message-author-role]')?.getAttribute('data-message-author-role') ||
      (/you said/i.test(node.getAttribute('aria-label') || node.querySelector('h5,h6')?.textContent || '') ? 'user' : 'assistant');
    const root = role === 'user' ? node.querySelector('.whitespace-pre-wrap') || node : node;
    const key = node.getAttribute('data-message-id') || node.closest('[data-turn-id]')?.getAttribute('data-turn-id') || node.getAttribute('data-testid') || String(index);
    if (seen.has(key)) return [];
    seen.add(key);
    return [{key, role, content: root, text: (root.innerText || root.textContent || '').trim().replace(/\s+/g, ' ')}];
  });
}

chrome.runtime.onMessage.addListener((message, sender, reply) => {
  if (sender.id !== chrome.runtime.id) return;
  if (message.type === 'scan') {
    reply({value: readConversation().map(({content, ...item}) => ({...item, source:location.origin + location.pathname, title:document.title}))});
  }
  if (message.type === 'extract') {
    const selected = new Set(message.keys);
    const messages = readConversation().filter(item => selected.has(item.key));
    if (messages.length !== selected.size) { reply({error: 'Conversation changed. Refresh and review the selected messages.'}); return; }
    exportNote(messages, message.title, message.batchId, message.id).then(value => reply({value}), error => reply({error: error.message}));
    return true;
  }
});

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
