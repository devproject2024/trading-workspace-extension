// Chrome's MHTML snapshot can contain documents the live content script cannot read.
function archiveParts(snapshot) {
  const boundary = snapshot.match(/boundary\s*=\s*(?:"([^"]+)"|([^;\s]+))/i);
  if (!boundary) throw new Error('Chrome returned a snapshot without a MIME boundary.');
  const marker = (boundary[1] || boundary[2]).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return snapshot.split(new RegExp('(?:^|\\r?\\n)--' + marker + '(?:--)?(?:\\r?\\n|$)')).slice(1).flatMap(part => {
    const separator = /\r?\n\r?\n/.exec(part);
    if (!separator) return [];
    const headers = new Map(part.slice(0, separator.index).replace(/\r?\n[ \t]+/g, ' ').split(/\r?\n/).flatMap(line => {
      const colon = line.indexOf(':');
      return colon === -1 ? [] : [[line.slice(0, colon).toLowerCase(), line.slice(colon + 1).trim()]];
    }));
    return [{headers, body: part.slice(separator.index + separator[0].length)}];
  });
}

function archiveText(part) {
  const encoding = part.headers.get('content-transfer-encoding')?.toLowerCase();
  if (encoding === 'base64') return new TextDecoder().decode(Uint8Array.from(atob(part.body), character => character.charCodeAt(0)));
  if (encoding !== 'quoted-printable') return part.body;
  const text = part.body.replace(/=\r?\n/g, '');
  const bytes = [];
  for (let index = 0; index < text.length; index++) {
    const hex = text.slice(index + 1, index + 3);
    if (text[index] === '=' && /^[0-9a-f]{2}$/i.test(hex)) {
      bytes.push(parseInt(hex, 16));
      index += 2;
    } else bytes.push(text.charCodeAt(index));
  }
  return new TextDecoder().decode(Uint8Array.from(bytes));
}

function archivedThread(content) {
  const active = [...content.querySelectorAll('[data-app-shell-active-page="true"][data-rail-home-surface="chatgpt-thread"]')]
    .find(node => !node.closest('[hidden], [aria-hidden="true"], [inert]'));
  if (active) return active.querySelector('main, [role="main"]') || active;
  const main = [...content.querySelectorAll('main, [role="main"]')].filter(node => !node.closest('[hidden], [aria-hidden="true"], [inert]'));
  return main.find(node => node.querySelector('[data-message-author-role], [data-turn], iframe')) ||
    main.sort((a, b) => b.textContent.length - a.textContent.length)[0] || content;
}

async function archiveNote(snapshot, title, batchId, id) {
  const parts = archiveParts(snapshot.archive);
  const byAddress = new Map();
  const isHtml = part => /^text\/html\b/i.test(part?.headers.get('content-type') || '');
  for (const part of parts) {
    const address = part.headers.get('content-location');
    const contentId = part.headers.get('content-id')?.replace(/[<>]/g, '');
    if (address) byAddress.set(address, part);
    if (contentId) byAddress.set('cid:' + contentId, part);
  }
  const root = parts.find(isHtml);
  if (!root) throw new Error('Chrome’s snapshot contained no HTML document.');
  const inert = document.createElement('template');
  const documentBases = new WeakMap();
  function addressFor(node, attribute) {
    const raw = node.getAttribute(attribute);
    if (!raw) return '';
    try { return new URL(raw, documentBases.get(node.getRootNode()) || snapshot.source).href; }
    catch { return ''; }
  }
  function parse(part) {
    const template = inert.cloneNode();
    template.innerHTML = archiveText(part);
    documentBases.set(template.content, part.headers.get('content-location') || snapshot.source);
    return archivedThread(template.content);
  }
  const visited = new Set([root]);
  const output = document.implementation.createDocument(null, 'notes');
  await appendTurns(output, [{role:'page', content: parse(root)}], {
    page: true,
    remaining: 5_000_000,
    archive: {
      link: node => addressFor(node, 'href'),
      frame(node) {
        const part = byAddress.get(addressFor(node, 'src'));
        if (!part || !isHtml(part) || visited.has(part) || visited.size >= 40) return null;
        visited.add(part);
        return parse(part);
      },
      image(node) {
        const address = addressFor(node, 'src');
        if (/^data:image\/(png|jpeg);base64,/.test(address)) return address;
        const part = byAddress.get(address);
        const type = part?.headers.get('content-type')?.split(';')[0].toLowerCase();
        if (!['image/png', 'image/jpeg'].includes(type) || part.headers.get('content-transfer-encoding')?.toLowerCase() !== 'base64') return '';
        return 'data:' + type + ';base64,' + part.body.replace(/\s/g, '');
      }
    }
  });
  return finishNote(output, title, batchId, id, snapshot.source);
}
