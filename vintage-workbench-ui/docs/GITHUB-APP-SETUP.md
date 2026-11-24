# Enable GitHub sign-in for Boot the Attic

Source Control uses an owner-registered **GitHub App**, not a copied personal
access token. Users authorize the app on GitHub, install it on selected
repositories, then pick an account, repository, branch, and source folder.
The app sees only the intersection of the GitHub user's rights and the
installation's rights. Desktop-folder sync is still under File sync.

## One-time app registration

1. Choose the HTTPS origin users will open, ideally a stable,
   deployment-protected Vercel hostname. The URL must stay the same across
   redeploys. Do not use an unprotected test host.
2. Register an organization-owned GitHub App under the organization’s **Settings
   → Developer settings → GitHub Apps**. Set Homepage URL to the origin plus
   `/room.html`. Set **Callback URL** to the same origin plus
   `/api/github?action=callback`. Leave **Request user authorization (OAuth)
   during installation**, **Enable Device Flow**, **Webhook Active**, and
   redirect-on-install disabled. Sign-in is initiated separately by the IDE.
3. Grant repository **Contents: Read and write** and the default **Metadata:
   Read-only**. Select no other permissions or events. Keep the registration
   installable on **Any account** so external users can connect their own selected repositories. This setting does not change Vercel preview access. Enable expiring user authorization tokens. No GitHub
   App private key is required by this implementation.
4. Add these deployment-scoped Vercel environment variables and redeploy.
   Use the app's **Client ID**, not the numeric App ID.

   | Variable | Value |
   |---|---|
   | `ATTIC_GITHUB_ORIGIN` | Exact HTTPS origin, no slash or path |
   | `ATTIC_GITHUB_CLIENT_ID` | GitHub App Client ID |
   | `ATTIC_GITHUB_CLIENT_SECRET` | Generate in GitHub App settings, then add as Sensitive |
   | `ATTIC_GITHUB_APP_SLUG` | The slug from `github.com/apps/<slug>` |
   | `ATTIC_GITHUB_SESSION_KEY` | Separate random 32-byte hex key, e.g. `openssl rand -hex 32`; add as Sensitive |

   Never paste either secret into chat, a Git file, or a browser form inside Boot
   the Attic. Clients on other preview hostnames get a link to the configured
   origin instead of attempting an OAuth callback there.
5. Load the configured preview, open Source Control, sign in, and **install or
   manage the GitHub App** on a disposable test repository. Use **Only select
   repositories**. Return to the IDE and refresh if needed. Pick a branch with an
   initial commit. Confirm Fetch/Open, Commit and Push with a test workspace, not
   the project repository's main branch. No branch ref moves until Push.

A signed-in preview never requests a PAT. A same-origin function holds a
short-lived GitHub App user token in an encrypted, HttpOnly secure cookie,
binds OAuth to the browser via state and PKCE, and enforces same-origin writes.
No refresh token is retained. Sessions expire after at most eight hours and
can be disconnected locally; remove the authorization in GitHub to revoke it
there. Review and stage/push remain explicit; the implementation does not run
automatic background sync. Source Control can create a private repository with a starter README, then waits for explicit stage, commit, and push. Enable **Repository permissions → Repository creation: Read and write** on the GitHub App (where GitHub offers it) and approve the updated permissions on the installation. Do not grant broader Administration just to create repositories. If the permission is unavailable or the org prevents creation, use **Create on GitHub instead**, select **Private** and initialize a README, then add the repo to the existing app installation and refresh.

A reconnect remembers the target and previously accepted branch head locally,
without saving credentials or source files. If GitHub has moved ahead, review
incoming work before staging. A populated folder without a matching checkout
requires an explicit **Open GitHub Copy** or **Compare My Workspace** choice.
Comparison mode supports individual staging only to avoid wholesale reversals
or deletions. Save or export a separate local copy before replacing it; this
flow deliberately does not invent a merge.

References: [Lovable GitHub sync](https://docs.lovable.dev/integrations/github),
[GitHub App user authorization](https://docs.github.com/en/apps/creating-github-apps/authenticating-with-a-github-app/generating-a-user-access-token-for-a-github-app).
