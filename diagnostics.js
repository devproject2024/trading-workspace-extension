const diagnosticsEdition = chrome.runtime.getManifest().name === 'Trading Workspace Diagnostics';
const diagnosticEvents = new Set(['probe_tab', 'probe_screenshot', 'scan_complete', 'export_started', 'visual_capture_complete', 'capture_complete', 'notes_saved', 'export_failed', 'request_failed']);
let diagnosticKey = '';
let diagnosticQueue = Promise.resolve();
let diagnosticStatus;

async function diagnosticRequest(path, key, body) {
  const response = await fetch('http://127.0.0.1:43872' + path, {
    method: body ? 'POST' : 'GET',
    headers: {Authorization:'Bearer ' + key, ...(body ? {'Content-Type':'application/json'} : {})},
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(4500)
  });
  if (response.status === 401) throw new Error('Copy the current diagnostics key from the Windows Diagnostics app.');
  if (!response.ok) throw new Error('Diagnostics endpoint returned HTTP ' + response.status + '.');
  return body ? undefined : response.json();
}

function publishDiagnostic(entry) {
  if (!diagnosticKey || !diagnosticEvents.has(entry.event)) return;
  const key = diagnosticKey;
  const safe = {
    event: entry.event,
    stage: entry.stage || entry.request || entry.mode,
    code: entry.code,
    messages: entry.messages,
    frames: entry.frames,
    readableFrames: entry.readableFrames,
    activeThread: entry.activeThread,
    images: entry.images,
    incomplete: entry.incomplete
  };
  diagnosticQueue = diagnosticQueue.then(() => diagnosticRequest('/events', key, safe)).catch(() => {
    diagnosticStatus.textContent = 'Diagnostics disconnected. Open the Windows Diagnostics app and run checks again.';
  });
}

async function runDiagnosticChecks() {
  if (!diagnosticKey) { diagnosticStatus.textContent = 'Paste the Windows Diagnostics key first.'; return; }
  diagnosticStatus.textContent = 'Checking the endpoint, active tab, and screenshot access…';
  try {
    const health = await diagnosticRequest('/health', diagnosticKey);
    let tab = 'Reader ready';
    let screenshot = 'Screenshot access ready';
    try {
      const scan = await request('scan');
      recordDiagnostic('probe_tab', {code:'ok', messages:scan.messages.length, ...scan.diagnostics});
      tab = 'Reader found ' + scan.messages.length + ' turns';
    } catch (error) {
      recordDiagnostic('probe_tab', {code:error.code || 'no_response'});
      tab = 'Conversation reader unavailable';
    }
    try {
      await request('probe_visual');
      recordDiagnostic('probe_screenshot', {code:'ok'});
    } catch (error) {
      recordDiagnostic('probe_screenshot', {code:error.code || 'no_response'});
      screenshot = 'Screenshot access unavailable. Open the panel from Chrome’s toolbar on ChatGPT';
    }
    diagnosticStatus.textContent = 'Notes: ' + health.notes + '. ' + tab + '. ' + screenshot + '.';
  } catch (error) {
    diagnosticStatus.textContent = error.message === 'Failed to fetch' ? 'Open the Windows Diagnostics app and run checks again.' : error.message;
  }
}

async function installDiagnostics() {
  if (!diagnosticsEdition) return;
  const group = element('details');
  group.open = true;
  group.append(element('summary', 'Windows Diagnostics'));
  diagnosticStatus = element('p', 'Connect to the local diagnostics endpoint.', 'muted');
  diagnosticStatus.setAttribute('role', 'status');
  const input = element('input', '', 'grow');
  input.type = 'password';
  input.placeholder = 'Diagnostics key';
  input.setAttribute('aria-label', 'Diagnostics key');
  const controls = element('div', '', 'row');
  controls.append(input, action('Connect diagnostics', async () => {
    const key = input.value.trim();
    if (!/^[0-9a-f]{64}$/i.test(key)) {
      diagnosticStatus.textContent = 'Paste the 64-character key from Windows Diagnostics.';
      return;
    }
    try {
      await diagnosticRequest('/health', key);
      diagnosticKey = key;
      await chrome.storage.local.set({diagnosticKey:key});
      input.value = '';
      await runDiagnosticChecks();
    } catch (error) {
      diagnosticStatus.textContent = error.message === 'Failed to fetch' ? 'Open the Windows Diagnostics app first.' : error.message;
    }
  }), action('Run checks', runDiagnosticChecks));
  group.append(controls, diagnosticStatus);
  drawer.insertBefore(group, titleLabel);
  const saved = await chrome.storage.local.get('diagnosticKey');
  diagnosticKey = saved.diagnosticKey || '';
  if (diagnosticKey) await runDiagnosticChecks();
}
