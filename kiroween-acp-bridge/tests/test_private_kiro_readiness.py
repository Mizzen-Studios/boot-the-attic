"""Offline fake-agent diagnostics and profile regressions, never live Kiro evidence."""
import json
import os
from pathlib import Path
import tempfile
import unittest
import uuid
from unittest.mock import patch
from test_private_kiro import FakeProfile
from private_kiro import PrivateKiro, Profile, error_guidance
from bridge import BridgeError


class ReadinessTests(unittest.TestCase):
    def setUp(self):
        self.app = PrivateKiro(FakeProfile())

    def tearDown(self):
        self.app.shutdown()

    def prompt(self):
        return {'text': 'Explain a loop', 'consent': True, 'requestId': str(uuid.uuid4())}

    def test_status_is_passive_and_does_not_start_or_verify_kiro(self):
        state = self.app.status()
        self.assertEqual(state['connectionStage'], 'not_started')
        self.assertIsNone(state['lastFailure'])
        self.assertFalse(state['policy']['liveCliIntegrationVerified'])
        self.assertEqual(self.app.profile.spawns, [])

    def test_authentication_failure_has_safe_guidance_without_account_data(self):
        self.app.profile.scenario = 'auth-initialize'
        with self.assertRaisesRegex(BridgeError, 'kiro_authentication_required'):
            self.app.connect()
        failure = self.app.status()['lastFailure']
        self.assertEqual(failure['stage'], 'initializing_protocol')
        self.assertFalse(failure['modelRequestMayHaveBeenSent'])
        self.assertIn('Sign in', failure['message'])
        self.assertNotIn('secret', json.dumps(self.app.status()))
        self.assertEqual(self.app.prompts, 0)
        self.assertEqual(len(self.app.profile.spawns), 1)

    def test_usage_failure_identifies_stage_without_prompt(self):
        self.app.profile.scenario = 'paid'
        with self.assertRaisesRegex(BridgeError, 'free_credit_gate_denied'):
            self.app.connect()
        failure = self.app.status()['lastFailure']
        self.assertEqual(failure['stage'], 'checking_free_usage')
        self.assertFalse(failure['modelRequestMayHaveBeenSent'])
        self.assertIn('No paid fallback', failure['message'])

    def test_prompt_auth_failure_is_not_retried_and_warns_about_attempt(self):
        self.app.profile.scenario = 'auth-prompt'
        self.app.connect()
        request = self.prompt()
        with self.assertRaisesRegex(BridgeError, 'kiro_authentication_required'):
            self.app.prompt(request)
        failure = self.app.status()['lastFailure']
        self.assertTrue(failure['modelRequestMayHaveBeenSent'])
        self.assertEqual(failure['stage'], 'requesting_answer')
        self.assertNotIn('secret', json.dumps(failure))
        self.assertEqual(self.app.prompts, 1)
        self.assertIsNone(self.app.transport)
        self.app.profile.scenario = 'ok'
        self.app.connect()
        with self.assertRaisesRegex(BridgeError, 'request_already_attempted'):
            self.app.prompt(request)
        self.assertEqual(self.app.prompts, 1)

    def test_other_protocol_error_does_not_claim_login_expired(self):
        self.app.profile.scenario = 'generic-error'
        self.app.connect()
        with self.assertRaisesRegex(BridgeError, '^kiro_request_rejected$'):
            self.app.prompt(self.prompt())
        self.assertNotIn('Sign in', self.app.status()['lastFailure']['message'])
        self.assertNotIn('secret', json.dumps(self.app.status()))

    def test_invalid_or_empty_protocol_answers_fail_closed(self):
        for scenario, code in [('duplicate-json', 'invalid_agent_protocol'),
                ('nonfinite-json', 'invalid_agent_protocol'), ('mixed-envelope', 'invalid_agent_protocol'),
                ('malformed-error', 'invalid_agent_protocol'), ('empty-answer', 'empty_response')]:
            with self.subTest(scenario=scenario):
                app = PrivateKiro(FakeProfile(scenario))
                try:
                    app.connect()
                    with self.assertRaisesRegex(BridgeError, code):
                        app.prompt(self.prompt())
                    self.assertIsNone(app.transport)
                    self.assertEqual(app.prompts, 1)
                    self.assertTrue(app.status()['lastFailure']['modelRequestMayHaveBeenSent'])
                finally:
                    app.shutdown()

    def test_unsolicited_text_rejected_before_prompt(self):
        self.app.profile.scenario = 'unsolicited-text'
        # The pre-session update has no matching session, so is rejected even
        # before checking its text. No prompt should have been sent.
        with self.assertRaisesRegex(BridgeError, 'foreign_session_update'):
            self.app.connect()
        self.assertEqual(self.app.prompts, 0)

    def test_unsolicited_answer_after_connect_is_not_used_as_prompt_reply(self):
        self.app.profile.scenario = 'unsolicited-ready-text'
        self.app.connect()
        with self.assertRaisesRegex(BridgeError, 'unexpected_agent_text'):
            self.app.prompt(self.prompt())
        self.assertEqual(self.app.prompts, 0)
        self.assertFalse(self.app.status()['lastFailure']['modelRequestMayHaveBeenSent'])
        self.assertIsNone(self.app.transport)

    def test_completed_answer_preserved_when_post_accounting_fails(self):
        self.app.connect()
        with patch.object(self.app, '_usage', side_effect=[49, ConnectionError('private-token-secret')]):
            result = self.app.prompt(self.prompt())
        self.assertIn('text-only answer', result['text'])
        failure = result['status']['lastFailure']
        self.assertEqual(failure['stage'], 'checking_post_response_credits')
        self.assertTrue(failure['modelRequestMayHaveBeenSent'])
        self.assertNotIn('private-token-secret', json.dumps(result))
        self.assertIn('Do not resend', result['notice'])

    def test_status_diagnostics_are_copied_and_new_connect_clears_failure(self):
        self.app.profile.scenario = 'auth-initialize'
        with self.assertRaises(BridgeError):
            self.app.connect()
        state = self.app.status()
        state['lastFailure']['message'] = 'corrupted'
        self.assertNotEqual(self.app.status()['lastFailure']['message'], 'corrupted')
        self.app.profile.scenario = 'ok'
        state = self.app.connect()
        self.assertIsNone(state['lastFailure'])
        self.assertEqual(state['connectionStage'], 'ready')
        self.assertFalse(state['policy']['liveCliIntegrationVerified'])

    def test_unknown_exception_details_never_leave_adapter(self):
        with patch.object(self.app, 'factory', side_effect=OSError('password-secret /private/account')):
            with self.assertRaises(OSError):
                self.app.connect()
        failure = self.app.status()['lastFailure']
        self.assertEqual(failure['stage'], 'starting_runtime')
        self.assertEqual(failure['code'], 'private_bridge_error')
        self.assertNotIn('secret', json.dumps(failure))
        self.assertNotIn('injected-secret', error_guidance('injected-secret'))


class ProfileConfigurationTests(unittest.TestCase):
    def test_nested_configuration_symlink_is_not_followed(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            profile = Profile(root / 'profile', Path('/usr/bin/true'))
            agentdir = profile.agent_path.parent
            profile.close()
            profile.agent_path.unlink()
            agentdir.rmdir()
            agentdir.parent.rmdir()
            outside = root / 'outside'; outside.mkdir(mode=0o700)
            agentdir.parent.symlink_to(outside)
            with self.assertRaisesRegex(BridgeError, 'profile_symlink_rejected'):
                Profile(root / 'profile', Path('/usr/bin/true'))
            self.assertEqual(list(outside.iterdir()), [])

    def test_configuration_file_types_permissions_and_size_are_bounded(self):
        for kind in ('fifo', 'hardlink', 'public', 'oversized'):
            with self.subTest(kind=kind), tempfile.TemporaryDirectory() as tmp:
                root = Path(tmp)
                profile = Profile(root / 'profile', Path('/usr/bin/true'))
                try:
                    path = profile.agent_path
                    content = path.read_text()
                    path.unlink()
                    if kind == 'fifo': os.mkfifo(path, 0o600)
                    if kind == 'hardlink':
                        other = root / 'other'; other.write_text(content); other.chmod(0o600)
                        os.link(other, path)
                    if kind == 'public': path.write_text(content); path.chmod(0o644)
                    if kind == 'oversized': path.write_text('x' * 10000); path.chmod(0o600)
                    with patch('private_kiro.subprocess.Popen') as spawn:
                        with self.assertRaisesRegex(BridgeError, 'private_configuration_rejected'):
                            profile.spawn(['--help'])
                        spawn.assert_not_called()
                finally: profile.close()

    def test_profile_directory_replacement_is_caught_before_spawn(self):
        with tempfile.TemporaryDirectory() as tmp:
            profile = Profile(Path(tmp) / 'profile', Path('/usr/bin/true'))
            try:
                home = profile.root / 'home'
                home.rmdir(); home.symlink_to('/tmp')
                with patch('private_kiro.subprocess.Popen') as spawn:
                    with self.assertRaisesRegex(BridgeError, 'profile_symlink_rejected'):
                        profile.spawn(['--help'])
                    spawn.assert_not_called()
            finally: profile.close()


if __name__ == '__main__':
    unittest.main()
