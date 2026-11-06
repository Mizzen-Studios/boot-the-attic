'use strict';
(function () {
  // ---- In-memory session state. Token lives here only. ----
  var token = null;
  var starterSource = '';
  var lastBuiltSource = null;   // source string of last successful build
  var currentBuildId = null;
  var building = false;
  // Assistant integration hardening: ignore results from disconnected sessions.
  var sessionGeneration = 0;
  var sourceLoaded = false;
  var lastBuiltInput = null;

  // ---- Element refs ----
  function $(id) { return document.getElementById(id); }
  var connectCard = $('connectCard');
  var connectForm = $('connectForm');
  var tokenInput = $('tokenInput');
  var connectError = $('connectError');
  var connectBtn = $('connectBtn');
  var disconnectBtn = $('disconnectBtn');

  var workbench = $('workbench');
  var ledger = $('ledger');

  var editor = $('editor');
  var gutter = $('gutter');
  var sourceState = $('sourceState');

  var tabBuild = $('tabBuild');
  var tabLearn = $('tabLearn');
  var buildPanel = $('buildPanel');
  var learnPanel = $('learnPanel');

  var inputChar = $('inputChar');
  var inputCharLearn = $('inputCharLearn');
  var buildBtn = $('buildBtn');
  var buildBtnLearn = $('buildBtnLearn');
  var downloadBtn = $('downloadBtn');
  var restoreBtn = $('restoreBtn');

  var hintBtn = $('hintBtn');
  var explainBtn = $('explainBtn');
  var checkBtn = $('checkBtn');
  var lessonCard = $('lessonCard');

  var terminal = $('terminal');
  var buildState = $('buildState');
  var crtLed = $('crtLed');
  var buildDiagnostics = $('buildDiagnostics');

  var connDot = $('connDot');
  var connText = $('connText');
  var runtimeText = $('runtimeText');
  var targetText = $('targetText');

  // ---- Helpers ----
  function setStatus(msg) { sourceState.textContent = msg; }

  function setBuildState(label, cls) {
    buildState.textContent = label;
    buildState.className = 'badge' + (cls ? ' ' + cls : '');
    crtLed.setAttribute('data-state', cls || '');
  }

  function authHeaders(extra) {
    var h = { 'Authorization': 'Bearer ' + token };
    if (extra) { for (var k in extra) { if (extra.hasOwnProperty(k)) h[k] = extra[k]; } }
    return h;
  }

  function updateGutter() {
    var lines = editor.value.split('\n').length;
    var out = [];
    for (var i = 1; i <= lines; i++) out.push(i);
    gutter.textContent = out.join('\n');
    gutter.scrollTop = editor.scrollTop;
  }

  // Whether editor differs from last successful build.
  function isStale() {
    return lastBuiltSource !== null && (editor.value !== lastBuiltSource || inputChar.value !== lastBuiltInput);
  }

  function refreshStaleIndicator() {
    if (lastBuiltSource === null) {
      setStatus('');
    } else if (isStale()) {
      setStatus('Source or input changed since last build. Previous output is shown.');
      terminal.classList.add('stale');
      buildState.classList.add('stale');
    } else {
      setStatus('Source and input match last successful build.');
      terminal.classList.remove('stale');
      buildState.classList.remove('stale');
    }
  }

  function syncInputs(src) {
    // keep the two input-char fields in sync
    var v = src.value;
    if (inputChar !== src) inputChar.value = v;
    if (inputCharLearn !== src) inputCharLearn.value = v;
  }

  function canBuild() {
    return !!token && !building && editor.value.length > 0;
  }

  function updateBuildButtons() {
    var ok = canBuild();
    buildBtn.disabled = !ok;
    buildBtnLearn.disabled = !ok;
    downloadBtn.disabled = !(token && currentBuildId && !isStale());
    restoreBtn.disabled = !token;
  }

  // ---- Connection ----
  connectForm.addEventListener('submit', function (e) {
    e.preventDefault();
    connectError.hidden = true;
    var t = tokenInput.value.trim();
    if (!t) {
      showConnectError('Please paste the control token.');
      return;
    }
    token = t;
    sessionGeneration += 1;
    tokenInput.value = ''; // clear input immediately after capturing
    connectBtn.disabled = true;
    connectBtn.textContent = 'Connecting…';
    bootstrap();
  });

  function showConnectError(msg) {
    connectError.textContent = msg;
    connectError.hidden = false;
    connectBtn.disabled = false;
    connectBtn.textContent = 'Connect';
  }

  function bootstrap() {
    var generation = sessionGeneration;
    fetch('/api/bootstrap', { method: 'GET', headers: authHeaders() })
      .then(function (res) { return parseJson(res); })
      .then(function (data) {
        if (generation !== sessionGeneration) return;
        if (!data || typeof data.source !== 'string') {
          throw new Error('Bootstrap response was not valid.');
        }
        starterSource = data.source;
        if (!sourceLoaded) editor.value = data.source;
        sourceLoaded = true;
        updateGutter();
        lastBuiltSource = null;
        currentBuildId = null;
        lastBuiltInput = null;
        clearMetrics();
        buildDiagnostics.hidden = true;

        // status bar
        var st = data.status || {};
        runtimeText.textContent = 'Runtime: ' + (st.runtime || '—');
        targetText.textContent = 'Target: ' + (st.target || '—');
        connDot.setAttribute('data-state', 'on');
        connText.textContent = 'Connected';
        disconnectBtn.disabled = false;

        // receipt (historical)
        renderReceipt(data.receipt);

        // initial instructions shown outside the terminal (not a fake run result)
        terminal.textContent = '';
        terminal.classList.remove('stale', 'errout');
        if (typeof data.initialOutput === 'string' && data.initialOutput.length) {
          setStatus('Connected. Your source is ready; press Build & run to execute in DOSBox.');
          lessonInitial = data.initialOutput;
        }
        setBuildState('idle', '');

        // reveal workbench
        connectCard.hidden = true;
        workbench.hidden = false;
        ledger.hidden = false;
        connectBtn.disabled = false;
        connectBtn.textContent = 'Connect';
        updateBuildButtons();
        editor.focus();
      })
      .catch(function (err) {
        if (generation !== sessionGeneration) return;
        token = null;
        showConnectError(friendly(err) || 'Could not connect. Check the token and local server.');
      });
  }

  var lessonInitial = '';

  function renderReceipt(r) {
    r = r || {};
    $('rEngine').textContent = str(r.engine);
    $('rRequests').textContent = num(r.modelRequests);
    $('rCredits').textContent = num(r.freeCreditsAfter);
    $('rDelta').textContent = num(r.observedCreditDelta);
    var box = $('authoredFiles');
    box.textContent = '';
    if (r.authoredFiles && typeof r.authoredFiles === 'object') {
      var h = document.createElement('h3');
      h.textContent = 'Authored files (historical)';
      box.appendChild(h);
      var ul = document.createElement('ul');
      Object.keys(r.authoredFiles).forEach(function (k) {
        var li = document.createElement('li');
        var name = document.createElement('code');
        name.textContent = k;
        li.appendChild(name);
        li.appendChild(document.createTextNode(' — ' + str(r.authoredFiles[k])));
        ul.appendChild(li);
      });
      box.appendChild(ul);
    }
  }

  // ---- Disconnect ----
  disconnectBtn.addEventListener('click', function () {
    sessionGeneration += 1;
    token = null;
    building = false;
    currentBuildId = null;
    lastBuiltSource = null;
    lastBuiltInput = null;
    buildDiagnostics.hidden = true;
    // preserve editor source; clear receipt + current output
    terminal.textContent = '';
    terminal.classList.remove('stale');
    clearMetrics();
    renderReceipt({});
    connDot.setAttribute('data-state', 'off');
    connText.textContent = 'Not connected';
    runtimeText.textContent = 'Runtime: —';
    targetText.textContent = 'Target: —';
    setBuildState('idle', '');
    disconnectBtn.disabled = true;
    workbench.hidden = false; // keep source visible
    ledger.hidden = true;
    connectCard.hidden = false;
    setStatus('Disconnected. Source preserved. Reconnect to build or download.');
    updateBuildButtons();
    tokenInput.focus();
  });

  function clearMetrics() {
    $('mBuildId').textContent = '—';
    $('mSrcHash').textContent = '—';
    $('mBinHash').textContent = '—';
    $('mBytes').textContent = '—';
    $('mElapsed').textContent = '—';
    $('mEngine').textContent = '—';
  }

  // ---- Editor events ----
  editor.addEventListener('input', function () {
    updateGutter();
    refreshStaleIndicator();
    updateBuildButtons();
  });
  editor.addEventListener('scroll', function () { gutter.scrollTop = editor.scrollTop; });

  function inputChanged(field) {
    sanitizeChar(field); syncInputs(field); refreshStaleIndicator(); updateBuildButtons();
  }
  inputChar.addEventListener('input', function () { inputChanged(inputChar); });
  inputCharLearn.addEventListener('input', function () { inputChanged(inputCharLearn); });

  function sanitizeChar(el) {
    var v = el.value;
    if (v.length > 1) v = v.slice(0, 1);
    // keep only printable ASCII 0x20..0x7e
    if (v.length === 1) {
      var c = v.charCodeAt(0);
      if (c < 0x20 || c > 0x7e) v = '';
    }
    el.value = v;
  }

  // ---- Tabs ----
  function selectTab(which) {
    var build = which === 'build';
    tabBuild.setAttribute('aria-selected', build ? 'true' : 'false');
    tabLearn.setAttribute('aria-selected', build ? 'false' : 'true');
    buildPanel.hidden = !build;
    learnPanel.hidden = build;
    // switching mode never changes source
  }
  tabBuild.addEventListener('click', function () { selectTab('build'); });
  tabLearn.addEventListener('click', function () { selectTab('learn'); });
  // arrow-key tab navigation
  [tabBuild, tabLearn].forEach(function (t) {
    t.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
        e.preventDefault();
        var next = (document.activeElement === tabBuild) ? tabLearn : tabBuild;
        next.focus();
        selectTab(next === tabBuild ? 'build' : 'learn');
      }
    });
  });

  // ---- Build ----
  function doBuild() {
    if (!canBuild()) return;
    var ch = inputChar.value;
    if (ch.length !== 1) {
      setStatus('Enter exactly one printable ASCII character to build.');
      (buildPanel.hidden ? inputCharLearn : inputChar).focus();
      return;
    }
    building = true;
    updateBuildButtons();
    setBuildState('building…', 'busy');
    setStatus('Assembling and running in DOSBox…');
    var pendingSource = editor.value;
    var generation = sessionGeneration;
    buildDiagnostics.hidden = true;

    fetch('/api/build', {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ source: pendingSource, input: ch })
    })
      .then(function (res) { return parseJson(res); })
      .then(function (data) {
        if (generation !== sessionGeneration || !token) return;
        building = false;
        if (!data || data.ok !== true) {
          handleBuildFailure(data);
          return;
        }
        // success
        lastBuiltSource = pendingSource;
        lastBuiltInput = ch;
        currentBuildId = data.buildId || null;
        terminal.textContent = typeof data.output === 'string' ? data.output : '';
        terminal.classList.remove('stale', 'errout');
        setBuildState('ran', 'ok');
        $('mBuildId').textContent = str(data.buildId);
        $('mSrcHash').textContent = str(data.sourceSha256);
        $('mBinHash').textContent = data.binary ? str(data.binary.sha256) : '—';
        $('mBytes').textContent = data.binary ? num(data.binary.bytes) : '—';
        $('mElapsed').textContent = (typeof data.elapsedMs === 'number') ? data.elapsedMs + ' ms' : '—';
        $('mEngine').textContent = str(data.engine);
        setStatus('Build succeeded. Output captured from DOS.');
        refreshStaleIndicator();
        updateBuildButtons();
      })
      .catch(function (err) {
        if (generation !== sessionGeneration || !token) return;
        building = false;
        setBuildState('error', 'err');
        // do not fabricate success; show real error, keep previous valid result if any
        var msg = friendly(err) || 'Network or server error during build.';
        appendDiagnostics('Build request failed: ' + msg, '');
        setStatus('Build failed. Your source is preserved.');
        updateBuildButtons();
      });
  }

  function handleBuildFailure(data) {
    setBuildState('error', 'err');
    var errMsg = data && typeof data.error === 'string' ? data.error : 'Build reported failure.';
    var diag = data && typeof data.diagnostics === 'string' ? data.diagnostics : '';
    // error may omit binary; keep metrics minimal
    appendDiagnostics(errMsg, diag);
    setStatus('Build failed — see diagnostics in the DOS machine panel. Source preserved.');
    updateBuildButtons();
  }

  // Show errors prominently in the terminal area without fabricating run output.
  function appendDiagnostics(errMsg, diag) {
    var head = '✗ ' + errMsg;
    var body = diag ? ('\n\n' + diag) : '';
    buildDiagnostics.textContent = head + body + (currentBuildId ? '\n\nPrevious successful output and artifact are preserved below.' : '');
    buildDiagnostics.hidden = false;
  }

  buildBtn.addEventListener('click', doBuild);
  buildBtnLearn.addEventListener('click', doBuild);

  // ---- Download ----
  downloadBtn.addEventListener('click', function () {
    if (!token || !currentBuildId || isStale()) return;
    downloadBtn.disabled = true;
    var prev = downloadBtn.textContent;
    var generation = sessionGeneration;
    var downloadBuildId = currentBuildId;
    downloadBtn.textContent = 'Preparing…';
    fetch('/api/download/' + encodeURIComponent(currentBuildId), {
      method: 'GET', headers: authHeaders()
    })
      .then(function (res) {
        if (!res.ok) throw new Error('Download failed (HTTP ' + res.status + ').');
        return res.blob();
      })
      .then(function (blob) {
        if (generation !== sessionGeneration || !token) return;
        var url = URL.createObjectURL(blob);
        var a = document.createElement('a');
        a.href = url;
        a.download = 'SECOND.COM';
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
        setStatus('Downloaded SECOND.COM for build ' + downloadBuildId + '.');
      })
      .catch(function (err) {
        if (generation !== sessionGeneration || !token) return;
        setStatus(friendly(err) || 'Could not download binary.');
      })
      .then(function () {
        downloadBtn.textContent = prev;
        updateBuildButtons();
      });
  });

  // ---- Restore starter (confirm if edited) ----
  restoreBtn.addEventListener('click', function () {
    if (!token) return;
    if (editor.value !== starterSource) {
      var ok = window.confirm('Restore the starter source? Your current edits will be discarded. Your last successful build output is kept until a new build succeeds.');
      if (!ok) return;
    }
    editor.value = starterSource;
    updateGutter();
    refreshStaleIndicator();
    updateBuildButtons();
    setStatus('Starter source restored. Previous build output is unchanged until you build again.');
    editor.focus();
  });

  // ---- Learn: local guidance cards (never a Kiro response) ----
  var lessons = {
    hint: {
      title: 'Hint — local guidance',
      lines: [
        'This is local guidance written into the interface, not a Kiro response.',
        'Try changing the banner text between the quotes after the "banner:" label, then Build & run to see your own words print from DOS.',
        'Swap the input character field to feed a different byte to DOS standard input.'
      ]
    },
    explain: {
      title: 'Explain — local guidance',
      lines: [
        'Local guidance only. The program uses DOS INT 21h services:',
        'AH=09h prints a $-terminated string; AH=01h reads and echoes one character into AL; AH=02h prints one character in DL; AH=4Ch exits.',
        'The 8086 registers in play: BL caches your character, AL/CL do the nibble shift (SHR), and DX points at each $-terminated message.',
        'The code computes the two hex digits of your character\u2019s ASCII code at runtime.'
      ]
    },
    check: {
      title: 'Check — local guidance',
      lines: [
        'Local guidance only — this does not claim your code is correct and does not build anything.',
        'To verify your change yourself: press Build & run, then read the DOSBox output capture on the right.',
        'Confirm the banner shows your edited text, and that the printed ASCII code matches your input character (e.g. A = 0x41).',
        'Compare the Source SHA-256 and Binary SHA-256 across builds. Editing executable instructions or text data changes the binary; comments can change the source hash without changing the binary.'
      ]
    }
  };

  function showLesson(key) {
    var l = lessons[key];
    if (!l) return;
    lessonCard.textContent = '';
    var tag = document.createElement('span');
    tag.className = 'lessontag';
    tag.textContent = 'LOCAL GUIDANCE';
    lessonCard.appendChild(tag);
    var h = document.createElement('h3');
    h.textContent = l.title;
    lessonCard.appendChild(h);
    l.lines.forEach(function (line) {
      var p = document.createElement('p');
      p.textContent = line;
      lessonCard.appendChild(p);
    });
    lessonCard.hidden = false;
  }
  hintBtn.addEventListener('click', function () { showLesson('hint'); });
  explainBtn.addEventListener('click', function () { showLesson('explain'); });
  checkBtn.addEventListener('click', function () { showLesson('check'); });

  // ---- Shared fetch helpers ----
  function parseJson(res) {
    // Read text first so non-JSON bodies can be surfaced as real errors.
    return res.text().then(function (txt) {
      var data = null;
      try { data = txt ? JSON.parse(txt) : null; }
      catch (e) {
        var snippet = txt ? txt.slice(0, 180) : '';
        throw new Error('Server returned a non-JSON response (HTTP ' + res.status + ').' + (snippet ? ' ' + snippet : ''));
      }
      if (res.status === 401 || res.status === 403) {
        throw new Error('Authorization rejected (HTTP ' + res.status + '). Check the control token.');
      }
      if (!res.ok) {
        throw new Error((data && (data.diagnostics || data.error)) || 'Server request failed (HTTP ' + res.status + ').');
      }
      return data;
    });
  }

  function friendly(err) {
    if (!err) return '';
    if (err.message) return err.message;
    return String(err);
  }

  function str(v) { return (v === undefined || v === null || v === '') ? '—' : String(v); }
  function num(v) { return (typeof v === 'number' && isFinite(v)) ? String(v) : '—'; }

  // ---- Initial wiring ----
  updateGutter();
  // note: terminal starts empty; no fabricated output before a build.
})();
