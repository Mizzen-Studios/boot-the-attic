# Connect the protected preview to Kiro

This is the optional Boot the Attic connector for the exact protected preview
`https://boot-the-attic-github-preview-ols-ols4.vercel.app/room.html`. It
uses the official Kiro CLI ACP adapter already in the project. The preview
does not host Kiro, sign you in itself, or store your credentials.

1. On a supported Linux machine running the browser, install the official Kiro CLI V3,
   Python 3.11+ and bubblewrap. Read the repository's KIRO-PRIVATE.md for
   prerequisites, the dedicated profile and the passive readiness checker.
2. From `vintage-workbench-ui`, run the companion with an absolute CLI
   path and a dedicated private profile outside the checkout:
   ```sh
   python3 serve_kiro.py --cli /absolute/path/to/kiro-cli \
     --profile-root /absolute/path/to/private-attic-profile --port 8779 --allow-preview
   ```
3. Open the exact preview printed by the companion. From the IDE choose
   **Kiro → Connection & account** and enter the one-time-per-process
   pairing secret from the file printed in your terminal. Accept the
   browser's loopback permission if prompted. Use a current Chromium
   browser; if policy blocks loopback, open the companion's own local
   room or use the copy/paste route.
4. Choose **Sign in with Builder ID**, complete authorization at AWS,
   then **Connect saved login**. Review each request before sending. In
   Build mode separately review and approve any proposed file replacement.
   Disconnect before leaving the shared machine; stop the companion to
   revoke the pairing secret. Do not expose the companion through a
   public tunnel or reverse proxy.

The browser sends authenticated requests directly to `127.0.0.1:8779`;
Vercel does not receive the pairing secret, prompt, or reply. Pair only
if you trust the preview and the machine. Starting the companion without
`--allow-preview` keeps its original same-origin-only behaviour. Use only
one paired tab at a time. Browser compatibility depends on loopback
permissions. The adapter still requires verified free credits, a dedicated
isolated profile and a text-only ACP session. No host filesystem tools,
unreviewed edits, paid fallback or automatic retries. This is not a native
Kiro installation or a browser-only Kiro login.
