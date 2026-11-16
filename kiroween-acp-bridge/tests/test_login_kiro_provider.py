"""Independent offline provider-login tests. Never invokes Kiro or an account.

TTY doubles exercise orchestration; tiny Python peers exercise bounded pipe
reads; production Profile tests inspect commands without executing bubblewrap.
These are not evidence that an interactive provider menu or login works live.
"""
import contextlib
import io
import json
import os
from pathlib import Path
import pty
import select
import signal
import subprocess
import sys
import tempfile
import termios
import time
import unittest
from unittest.mock import Mock, patch

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / 'vintage-workbench-ui'))
sys.path.insert(0, str(ROOT / 'kiroween-acp-bridge'))
import login_kiro as login
from bridge import BridgeError
from private_kiro import Profile, terminate

GOOGLE = {'accountType': 'SocialGoogle', 'provider': 'Google', 'email': 'person@example.test'}
BUILDER = {'accountType': 'BuilderId', 'email': 'person@example.test'}


def encoded(value):
    return json.dumps(value).encode()


class Terminal(io.StringIO):
    def isatty(self):
        return True


class FakeProfile:
    def __init__(self, root=Path('/tmp/second-life-independent-profile')):
        self.root = root
        self.closed = False
        self.commands = []

    def command(self, args):
        self.commands.append(args)
        return ['isolated-fixture', *args]

    def environment(self):
        return {'HOME': '/profile/home', 'PATH': '/usr/bin:/bin', 'TERM': 'dumb'}

    def close(self):
        self.closed = True


class IdentityParserTests(unittest.TestCase):
    def test_same_email_does_not_collapse_provider_identity(self):
        self.assertEqual(login.parse_identity(encoded(GOOGLE)),
                         {'provider': 'Google (SocialGoogle)', 'email': GOOGLE['email']})
        self.assertEqual(login.parse_identity(encoded(BUILDER)),
                         {'provider': 'AWS Builder ID', 'email': BUILDER['email']})

    def test_extra_cli_fields_are_not_returned(self):
        data = dict(GOOGLE, token='private-sentinel', sessionId='private-session', accountId='private-account')
        result = login.parse_identity(encoded(data))
        self.assertEqual(set(result), {'provider', 'email'})
        self.assertNotIn('private-', json.dumps(result))

    def test_wrong_input_type_or_oversized_output_is_rejected(self):
        for raw in (None, '', encoded(GOOGLE).decode(), bytearray(encoded(GOOGLE)), b' ' * 8193):
            with self.subTest(type=type(raw).__name__), self.assertRaises(login.LoginError):
                login.parse_identity(raw)

    def test_exact_limit_is_supported(self):
        raw = encoded(GOOGLE)
        self.assertEqual(login.parse_identity(raw + b' ' * (8192 - len(raw)))['email'], GOOGLE['email'])

    def test_malformed_duplicate_nonfinite_and_nonobject_json_is_rejected(self):
        for raw in (b'', b'private-sentinel', b'\xff', b'null', b'[]', b'1', b'"hello"',
                    b'{"accountType":"BuilderId","accountType":"SocialGoogle","email":"p@x"}',
                    encoded(GOOGLE)[:-1] + b',"ignored":NaN}',
                    encoded(GOOGLE) + encoded(GOOGLE), b'[' * 2000 + b']' * 2000):
            with self.subTest(raw=raw[:30]), self.assertRaises(login.LoginError) as caught:
                login.parse_identity(raw)
            self.assertNotIn('private-sentinel', str(caught.exception))

    def test_unknown_or_inconsistent_provider_is_not_guessed(self):
        for data in ({}, dict(GOOGLE, provider='GitHub'), dict(GOOGLE, provider=None),
                     dict(GOOGLE, accountType='BuilderId'), dict(BUILDER, provider='BuilderId'),
                     dict(BUILDER, accountType='SocialGoogle'), dict(GOOGLE, accountType=True),
                     dict(GOOGLE, accountType='socialgoogle'), dict(GOOGLE, provider='Google\n')):
            with self.subTest(data=data), self.assertRaises(login.LoginError):
                login.parse_identity(encoded(data))

    def test_email_cannot_inject_terminal_controls_or_extra_lines(self):
        for email in (None, 1, [], '', 'x', 'p@@x', 'a b@x', 'a@x\n', 'a\r@x',
                      '\x1b[31mp@x', 'a\t@x', 'p@x\x00', 'é@x', 'p@x/path', 'a' * 253 + '@x'):
            with self.subTest(email=email), self.assertRaises(login.LoginError):
                login.parse_identity(encoded(dict(GOOGLE, email=email)))

    def test_email_limit_and_common_ascii_characters(self):
        for email in ('p@x', "first.last+tag@example.test", "o'connor@example.test", 'a' * 252 + '@x'):
            self.assertEqual(login.parse_identity(encoded(dict(GOOGLE, email=email)))['email'], email)


class IdentityReaderTests(unittest.TestCase):
    def peer(self, code):
        proc = subprocess.Popen([sys.executable, '-c', code], stdin=subprocess.DEVNULL,
                                stdout=subprocess.PIPE, stderr=subprocess.DEVNULL,
                                start_new_session=True)
        self.addCleanup(terminate, proc)
        return proc

    def test_real_pipe_reads_exact_bytes_without_parsing_or_echoing(self):
        raw = encoded(GOOGLE)
        proc = self.peer(f'import os; os.write(1, {raw!r})')
        self.assertEqual(login.read_identity_output(proc), raw)

    def test_real_pipe_handles_fragmented_json(self):
        raw = encoded(GOOGLE)
        proc = self.peer(f'import os,time; os.write(1,{raw[:10]!r}); time.sleep(.02); os.write(1,{raw[10:]!r})')
        self.assertEqual(login.read_identity_output(proc), raw)

    def test_real_pipe_exact_limit_and_one_byte_over(self):
        self.assertEqual(len(login.read_identity_output(self.peer('import os; os.write(1,b"x"*8192)'))), 8192)
        with self.assertRaisesRegex(login.LoginError, 'too large'):
            login.read_identity_output(self.peer('import os; os.write(1,b"x"*8193)'))

    def test_real_pipe_nonzero_exit_does_not_return_private_output(self):
        with self.assertRaisesRegex(login.LoginError, 'could not confirm') as caught:
            login.read_identity_output(self.peer('import os; os.write(1,b"private-sentinel"); raise SystemExit(3)'))
        self.assertNotIn('private-sentinel', str(caught.exception))

    def test_reader_has_deadline_with_silent_open_pipe(self):
        with patch.object(login, 'IDENTITY_TIMEOUT', .15), self.assertRaisesRegex(login.LoginError, 'timed out'):
            login.read_identity_output(self.peer('import time; time.sleep(10)'))

    def test_eof_does_not_allow_unbounded_wait_for_live_process(self):
        with patch.object(login, 'IDENTITY_TIMEOUT', .15), self.assertRaisesRegex(login.LoginError, 'timed out'):
            login.read_identity_output(self.peer('import os,time; os.close(1); time.sleep(10)'))


class TerminalEnvironmentTests(unittest.TestCase):
    def test_only_allowlisted_term_extends_profile_environment(self):
        profile = FakeProfile()
        for term in login.SAFE_TERMS:
            with self.subTest(term=term), patch.dict(os.environ, {'TERM': term, 'SECRET_TOKEN': 'private', 'DISPLAY': ':9', 'DBUS_SESSION_BUS_ADDRESS': 'private'}, clear=True):
                self.assertEqual(login.terminal_environment(profile),
                                 {'HOME': '/profile/home', 'PATH': '/usr/bin:/bin', 'TERM': term})

    def test_absent_unknown_or_control_term_falls_back(self):
        for term in (None, '', 'xterm\nprivate', 'arbitrary', 'xterm;do-not-run'):
            with self.subTest(term=term), patch.dict(os.environ, {} if term is None else {'TERM': term}, clear=True):
                self.assertEqual(login.terminal_environment(FakeProfile())['TERM'], 'dumb')


class LoginLifecycleTests(unittest.TestCase):
    def setUp(self):
        self.stdin, self.stdout, self.stderr = Terminal(), Terminal(), Terminal()
        self.profile = FakeProfile()
        self.factory = Mock(return_value=self.profile)
        self.login_proc = Mock(name='login-process')
        self.login_proc.wait.return_value = 0
        self.identity_proc = Mock(name='identity-process')
        self.spawn = Mock(side_effect=[self.login_proc, self.identity_proc])
        self.cleanup = Mock()
        self.reader = patch.object(login, 'read_identity_output', return_value=encoded(GOOGLE)).start()
        self.capture = patch.object(login, 'capture_terminal_settings', return_value=('fixture-fd', []), create=True).start()
        self.restore = patch.object(login, 'restore_terminal_settings', create=True).start()
        self.addCleanup(patch.stopall)

    def run_helper(self):
        return login.run_login('/approved/kiro-cli', self.profile.root, stdin=self.stdin,
                               stdout=self.stdout, stderr=self.stderr, profile_factory=self.factory,
                               spawn=self.spawn, cleanup=self.cleanup)

    def test_every_stream_must_be_tty_before_profile_or_path_access(self):
        originals = self.stdin, self.stdout, self.stderr
        for attribute in ('stdin', 'stdout', 'stderr'):
            self.stdin, self.stdout, self.stderr = originals
            setattr(self, attribute, io.StringIO())
            with patch.object(Path, 'resolve', side_effect=AssertionError('Path must not be inspected')):
                with self.assertRaisesRegex(login.LoginError, 'real terminal'):
                    self.run_helper()
            self.factory.assert_not_called()
            self.spawn.assert_not_called()
            self.capture.assert_not_called()

    def test_stream_without_isatty_is_rejected(self):
        self.stdin = object()
        with self.assertRaisesRegex(login.LoginError, 'real terminal'):
            self.run_helper()
        self.factory.assert_not_called()

    def test_repository_profile_is_rejected_before_factory(self):
        self.profile.root = ROOT / 'vintage-workbench-ui/src/private-profile'
        with self.assertRaisesRegex(login.LoginError, 'outside the source repository'):
            self.run_helper()
        self.factory.assert_not_called()

    def test_success_uses_only_fixed_interactive_login_then_whoami(self):
        self.assertEqual(self.run_helper()['provider'], 'Google (SocialGoogle)')
        self.assertEqual(self.profile.commands, [['login', '--use-device-flow'], ['whoami', '--format', 'json']])
        self.login_proc.wait.assert_called_once_with(timeout=600)
        self.assertEqual([c.args[0] for c in self.cleanup.call_args_list], [self.login_proc, self.identity_proc])
        self.assertTrue(self.profile.closed)
        self.restore.assert_called_once_with(self.capture.return_value)
        self.assertIn('Google (SocialGoogle)', self.stdout.getvalue())
        self.assertIn('not a connected chat session', self.stdout.getvalue())
        self.assertIn('may block sending', self.stdout.getvalue())

    def test_login_inherits_terminal_but_identity_output_is_private(self):
        self.run_helper()
        first, second = [c.kwargs for c in self.spawn.call_args_list]
        for kwargs in (first, second):
            self.assertTrue(kwargs['close_fds'])
            self.assertTrue(kwargs['start_new_session'])
            self.assertEqual(kwargs['umask'], 0o077)
            self.assertEqual(kwargs['cwd'], self.profile.root)
            self.assertNotIn('shell', kwargs)
        self.assertIs(first['stdin'], self.stdin)
        self.assertIs(first['stdout'], self.stdout)
        self.assertIs(first['stderr'], self.stderr)
        self.assertEqual((second['stdin'], second['stdout'], second['stderr']),
                         (subprocess.DEVNULL, subprocess.PIPE, subprocess.DEVNULL))

    def test_builder_identity_is_reported_honestly_not_relabelled_google(self):
        self.reader.return_value = encoded(BUILDER)
        self.assertEqual(self.run_helper()['provider'], 'AWS Builder ID')
        self.assertIn('AWS Builder ID', self.stdout.getvalue())
        self.assertNotIn('Google (SocialGoogle)', self.stdout.getvalue())

    def test_nonzero_login_stops_without_identity_or_retry(self):
        self.login_proc.wait.return_value = 1
        with self.assertRaisesRegex(login.LoginError, 'did not complete login'):
            self.run_helper()
        self.assertEqual(self.spawn.call_count, 1)
        self.reader.assert_not_called()
        self.cleanup.assert_called_once_with(self.login_proc)
        self.assertTrue(self.profile.closed)
        self.restore.assert_called_once_with(self.capture.return_value)

    def test_timeout_stops_login_without_identity_or_retry(self):
        self.login_proc.wait.side_effect = subprocess.TimeoutExpired('private-sentinel', 600)
        with self.assertRaisesRegex(login.LoginError, 'Login timed out') as caught:
            self.run_helper()
        self.assertNotIn('private-sentinel', str(caught.exception))
        self.assertEqual(self.spawn.call_count, 1)
        self.cleanup.assert_called_once_with(self.login_proc)
        self.assertTrue(self.profile.closed)
        self.restore.assert_called_once_with(self.capture.return_value)

    def test_interrupt_cleans_login_and_does_not_continue(self):
        self.login_proc.wait.side_effect = KeyboardInterrupt
        with self.assertRaises(KeyboardInterrupt):
            self.run_helper()
        self.cleanup.assert_called_once_with(self.login_proc)
        self.assertEqual(self.spawn.call_count, 1)
        self.assertTrue(self.profile.closed)
        self.restore.assert_called_once_with(self.capture.return_value)

    def test_failed_login_cleanup_blocks_identity_and_reports_uncertainty(self):
        self.cleanup.side_effect = OSError('private-sentinel')
        with self.assertRaisesRegex(login.LoginError, 'cleanup could not be confirmed') as caught:
            self.run_helper()
        self.assertNotIn('private-sentinel', str(caught.exception))
        self.assertEqual(self.spawn.call_count, 1)
        self.reader.assert_not_called()
        self.restore.assert_called_once_with(self.capture.return_value)

    def test_bad_identity_is_not_printed_and_login_is_disclosed_as_possibly_saved(self):
        self.reader.return_value = b'private-sentinel'
        with self.assertRaisesRegex(login.LoginError, 'Login may be saved') as caught:
            self.run_helper()
        self.assertNotIn('private-sentinel', str(caught.exception) + self.stdout.getvalue())
        self.assertNotIn('Saved account:', self.stdout.getvalue())
        self.assertEqual(self.cleanup.call_count, 2)
        self.assertTrue(self.profile.closed)
        self.restore.assert_called_once_with(self.capture.return_value)

    def test_identity_read_timeout_is_cleaned_without_retry(self):
        self.reader.side_effect = login.LoginError('Account identity check timed out.')
        with self.assertRaisesRegex(login.LoginError, 'Login may be saved'):
            self.run_helper()
        self.assertEqual(self.spawn.call_count, 2)
        self.assertEqual(self.cleanup.call_count, 2)

    def test_identity_spawn_error_discloses_partial_login_without_raw_details(self):
        self.spawn.side_effect = [self.login_proc, OSError('private-sentinel /private/path')]
        with self.assertRaisesRegex(login.LoginError, 'Login may be saved') as caught:
            self.run_helper()
        self.assertNotIn('private-sentinel', str(caught.exception))
        self.assertNotIn('/private/path', str(caught.exception))
        self.assertEqual(self.spawn.call_count, 2)
        self.cleanup.assert_called_once_with(self.login_proc)
        self.assertTrue(self.profile.closed)
        self.restore.assert_called_once_with(self.capture.return_value)

    def test_identity_read_error_discloses_partial_login_without_raw_details(self):
        self.reader.side_effect = OSError('private-sentinel /private/path')
        with self.assertRaisesRegex(login.LoginError, 'Login may be saved') as caught:
            self.run_helper()
        self.assertNotIn('private-sentinel', str(caught.exception))
        self.assertNotIn('/private/path', str(caught.exception))
        self.assertEqual(self.spawn.call_count, 2)
        self.assertEqual(self.cleanup.call_count, 2)
        self.assertTrue(self.profile.closed)
        self.restore.assert_called_once_with(self.capture.return_value)

    def test_identity_cleanup_failure_never_prints_success(self):
        self.cleanup.side_effect = [None, OSError('private-sentinel')]
        with self.assertRaisesRegex(login.LoginError, 'Identity-check cleanup could not be confirmed') as caught:
            self.run_helper()
        self.assertNotIn('Saved account:', self.stdout.getvalue())
        self.assertRegex(str(caught.exception), 'Login may (be|remain) saved')

    def test_identity_interrupt_is_cleaned(self):
        self.reader.side_effect = KeyboardInterrupt
        with self.assertRaises(KeyboardInterrupt):
            self.run_helper()
        self.assertEqual(self.cleanup.call_count, 2)
        self.assertTrue(self.profile.closed)

    def test_spawn_failure_does_not_retry_or_clean_nonexistent_process(self):
        self.spawn.side_effect = OSError('private-sentinel')
        with self.assertRaises(OSError):
            self.run_helper()
        self.assertEqual(self.spawn.call_count, 1)
        self.cleanup.assert_not_called()
        self.assertTrue(self.profile.closed)

    def test_umask_is_private_during_construction_and_restored_on_failure(self):
        seen = []
        def factory(*args):
            mask = os.umask(0o077)
            seen.append(mask)
            raise ValueError('fixture setup error')
        self.factory.side_effect = factory
        old = os.umask(0o027)
        try:
            with self.assertRaises(ValueError):
                self.run_helper()
            actual = os.umask(0o027)
            self.assertEqual(actual, 0o027)
            self.assertEqual(seen, [0o077])
            self.spawn.assert_not_called()
            self.restore.assert_called_once_with(self.capture.return_value)
        finally:
            os.umask(old)

    def test_terminal_capture_failure_refuses_before_profile_or_process(self):
        self.capture.side_effect = login.LoginError('Terminal settings could not be captured.')
        with self.assertRaisesRegex(login.LoginError, 'could not be captured'):
            self.run_helper()
        self.factory.assert_not_called()
        self.spawn.assert_not_called()
        self.restore.assert_not_called()

    def test_terminal_is_captured_before_profile_construction(self):
        def factory(*_):
            self.capture.assert_called_once_with(self.stdin)
            return self.profile
        self.factory.side_effect = factory
        self.run_helper()
        self.restore.assert_called_once_with(self.capture.return_value)

    def test_terminal_restore_occurs_after_child_cleanup_and_profile_close(self):
        def restore(_):
            self.assertTrue(self.profile.closed)
            self.assertEqual(self.cleanup.call_count, 2)
        self.restore.side_effect = restore
        self.run_helper()
        self.restore.assert_called_once()


class RealTerminalRestorationTests(unittest.TestCase):
    def exercise(self, outcome):
        # A native terminal menu can change tty flags before failing or being
        # killed. Use a local Python peer, never an account or the Kiro CLI.
        master, slave = pty.openpty()
        before = termios.tcgetattr(slave)
        streams = [os.fdopen(os.dup(slave), mode) for mode in ('r', 'w', 'w')]
        processes = []
        code = ('import termios,time; a=termios.tcgetattr(0); '
                'a[3] &= ~(termios.ECHO | termios.ICANON); '
                'termios.tcsetattr(0,termios.TCSANOW,a); ' +
                ('time.sleep(10)' if outcome in ('timeout', 'interrupt') else
                 'raise SystemExit(2)' if outcome == 'failed' else 'raise SystemExit(0)'))
        def spawn(command, **kwargs):
            peer = code if 'login' in command else f'import os; os.write(1,{encoded(GOOGLE)!r})'
            proc = subprocess.Popen([sys.executable, '-c', peer],
                                    **{key: value for key, value in kwargs.items() if key != 'cwd'})
            processes.append(proc)
            if outcome == 'interrupt':
                original_wait = proc.wait
                def wait(**_kwargs):
                    deadline = time.monotonic() + 2
                    while termios.tcgetattr(slave) == before and time.monotonic() < deadline:
                        time.sleep(.005)
                    self.assertNotEqual(termios.tcgetattr(slave), before, 'peer must change terminal flags first')
                    proc.wait = original_wait
                    raise KeyboardInterrupt
                proc.wait = wait
            return proc
        def cleanup(proc):
            terminate(proc)
            if outcome == 'cleanup-failed':
                raise OSError('private-sentinel')
        try:
            error = (self.assertRaises(KeyboardInterrupt) if outcome == 'interrupt' else
                     contextlib.nullcontext() if outcome == 'success' else self.assertRaises(login.LoginError))
            with patch.object(login, 'LOGIN_TIMEOUT', .3), error:
                result = login.run_login('/fixture/cli', '/tmp/fixture-profile',
                                        stdin=streams[0], stdout=streams[1], stderr=streams[2],
                                        profile_factory=lambda *_: FakeProfile(), spawn=spawn, cleanup=cleanup)
                self.assertEqual(result['provider'], 'Google (SocialGoogle)')
            self.assertEqual(termios.tcgetattr(slave), before,
                             'Helper must restore tty settings even if the native menu exits uncleanly')
            self.assertTrue(all(proc.poll() is not None for proc in processes))
        finally:
            for proc in processes:
                terminate(proc)
            termios.tcsetattr(slave, termios.TCSANOW, before)
            for stream in streams:
                stream.close()
            os.close(slave)
            os.close(master)

    def test_failed_interactive_process_cannot_leave_owner_terminal_raw(self):
        self.exercise('failed')

    def test_success_restores_real_terminal(self):
        self.exercise('success')

    def test_timeout_restores_real_terminal(self):
        self.exercise('timeout')

    def test_interrupt_restores_real_terminal(self):
        self.exercise('interrupt')

    def test_cleanup_error_still_restores_real_terminal(self):
        self.exercise('cleanup-failed')

    def test_terminal_capture_and_restore_errors_are_sanitized(self):
        stream = Mock()
        stream.fileno.side_effect = OSError('private-sentinel')
        with self.assertRaises(login.LoginError) as captured:
            login.capture_terminal_settings(stream)
        self.assertNotIn('private-sentinel', str(captured.exception))
        with patch.object(login.termios, 'tcsetattr', side_effect=OSError('private-sentinel')):
            with self.assertRaises(login.LoginError) as restored:
                login.restore_terminal_settings((0, []))
        self.assertNotIn('private-sentinel', str(restored.exception))

    def exercise_main_signal(self, cancellation_signal):
        master, slave = pty.openpty()
        before = termios.tcgetattr(slave)
        peer = ('import os,termios,time; a=termios.tcgetattr(0); '
                'a[3] &= ~(termios.ECHO | termios.ICANON); '
                'termios.tcsetattr(0,termios.TCSANOW,a); '
                'os.write(1,b"PEER_READY\\n"); time.sleep(10)')
        bootstrap = f'''
import functools,subprocess,sys
from pathlib import Path
sys.path.insert(0,{str(ROOT / 'vintage-workbench-ui')!r})
import login_kiro as login
class FixtureProfile:
    def __init__(self,root,cli): self.root=root
    def command(self,args): return args
    def environment(self): return {{'PATH':'/usr/bin:/bin','TERM':'dumb'}}
    def close(self): pass
peers=[]
commands=[]
def spawn(command,**kwargs):
    commands.append(command)
    assert command == ['login','--use-device-flow']
    kwargs.pop('cwd',None)
    proc=subprocess.Popen([sys.executable,'-c',{peer!r}],**kwargs)
    peers.append(proc)
    return proc
login.run_login=functools.partial(login.run_login,profile_factory=FixtureProfile,spawn=spawn)
result=login.main(['--cli','/fixture/cli','--profile-root','/tmp/fixture-profile'])
print('ALL_PEERS_REAPED=' + str(all(p.poll() is not None for p in peers)),flush=True)
print('COMMAND_COUNT=' + str(len(commands)),flush=True)
raise SystemExit(result)
'''
        proc = subprocess.Popen([sys.executable, '-B', '-c', bootstrap],
                                stdin=slave, stdout=slave, stderr=slave,
                                start_new_session=True)
        output = bytearray()
        try:
            deadline = time.monotonic() + 5
            while b'PEER_READY' not in output and time.monotonic() < deadline:
                if select.select([master], [], [], .1)[0]:
                    output.extend(os.read(master, 4096))
            self.assertIn(b'PEER_READY', output, 'fixture menu must start before cancellation')
            self.assertNotEqual(termios.tcgetattr(slave), before)
            os.kill(proc.pid, cancellation_signal)
            self.assertEqual(proc.wait(timeout=5), 130)
            while select.select([master], [], [], .05)[0]:
                output.extend(os.read(master, 4096))
            self.assertEqual(termios.tcgetattr(slave), before)
            self.assertIn(b'ALL_PEERS_REAPED=True', output)
            self.assertIn(b'COMMAND_COUNT=1', output)
            self.assertIn(b'Login cancelled.', output)
            self.assertNotIn(b'Saved account:', output)
        finally:
            terminate(proc)
            termios.tcsetattr(slave, termios.TCSANOW, before)
            os.close(slave)
            os.close(master)

    def test_actual_main_sigterm_reaps_menu_and_restores_terminal(self):
        self.exercise_main_signal(signal.SIGTERM)

    def test_actual_main_sighup_reaps_menu_and_restores_terminal(self):
        self.exercise_main_signal(signal.SIGHUP)


class ProductionProfileBoundaryTests(unittest.TestCase):
    def setUp(self):
        patch.object(login, 'capture_terminal_settings', return_value=('fixture-fd', []), create=True).start()
        patch.object(login, 'restore_terminal_settings', create=True).start()
        self.addCleanup(patch.stopall)

    def test_real_profile_command_and_environment_without_executing_it(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp) / 'profile'
            processes = [Mock(), Mock()]
            processes[0].wait.return_value = 0
            spawn = Mock(side_effect=processes)
            with patch.dict(os.environ, {'TERM': 'xterm-256color', 'AWS_SECRET_ACCESS_KEY': 'private-sentinel', 'HOME': '/private-home', 'DISPLAY': ':2'}, clear=True), \
                    patch.object(login, 'read_identity_output', return_value=encoded(GOOGLE)):
                result = login.run_login(Path('/usr/bin/true'), root, stdin=Terminal(), stdout=Terminal(), stderr=Terminal(), spawn=spawn, cleanup=Mock())
            self.assertEqual(result['provider'], 'Google (SocialGoogle)')
            for call in spawn.call_args_list:
                cmd = call.args[0]
                self.assertIn('--unshare-user', cmd)
                self.assertIn('--unshare-pid', cmd)
                self.assertIn('--new-session', cmd)
                self.assertIn('--die-with-parent', cmd)
                self.assertIn('--cap-drop', cmd)
                self.assertEqual(cmd[cmd.index('--bind') + 1:cmd.index('--bind') + 3], [str(root), '/profile'])
                env = call.kwargs['env']
                self.assertEqual(env['HOME'], '/profile/home')
                self.assertNotIn('AWS_SECRET_ACCESS_KEY', env)
                self.assertNotIn('DISPLAY', env)
                self.assertNotIn('private-sentinel', repr(call))
            for name in ('', 'home', 'workspace', 'runtime'):
                self.assertEqual((root / name).stat().st_mode & 0o077, 0)
            # Successful cleanup released the same production profile lock.
            profile = Profile(root, Path('/usr/bin/true'))
            profile.close()

    def test_existing_general_directory_is_not_adopted(self):
        with tempfile.TemporaryDirectory() as tmp:
            spawn = Mock()
            with self.assertRaisesRegex(BridgeError, 'dedicated_profile_required'):
                login.run_login('/usr/bin/true', Path(tmp), stdin=Terminal(), stdout=Terminal(), stderr=Terminal(), spawn=spawn)
            spawn.assert_not_called()
            self.assertEqual(list(Path(tmp).iterdir()), [])

    def test_symlink_profile_is_rejected_without_spawning(self):
        with tempfile.TemporaryDirectory() as tmp:
            target = Path(tmp) / 'target'
            target.mkdir(mode=0o700)
            link = Path(tmp) / 'profile'
            link.symlink_to(target)
            spawn = Mock()
            with self.assertRaisesRegex(BridgeError, 'profile_symlink_rejected'):
                login.run_login('/usr/bin/true', link, stdin=Terminal(), stdout=Terminal(), stderr=Terminal(), spawn=spawn)
            spawn.assert_not_called()
            self.assertEqual(list(target.iterdir()), [])

    def test_locked_profile_is_rejected_without_spawning(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp) / 'profile'
            profile = Profile(root, Path('/usr/bin/true'))
            try:
                spawn = Mock()
                with self.assertRaisesRegex(BridgeError, 'profile_in_use'):
                    login.run_login('/usr/bin/true', root, stdin=Terminal(), stdout=Terminal(), stderr=Terminal(), spawn=spawn)
                spawn.assert_not_called()
            finally:
                profile.close()


class MainSafetyTests(unittest.TestCase):
    def test_main_restores_previous_cancellation_handlers(self):
        originals = {sig: signal.getsignal(sig) for sig in (signal.SIGTERM, signal.SIGHUP)}
        with patch.object(login, 'run_login', return_value=GOOGLE):
            self.assertEqual(login.main(['--cli', '/fixture/cli', '--profile-root', '/fixture/profile']), 0)
        for sig, handler in originals.items():
            self.assertIs(signal.getsignal(sig), handler)

    def test_main_redacts_unexpected_errors_and_returns_failure(self):
        stderr = io.StringIO()
        with patch.object(login, 'run_login', side_effect=OSError('private-token /private/path')), contextlib.redirect_stderr(stderr):
            self.assertEqual(login.main(['--cli', '/fixture/cli', '--profile-root', '/fixture/profile']), 1)
        self.assertNotIn('private-token', stderr.getvalue())
        self.assertNotIn('/private/path', stderr.getvalue())
        self.assertIn('No automatic retry', stderr.getvalue())

    def test_main_interrupt_is_not_success(self):
        stderr = io.StringIO()
        with patch.object(login, 'run_login', side_effect=KeyboardInterrupt), contextlib.redirect_stderr(stderr):
            self.assertEqual(login.main(['--cli', '/fixture/cli', '--profile-root', '/fixture/profile']), 130)
        self.assertIn('may remain saved', stderr.getvalue())

    def test_actual_non_tty_invocation_does_not_create_profile(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp) / 'must-not-exist'
            result = subprocess.run([sys.executable, '-B', str(ROOT / 'vintage-workbench-ui/login_kiro.py'),
                                     '--cli', '/not-read', '--profile-root', str(root)],
                                    stdin=subprocess.DEVNULL, capture_output=True, timeout=5)
            self.assertEqual(result.returncode, 1)
            self.assertIn(b'real terminal', result.stderr)
            self.assertEqual(result.stdout, b'')
            self.assertFalse(root.exists())


if __name__ == '__main__':
    unittest.main()
