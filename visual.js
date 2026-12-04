const visualDelay = milliseconds => new Promise(resolve => setTimeout(resolve, milliseconds));

function scrollViewport(scroller) {
  const owner = scroller.ownerDocument;
  const view = owner.defaultView;
  const root = scroller === owner.scrollingElement;
  const bounds = scroller.getBoundingClientRect();
  let left = root ? 0 : bounds.left + scroller.clientLeft;
  let top = root ? 0 : bounds.top + scroller.clientTop;
  const localWidth = root ? view.innerWidth : scroller.clientWidth;
  const localHeight = root ? view.innerHeight : scroller.clientHeight;
  for (let current = view; current !== window && current.frameElement; current = current.parent) {
    const frame = current.frameElement;
    const rect = frame.getBoundingClientRect();
    left += rect.left + frame.clientLeft;
    top += rect.top + frame.clientTop;
  }
  const right = Math.min(innerWidth, left + localWidth);
  const bottom = Math.min(innerHeight, top + localHeight);
  left = Math.max(0, left);
  top = Math.max(0, top);
  return {left, top, width: right - left, height: bottom - top};
}

async function visualImage(rect, quality) {
  const response = await chrome.runtime.sendMessage({type:'snapshot', visual:true});
  if (!response?.value) throw Object.assign(new Error(response?.error || 'Chrome returned no screenshot.'), {code:response?.code || 'visual_no_image'});
  const image = new Image();
  image.src = response.value;
  await image.decode();
  const xScale = image.naturalWidth / innerWidth;
  const yScale = image.naturalHeight / innerHeight;
  const width = rect.width * xScale;
  const height = rect.height * yScale;
  const scale = Math.min(1, 1600 / width, 1600 / height);
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(width * scale));
  canvas.height = Math.max(1, Math.round(height * scale));
  canvas.getContext('2d').drawImage(image, rect.left * xScale, rect.top * yScale, width, height, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL('image/jpeg', quality);
}

async function captureVisualPage(message) {
  const source = location.origin + location.pathname;
  if (message.source && message.source !== source) throw new Error('The active chat changed. Refresh before capturing.');
  const scroller = conversationScroller() || document.scrollingElement;
  if (!scroller) throw new Error('Chrome could not locate the page scroll area.');
  const originalTop = scroller.scrollTop;
  const originalLeft = scroller.scrollLeft;
  const originalAnchor = scroller.style.getPropertyValue('overflow-anchor');
  const originalPriority = scroller.style.getPropertyPriority('overflow-anchor');
  const originalSize = [innerWidth, innerHeight];
  const launcherWasHidden = launcher.hidden;
  const doc = document.implementation.createDocument(null, 'notes');
  let remaining = 10_500_000;
  let images = 0;
  let incomplete = false;
  try {
    launcher.hidden = true;
    scroller.style.setProperty('overflow-anchor', 'none', 'important');
    if (originalTop > 0) {
      scroller.scrollTo({top: 0, behavior:'instant'});
      await visualDelay(450);
      for (let attempt = 0; attempt < 4 && scroller.scrollTop > 2; attempt++) {
        scroller.scrollTo({top: 0, behavior:'instant'});
        await visualDelay(350);
      }
    }
    incomplete = scroller.scrollTop > 2;
    let previousTop = scroller.scrollTop;
    for (let index = 0; index < 60; index++) {
      if (source !== location.origin + location.pathname || originalSize[0] !== innerWidth || originalSize[1] !== innerHeight) {
        throw new Error('The chat or window size changed during capture. Try again.');
      }
      const viewport = scrollViewport(scroller);
      if (viewport.width <= 0 || viewport.height <= 0) throw new Error('The chat scroll area is outside the visible page.');
      const top = scroller.scrollTop;
      const rect = index === 0 ? {left:0, top:0, width:innerWidth, height:innerHeight} :
        {...viewport, top:viewport.top + viewport.height - Math.min(viewport.height, top - previousTop), height:Math.min(viewport.height, top - previousTop)};
      if (rect.height <= 0) { incomplete = true; break; }
      const imageData = await visualImage(rect, 0.88);
      if (imageData.length > remaining) { incomplete = true; break; }
      remaining -= imageData.length;
      const image = doc.createElement('img');
      image.setAttribute('src', imageData);
      image.setAttribute('alt', 'ChatGPT page capture ' + (++images));
      const paragraph = doc.createElement('p');
      paragraph.append(image);
      doc.documentElement.append(paragraph);
      if (top + scroller.clientHeight >= scroller.scrollHeight - 2) break;
      if (index === 59) { incomplete = true; break; }
      previousTop = top;
      scroller.scrollTo({top: top + Math.max(1, Math.floor(viewport.height - 18)), behavior:'instant'});
      await visualDelay(300);
    }
    if (source !== location.origin + location.pathname) throw new Error('The conversation changed during capture.');
    if (!images) throw new Error('Chrome could not capture any part of the page.');
    if (incomplete) {
      const warning = doc.createElement('p');
      warning.textContent = 'Partial visual capture. The page exceeded the capture limit or could not scroll further.';
      doc.documentElement.prepend(warning);
    }
    return {...finishNote(doc, message.title, message.batchId, message.id, source), images, incomplete};
  } finally {
    if (source === location.origin + location.pathname) scroller.scrollTo({top:originalTop, left:originalLeft, behavior:'instant'});
    if (originalAnchor) scroller.style.setProperty('overflow-anchor', originalAnchor, originalPriority);
    else scroller.style.removeProperty('overflow-anchor');
    launcher.hidden = launcherWasHidden;
  }
}
