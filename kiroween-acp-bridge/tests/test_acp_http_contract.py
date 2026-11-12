"""Real loopback HTTP -> production adapter -> subprocess ACP, no account/network service.

This verifies wire behavior with an explicit fake peer, not live Kiro acceptance.
"""
import contextlib
import http.client
import json
from pathlib import Path
import subprocess
import sys
import tempfile
import threading
import time
import unittest
import uuid
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
sys.path.insert(0, str(Path(__file__).resolve().parents[2] / 'vintage-workbench-ui'))
from bridge import BridgeError
from private_kiro import PrivateKiro, require_usage_capability
from serve_kiro import KiroServer


class ContractProfile:
    def __init__(self, root, scenario):
        self.root, self.scenario = root, scenario
        self.record = root / 'fixture-wire.jsonl'
        self.record.touch(mode=0o600)
        self.spawns = []

    def spawn(self, args, *, login=False):
        # Auth must never be launched just because a peer advertised it.
        assert login is False
        assert args == ['acp', '--agent-engine', 'v3', '--auth-method', 'cli']
        self.spawns.append(args)
        return subprocess.Popen([sys.executable, '-u',
            str(Path(__file__).with_name('fake_acp_contract_agent.py')),
            self.scenario, str(self.record)], stdin=subprocess.PIPE,
            stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, bufsize=0,
            start_new_session=True, env={'PATH': '/usr/bin:/bin'})

    def messages(self, direction='client'):
        # A running subprocess may be appending the final line while we poll.
        complete_lines = self.record.read_text().split('\n')[:-1]
        return [row['message'] for line in complete_lines
                if (row := json.loads(line))['direction'] == direction]

    def methods(self):
        return [message['method'] for message in self.messages() if 'method' in message]


@contextlib.contextmanager
def running(scenario='ok'):
    with tempfile.TemporaryDirectory(prefix='second-life-acp-contract-') as tmp:
        profile = ContractProfile(Path(tmp), scenario)
        app = PrivateKiro(profile)
        server = KiroServer(app)
        thread = threading.Thread(target=server.serve_forever, daemon=True)
        thread.start()
        try:
            yield server, app, profile
        finally:
            app.shutdown()
            server.shutdown()
            server.server_close()
            thread.join(3)


def request(server, route='status', body=None, *, token=None, origin=None):
    conn = http.client.HTTPConnection('127.0.0.1', server.server_port, timeout=5)
    headers = {'Authorization': 'Bearer ' + (server.token if token is None else token),
               'Origin': origin or server.expected_origin}
    if body is not None:
        headers['Content-Type'] = 'application/json'
    try:
        conn.request('GET' if body is None else 'POST', '/api/kiro/' + route,
                     None if body is None else json.dumps(body), headers)
        response = conn.getresponse()
        return response.status, json.loads(response.read())
    finally:
        conn.close()


def prompt_body():
    return {'text': 'Explain this test loop.', 'consent': True, 'requestId': str(uuid.uuid4())}


class ACPHTTPContractTests(unittest.TestCase):
    def assert_private(self, value):
        encoded = json.dumps(value)
        for forbidden in ('private-account-sentinel', 'private-auth-sentinel',
                          'private-session-sentinel', '--untrusted-auth-command', 'untrusted.invalid'):
            self.assertNotIn(forbidden, encoded)

    def test_passive_status_and_invalid_origin_never_start_cli(self):
        with running() as (server, app, profile):
            self.assertEqual(request(server)[0], 200)
            self.assertEqual(request(server, 'connect', {}, origin='https://hosted-preview.invalid')[0], 403)
            self.assertEqual(request(server, 'connect', {}, token='wrong')[0], 401)
            self.assertEqual(profile.spawns, [])
            self.assertEqual(profile.messages(), [])

    def test_full_http_to_stdio_contract_and_exact_text_scope(self):
        with running() as (server, app, profile):
            code, state = request(server, 'connect', {})
            self.assertEqual((code, state['state']), (200, 'ready'))
            self.assertFalse(state['policy']['liveCliIntegrationVerified'])
            before = profile.methods()
            self.assertEqual(before, ['initialize', '_kiro/account/getUsage', 'session/new',
                                      *['session/set_config_option'] * 3])
            self.assertEqual(request(server, 'connect', {})[0], 200)
            self.assertEqual(request(server)[0], 200)
            self.assertEqual(profile.methods(), before, 'idempotent connect/status must not consume credits')
            code, answer = request(server, 'prompt', prompt_body())
            self.assertEqual(code, 200)
            self.assertEqual(answer['text'], 'A local fixture answer.')
            self.assertEqual(profile.methods(), before + ['_kiro/account/getUsage', 'session/prompt', '_kiro/account/getUsage'])
            self.assert_private(answer)
            request(server, 'disconnect', {})
            self.assertIsNone(app.transport)
            self.assertEqual(len(profile.spawns), 1)

    def test_fragmented_stdio_lines_reassemble(self):
        with running('fragmented') as (server, _, profile):
            self.assertEqual(request(server, 'connect', {})[0], 200)
            code, answer = request(server, 'prompt', prompt_body())
            self.assertEqual(code, 200)
            self.assertEqual(answer['text'], 'A local fixture answer. ✓')
            self.assertEqual(profile.methods().count('session/prompt'), 1)

    def test_auth_advertisement_without_usage_does_not_infer_sign_in_state(self):
        with running('signed-out') as (server, app, profile):
            code, error = request(server, 'connect', {})
            self.assertEqual((code, error['error']), (502, 'free_usage_capability_not_advertised'))
            self.assertIn('do not establish whether you are signed in', error['message'])
            self.assertNotIn('Use Sign in', error['message'])
            self.assertFalse(error['diagnostic']['modelRequestMayHaveBeenSent'])
            self.assert_private(error)
            self.assert_private(request(server)[1])
            self.assertEqual(profile.methods(), ['initialize'])
            self.assertEqual(app.prompts, 0)
            self.assertIsNone(app.transport)
            self.assertEqual(len(profile.spawns), 1)
            self.assertEqual(request(server, 'connect', {}, token='wrong')[1]['error'], 'unauthorized')

    def test_auth_advertisement_is_not_itself_a_signed_out_claim(self):
        with running('signed-in-auth-advertised') as (server, _, profile):
            code, state = request(server, 'connect', {})
            self.assertEqual((code, state['state']), (200, 'ready'))
            self.assert_private(state)
            self.assertNotIn('authenticate', profile.methods())

    def test_bad_or_missing_capabilities_stop_before_usage_session_or_prompt(self):
        for scenario, error in [('malformed-auth', 'invalid_agent_protocol'),
                                ('malformed-methods', 'free_usage_capability_not_advertised'),
                                ('missing-usage', 'free_usage_capability_not_advertised'),
                                ('version-two', 'unsupported_protocol')]:
            with self.subTest(scenario=scenario), running(scenario) as (server, app, profile):
                code, result = request(server, 'connect', {})
                self.assertEqual(code, 502)
                self.assertEqual(result['error'], error)
                self.assertEqual(profile.methods(), ['initialize'])
                self.assertEqual(app.prompts, 0)
                self.assert_private(result)

    def test_paid_capability_is_never_a_paid_fallback(self):
        with running('paid') as (server, app, profile):
            code, error = request(server, 'connect', {})
            self.assertEqual((code, error['error']), (402, 'free_credit_gate_denied'))
            self.assertEqual(profile.methods(), ['initialize', '_kiro/account/getUsage'])
            self.assertEqual(app.prompts, 0)

    def test_unconsented_or_extended_body_cannot_reach_acp(self):
        with running() as (server, _, profile):
            request(server, 'connect', {})
            before = profile.methods()
            for change in ({'consent': False}, {'mcpServers': []}, {'sessionId': 'another-owner'},
                           {'path': '/etc/passwd'}, {'authToken': 'do-not-forward'}):
                self.assertEqual(request(server, 'prompt', dict(prompt_body(), **change))[0], 400)
            self.assertEqual(profile.methods(), before)

    def test_auth_error_and_disconnect_never_replay_request_id(self):
        with running('auth-error') as (server, app, profile):
            request(server, 'connect', {})
            body = prompt_body()
            code, error = request(server, 'prompt', body)
            self.assertEqual((code, error['error']), (502, 'kiro_authentication_required'))
            self.assertTrue(error['diagnostic']['modelRequestMayHaveBeenSent'])
            self.assert_private(error)
            request(server, 'disconnect', {})
            profile.scenario = 'ok'
            request(server, 'connect', {})
            code, error = request(server, 'prompt', body)
            self.assertEqual((code, error['error']), (409, 'request_already_attempted'))
            self.assertEqual(profile.methods().count('session/prompt'), 1)
            self.assertEqual(app.prompts, 1)

    def test_transport_drop_is_uncertain_and_never_retried(self):
        with running('drop') as (server, _, profile):
            request(server, 'connect', {})
            code, error = request(server, 'prompt', prompt_body())
            self.assertEqual((code, error['error']), (503, 'agent_disconnected'))
            self.assertTrue(error['diagnostic']['modelRequestMayHaveBeenSent'])
            request(server)
            self.assertEqual(profile.methods().count('session/prompt'), 1)

    def test_permission_and_token_requests_receive_denial_never_tokens(self):
        for scenario in ('permission', 'token-request'):
            with self.subTest(scenario=scenario), running(scenario) as (server, app, profile):
                request(server, 'connect', {})
                with patch.object(app.transport, 'send', wraps=app.transport.send) as sent:
                    code, error = request(server, 'prompt', prompt_body())
                self.assertEqual((code, error['error']), (403, 'tool_or_capability_attempt_blocked'))
                # Spy delegates to the real pipe write; no fake return value.
                # Peer may be terminated before it records receiving this denial.
                denial = [call.args[0] for call in sent.call_args_list
                          if call.args[0].get('id') == 'agent-request']
                expected = ({'result': {'outcome': {'outcome': 'cancelled'}}} if scenario == 'permission'
                            else {'error': {'code': -32601, 'message': 'Client capability disabled'}})
                self.assertEqual(denial, [{'jsonrpc': '2.0', 'id': 'agent-request', **expected}])
                self.assert_private(error)
                self.assertEqual(profile.methods().count('session/prompt'), 1)

    def test_completed_answer_survives_failed_postflight_without_retry(self):
        with running('post-paid') as (server, app, profile):
            request(server, 'connect', {})
            code, answer = request(server, 'prompt', prompt_body())
            self.assertEqual(code, 200)
            self.assertEqual(answer['text'], 'A local fixture answer.')
            self.assertIn('Do not resend', answer['notice'])
            self.assertEqual(answer['status']['state'], 'disconnected_after_error')
            self.assertIsNone(app.transport)
            self.assertEqual(profile.methods().count('session/prompt'), 1)

    def test_invalid_empty_jsonrpc_envelope_cannot_be_ignored(self):
        with running('empty-envelope') as (server, app, _):
            request(server, 'connect', {})
            code, error = request(server, 'prompt', prompt_body())
            self.assertEqual((code, error['error']), (502, 'invalid_agent_protocol'))
            self.assertNotIn('text', error)
            self.assertIsNone(app.transport)

    def test_http_disconnect_cancels_inflight_without_late_answer(self):
        with running('slow') as (server, app, profile):
            request(server, 'connect', {})
            received = []
            worker = threading.Thread(target=lambda: received.append(request(server, 'prompt', prompt_body())))
            worker.start()
            until = time.monotonic() + 3
            while 'session/prompt' not in profile.methods() and time.monotonic() < until:
                time.sleep(.01)
            self.assertIn('session/prompt', profile.methods())
            self.assertEqual(request(server, 'disconnect', {})[0], 200)
            worker.join(3)
            self.assertFalse(worker.is_alive())
            self.assertEqual(len(received), 1)
            self.assertNotEqual(received[0][0], 200)
            self.assertNotIn('text', received[0][1])
            self.assertEqual(app.state, 'disconnected')
            self.assertIsNone(app.transport)

    def test_two_servers_do_not_accept_other_owner_pairing_or_start_other_profile(self):
        with running() as (first, _, one), running() as (second, app, two):
            self.assertEqual(request(first, 'connect', {})[0], 200)
            self.assertEqual(request(second, 'connect', {}, token=first.token)[0], 401)
            self.assertEqual(two.spawns, [])
            self.assertIsNone(app.transport)
            self.assertEqual(len(one.spawns), 1)


class CapabilityBoundTests(unittest.TestCase):
    """Local defensive bounds, not maximum values promised by ACP itself."""
    def result(self, *, methods=None, auth=None, version=1):
        return {'protocolVersion': version, 'authMethods': [] if auth is None else auth,
                'agentCapabilities': {'_meta': {'kiro': {'extensionMethods': methods}}}}

    def test_extension_count_bound_and_value_length(self):
        usage = '_kiro/account/getUsage'
        for methods in ([usage], [usage] * 512, [usage, 'x' * 256]):
            self.assertIsNone(require_usage_capability(self.result(methods=methods)))
        for methods in ([usage] * 513, [usage, 'x' * 257], [usage, ''],
                        [usage, None], usage, {}, True):
            with self.subTest(methods=str(methods)[:40]):
                with self.assertRaisesRegex(BridgeError, 'free_usage_capability_not_advertised'):
                    require_usage_capability(self.result(methods=methods))

    def test_auth_count_bound_and_descriptor_lengths(self):
        method = {'id': 'login', 'name': 'Login'}
        for auth in ([method], [method] * 32, [{'id': 'x' * 256, 'name': 'y' * 256}]):
            with self.assertRaisesRegex(BridgeError, 'free_usage_capability_not_advertised'):
                require_usage_capability(self.result(auth=auth))
        for auth in ([method] * 33, [{'id': 'x' * 257, 'name': 'Login'}],
                     [{'id': 'login', 'name': 'y' * 257}], [{'id': '', 'name': 'Login'}],
                     [{'id': 'login', 'name': ''}], [None], method, 'login', False):
            with self.subTest(auth=str(auth)[:40]):
                with self.assertRaisesRegex(BridgeError, 'invalid_agent_protocol'):
                    require_usage_capability(self.result(auth=auth))

    def test_supported_usage_does_not_interpret_unused_auth_descriptors(self):
        self.assertIsNone(require_usage_capability(self.result(
            methods=['_kiro/account/getUsage'], auth={'unused': 'opaque'})))

    def test_protocol_version_is_not_coerced(self):
        for version in (True, 1.0, '1', 2, None):
            with self.subTest(version=version):
                with self.assertRaisesRegex(BridgeError, 'unsupported_protocol'):
                    require_usage_capability(self.result(
                        methods=['_kiro/account/getUsage'], version=version))

    def test_incomplete_wire_log_record_is_not_parsed_during_poll(self):
        with tempfile.TemporaryDirectory() as tmp:
            profile = ContractProfile(Path(tmp), 'ok')
            row = json.dumps({'direction': 'client', 'message': {'method': 'initialize'}})
            profile.record.write_text(row + '\n' + '{"partial')
            self.assertEqual(profile.methods(), ['initialize'])


if __name__ == '__main__':
    unittest.main()
