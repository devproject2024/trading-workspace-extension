// Runs only on the configured private support page in the diagnostics edition.
const secret = location.hash.slice(1);
const start = document.querySelector('#start');
const stop = document.querySelector('#stop');
const label = document.querySelector('#status');
let running = false;
let generation = 0;

async function relay(path, body, signal) {
  const response = await fetch('/api/' + path, {
    method:'POST',
    headers:{Authorization:'Bearer ' + secret, 'Content-Type':'application/json'},
    body:JSON.stringify(body),
    signal
  });
  if (!response.ok) throw new Error('The support session is unavailable or expired.');
  return response.json();
}

async function poll() {
  if (!/^[0-9a-f]{64}$/.test(secret)) { label.textContent = 'Open the live session link from your Codex chat.'; return; }
  running = true;
  const session = ++generation;
  start.disabled = true;
  stop.disabled = false;
  label.textContent = 'Connecting…';
  try {
    while (running && session === generation) {
      const command = await relay('poll', {}, AbortSignal.timeout(8000));
      // Discard a reply if Stop was pressed while the request was in flight.
      if (!running || session !== generation) return;
      label.textContent = 'Connected. Keep this tab open and switch to your ChatGPT tab.';
      if (command.id) {
        const outcome = await chrome.runtime.sendMessage({type:'live_check', check:command.check});
        if (!running || session !== generation) return;
        await relay('result', {id:command.id, outcome:outcome || {code:'no_response'}}, AbortSignal.timeout(8000));
      }
      await new Promise(resolve => setTimeout(resolve, 1600));
    }
  } catch (error) {
    if (session === generation) {
      running = false;
      start.disabled = false;
      stop.disabled = true;
      label.textContent = error.message;
    }
  }
}

if (start && stop && label) {
  label.textContent = 'Diagnostics extension detected. Start live access when ready.';
  start.disabled = false;
  start.addEventListener('click', poll);
  stop.addEventListener('click', () => {
    running = false;
    generation++;
    start.disabled = false;
    stop.disabled = true;
    label.textContent = 'Live access stopped.';
    relay('stop', {}, AbortSignal.timeout(4000)).catch(() => {});
  });
}
