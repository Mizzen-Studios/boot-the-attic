"""One bounded, explicit Kiro authorship request; no live model API is exposed."""
from pathlib import Path
import hashlib
import json
import os
import sys
import tempfile

ROOT = Path(__file__).resolve().parent
BRIDGE = ROOT.parent / 'kiroween-acp-bridge'
sys.path.insert(0, str(BRIDGE))
from kiro_development_run import DevSession, free_gate, reject_historical_execution

EVIDENCE = ROOT / 'artifacts' / 'kiro-ui-authorship'
ALLOWED = {'index.html', 'app.js', 'style.css'}


def save(name, value):
    fd = os.open(EVIDENCE / name, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
    with os.fdopen(fd, 'w') as stream:
        stream.write(value if isinstance(value, str) else json.dumps(value, indent=2))


def main():
    reject_historical_execution()
    EVIDENCE.mkdir(parents=True, exist_ok=True)
    if (EVIDENCE / 'request.txt').exists():
        raise RuntimeError('Prior request exists. Check its outcome; never repeat blindly.')
    source = (ROOT.parent / 'vintage-dos-proof/src/PROOF.S').read_text()
    prompt = '''Author a polished, honest, accessible private vintage-machine programming workbench UI. This is a new Kiroween project. No tools, files, shell, browsing or network calls: return text only. Your tools are disabled and tool attempts cancel the request. Return ONLY a JSON object {"files":[{"path":"index.html","content":"..."},{"path":"app.js","content":"..."},{"path":"style.css","content":"..."}],"summary":"..."}. Exactly those three complete files, no fences. Vanilla HTML/CSS/JS only, no external resources/packages/fonts/CDNs. Max 60 KB combined. A separate trusted local Python server compiles real assembly and executes in actual DOSBox. You are authoring the real frontend, not a picture or fake demo.

DESIGN: Give it a memorable understated technical identity, SECOND LIFE / Vintage Machine Workbench, with a beautiful two-computer desk layout: left modern source editor and build controls in a light warm panel, right a charcoal DOS machine with green/amber phosphor output capture and visible physical-style details. Deep ink/navy foundation, ivory editorial heading, muted acid yellow or mint highlight, tasteful square geometry. Clear visual hierarchy, generous spacing, meaningful labels. A small top status bar and a bottom evidence ledger bring it together. It should feel like a serious delightful working product, not a generic dashboard. CSS layout responsive down to 360px. Native monospace for code. Use CSS only for CRT details, no graphics. No blurry text or animation needed, respect reduced motion. Textarea source editor with line numbers if robust. Real errors prominent and actionable. Semantic accessible buttons and labels, aria-live for status, keyboard focus. Preserve typed edits on every failure and mode switch. Do not use innerHTML with dynamic values.

WORKFLOW: initially a connection card asks the owner to paste the local control token from the server token file. Store token only in JS memory, never localStorage, URL, logs or cookies; clear input after connecting and token on Disconnect. Static page may load without token, every API request including bootstrap is Bearer authenticated. API and fetch same-origin only. Initial editor not an invented functioning connection. After connection GET /api/bootstrap loads real starter source and genuine historical receipt. Never claim live Kiro login/entitlement from receipt. Dedicated label: "Kiro authored this interface. Live assistance is not connected." A historical provenance accordion shows backend receipt numbers with date/snapshot caveat. No fake live chat messages, models, balance or logs.

Two tabs Build and Learn: Build exposes editor and a real explicit "Build & run" button. Learn keeps the same editable source, visibly says "You write the program; hints do not edit your code." Local lesson cards for Hint / Explain / Check must be explicitly labelled local guidance, not a Kiro response. Guide user to change banner, input character, inspect DOS INT 21h, 8086 registers and compare artifact hashes. Check may describe what to inspect, not claim code correctness or silently build. Both modes permit user's own explicit Build & run, no automatic edit/apply or hidden model call. Switching mode never changes source. "Restore starter" requires confirmation if edits differ, and never hides a previous valid result until a new build succeeds. Do not autosave private source.

Build input is exactly one printable ASCII char (default A); text field maxlength=1. POST /api/build {source:editor.value,input:char} only from explicit user click. Disable duplicate builds while pending; catch non-JSON/network errors; show status. Render authentic returned output in a pre with textContent. Label it "DOSBox output capture" and explain "Real .COM execution via DOS file I/O; not interactive video or keyboard emulation." Show source hash, binary hash, binary bytes, elapsed time and build ID when available. Changed source after build makes result visibly stale. Error may omit binary. Download button fetches /api/download/<buildId> with token and downloads returned Blob as SECOND.COM, no external link or path. Before any fresh build, do not show fabricated successful output. Starter instructions may appear outside terminal. Disconnect preserves source but clears receipt/current build output and disables run/download.

Exact API (all authenticated with Authorization: Bearer token):
GET /api/bootstrap -> {source:string,status:{runtime:'DOSBox 0.74-3',target:'8086 DOS .COM',liveKiro:false},receipt:{engine:string,modelRequests:number,freeCreditsAfter:number,observedCreditDelta:number,authoredFiles:object},initialOutput:string}
POST /api/build request {source:string,input:string} -> {ok:boolean,output:string,diagnostics:string,binary:{sha256:string,bytes:number},buildId:string,sourceSha256:string,engine:'DOSBox 0.74-3',elapsedMs:number}. Errors may only have {ok:false,error:string,diagnostics:string}. Do not assume HTTP success is build success.
GET /api/download/<buildId> -> binary attachment; authorized only. No other API endpoints. /app.js and /style.css served at root.

Safety/limitations footer: Private local prototype. DOS/8086 target implemented. C64 and Atari are future targets, not working options. No public deployment. No live Kiro request from this interface. Builds execute code in DOSBox; trusted local source only, not a hostile-code sandbox. Evidence dates and receipt balance are historical. Avoid excessive warnings; honest compact details.

The actual starter assembly follows. You need not embed a copy; API loads it. Its source is provided as authorized new-project context only:
''' + source
    save('request.txt', prompt)
    save('source-manifest.json', {
        'sourceFiles': {'vintage-dos-proof/src/PROOF.S': hashlib.sha256(source.encode()).hexdigest()},
        'promptSha256': hashlib.sha256(prompt.encode()).hexdigest(),
        'purpose': 'Kiro authors new workbench frontend; text only; no tools',
    })
    receipt = {'engine': 'Kiro CLI v3', 'modelRequests': 0, 'automaticToolApprovals': 0,
               'publicDeployment': False, 'outputFiles': sorted(ALLOWED)}
    session = None
    try:
        with tempfile.TemporaryDirectory(prefix='kiro-ui-author-') as empty:
            session = DevSession(empty)
            init = session.request('initialize', {'protocolVersion': 1, 'clientCapabilities': {},
                'clientInfo': {'name': 'kiroween-ui-authorship', 'version': '0.1.0'}})
            if init.get('protocolVersion') != 1:
                raise RuntimeError('Unsupported protocol')
            before = session.usage()
            receipt['freeCreditsBefore'] = free_gate(before)
            save('credits-before.json', before)
            created = session.request('session/new', {'cwd': empty, 'mcpServers': []})
            session.session_id = created['sessionId']
            for config, value in (('autopilot', 'off'), ('memoryReflection', 'off'), ('contentCollection', 'disabled')):
                answer = session.request('session/set_config_option', {'sessionId': session.session_id,
                    'configId': config, 'value': value})
                values = {o.get('id'): o.get('currentValue') for o in answer.get('configOptions', [])}
                if values.get(config) != value:
                    raise RuntimeError('Session restriction not confirmed')
            receipt['sessionConfiguration'] = {'autopilot': 'off', 'memoryReflection': 'off', 'contentCollection': 'disabled'}
            print('Free-only gate and session restrictions verified; starting one UI authorship request.', flush=True)
            receipt['modelRequests'] = 1
            answer = session.request('session/prompt', {'sessionId': session.session_id,
                'prompt': [{'type': 'text', 'text': prompt}]}, timeout=300)
            response = ''.join(session.text)
            save('response.txt', response)
            payload = json.loads(response)
            files = payload.get('files')
            if not isinstance(files, list) or len(files) != 3 or {f.get('path') for f in files} != ALLOWED:
                raise RuntimeError('Authored paths invalid')
            if any(not isinstance(f.get('content'), str) or len(f['content']) > 100000 for f in files):
                raise RuntimeError('Authored content invalid')
            for f in files:
                if (ROOT / 'src' / f['path']).exists():
                    raise RuntimeError('Refusing to overwrite existing source')
            save('response.json', payload)
            for f in files:
                (ROOT / 'src' / f['path']).write_text(f['content'])
            receipt['authoredFiles'] = {f['path']: hashlib.sha256(f['content'].encode()).hexdigest() for f in files}
            receipt['stopReason'] = answer.get('stopReason')
            after = session.usage()
            save('credits-after.json', after)
            receipt['freeCreditsAfter'] = free_gate(after)
            receipt['observedCreditDelta'] = round(receipt['freeCreditsBefore'] - receipt['freeCreditsAfter'], 4)
            receipt['usageReportingMayLag'] = True
            print('Kiro returned all three frontend files.', flush=True)
    except Exception as error:
        receipt['error'] = str(error)
        raise
    finally:
        if session:
            receipt['toolRequestsCancelled'] = session.tool_requests
            receipt['toolEvents'] = session.tool_events
            session.close()
        save('receipt.json', receipt)
        print(json.dumps(receipt, indent=2), flush=True)


if __name__ == '__main__':
    main()
