const allowed = new Set('article section div p h1 h2 h3 h4 h5 h6 strong b i em u s del code pre ul ol li table thead tbody tfoot tr td th blockquote a img br hr span figure figcaption'.split(' '));
const ignored = new Set('button script style textarea input select option nav footer template noscript'.split(' '));

function webLink(value) {
  try {
    const url = new URL(value, location.href);
    return ['http:', 'https:'].includes(url.protocol) ? url.href : '';
  } catch { return ''; }
}

async function imageData(source) {
  if (source.localName === 'img' && (!source.complete || !source.naturalWidth)) return '';
  let drawable = source;
  let temporaryUrl;
  try {
    if (source.localName === 'svg') {
      const copy = source.cloneNode(true);
      const originals = [source, ...source.querySelectorAll('*')];
      const copies = [copy, ...copy.querySelectorAll('*')];
      for (let index = 0; source.isConnected && index < originals.length; index++) {
        const computed = source.ownerDocument.defaultView.getComputedStyle(originals[index]);
        for (const property of ['fill', 'stroke', 'stroke-width', 'font-size', 'font-family', 'font-weight', 'opacity', 'color', 'text-anchor']) {
          const value = computed.getPropertyValue(property);
          if (value && !/url\s*\(/i.test(value)) copies[index].setAttribute(property, value);
        }
      }
      for (const node of [copy, ...copy.querySelectorAll('*')]) {
        if (['script', 'foreignObject', 'image', 'style', 'animate', 'animateTransform', 'set'].includes(node.localName)) {
          node.remove();
          continue;
        }
        for (const attr of [...node.attributes]) {
          if (/^on/i.test(attr.name) || attr.name === 'style' ||
              (attr.localName === 'href' && !attr.value.startsWith('#')) ||
              (/url\s*\(/i.test(attr.value) && !/^url\(#[\w.-]+\)$/.test(attr.value))) node.removeAttributeNode(attr);
        }
      }
      const rect = source.getBoundingClientRect();
      const box = source.viewBox?.baseVal;
      const svgWidth = rect.width || box?.width || Number(source.getAttribute('width')) || 300;
      const svgHeight = rect.height || box?.height || Number(source.getAttribute('height')) || 150;
      if (svgWidth <= 32 && svgHeight <= 32) return '';
      const scale = Math.min(1, 1100 / Math.max(svgWidth, svgHeight));
      copy.setAttribute('width', String(Math.round(svgWidth * scale)));
      copy.setAttribute('height', String(Math.round(svgHeight * scale)));
      temporaryUrl = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(new XMLSerializer().serializeToString(copy));
      drawable = new Image();
      drawable.src = temporaryUrl;
      await drawable.decode();
    }
    const width = drawable.naturalWidth ?? drawable.width;
    const height = drawable.naturalHeight ?? drawable.height;
    if (!width || !height) return '';
    const scale = Math.min(1, 1100 / Math.max(width, height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(width * scale));
    canvas.height = Math.max(1, Math.round(height * scale));
    canvas.getContext('2d').drawImage(drawable, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/png');
  } catch { return ''; }
}

async function visibleSnapshot(node) {
  const rect = node.getBoundingClientRect();
  if (rect.width < 2 || rect.height < 2 || rect.left < 0 || rect.top < 0 || rect.right > innerWidth || rect.bottom > innerHeight) return '';
  try {
    const response = await chrome.runtime.sendMessage({type: 'snapshot'});
    if (!response?.value) return '';
    const image = new Image();
    image.src = response.value;
    await image.decode();
    const scaleX = image.naturalWidth / innerWidth;
    const scaleY = image.naturalHeight / innerHeight;
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(rect.width * scaleX);
    canvas.height = Math.round(rect.height * scaleY);
    canvas.getContext('2d').drawImage(image, rect.left * scaleX, rect.top * scaleY, canvas.width, canvas.height, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/png');
  } catch { return ''; }
}

async function copyContent(node, parent, output, budget, depth = 0) {
  if (node.nodeType === Node.DOCUMENT_FRAGMENT_NODE) {
    for (const child of node.childNodes) await copyContent(child, parent, output, budget, depth);
    return;
  }
  if (node.nodeType === Node.TEXT_NODE) {
    parent.append(output.createTextNode(node.nodeValue.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g, '')));
    return;
  }
  if (node.nodeType !== Node.ELEMENT_NODE) return;
  const tag = node.localName.toLowerCase();
  if (node.hidden || node.getAttribute('aria-hidden') === 'true' && tag !== 'svg') return;
  if (budget.archive && tag === 'template' && node.hasAttribute('shadowrootmode')) {
    await copyContent(node.content, parent, output, budget, depth);
    return;
  }
  const choice = tag === 'input' && ['checkbox','radio'].includes(node.type);
  if (budget.page && (['aside','nav','header','footer','input','textarea','select'].includes(tag) && !choice ||
    node.matches('#prompt-textarea, [contenteditable="true"]') ||
    tag === 'form' && node.querySelector('#prompt-textarea, [contenteditable="true"]'))) return;
  if (tag === 'input' || tag === 'textarea') {
    if (['password','hidden','file'].includes(node.type)) return;
    const text = tag === 'input' && ['radio','checkbox'].includes(node.type) ?
      (node.checked ? '☑ ' : '☐ ') : node.value;
    if (text) parent.append(output.createTextNode(text + ' '));
    return;
  }
  if (tag === 'button' && node.closest('form, [role="group"], [role="radiogroup"]')) {
    const label = node.innerText.trim();
    if (label) parent.append(output.createTextNode('[' + label + '] '));
    return;
  }
  if (tag === 'select') {
    const value = node.selectedOptions[0]?.textContent?.trim();
    if (value) parent.append(output.createTextNode(' [' + value + '] '));
    return;
  }
  if (ignored.has(tag)) return;
  if (tag === 'svg' || tag === 'img' || tag === 'canvas') {
    if (!budget.archive && tag === 'svg' && node.getBoundingClientRect().width <= 32 && node.getBoundingClientRect().height <= 32) return;
    const alt = node.getAttribute('alt') || node.getAttribute('aria-label') || (tag === 'svg' || tag === 'canvas' ? 'Diagram' : 'Image');
    const data = budget.remaining <= 0 ? '' : budget.archive && tag === 'img' ? budget.archive.image(node) :
      await imageData(node) || (!budget.archive ? await visibleSnapshot(node) : '');
    if (data && data.length <= Math.min(budget.remaining, 3_000_000)) {
      budget.remaining -= data.length;
      const image = output.createElement('img');
      image.setAttribute('src', data);
      image.setAttribute('alt', alt);
      parent.append(image);
    } else {
      parent.append(output.createTextNode('[' + alt + ' — see source chat]'));
    }
    return;
  }
  if (tag === 'iframe') {
    const frame = budget.archive ? budget.archive.frame(node) : node.contentDocument?.body;
    if (frame) {
      await copyContent(frame, parent, output, budget, depth);
      return;
    }
  }
  if (['iframe', 'object', 'embed', 'video', 'audio'].includes(tag)) {
    const snapshot = !budget.archive && budget.remaining > 0 ? await visibleSnapshot(node) : '';
    if (snapshot && snapshot.length <= budget.remaining) {
      const image = output.createElement('img');
      image.setAttribute('src', snapshot);
      image.setAttribute('alt', 'Embedded content snapshot');
      parent.append(image);
      budget.remaining -= snapshot.length;
    }
    parent.append(output.createTextNode('[Interactive or embedded content — see source chat]'));
    return;
  }
  // Math renderers often include a duplicate accessibility subtree.
  if (node.classList.contains('katex')) {
    parent.append(output.createTextNode(node.querySelector('annotation')?.textContent || node.innerText));
    return;
  }
  // Keep site layout wrappers and deep markup out of the Notes document tree.
  const callout = ['group','radiogroup','alert','note'].includes(node.getAttribute('role')) || ['fieldset','details'].includes(tag);
  const exportTag = ['fieldset','details'].includes(tag) ? 'div' : ['legend','summary'].includes(tag) ? 'p' : tag;
  const keepWrapper = !budget.page || !['article', 'section', 'div', 'span'].includes(exportTag) || callout;
  const target = depth < 40 && keepWrapper && allowed.has(exportTag) ? output.createElement(exportTag) : parent;
  if (tag === 'a') {
    const link = webLink(budget.archive ? budget.archive.link(node) : node.getAttribute('href') ?? '');
    if (link && node.hasAttribute('href')) target.setAttribute('href', link);
  }
  if (target !== parent && callout) target.setAttribute('data-callout', 'true');
  if (target !== parent) parent.append(target);
  for (const child of node.childNodes) await copyContent(child, target, output, budget, depth + Number(target !== parent));
  if (tag === 'pre' && node.textContent.trim().startsWith('<svg')) {
    const parsed = new DOMParser().parseFromString(node.textContent.trim(), 'image/svg+xml');
    const svg = parsed.documentElement;
    if (svg.localName === 'svg' && !parsed.querySelector('parsererror')) {
      const data = await imageData(svg);
      if (data && data.length <= budget.remaining) {
        const image = output.createElement('img');
        image.setAttribute('src', data);
        image.setAttribute('alt', 'SVG preview');
        parent.append(image);
        budget.remaining -= data.length;
      }
    }
  }
}

async function appendTurns(doc, messages, budget) {
  for (const message of messages) {
    const article = doc.createElement('article');
    article.setAttribute('data-role', message.role);
    const label = doc.createElement('h2');
    label.textContent = message.role === 'page' ? 'Chat page' : message.role === 'user' ? 'You' : 'ChatGPT';
    article.append(label);
    await copyContent(message.content, article, doc, budget);
    if (budget.page && article.textContent.trim() === label.textContent && !article.querySelector('img')) {
      throw new Error('No readable page content was captured. Open the conversation and wait for it to load.');
    }
    doc.documentElement.append(article);
  }
}

function finishNote(doc, title, batchId, id, source = location.origin + location.pathname) {
  const rich = new XMLSerializer().serializeToString(doc);
  const parsed = new DOMParser().parseFromString(rich, 'application/xml');
  if (parsed.documentElement.localName !== 'notes') throw new Error('The page contains markup that could not be exported.');
  return {id, title, batchId, rich, source};
}

async function exportNote(messages, title, batchId, id) {
  const doc = document.implementation.createDocument(null, 'notes');
  await appendTurns(doc, messages, {remaining: 5_000_000, page: messages[0]?.role === 'page'});
  return finishNote(doc, title, batchId, id);
}

function markdown(node) {
  if (node.nodeType === Node.TEXT_NODE) return node.nodeValue.replace(/[\\`*_\[\]<>|]/g, '\\$&');
  const tag = node.localName;
  const body = [...node.childNodes].map(markdown).join('');
  switch (tag) {
    case 'h1': case 'h2': case 'h3': case 'h4': case 'h5': case 'h6':
      return '\n' + '#'.repeat(Number(tag[1])) + ' ' + body.trim() + '\n\n';
    case 'p': case 'article': case 'section': return body.trim() + '\n\n';
    case 'strong': case 'b': return '**' + body + '**';
    case 'em': case 'i': return '*' + body + '*';
    case 'br': return '  \n';
    case 'hr': return '\n---\n';
    case 'code': {
      const raw = node.textContent;
      const fence = '`'.repeat(Math.max(0, ...(raw.match(/`+/g) ?? []).map(run => run.length)) + 1);
      return fence + (raw.startsWith('`') || raw.endsWith('`') ? ' ' + raw + ' ' : raw) + fence;
    }
    case 'pre': {
      const raw = node.textContent;
      const fence = '`'.repeat(Math.max(2, ...(raw.match(/`+/g) ?? []).map(run => run.length)) + 1);
      return '\n' + fence + '\n' + raw + '\n' + fence + '\n\n';
    }
    case 'ul': case 'ol':
      return '\n' + [...node.children].map((item, index) => {
        const marker = tag === 'ol' ? (index + 1) + '. ' : '- ';
        return marker + markdown(item).trim().replace(/\n/g, '\n' + ' '.repeat(marker.length));
      }).join('\n') + '\n\n';
    case 'blockquote': return '\n' + body.trim().split('\n').map(line => '> ' + line).join('\n') + '\n\n';
    case 'a': return node.hasAttribute('href') ? '[' + body + '](<' + node.getAttribute('href') + '>)' : body;
    case 'img': return '![' + node.getAttribute('alt').replace(/[\[\]]/g, '') + '](' + node.getAttribute('src') + ')';
    case 'table': {
      const rows = [...node.querySelectorAll('tr')].map(row => [...row.children].map(cell => markdown(cell).trim().replace(/\n/g, ' ')));
      if (!rows.length) return '';
      const columns = Math.max(...rows.map(row => row.length));
      const line = row => '| ' + Array.from({length: columns}, (_, i) => row[i] ?? '').join(' | ') + ' |';
      return '\n' + [line(rows[0]), line(Array(columns).fill('---')), ...rows.slice(1).map(line)].join('\n') + '\n\n';
    }
    default: return body;
  }
}
