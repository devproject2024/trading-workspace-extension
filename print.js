function appendSafe(parent, source) {
  if (source.nodeType === Node.TEXT_NODE) {
    parent.append(document.createTextNode(source.nodeValue));
    return;
  }
  if (!allowed.has(source.localName)) return;
  const element = document.createElement(source.localName);
  if (source.localName === 'a') {
    const href = source.getAttribute('href');
    if (/^https?:\/\//i.test(href ?? '')) element.href = href;
  }
  if (source.localName === 'img') {
    const src = source.getAttribute('src');
    if (/^data:image\/(png|jpeg);base64,/.test(src ?? '')) element.src = src;
    element.alt = source.getAttribute('alt') || '';
  }
  for (const child of source.childNodes) appendSafe(element, child);
  parent.append(element);
}

async function render() {
  const key = 'print:' + location.hash.slice(1);
  const note = (await chrome.storage.session.get(key))[key];
  const title = document.getElementById('title');
  if (!note) {
    title.textContent = 'Export expired. Export again from the chat.';
    document.getElementById('print').disabled = true;
    return;
  }
  await chrome.storage.session.remove(key);
  title.textContent = document.title = note.title;
  const parsed = new DOMParser().parseFromString(note.rich, 'application/xml');
  const content = document.getElementById('content');
  for (const child of parsed.documentElement.childNodes) appendSafe(content, child);
  if (/^https:\/\/(chatgpt\.com|chat\.openai\.com)\//.test(note.source)) document.getElementById('source').href = note.source;
  await Promise.all([...content.querySelectorAll('img')].map(image => image.decode().catch(() => {})));
  window.print();
}

document.getElementById('print').addEventListener('click', () => window.print());
render();
