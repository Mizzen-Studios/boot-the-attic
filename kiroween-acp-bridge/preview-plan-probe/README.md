# Temporary protected Preview account-plan probe

This is a read-only diagnostic, not the hosted Kiro integration. Its source was
built as part of protected Preview deployment `dpl_BcEF8pCdkiznp191oNSwNTxNCAKG`:
https://second-life-private-preview-dnwqsyini-ols-ols4.vercel.app/api/private-kiro-plan-probe

The deployment is READY and Vercel Authentication protects all routes. The
stable preview alias was automatically moved by deployment creation, then
restored and verified to point to `dpl_bdAyiNU8GGdyRPKQmsP5gLTFriUC`.
640 existing assets were preserved by exact provider SHA1, with only vercel.json
replaced and the Function/package/lockfile added (644 deployment source files).

Invocation has **not** been performed. The connected protected-fetch tool needs
a temporary share link, which was not authorized. No share link was created.
No claim is made that workload OIDC can read Vercel's account API. The API remains
unverified and Kiro admission remains closed. Do not use an alternate access
route to bypass an access denial.

The probe automatically refuses requests at or after 8 November 2026 14:00 UTC.
It uses only the existing runtime identity via the official sync OIDC getter,
not token refresh, exchange or credential creation. It verifies exact Preview,
team, project, subject, issuer, audience and RS256 before one fixed read-only
GET to `https://api.vercel.com/v2/teams/team_uW4zZIujPY8dfjdMOhxwEIfY`.
It uses an eight-second overall deadline, refuses redirects, caps the response
at 256 KiB, never logs tokens or provider bodies, and returns only a sanitized
result. Every result includes `admission: "closed"` and `liveKiro: false`.

It does not access Blob or Sandbox, start Kiro, send a prompt, change billing or
permissions, or mount the app's hosted API. Hobby was freshly observed through
the connected deployment context before creation. The provider's Hobby limits
are the no-overage control, not a stale daily-charge sample.

Direct dependencies are pinned to registry-verified @vercel/oidc 4.0.7 and jose
6.2.15. The registry-generated lockfile pins all 25 installed packages. Local
installation used `--ignore-scripts --no-audit --no-fund`. Deployment config
requests the same flags. node_modules is excluded from source publication and
deployment uploads. Vercel reported Node26 and successful installation/build.
The package's Node>=24 range causes a build warning about future major versions;
this one-off expiring probe is not a supported ongoing runtime.

Focused tests: the probe's sixteen offline tests cover scope, expiry, rejected
API access, malformed responses and late token/verification timeouts. These are
not live API or browser acceptance evidence.
