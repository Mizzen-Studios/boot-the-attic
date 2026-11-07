"""Explicit, private developer-only Kiro run. Not exposed through the HTTP API.

Reads only the declared new-workbench source, checks free entitlement, disables
Autopilot and content collection for this session, refuses all tool requests,
and requests a text-only code artifact. No arbitrary path or prompt input.
"""
from __future__ import annotations
import hashlib
import json
import os
from pathlib import Path
import selectors
import signal
import subprocess
import tempfile
import time
from urllib.parse import urlsplit

from bridge import child_environment

ROOT = Path(__file__).resolve().parent
PRIVATE = ROOT.parent / "kiro-private"
EVIDENCE = ROOT / "evidence"
SOURCE_FILES = ("bridge.py", "README.md")
ALLOWED_FILES = {"workbench_policy.py", "tests/test_workbench_policy.py"}
PROXY_KEYS = ("HTTP_PROXY", "HTTPS_PROXY", "http_proxy", "https_proxy")
ROUTE_KEYS = ("NO_PROXY", "no_proxy", "NODE_EXTRA_CA_CERTS", "NODE_USE_ENV_PROXY", "SSL_CERT_FILE", "REQUESTS_CA_BUNDLE")


def reject_historical_execution():
    """Historical receipts remain readable, but this old live adapter is retired."""
    raise RuntimeError(
        'Historical Kiro authorship runner is retired; no live process was started. '
        'Use tools/prepare_kiro_development.py for offline preparation, then the '
        'isolated private adapter described in KIRO-DEVELOPMENT.md after explicit '
        'review and resolution of access/account prerequisites.')


def environment():
    result = child_environment(PRIVATE)
    for key in PROXY_KEYS:
        if key in os.environ:
            url = urlsplit(os.environ[key])
            if url.scheme not in ("http", "https") or not url.hostname or url.username or url.password:
                raise RuntimeError("Managed proxy contains unsupported configuration")
            result[key] = os.environ[key]
    for key in ROUTE_KEYS:
        if key in os.environ:
            result[key] = os.environ[key]
    return result


def free_gate(data):
    import math
    def number(value):
        if type(value) not in (int, float) or not math.isfinite(value) or value < 0:
            raise RuntimeError("Invalid credit accounting")
        return value
    if (data.get("planName") != "KIRO FREE" or data.get("overagesEnabled") is not False
        or data.get("overageCapable") is not False or data.get("isEnterprise") is not False
        or data.get("addOnCredits") != []):
        raise RuntimeError("Free-only account state not verified")
    remaining = 0
    for row in data.get("usageBreakdowns", []):
        if row.get("resourceType") == "CREDIT":
            if number(row.get("currentOverages")) != 0 or number(row.get("overageCharges")) != 0:
                raise RuntimeError("Unexpected overage accounting")
            remaining += max(0, number(row.get("limit")) - number(row.get("used")))
    for row in data.get("bonusCredits", []):
        if number(row.get("daysUntilExpiry")) > 0:
            remaining += max(0, number(row.get("total")) - number(row.get("used")))
    if remaining < 20:
        raise RuntimeError("Insufficient verified free credits for a bounded request")
    return round(remaining, 4)


class DevSession:
    def __init__(self, cwd):
        reject_historical_execution()
        self.process = subprocess.Popen(
            [str(PRIVATE / "home/.local/bin/kiro-cli"), "acp", "--agent-engine", "v3", "--auth-method", "cli"],
            cwd=cwd, env=environment(), stdin=subprocess.PIPE, stdout=subprocess.PIPE,
            stderr=subprocess.DEVNULL, close_fds=True, start_new_session=True, bufsize=0)
        self.selector = selectors.DefaultSelector()
        self.selector.register(self.process.stdout, selectors.EVENT_READ)
        self.buffer = b""
        self.counter = 0
        self.text = []
        self.tool_requests = 0
        self.tool_events = 0
        self.session_id = None

    def send(self, value):
        self.process.stdin.write((json.dumps(value) + "\n").encode())
        self.process.stdin.flush()

    def request(self, method, params, timeout=25):
        if method not in ("initialize", "_kiro/account/getUsage", "session/new", "session/set_config_option", "session/prompt", "session/close"):
            raise RuntimeError("Method not allowed")
        self.counter += 1
        request_id = self.counter
        self.send({"jsonrpc": "2.0", "id": request_id, "method": method, "params": params})
        deadline = time.monotonic() + timeout
        while time.monotonic() < deadline:
            for key, _ in self.selector.select(.2):
                part = os.read(key.fileobj.fileno(), 65536)
                if not part:
                    raise RuntimeError("Kiro disconnected")
                self.buffer += part
                if len(self.buffer) > 2_000_000:
                    raise RuntimeError("Response limit exceeded")
                while b"\n" in self.buffer:
                    line, self.buffer = self.buffer.split(b"\n", 1)
                    msg = json.loads(line)
                    if msg.get("id") == request_id and ("result" in msg or "error" in msg):
                        if "error" in msg:
                            raise RuntimeError("Kiro rejected request, code " + str(msg["error"].get("code")))
                        return msg["result"]
                    if "method" in msg and "id" in msg:
                        self.tool_requests += 1
                        if msg["method"] == "session/request_permission":
                            self.send({"jsonrpc": "2.0", "id": msg["id"], "result": {"outcome": {"outcome": "cancelled"}}})
                        else:
                            self.send({"jsonrpc": "2.0", "id": msg["id"], "error": {"code": -32601, "message": "No tools available; answer with code text only"}})
                    elif msg.get("method") == "session/update":
                        update = msg.get("params", {}).get("update", {})
                        kind = update.get("sessionUpdate")
                        if kind == "agent_message_chunk":
                            content = update.get("content", {})
                            if content.get("type") == "text":
                                self.text.append(content.get("text", ""))
                        if kind in ("tool_call", "tool_call_update"):
                            self.tool_events += 1
                            if self.session_id:
                                self.send({"jsonrpc": "2.0", "method": "session/cancel", "params": {"sessionId": self.session_id}})
                            raise RuntimeError("Tool attempt cancelled: text-only authorship required")
            if self.process.poll() is not None:
                raise RuntimeError("Kiro exited")
        if self.session_id:
            self.send({"jsonrpc": "2.0", "method": "session/cancel", "params": {"sessionId": self.session_id}})
        raise RuntimeError("Request timed out; cancelled")

    def usage(self):
        result = self.request("_kiro/account/getUsage", {})
        if result.get("success") is not True or not isinstance(result.get("data"), dict):
            raise RuntimeError("Usage could not be verified")
        return result["data"]

    def close(self):
        if self.session_id and self.process.poll() is None:
            try:
                self.request("session/close", {"sessionId": self.session_id}, timeout=3)
            except Exception:
                pass
        try:
            os.killpg(self.process.pid, signal.SIGTERM)
        except ProcessLookupError:
            pass
        try:
            self.process.wait(timeout=3)
        except subprocess.TimeoutExpired:
            os.killpg(self.process.pid, signal.SIGKILL)
            self.process.wait()
        self.selector.close()
        self.process.stdin.close()
        self.process.stdout.close()


def write_evidence(name, value):
    target = EVIDENCE / name
    fd = os.open(target, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600)
    with os.fdopen(fd, "w") as stream:
        stream.write(json.dumps(value, indent=2) if not isinstance(value, str) else value)


def main():
    reject_historical_execution()
    EVIDENCE.mkdir(exist_ok=True)
    if (EVIDENCE / "kiro-authored-response.json").exists():
        raise RuntimeError("An authored result already exists; refusing an accidental repeat")
    sources = {name: (ROOT / name).read_text() for name in SOURCE_FILES}
    prompt = """You are writing code for a private Kiroween two-computer workbench. The source below belongs only to this new workbench. Do not use tools, read files, execute commands, access the network, or search anything. Return your code as text only; all tool attempts will be cancelled. Do not modify the existing offline bridge.

Create TWO new Python standard-library files, workbench_policy.py and tests/test_workbench_policy.py. Output ONLY a JSON object {"files":[{"path":"workbench_policy.py","content":"..."},{"path":"tests/test_workbench_policy.py","content":"..."}],"summary":"..."}. No markdown fences. Use complete runnable code and unittest tests. Keep the combined code below 350 lines.

Implement a practical, pure policy layer for the next app integration:
1. A fail-closed free_credit_gate(usage, minimum_remaining=20) returning a structured result with allowed, reason, remaining_free_credits. Input is the Kiro getUsage data shape shown below. Require exact KIRO FREE plan, isEnterprise false, overagesEnabled false, overageCapable false, addOnCredits exactly an empty list, no positive overage charges/currentOverages. Compute remaining base CREDIT allowance plus unexpired bonusCredits (daysUntilExpiry > 0). Reject missing required fields, wrong types including bool as numbers, nonfinite/negative numbers, used>limit/total, malformed lists, and insufficient free remaining. Never buy credits, alter billing or fall back to paid inference. Unknown information means denied, not assumed free. Test realistic monthly exhaustion with an available Kiroween bonus, exhausted bonus, expired bonus, missing fields, paid/enterprise state, purchased credits, NaN/inf, bool numeric and invalid accounting.
2. A tutoring policy for the optional learner mode: the user types their own program on the retro computer; Kiro offers hints and checks without taking over. Model a frozen LearningPolicy or equivalent with mode 'build' or 'learn', help style 'hint', 'explain', or 'check', and a pure decision method for actions. In learn mode allow explanation, hints and checking a supplied code snapshot; deny automatic edits, applying patches, completing the whole program or executing host commands. In build mode permit proposing a patch but applying it must require explicit per-change approval; never interpret a generic mode switch as edit approval. Do not conflate emulator code checks with arbitrary host command execution. Tests should prove switching modes cannot accidentally grant automatic edits and invalid actions/modes fail closed.
3. Document in module docstrings that these checks are policy inputs, not a filesystem/network sandbox or proof of live authentication; an app must enforce them before acting.

The current free usage shape (illustrative values, not a promise of a future balance): {"planName":"KIRO FREE","overagesEnabled":false,"overageCapable":false,"isEnterprise":false,"usageBreakdowns":[{"resourceType":"CREDIT","used":50,"limit":50,"currentOverages":0,"overageCharges":0}],"bonusCredits":[{"name":"kiroween-2026","used":12.55,"total":4000,"daysUntilExpiry":56}],"addOnCredits":[]}.

The existing bridge source and README follow. They are context only. Preserve its offline-only API and all safety restrictions.
""" + "\n\n".join("FILE " + name + "\n" + text for name, text in sources.items())
    write_evidence("authorized-source-manifest.json", {
        "sourceFiles": {name: hashlib.sha256(text.encode()).hexdigest() for name, text in sources.items()},
        "promptSha256": hashlib.sha256(prompt.encode()).hexdigest(),
        "purpose": "Kiro authors free-credit and optional tutoring policy modules; no tools or project edits by agent",
        "sourceScope": "new workbench only"})
    write_evidence("kiro-request.txt", prompt)
    with tempfile.TemporaryDirectory(prefix="kiroween-code-author-") as empty:
        session = DevSession(empty)
        receipt = {"engine": "Kiro CLI v3", "modelRequests": 0, "sourceFiles": list(SOURCE_FILES),
                   "automaticToolApprovals": 0, "toolRequestsCancelled": 0, "publicDeployment": False}
        try:
            init = session.request("initialize", {"protocolVersion": 1, "clientCapabilities": {},
                "clientInfo": {"name": "kiroween-private-development", "version": "0.1.0"}})
            if init.get("protocolVersion") != 1:
                raise RuntimeError("Unsupported protocol")
            before = session.usage()
            receipt["freeCreditsBefore"] = free_gate(before)
            write_evidence("credits-before.json", before)
            created = session.request("session/new", {"cwd": empty, "mcpServers": []})
            session.session_id = created["sessionId"]
            for config, value in (("autopilot", "off"), ("memoryReflection", "off"), ("contentCollection", "disabled")):
                options = session.request("session/set_config_option", {"sessionId": session.session_id, "configId": config, "value": value})
                observed = {option.get("id"): option.get("currentValue") for option in options.get("configOptions", [])}
                if observed.get(config) != value:
                    raise RuntimeError("Requested session policy was not confirmed")
            receipt["sessionConfiguration"] = {"autopilot": "off", "memoryReflection": "off", "contentCollection": "disabled"}
            write_evidence("development-receipt.json", receipt)
            print("FREE GATE PASSED; supervised text-only Kiro authorship starting", flush=True)
            receipt["modelRequests"] = 1
            answer = session.request("session/prompt", {"sessionId": session.session_id,
                "prompt": [{"type": "text", "text": prompt}]}, timeout=240)
            response = "".join(session.text)
            write_evidence("kiro-authored-response.txt", response)
            payload = json.loads(response)
            files = payload.get("files")
            if not isinstance(files, list) or {item.get("path") for item in files} != ALLOWED_FILES or len(files) != 2:
                raise RuntimeError("Kiro artifact paths were not exactly the approved new files")
            for item in files:
                if not isinstance(item.get("content"), str) or len(item["content"]) > 60000:
                    raise RuntimeError("Invalid generated file")
                path = ROOT / item["path"]
                if path.exists():
                    raise RuntimeError("Refusing to overwrite an existing source file")
            for item in files:
                (ROOT / item["path"]).write_text(item["content"])
            write_evidence("kiro-authored-response.json", payload)
            receipt["stopReason"] = answer.get("stopReason")
            receipt["authoredFiles"] = {item["path"]: hashlib.sha256(item["content"].encode()).hexdigest() for item in files}
            receipt["toolRequestsCancelled"] = session.tool_requests
            receipt["toolEvents"] = session.tool_events
            after = session.usage()
            write_evidence("credits-after.json", after)
            receipt["freeCreditsAfter"] = free_gate(after)
            receipt["observedCreditDelta"] = round(receipt["freeCreditsBefore"] - receipt["freeCreditsAfter"], 4)
            receipt["usageReportingMayLag"] = True
            write_evidence("development-receipt.json", receipt)
            print(json.dumps(receipt, indent=2), flush=True)
        except Exception as error:
            receipt["error"] = str(error)
            receipt["toolRequestsCancelled"] = session.tool_requests
            receipt["toolEvents"] = session.tool_events
            write_evidence("development-receipt.json", receipt)
            print("STOPPED:", str(error), flush=True)
            raise
        finally:
            session.close()


if __name__ == "__main__":
    main()
