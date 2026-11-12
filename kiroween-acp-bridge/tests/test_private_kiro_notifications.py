"""Production ACP parser with a real Python subprocess, never live Kiro.

The fixture supplies protocol traffic only. No account, model, network, billing,
credentials, sandbox bypass, or source mutation is involved.
"""
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import time
import unittest
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from bridge import BridgeError
from private_kiro import ACP, AGENT, SAFE_CONFIG, require_usage_capability

FAKE = Path(__file__).with_name('fake_pending_agent.py')


def wire(value):
    return (json.dumps({'jsonrpc': '2.0', **value}, ensure_ascii=False) + '\n').encode()


def update(kind='available_commands_update', *, session='idle-fixture', **fields):
    return wire({'method': 'session/update', 'params': {
        'sessionId': session, 'update': {'sessionUpdate': kind, **fields}}})


class PendingProfile:
    def __init__(self, payload, **delivery):
        self.settings = delivery
        self.payload = tempfile.TemporaryFile()
        self.payload.write(payload)
        self.payload.seek(0)
        self.reader, self.writer = os.pipe()

    def spawn(self, args):
        assert args == ['acp', '--agent-engine', 'v3', '--auth-method', 'cli']
        try:
            return subprocess.Popen(
                [sys.executable, '-u', str(FAKE), json.dumps(self.settings), str(self.reader), str(self.payload.fileno())],
                stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL,
                start_new_session=True, bufsize=0, pass_fds=(self.reader, self.payload.fileno()))
        finally:
            os.close(self.reader)

    def release(self):
        os.write(self.writer, b'x')

    def close(self):
        os.close(self.writer)
        self.payload.close()


class QueuedNotificationTests(unittest.TestCase):
    def adapter(self, payload, **delivery):
        profile = PendingProfile(payload, **delivery)
        self.addCleanup(profile.close)
        adapter = ACP(profile)
        self.addCleanup(adapter.close)
        adapter.request('initialize', {})
        adapter.request('session/new', {})
        adapter.safety_verified = True
        if not delivery.get('coalesced'):
            profile.release()
            self.assertTrue(adapter.selector.select(2), 'fixture must have queued bytes')
        return adapter

    def assert_blocked(self, payload, code, **delivery):
        adapter = self.adapter(payload, **delivery)
        with patch.object(adapter, 'send', wraps=adapter.send) as sent:
            with self.assertRaisesRegex(BridgeError, '^' + code + '$'):
                adapter.request('_kiro/account/getUsage', {})
            self.assertFalse(any('method' in call.args[0] for call in sent.call_args_list),
                             'blocked notification must prevent the next client RPC')
        return adapter, sent

    def test_complete_information_updates_work_coalesced_or_delayed(self):
        for delivery in ({'coalesced': True}, {}):
            with self.subTest(delivery=delivery):
                adapter = self.adapter(update(availableCommands=[]), **delivery)
                self.assertEqual(adapter.request('_kiro/account/getUsage', {}), ({}, ''))

    def test_notification_fragmentation_does_not_change_meaning(self):
        payload = update('session_info_update', title='Café', _meta={'future': {'displayOnly': True}})
        multibyte = payload.index('é'.encode()) + 1
        for delivery in ({'chunks': [1, 2, 7, 19]}, {'chunks': [multibyte]},
                         {'prefix': 9, 'chunks': [1, 3, 11]}):
            with self.subTest(delivery=delivery):
                adapter = self.adapter(payload, **delivery)
                self.assertEqual(adapter.request('_kiro/account/getUsage', {}), ({}, ''))
                self.assertEqual(adapter.buffer, b'')

    def test_safe_mode_and_full_safety_snapshots_remain_accepted(self):
        options = [{'id': key, 'currentValue': value} for key, value in SAFE_CONFIG.items()]
        adapter = self.adapter(update('current_mode_update', currentModeId=AGENT['name']) +
                               update('config_option_update', configOptions=options))
        self.assertEqual(adapter.request('_kiro/account/getUsage', {}), ({}, ''))
        self.assertTrue(adapter.safety_verified)

    def test_unknown_optional_notifications_are_ignored_without_answer_text(self):
        adapter = self.adapter(wire({'method': '_future/status', 'params': {'opaque': True}}) +
                               update('future_display_only', text='not an answer'))
        self.assertEqual(adapter.request('_kiro/account/getUsage', {}), ({}, ''))

    def test_foreign_and_malformed_session_updates_remain_blocked(self):
        for payload in (update(session='other'), update(session=''),
                        wire({'method': 'session/update', 'params': None})):
            with self.subTest(payload=payload):
                self.assert_blocked(payload, 'foreign_session_update')

    def test_idle_text_and_tool_events_never_reach_a_new_request(self):
        for kind, fields, code in (
            ('agent_message_chunk', {'content': {'type': 'text', 'text': 'stale answer'}}, 'unexpected_agent_text'),
            ('tool_call', {}, 'tool_attempt_blocked'),
            ('tool_call_update', {}, 'tool_attempt_blocked'),
            ('current_mode_update', {'currentModeId': 'vibe'}, 'text_only_agent_not_verified'),
            ('config_option_update', {'configOptions': []}, 'safe_session_config_not_verified'),
            ('config_option_update', {'configOptions': [{'id': 'autopilot', 'currentValue': 'on'}]}, 'safe_session_config_not_verified'),
        ):
            with self.subTest(kind=kind, fields=fields):
                self.assert_blocked(update(kind, **fields), code, chunks=[1, 7, 21])

    def test_pending_permission_is_cancelled_and_next_rpc_is_not_sent(self):
        payload = wire({'id': 'permission-1', 'method': 'session/request_permission', 'params': {}})
        adapter, sent = self.assert_blocked(payload, 'tool_or_capability_attempt_blocked')
        self.assertEqual(adapter.denied, 1)
        self.assertEqual(sent.call_args.args[0]['result'], {'outcome': {'outcome': 'cancelled'}})

    def test_pending_unknown_client_request_receives_error_not_approval(self):
        payload = wire({'id': 73, 'method': 'fs/read_text_file', 'params': {'path': '/private'}})
        _, sent = self.assert_blocked(payload, 'tool_or_capability_attempt_blocked')
        self.assertEqual(sent.call_args.args[0]['error']['code'], -32601)

    def test_old_response_cannot_attach_to_next_rpc(self):
        self.assert_blocked(wire({'id': 3, 'result': {}}), 'invalid_agent_protocol')

    def test_malformed_and_duplicate_key_envelopes_remain_blocked(self):
        for payload in (b'not-json\n', b'{"jsonrpc":"2.0","method":"first","method":"second"}\n',
                        b'{"jsonrpc":"2.0","method":"unknown","params":{"n":NaN}}\n',
                        wire({'method': 'session/update', 'result': {}}),
                        wire({'method': 'session/update', 'params': {'sessionId': 'idle-fixture', 'update': []}})):
            with self.subTest(payload=payload):
                self.assert_blocked(payload, 'invalid_agent_protocol')

    def test_truncated_frame_is_bounded_and_prevents_next_rpc(self):
        start = time.monotonic()
        self.assert_blocked(b'{"jsonrpc":', 'unexpected_agent_data')
        self.assertLess(time.monotonic() - start, 2)

    def test_oversized_frame_and_notification_flood_are_bounded(self):
        for payload in (wire({'method': 'future', 'params': 'x' * 200001}),
                        b'x' * 256001, update(availableCommands=[]) * 257):
            with self.subTest(size=len(payload)):
                self.assert_blocked(payload, 'agent_output_limit')

    def test_missing_usage_with_auth_methods_does_not_claim_signed_out(self):
        # Reconstruct the relevant shape, not a raw/certified runtime replay.
        # The retained 3.1.0 startup record advertised auth methods even after
        # its saved-login check succeeded, while omitting the usage extension.
        result = {'protocolVersion': 1, 'agentCapabilities': {'_meta': {'kiro': {
            'extensionMethods': ['_kiro/knowledge']}}}, 'authMethods': [
                {'id': 'aws-builder-id', 'name': 'AWS Builder ID'},
                {'id': 'aws-iam-identity-center', 'name': 'Identity Center'}]}
        with self.assertRaises(BridgeError) as error:
            require_usage_capability(result)
        self.assertEqual((error.exception.code, error.exception.status),
                         ('free_usage_capability_not_advertised', 502))


if __name__ == '__main__':
    unittest.main()
