# Kiroween offline ACP bridge

> **Recovery update, 5 November 2026:** The sections below describe the original
> offline HTTP bridge, whose restrictions are unchanged. A separate explicit
> developer-only run (`kiro_development_run.py`, not an HTTP endpoint) subsequently
> made one authorized, free-only Kiro request and obtained real policy source and
> tests. Its immutable original response and credit receipt are in `evidence/`.
> `workbench_policy.py` now includes three assistant hardening fixes, recorded in
> `evidence/assistant-hardening.json`; it is not represented as unchanged Kiro output.
> The recovered suite passes 76 tests. The original offline-CLI compatibility limit
> below is separate from successful online text-only development.

A foundational, private connectivity prototype for the two-computer workbench. A local app client can start an existing Kiro CLI, initialize ACP v1, create one empty session, read sanitized state, and disconnect. It is **not live generation, a sign-in UI, a hosted service, or the retro workbench**.

The offline bridge is assistant-authored scaffolding. The separately authorized
development run sent this new bridge's source and README to Kiro for policy-module
authorship. It did not send unrelated projects or credentials. The HTTP bridge
itself still has no prompt, generation, or authentication endpoint.

## Requirements and quick start

- Linux, Python 3.11 or newer, system libseccomp supporting all required calls, Linux pidfds, and readable process-parent metadata in `/proc`.
- An existing official Kiro CLI and a dedicated, owner-only Kiro directory. The directory must contain owner-only `home/`, `runtime/`, `tmp/`, and `xdg-runtime/` subdirectories. Do not point this at a normal home directory or a shared account directory.
- No package install, dependency download, cloud service, or paid account upgrade is needed for these offline tests. The included tests use a fake agent, not Kiro.

```sh
python3 -m unittest discover -s tests -v
python3 -m py_compile bridge.py offline_guard.py offline_smoke.py client.py

# Explicitly opt in to the installed CLI. Network stays blocked for that process.
python3 bridge.py --cli /absolute/path/to/kiro-cli --private-root /absolute/path/to/dedicated-kiro
```

The server prints a loopback URL and a path to its private token file. It never prints the token. Use the provided native client with those values:

```sh
python3 client.py --url http://127.0.0.1:PORT --token-file /printed/private/path/token start
python3 client.py --url http://127.0.0.1:PORT --token-file /printed/private/path/token session
python3 client.py --url http://127.0.0.1:PORT --token-file /printed/private/path/token status
python3 client.py --url http://127.0.0.1:PORT --token-file /printed/private/path/token disconnect
```

Ctrl-C / SIGTERM stops the server and agent process group, removes the control token and temporary empty workspace. The terminal shutdown flag prevents a delayed HTTP request from starting a child after shutdown. Disconnect is not Kiro account sign-out; no credential files are removed.

## Exact app API

All endpoints require `Authorization: Bearer <ephemeral local token>`, an exact `Host: 127.0.0.1:PORT`, and no query string. This local control token is not a Kiro credential.

| Endpoint | Body | Meaning |
| --- | --- | --- |
| GET `/v1/status` | none | Sanitized connectivity, authentication observations, restrictions and counters |
| POST `/v1/start` | `{}` | Launch the guarded CLI and send one fixed ACP `initialize` |
| POST `/v1/session` | `{}` | Send one fixed `session/new` with the bridge-created empty directory and no MCP servers |
| POST `/v1/disconnect` | `{}` | Abort pending work, terminate agent, remove empty workspace |

POST requires `Content-Type: application/json`. Only a literal empty object with optional outer whitespace is accepted. There is no arbitrary RPC or command forwarding, prompt, project path, supplied MCP server, credential entry, authentication, mode-setting, permission approval, or file API.

Repeated start/session clicks are idempotent after success. Concurrent operations get `operation_in_progress`. Failed operations must be disconnected before retrying if a child was started. Each new launch has a new generation; old responses cannot restore a cancelled session.

Browser requests must have this server's exact origin; missing Origin is allowed only as the native-client case. Bearer authentication is required in both cases. Unrelated origins and cross-site Fetch metadata are rejected. No CORS permission is emitted. This API is not intended for an arbitrary hosted web page. It does not yet solve hosted-judge access, pairing UX, mobile access, or multi-user tenancy.

## Honest state

- `initialized` proves protocol negotiation, not authentication.
- `session_created` proves the local CLI returned a session ID in offline conditions. The ID is not exposed or retained for future prompts.
- `offline_session_created_not_online_verified` does not prove the account is still valid, login/logout works, model calls work, or free credits remain.
- `permissionPolicy: cancel_all` means any ACP permission request is answered with the ACP cancelled outcome. Filesystem and terminal requests are refused. There is no approve control.
- `reportedMode` is a bounded summary of the CLI's advertised mode. It is not a claim that Kiro's internal tools are supervised. An advertised `autopilot` mode stays visibly `autopilot`.
- `contentCollection` is an observed, recognized configuration value or `not_verified`. The bridge does not change Kiro's collection settings and does not infer that collection is off.
- `supervisedModelExecutionVerified: false`, `promptEnabled: false`, and `filesystemSandbox: false` are intentional and must stay visible in any app using this prototype.

## Security boundary

1. HTTP binds only IPv4 loopback. A random 256-bit token is generated for each server lifetime and written atomically to a mode-0600 file in a mode-0700 directory. Request/response logs do not contain credentials. Exact Host prevents DNS rebinding; exact Origin and token checks protect against unrelated web pages. Duplicate security headers, unknown methods, transfer encoding, oversized bodies and invalid framing are rejected.
2. A separate launcher installs a fail-closed Linux seccomp filter before executing Kiro. There is no threaded `preexec_fn`. The parent closes inherited descriptors except stdio pipes and a one-use guard-readiness pipe, which closes before Kiro starts. No socket or token-file descriptor is inherited. A separate pipe lifeline lets the supervisor detect bridge-process death; it is never inherited by Kiro.
3. Direct external networking is unavailable: `socket`, `connect`, bind/listen/accept and io_uring are blocked. Only unnamed AF_UNIX **stream** socketpairs remain for Rust's child-process handshake. Other families, datagram and seqpacket pairs are blocked. Socket I/O on the process tree's private stream pairs is retained for that handshake; they cannot dial external endpoints. The guard self-tests socket denial and unsafe-pair denial before acknowledging readiness.
4. A Linux subreaper supervisor adopts orphaned descendants, including children that create their own session or process group. During cleanup it verifies each target is its own child using `waitid` and pidfds before stopping and killing it, preventing accidental signalling of a recycled unrelated PID. Namespace changes, ptrace, pidfd_getfd and process-memory read/write syscalls remain denied. Timeout, protocol errors, disconnect and shutdown terminate the agent tree, including detached children that ignore SIGTERM. The bridge also triggers cleanup if it dies. This is trusted-CLI supervision, not a hostile process sandbox.
5. Child environment is an explicit allowlist. API keys, proxy variables, SSH agents, cloud keys, loader injection and unrelated account variables are not inherited. Existing isolated Kiro credentials stay in their original directory; the bridge never reads or returns their contents.
6. The agent starts in a fresh empty directory. No project, source, prompt or user content is supplied. No ACP client file/terminal capability is advertised, no MCP server is supplied, and every permission request is cancelled.
7. ACP input is bounded and validated. Arbitrary agent output, stderr, account details, auth URLs, session IDs, tool text and error text are not exposed. Only bounded known state values and counters cross the HTTP boundary.

**Limits:** this is not an untrusted-code or filesystem sandbox. The trusted installed CLI still has the OS user's readable/writable filesystem access and may update its own account/runtime/log files. Empty cwd is not filesystem isolation. Local malware running as the same OS user is outside this boundary. File-based IPC or a malicious executable are not covered. Do not attach a user project or enable prompts by simply adding an endpoint. A real build-capable integration needs explicit filesystem isolation, supported sign-in/out, scoped permissions, account separation, cancellation tests, free-credit checks and a reviewed data-sharing boundary first.

## Offline verification

Default tests cover guarded fake-agent initialization/session, environment filtering, private IPC, denied sockets/io_uring, permission cancellation, rejected file requests, error sanitization, protocol mismatches, malformed and oversized output, crashes, timeouts, wrong IDs, repeated requests, cancellation and restart, detached process-tree cleanup, terminal shutdown, guard setup failures, private directory checks, HTTP origin/Host/token checks and rejected arbitrary payloads.

The optional actual CLI smoke check sends only the two fixed handshake/session messages:

```sh
python3 offline_smoke.py --cli /absolute/path/to/kiro-cli --private-root /absolute/path/to/dedicated-kiro
```

It prints a sanitized report and always shuts down. It does not call `authenticate`, `session/prompt`, change mode, approve a tool, refresh a token deliberately, or verify credits. See `VERIFICATION.md` for the recorded result, not a promise of capabilities beyond that test.

## Files

- `bridge.py`: narrow local HTTP API, lifecycle and ACP transport.
- `offline_guard.py`: fail-closed Linux child guard.
- `client.py`: local/native client example using the token file.
- `offline_smoke.py`: opt-in actual CLI connectivity check.
- `tests/`: deterministic, no-network fake ACP tests.
- `VERIFICATION.md` and `verification.json`: sanitized evidence and limits.

Source plan: https://chatgpt.com/space/page_bbba5111ed7481919d3fd317a2292f09
