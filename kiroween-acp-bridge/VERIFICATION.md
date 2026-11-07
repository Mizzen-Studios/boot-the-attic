# Verification record: historical offline bridge and separate developer run

Date: 5 November 2026. Private local prototype only.

## Recovery update

The historical offline-bridge result below is retained for accuracy and must not
be confused with the separate developer-only online run. The latter successfully
obtained Kiro-authored policy and test files in one text-only model request after
checking `KIRO FREE`, disabled overages and unpurchased credits. The saved before
and after snapshots show 3987.45 and 3986.12 free bonus credits remaining, an
observed 1.33-credit delta; usage reporting may lag. No tool requests were approved.
See `evidence/development-receipt.json` and the preserved authored response.

Recovery testing found and fixed missing-overage-accounting and numeric overflow
edge cases in the generated policy. These assistant changes and original/current
hashes are disclosed in `evidence/assistant-hardening.json`. The current bridge,
policy and hardening suite passes 76 tests (`evidence/recovery-tests.txt`).

The statements below about no model/source transmission apply only to the
historical offline test, not to the separately authorized development run.

## Historical offline checks passed

- Python syntax compilation for bridge, guard, client, and opt-in smoke script.
- 25 deterministic offline tests using the included fake ACP process.
- These include initialize/session lifecycle, repeated and concurrent calls, cancellation/restart, denied permissions and file access, fixed method/body allowlists, secret filtering, malformed/oversized responses, wrong request IDs, timeouts/crashes, HTTP token/Host/Origin restrictions, private-directory checks, fail-closed guard setup, detached-child cleanup, terminal shutdown, and agent survival after the spawning HTTP handler exits.
- Inside each fake child: external IPv4, IPv6 and Unix socket creation fails; io_uring fails; only AF_UNIX STREAM private socketpairs are allowed, while datagram/seqpacket and other-family pairs fail.
- A read-only security review identified lifecycle issues which were fixed, including terminal shutdown, failed-start workspace cleanup, unresolved guard syscalls, detached child cleanup, and thread-scoped parent-death signalling. The final implementation uses a process-owned pipe lifeline instead of PDEATHSIG.

## Historical strict-offline actual CLI result: blocked

The last actual-CLI test launched the existing isolated Kiro CLI 3.0.0 in an empty temporary directory with the guard installed. The process disconnected before an initialize response. A bounded diagnostic confirmed the v3 node/server files existed and reported that the v3 engine could not be spawned. The exact incompatible operation was not conclusively identified.

No initialize/session success is claimed for this bridge. The final pipe-lifeline change was verified with fake-process tests; the actual CLI was not rerun after that final lifecycle-only change. `verification.json` is the sanitized last actual-CLI report.

A separate earlier, simpler offline feasibility probe was reported to have succeeded. That does not prove compatibility with this stricter bridge. Reusing that simpler guard in an explicit private development configuration is a possible next step, but is not implemented here or presented as public-production security.

## Not verified or implemented by that historical offline probe

- Live Kiro authentication, account validity, login/logout, expiry recovery, model output, available free credits or credit consumption.
- Hosted browser sign-in or judge access, Android pairing, multi-user tenancy, or a complete workbench.
- Kiro-authored source or native builds through that offline probe. Separate historical authored responses are indexed in `../KIRO-PROVENANCE.md`.
- Filesystem isolation or safety for arbitrary generated/untrusted code. The installed trusted CLI retains the OS user's filesystem access.

For that offline probe only: no prompts, model calls, source, project content, or user-supplied data were sent to Kiro. No public deployment, external sharing, checkout, subscription, or paid call was made. Direct external networking stayed disabled for agent processes throughout testing. Existing credentials were not copied or returned.

## 6 November 2026 reconciliation

The separate online developer receipt above remains valid historical evidence;
none of the scoped offline exclusions negate it. The later private own-account
service and reviewed source workflow are documented in
`../vintage-workbench-ui/KIRO-REVIEWED-PROPOSALS.md`. Their genuine account-to-model
acceptance remains unverified. No new authentication or model request was made
during that implementation. Root `.kiro` files are assistant-authored context,
not a new Kiro usage receipt. See `../KIRO-PROVENANCE.md` for the evidence index.
