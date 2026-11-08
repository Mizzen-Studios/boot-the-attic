"""Offline tests only: no native Kiro, auth, network or provider API calls."""
import json
from pathlib import Path
import socket
import tempfile
import unittest
from unittest.mock import patch, MagicMock
import hosted_vm_runtime as vm
from bridge import BridgeError


class FakeAdapter:
    def __init__(self, profile):
        self.profile = profile
        self.stopped = False
        self.called = []
    def status(self):
        return {'state': 'ready', 'login': {'state': 'not_started', 'token': 'SECRET'},
                'freeCredits': 9, 'token': 'SECRET', 'rawLog': 'SECRET'}
    def start_login(self):
        self.called.append('login')
        return self.status()
    def connect(self):
        self.called.append('connect')
        return self.status()
    def disconnect(self):
        self.called.append('disconnect')
        return self.status()
    def prompt(self, body):
        self.called.append(body)
        return {'text': 'Safe text', 'status': self.status()}
    def shutdown(self):
        self.stopped = True


class VMTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.root = Path(self.temp.name) / 'profile'
        self.profile = vm.VMProfile(self.root)
    def tearDown(self):
        self.temp.cleanup()
    def runtime(self, clock=lambda: 0):
        return vm.Runtime(self.profile, 10, adapter_factory=FakeAdapter, clock=clock, wall=lambda: 0)
    def test_fresh_profile_never_adopts(self):
        with self.assertRaises(FileExistsError):
            vm.VMProfile(self.root)
        self.assertEqual(self.root.stat().st_mode & 0o777, 0o700)
        self.assertFalse((self.root / 'home/.kiro').exists())
        self.assertEqual(json.loads(self.profile.agent_path.read_text())['tools'], [])
    def test_no_parent_environment_credentials(self):
        with patch.dict('os.environ', {'AWS_SECRET_ACCESS_KEY': 'SECRET',
                        'HTTPS_PROXY': 'https://user:password@proxy', 'LD_PRELOAD': 'evil'}):
            env = self.profile.environment()
        self.assertNotIn('SECRET', str(env))
        self.assertNotIn('HTTPS_PROXY', env)
        self.assertNotIn('LD_PRELOAD', env)
        self.assertEqual(env['HOME'], str(self.root / 'home'))
    def test_no_arbitrary_commands(self):
        for args, login in [(['sh', '-c', 'evil'], False), (vm.ACP_COMMAND, True),
                            (['login'], True), (vm.ACP_COMMAND + ['--trust-all-tools'], False)]:
            with self.assertRaises(BridgeError):
                self.profile.spawn(args, login=login)
    def test_fake_process_only(self):
        # Mock both immutable image metadata and Popen; never execute any CLI.
        info = MagicMock(st_mode=0o100555, st_uid=0)
        with patch.object(Path, 'lstat', return_value=info), \
             patch.object(Path, 'is_file', return_value=True), \
             patch.object(vm.os, 'access', return_value=True), \
             patch.object(vm.subprocess, 'Popen') as popen:
            self.profile.spawn(vm.ACP_COMMAND)
        args, kw = popen.call_args
        self.assertEqual(args[0], ['/opt/kiro/bin/kiro-cli', *vm.ACP_COMMAND])
        self.assertTrue(kw['close_fds'])
        self.assertEqual(kw['stderr'], vm.subprocess.DEVNULL)
        self.assertEqual(kw['cwd'], self.root / 'workspace')
    def test_bounds_and_strict_json(self):
        for payload in [b'{"op":"status","op":"login"}', b'{"x":NaN}',
                        b'[]', b'{}{}', b'\xff', b'{' * 2000, b'x' * 150001]:
            with self.assertRaises(BridgeError):
                vm.decode(payload, vm.MAX_REQUEST)
        a, b = socket.socketpair()
        try:
            a.sendall(b'x' * 100)
            a.shutdown(socket.SHUT_WR)
            with self.assertRaises(BridgeError):
                vm.receive(b, 10)
        finally:
            a.close(); b.close()
    def test_no_rpc_or_tool_controls(self):
        runtime = self.runtime()
        for req in [{'expiresAt': 9000, 'op': 'exec', 'command': 'sh'}, {'expiresAt': 9000, 'op': 'status', 'path': '/etc'},
                    {'expiresAt': 9000, 'op': 'session/request_permission'}, {'expiresAt': 9000, 'op': 'connect', 'tools': ['all']},
                    {'expiresAt': 9000, 'op': 'login', 'env': {'KEY': 'SECRET'}}]:
            self.assertFalse(runtime.handle(req)['ok'])
        self.assertEqual(runtime.adapter.called, [])
    def test_output_only_allowlisted_status(self):
        result = self.runtime().handle({'expiresAt': 9000, 'op': 'status'})
        self.assertNotIn('SECRET', str(result))
        self.assertEqual(result['result']['status']['isolation'], 'dedicated-provider-vm')
    def test_no_raw_exception(self):
        runtime = self.runtime()
        with patch.object(runtime.adapter, 'connect', side_effect=RuntimeError('SECRET /etc/file')):
            result = runtime.handle({'expiresAt': 9000, 'op': 'connect'})
        self.assertNotIn('SECRET', str(result))
        self.assertEqual(set(result), {'ok', 'error'})
    def test_expiry_stops_then_erases(self):
        now = [0]
        runtime = self.runtime(lambda: now[0])
        now[0] = 10
        self.assertEqual(runtime.handle({'expiresAt': 9000, 'op': 'status'})['error'], 'worker_expired')
        self.assertTrue(runtime.adapter.stopped)
        self.assertFalse(self.root.exists())
    def test_cleanup_failure_is_terminal(self):
        runtime = self.runtime()
        with patch.object(runtime.adapter, 'shutdown', side_effect=RuntimeError('SECRET')):
            result = runtime.handle({'expiresAt': 9000, 'op': 'close'})
        self.assertFalse(result['ok'])
        self.assertTrue(runtime.closed)
        self.assertTrue(self.root.exists())
        self.assertEqual(runtime.handle({'expiresAt': 9000, 'op': 'connect'})['error'], 'worker_expired')
    def test_gate_missing_or_mutable_is_rejected(self):
        with self.assertRaises(BridgeError):
            vm.verify_gate(Path(self.temp.name) / 'missing')
        gate = Path(self.temp.name) / 'gate.json'
        gate.write_text(json.dumps({**vm.REQUIRED_GATE, 'reviewId': 'r1',
                                   'vmId': 'vm1', 'expiresAt': 200}))
        # /tmp is mutable: a user-provided file cannot impersonate provisioning.
        with self.assertRaises(BridgeError):
            vm.verify_gate(gate, now=100)
    def test_gate_schema_and_expiration(self):
        gate = Path(self.temp.name) / 'gate.json'
        base = {**vm.REQUIRED_GATE, 'reviewId': 'r1', 'vmId': 'vm1', 'expiresAt': 200}
        info = MagicMock(st_uid=0, st_mode=0o100600, st_nlink=1, st_size=1000)
        for changes, success in [({}, True), ({'expiresAt': 99}, False),
                ({'expiresAt': 1001}, False), ({'hostCredentials': True}, False),
                ({'freshPerSession': 1}, False), ({'extra': 'x'}, False)]:
            gate.write_text(json.dumps({**base, **changes}))
            with patch.object(Path, 'stat', return_value=info), \
                 patch.object(vm.os, 'fstat', return_value=info):
                if success:
                    self.assertEqual(vm.verify_gate(gate, now=100), 100)
                else:
                    with self.assertRaises(BridgeError):
                        vm.verify_gate(gate, now=100)

    def test_deadline_properties(self):
        for expires in (None, True, False, 1.5, '11000', {}, [], 45001, 10**100):
            with self.subTest(expires=expires), self.assertRaises(BridgeError):
                vm.RequestDeadline(expires, wall=lambda: 0, clock=lambda: 0)
        for expires in (-100, -1, 0):
            with self.subTest(expires=expires), self.assertRaises(BridgeError):
                vm.RequestDeadline(expires, wall=lambda: 0, clock=lambda: 0)
        for expires in range(1, 45001, 317):
            clock = [0]
            deadline = vm.RequestDeadline(expires, wall=lambda: 0, clock=lambda: clock[0])
            deadline.check()
            clock[0] = expires / 1000
            with self.assertRaises(BridgeError):
                deadline.check()

    def test_late_envelope_never_dispatches(self):
        runtime = self.runtime()
        result = runtime.handle({'op': 'connect', 'expiresAt': 0})
        self.assertEqual(result, {'ok': False, 'error': 'request_expired'})
        self.assertEqual(runtime.adapter.called, [])
        self.assertTrue(runtime.closed)

    def test_missing_deadline_never_dispatches(self):
        runtime = self.runtime()
        self.assertEqual(runtime.handle({'op': 'connect'})['error'], 'invalid_request')
        self.assertEqual(runtime.adapter.called, [])

    def test_late_success_suppressed_and_closed(self):
        clock = [0]
        runtime = self.runtime(lambda: clock[0])
        def slow():
            clock[0] = 10
            return runtime.adapter.status()
        with patch.object(runtime.adapter, 'connect', side_effect=slow):
            result = runtime.handle({'op': 'connect', 'expiresAt': 9000})
        self.assertEqual(result, {'ok': False, 'error': 'request_expired'})
        self.assertTrue(runtime.closed)
        self.assertTrue(runtime.adapter.stopped)

    def test_slow_credit_preflight_cannot_send_prompt(self):
        clock = [100]
        runtime = vm.Runtime(self.profile, 900, clock=lambda: clock[0], wall=lambda: 0)
        adapter = runtime.adapter
        transport = object.__new__(vm.HostedACP)
        transport.profile = self.profile
        transport.session = 'fake-session'
        transport.close = MagicMock()
        adapter.transport = transport
        adapter.state = 'ready'
        def slow_usage(_transport):
            clock[0] += 10
            return 9
        body = {'text': 'test', 'requestId': '00000000-0000-0000-0000-000000000000', 'consent': True}
        with patch.object(adapter, '_usage', side_effect=slow_usage), \
             patch.object(vm.ACP, 'request') as request, patch.object(vm.os, 'write') as write:
            result = runtime.handle({'op': 'prompt', 'body': body, 'expiresAt': 9000})
        self.assertEqual(result, {'ok': False, 'error': 'request_expired'})
        request.assert_not_called()
        write.assert_not_called()
        self.assertTrue(runtime.closed)

    def test_deadline_checked_after_write_readiness(self):
        clock = [0]
        transport = object.__new__(vm.HostedACP)
        transport.profile = self.profile
        transport.proc = MagicMock()
        transport.closed = False
        self.profile.operation_deadline = vm.RequestDeadline(1000, wall=lambda: 0, clock=lambda: clock[0])
        def delayed_ready(*args):
            clock[0] = 1
            return ([], [transport.proc.stdin], [])
        with patch.object(vm.select, 'select', side_effect=delayed_ready), \
             patch.object(vm.os, 'write') as write, self.assertRaises(BridgeError):
            transport.send({'method': 'session/prompt'})
        write.assert_not_called()

    def test_stdin_alarm_is_installed_and_restored(self):
        stdin = MagicMock()
        stdin.buffer.read.side_effect = BridgeError('request_expired', 408)
        with patch.object(vm.sys, 'stdin', stdin), \
             patch.object(vm.signal, 'signal') as handler, \
             patch.object(vm.signal, 'setitimer') as timer, \
             patch.object(vm.socket, 'socket') as connect, self.assertRaises(BridgeError):
            vm.request()
        self.assertEqual(timer.call_args_list[0].args, (vm.signal.ITIMER_REAL, 45))
        self.assertEqual(timer.call_args_list[-1].args, (vm.signal.ITIMER_REAL, 0))
        self.assertEqual(handler.call_count, 2)
        connect.assert_not_called()

    def test_operation_timer_forces_terminal_shutdown(self):
        runtime = self.runtime()
        timer = MagicMock()
        callbacks = []
        def new_timer(delay, callback):
            self.assertGreater(delay, 0)
            self.assertLessEqual(delay, 45)
            callbacks.append(callback)
            return timer
        def inflight():
            callbacks[0]()
            return runtime.adapter.status()
        with patch.object(vm.threading, 'Timer', side_effect=new_timer), \
             patch.object(runtime.adapter, 'connect', side_effect=inflight):
            result = runtime.handle({'op': 'connect', 'expiresAt': 9000})
        self.assertEqual(result, {'ok': False, 'error': 'request_expired'})
        self.assertTrue(runtime.adapter.stopped)
        self.assertTrue(runtime.closed)
        timer.start.assert_called_once()
        timer.cancel.assert_called_once()

    def test_late_stdin_eof_cannot_connect_socket(self):
        stdin = MagicMock()
        stdin.buffer.read.return_value = b'{"op":"connect","expiresAt":1}'
        with patch.object(vm.sys, 'stdin', stdin), \
             patch.object(vm.signal, 'signal'), patch.object(vm.signal, 'setitimer'), \
             patch.object(vm.socket, 'socket') as connect, self.assertRaises(BridgeError):
            vm.request()
        connect.assert_not_called()

    def test_maximum_astral_answer_fits_bounded_response(self):
        answer = '\U0001f680' * vm.MAX_OUTPUT
        envelope = {'ok': True, 'result': {'text': answer, 'status': {'state': 'ready'}}}
        wire = vm.encode(envelope)
        self.assertGreater(len(wire), 1_200_000)
        self.assertLessEqual(len(wire), vm.MAX_RESPONSE)
        self.assertEqual(vm.decode(wire, vm.MAX_RESPONSE), envelope)
        with self.assertRaises(BridgeError):
            vm.encode({'ok': True, 'result': {'text': answer * 2}})


if __name__ == '__main__':
    unittest.main()
