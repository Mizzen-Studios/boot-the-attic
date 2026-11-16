# Source-only review: `vintage-workbench-ui/login_kiro.py`

I did not run, edit or observe anything. I did not write this helper and I'm not claiming acceptance. Line numbers aren't reliable in the pasted text, so I cite functions.

## What holds up

- **Terminal gate:** the three-stream `isatty` check runs before `Profile` is built.
- **Repository boundary:** the `resolve().is_relative_to(repo)` check runs before `Profile` is built.
- **Profile lock:** `Profile` holds the `flock` for the whole run. `close_fds=True` keeps the lock fd out of children.
- **Sandbox:** the command comes from `profile.command`, so bwrap, `--new-session` and `--die-with-parent` stay.
- **Environment:** only `TERM` is read from the caller, and only if it is on an allowlist.
- **`whoami` read:**
  - Output is bounded to 8 KiB.
  - There is one 15-second deadline.
  - `stdin` and `stderr` are discarded.
  - JSON with duplicate keys or non-finite numbers is rejected.
  - Only `provider` and a regex-checked `email` are ever printed, so unknown or secret fields are dropped.
- **Signal ordering in `terminate`:** it skips `killpg` once `returncode` is set, so a reused PID can't be signalled.
- **Interrupt handling:** a `KeyboardInterrupt` during `proc.wait` still runs `cleanup`.

## Blocking defects

**B1. The terminal is left raw after a kill.**
- The CLI draws an interactive menu on the real tty and probably puts it in raw mode.
- `run_login` kills it on timeout, on `KeyboardInterrupt` (in cooked mode SIGINT reaches only the helper, because the child is in its own session) and on signals.
- Nothing restores the termios state, so the user's shell is left with no echo or line editing.
- This is a source-level gap. Whether the CLI restores state itself is unverified, and a SIGKILL can't restore anything either way.

**B2. SIGTERM and SIGHUP skip all cleanup.**
- The child runs in its own session with `start_new_session=True`. Closing the terminal therefore sends SIGHUP to the helper only.
- With default handlers the helper dies without running `finally`.
- `--die-with-parent` probably kills bwrap, but the helper never confirms it, and B1 compounds.
- `serve_kiro.py` already converts SIGTERM to an interrupt. This helper should do the same.

**B3. Failure messages overstate or understate what was saved.**
- After a successful login, an `OSError` from the `whoami` spawn escapes as the generic main message: "could not finish… Check the official CLI". That doesn't say a login may be saved.
- The "did not complete login" and timeout messages say nothing about a previously saved account. If the profile already held an account, it is still saved and unchecked.

## Patch blocks

```python
# imports
import signal
import termios

def save_terminal(stream):
    try:
        return termios.tcgetattr(stream.fileno())
    except (termios.error, OSError, ValueError):
        return None

def restore_terminal(stream, saved):
    if saved is not None:
        try:
            termios.tcsetattr(stream.fileno(), termios.TCSAFLUSH, saved)
        except (termios.error, OSError, ValueError):
            pass
```

```python
# run_login: save after the isatty/repo checks, before Profile
    saved_tty = save_terminal(stdin)
    old_umask = os.umask(0o077)
    try:
        ...
    finally:
        try:
            restore_terminal(stdin, saved_tty)   # after child cleanup, which is the inner finally
            if profile is not None:
                profile.close()
        finally:
            os.umask(old_umask)
```

```python
# run_login: fixed wording
        except subprocess.TimeoutExpired:
            raise LoginError('Login timed out. It was stopped without retrying. A previously saved login was not checked and may remain.') from None
...
        if code != 0:
            raise LoginError('The CLI did not complete login. Any earlier or partial saved login was not checked. No model request was sent.')
...
        except LoginError as error:
            raise LoginError(f'{error} Login may be saved, but its identity was not confirmed.') from None
        except OSError:
            raise LoginError('The identity check could not start. Login may be saved, but its identity was not confirmed.') from None
```

```python
# main()
def _interrupt(signum, _frame):
    raise KeyboardInterrupt

def main(argv=None):
    ...
    args = parser.parse_args(argv)
    for sig in (signal.SIGTERM, signal.SIGHUP):
        signal.signal(sig, _interrupt)
    ...
    except Exception:
        print('The private login helper could not finish. Check the official CLI and private profile setup. No automatic retry was made. A login may already be saved.', file=sys.stderr)
        return 1
```

Notes on these patches:
- The `restore_terminal` call in the outer `finally` runs after the inner `cleanup`, so the child can't re-enter raw mode afterwards.
- `TCSAFLUSH` discards stray typed input.
- A backgrounded helper would get SIGTTOU on `tcsetattr`. That only matters if someone runs it with `&`, and the `isatty` gate doesn't prevent it.

## Non-blocking and optional

- **Per-spawn revalidation:**
  - `Profile.spawn()` rechecks directories, the marker and the agent file before each launch. The helper calls `profile.command()` directly and skips those checks.
  - The window is up to 10 minutes of interactive login before `whoami`.
  - The residual threat is the same OS user, which the docs already put outside the boundary.
  - Closing it needs a small `Profile` method or a `spawn` option, which means a production edit, so I leave it as optional.
- **Profile-lock error:** `BridgeError` such as `profile_in_use` gets the generic message. Mapping a few fixed codes ("stop serve_kiro.py first") would help. Never print the exception text.
- **Intended-provider check:**
  - The helper accepts Builder ID silently even if the user wanted Google.
  - An optional `--expect {google,builder-id}` flag would compare against the parsed identity and exit non-zero on mismatch, without forcing selection.
  - This is a design choice, not a defect.
- **Cleanup race:** `KeyboardInterrupt` between `Popen` returning and the `proc` assignment, or a second interrupt inside `cleanup`, can lose the handle. `--die-with-parent` partly covers this. It is a small window.
- **Doc inconsistency:**
  - `KIRO-PRIVATE.md` still says "Builder ID is the only sign-in provider in this slice" and that the UI runs `login --license free`.
  - The 16 November section contradicts the first claim.
  - `start_login` in `private_kiro.py` has a related behavior: the web "Sign in" can replace a Google login saved by this helper. The UI says "Builder ID", but it's worth a doc note.
- **Doc wording:** "Unknown identity formats fail closed" is accurate. Add that a Builder ID result is accepted and printed, not flagged.
- **Policy limit:** a matching email isn't evidence of a matching billing identity. The helper's printed advice already says this.

## Missing tests

These can all use the injectable `spawn`, `cleanup` and `profile_factory`.

1. **Termios restore:** use a pty pair. A fake child sets raw mode and gets killed on timeout and on `KeyboardInterrupt`. Assert the attributes are restored.
2. **Signals:** deliver SIGTERM and SIGHUP to `main` with a fake spawn. Assert cleanup runs, the lock is released and the exit code is 130.
3. **TTY gate order:** if any of the three streams is not a tty, `profile_factory` must not be called, and the profile directory must not be created.
4. **Repository boundary:** test both a plain path and a symlink that resolves into the repo. `profile_factory` must not be called in either case.
5. **Login exit paths:** run login exit 0, nonzero and timeout. Assert `whoami` is never spawned after nonzero or timeout, and that cleanup runs once per process.
6. **Cleanup failure:** if `cleanup` raises during an in-flight error, assert the final message is fixed text.
7. **`whoami` parsing:** cover duplicate keys, `NaN`, 8193 bytes, invalid UTF-8, a non-dict top level, and extra secret-looking fields. Assert none of these reach stdout or stderr.
8. **`whoami` I/O bounds:**
   - Output arrives in many tiny chunks and the deadline holds.
   - The pipe closes but the process doesn't exit.
   - Exit is nonzero after valid JSON.
9. **Provider matrix:** SocialGoogle with provider Google, BuilderId with no provider, and BuilderId carrying a `provider` key. The last, along with other mismatches, must be rejected.
10. **Email validation:** reject embedded newline, ESC, two `@`, and empty or oversized values.
11. **Spawn arguments:** assert the exact login argv, with no `--social` or `--license`. Assert the `whoami` argv, and that the environment contains only `profile.environment()` plus an allowlisted `TERM`.
12. **Spawn failure:** an `OSError` on the `whoami` spawn after a successful login yields the "may be saved" wording.
13. **Concurrent lock:** a second helper or `serve_kiro` against the same profile gets `profile_in_use` and spawns nothing.
14. **Live acceptance, which I can't do:**
    - The menu works under bwrap `--new-session` with no controlling tty.
    - The terminal state after Ctrl-C is acceptable.
    - A Google selection yields SocialGoogle.

Nothing here changes `PrivateKiro`, `serve_kiro.py` or any accounting, ACP or origin gate.