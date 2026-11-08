// Credentials never enter this page. The local pairing secret lives in memory only.
const $ = id => document.getElementById(id);
const localPage = document.location?.protocol === 'http:' && document.location?.hostname === '127.0.0.1';
const staticMode = 'Static preview · Kiro sign-in is unavailable here. Do not paste a pairing token. Open the private service’s http://127.0.0.1 address on your Linux computer.';
$('serviceMode').textContent = localPage ? 'Local page · private service not yet verified. Pair only with the token from the file named by serve_kiro.py.' : staticMode;
$('pairToken').disabled = $('pairSubmit').disabled = !localPage;
let token = '', busy = false, epoch = 0, timer = null;
const status = text => { $('status').textContent = text; };
function disable(value) {
  busy = value;
  for (const id of ['login', 'connect', 'send']) $(id).disabled = value;
}
async function api(route, body) {
  if (!localPage) throw Error(staticMode);
  const response = await fetch('/api/kiro/' + route, {
    method: body === undefined ? 'GET' : 'POST', cache: 'no-store', credentials: 'omit',
    headers: {Authorization: 'Bearer ' + token, ...(body === undefined ? {} : {'Content-Type': 'application/json'})},
    body: body === undefined ? undefined : JSON.stringify(body)
  });
  if (!(response.headers.get('Content-Type') || '').includes('application/json')) throw Error('Start serve_kiro.py to use this page. The static preview has no Kiro service.');
  const data = await response.json();
  if (!response.ok && ['cleanup_unconfirmed_stop_server', 'login_cleanup_timeout'].includes(data.error)) throw Error('Private worker cleanup could not be confirmed. Stop the private server before restarting; reconnecting is blocked.');
  if (!response.ok) throw Error(data.message || data.error || 'Request failed. No automatic retry was made.');
  return data;
}
function render(data) {
  $('serviceMode').textContent = 'Private service paired · check the account status below before sending.';
  $('pairForm').hidden = !!token;
  $('account').hidden = !token;
  $('chat').hidden = !token;
  const login = data.login || {};
  $('device').hidden = login.state !== 'awaiting_browser';
  if (login.state === 'awaiting_browser') {
    // Same independent allowlist as the server. Agent text never becomes HTML.
    if (!/^https:\/\/view\.awsapps\.com\/start\/?#\/device(?:\?user_code=[A-Z0-9]{4}-[A-Z0-9]{4})?$/.test(login.url || '')) throw Error('Unsupported sign-in address.');
    $('deviceLink').href = login.url;
    $('deviceCode').textContent = login.code || 'Use the code shown at sign-in.';
  } else { $('deviceLink').removeAttribute('href'); $('deviceCode').textContent = ''; }
  $('send').disabled = busy || data.state !== 'ready';
  $('login').disabled = busy || ['starting', 'awaiting_browser'].includes(login.state) || data.state !== 'disconnected';
  status(`${data.state.replaceAll('_', ' ')} · ${String(login.state || '').replaceAll('_', ' ')}${data.freeCredits == null ? '' : ` · ${data.freeCredits} reported free credits`} · ${data.promptsThisLaunch || 0}/${data.promptLimit || 20} attempts`);
  if (data.lastFailure?.message) status(data.lastFailure.message);
  clearTimeout(timer);
  if (['starting', 'awaiting_browser'].includes(login.state)) {
    const current = epoch;
    timer = setTimeout(async () => {
      try { const next = await api('status'); if (current === epoch && token) render(next); }
      catch (error) { if (current === epoch) status(error.message); }
    }, 1500);
  }
}
async function action(route) {
  const current = epoch;
  disable(true);
  try { const data = await api(route, {}); if (current === epoch) { disable(false); render(data); } }
  catch (error) { if (current === epoch) { disable(false); status(error.message); $('send').disabled = true; } }
}
$('pairForm').addEventListener('submit', async event => {
  event.preventDefault();
  if (!localPage) { $('pairToken').value = ''; return status(staticMode); }
  const candidate = $('pairToken').value.trim();
  if (!/^[A-Za-z0-9_-]{43}$/.test(candidate)) return status('Use the 43-character local token, not an account password.');
  token = candidate; $('pairToken').value = ''; const current = ++epoch;
  try { const data = await api('status'); if (current === epoch) render(data); }
  catch (error) { if (current === epoch) { token = ''; status(error.message); } }
});
$('login').addEventListener('click', () => action('login'));
$('connect').addEventListener('click', () => action('connect'));
$('disconnect').addEventListener('click', async () => {
  ++epoch; clearTimeout(timer); disable(false); await action('disconnect');
});
$('forget').addEventListener('click', async () => {
  const current = ++epoch; clearTimeout(timer);
  // Start cancellation with the old token, then forget it immediately.
  const cancellation = api('disconnect', {});
  token = ''; disable(false); $('account').hidden = $('chat').hidden = $('device').hidden = true;
  $('pairForm').hidden = false;
  $('deviceLink').removeAttribute('href'); $('deviceCode').textContent = '';
  $('messages').replaceChildren(); $('prompt').value = ''; $('share').checked = false;
  $('serviceMode').textContent = localPage ? 'Local page · private service not yet verified. Pair only with the token from the file named by serve_kiro.py.' : staticMode;
  status('Unpaired. Saved Kiro login remains in the private profile.');
  try { await cancellation; }
  catch (_) { if (current === epoch) status('Unpaired. Cancellation was not confirmed; stop the private server if work is still running.'); }
});
function append(label, text) {
  const article = document.createElement('article'), heading = document.createElement('h3'), pre = document.createElement('pre');
  heading.textContent = label; pre.textContent = text; article.append(heading, pre); $('messages').append(article);
}
$('promptForm').addEventListener('submit', async event => {
  event.preventDefault();
  if (busy || !$('share').checked || !$('prompt').value.trim()) return;
  const text = $('prompt').value, current = epoch;
  disable(true); $('share').checked = false; status('Checking free credits, then asking your Kiro…');
  append('You', text);
  try {
    const result = await api('prompt', {text, requestId: crypto.randomUUID(), consent: true});
    if (current !== epoch) return;
    append('Kiro', result.text); disable(false); render(result.status);
    if (result.notice) status(result.notice);
  } catch (error) {
    if (current === epoch) { disable(false); $('send').disabled = true; status(error.message + ' No automatic retry. Check the connection before deciding whether to send a new request.'); }
  }
});
