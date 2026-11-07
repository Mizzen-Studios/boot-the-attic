import copy
from datetime import datetime, timedelta, timezone
import importlib.util
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest
from unittest.mock import patch

CI = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(CI))
import kiro_crew_review as review
from private_kiro import ACP, PrivateKiro

NOW = datetime(2026, 11, 7, 12, 0, tzinfo=timezone.utc)
COMMIT = 'a' * 40


def report():
    return {'schemaVersion': 1, 'status': 'passed', 'startedAt': (NOW - timedelta(seconds=30)).isoformat(),
            'completedAt': NOW.isoformat(), 'liveKiroInferencePerformed': False,
            'realBrowserAcceptancePerformed': False, 'cloudCiEnabled': False,
            'billingOrCredentialsChanged': False,
            'sourceAtStart': {'commit': COMMIT, 'workingTreeDirty': False},
            'sourceAtEnd': {'commit': COMMIT, 'workingTreeDirty': False},
            'suites': [{'name': s.name, 'cwd': s.cwd, 'command': list(s.command), 'status': 'passed',
                        'exitCode': 0, 'evidenceScope': 'secret-sentinel', 'log': 'secret-sentinel'} for s in review.suites()]}


class EventTests(unittest.TestCase):
    def packet(self):
        return review.packet_for(review.event_from_report(report()), NOW)

    def test_prepare_is_bounded_no_logs_no_raw_labels(self):
        with patch.object(subprocess, 'Popen', side_effect=AssertionError('no process')):
            packet = self.packet()
        self.assertLess(len(review.encoded(packet)), 12000)
        self.assertNotIn('secret-sentinel', str(packet))
        self.assertEqual(packet['maxPrompts'], 1)
        self.assertEqual(packet['maxIncrementalCost'], 0)
        self.assertFalse(packet['liveEntitlementVerified'])

    def test_failed_event_is_meaningful_without_invented_diagnosis(self):
        source = report()
        source['status'] = 'failed'
        source['suites'][0].update(status='failed', exitCode=1)
        packet = review.packet_for(review.event_from_report(source), NOW)
        self.assertIn('Do not invent a failure cause without logs', packet['prompt'])
        self.assertEqual(packet['event']['suites'][0]['status'], 'failed')

    def test_incomplete_dirty_changed_wrong_suite_and_false_pass_rejected(self):
        bad = []
        for field, value in [('status', 'running'), ('schemaVersion', True), ('cloudCiEnabled', True)]:
            source = report(); source[field] = value; bad.append(source)
        source = report(); source['sourceAtEnd']['workingTreeDirty'] = True; bad.append(source)
        source = report(); source['sourceAtEnd']['commit'] = 'b' * 40; bad.append(source)
        source = report(); source['suites'].pop(); bad.append(source)
        source = report(); source['suites'][0]['command'] = ['kiro-cli']; bad.append(source)
        source = report(); source['suites'][0].update(status='timeout', exitCode=None); bad.append(source)
        source = report(); source['suites'][0]['exitCode'] = True; bad.append(source)
        for source in bad:
            with self.subTest(source=source), self.assertRaises(review.ReviewError):
                review.event_from_report(source)

    def test_packet_edit_expiry_future_duplicate_identity(self):
        packet = self.packet()
        for field, value in [('prompt', 'Unapproved task'), ('maxPrompts', 2), ('route', 'crew-webhook')]:
            bad = copy.deepcopy(packet); bad[field] = value
            with self.assertRaises(review.ReviewError):
                review.validate_packet(bad, NOW)
        for now in [NOW - timedelta(seconds=1), NOW + timedelta(days=2)]:
            with self.assertRaises(review.ReviewError):
                review.validate_packet(packet, now)
        event = copy.deepcopy(packet['event']); event['completedAt'] = (NOW + timedelta(minutes=1)).isoformat()
        later = review.packet_for(event, NOW + timedelta(minutes=1))
        self.assertEqual(packet['eventId'], later['eventId'])
        self.assertNotEqual(packet['consentSha256'], later['consentSha256'])

    def test_json_limits_symlinks_fifo_duplicate_keys_and_nonfinite(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp); path = root / 'input.json'
            for text in ('{"key":1,"key":2}', '{"key":NaN}', '[]', '\ud800'):
                path.write_bytes(text.encode('utf-8', errors='surrogatepass'))
                with self.assertRaises((ValueError, UnicodeError)):
                    review.read_json(path)
            path.write_text('{}'); (root / 'link').symlink_to(path)
            with self.assertRaises(review.ReviewError): review.read_json(root / 'link')
            os.mkfifo(root / 'pipe')
            with self.assertRaises(review.ReviewError): review.read_json(root / 'pipe')
            with self.assertRaises(review.ReviewError): review.read_json(path, 1)

    def test_exclusive_output_and_permissions(self):
        with tempfile.TemporaryDirectory() as temp:
            path = Path(temp) / 'packet.json'
            review.write_new(path, self.packet())
            self.assertEqual(path.stat().st_mode & 0o777, 0o600)
            with self.assertRaises(FileExistsError): review.write_new(path, {})

    def test_default_cli_fails_before_file_or_profile_access(self):
        with patch.object(review, 'read_json', side_effect=AssertionError('no files')):
            result = review.main(['run', '--packet', '/missing', '--profile', '/missing', '--cli', '/missing'])
        self.assertEqual(result, 2)


class RunTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.root = Path(self.temp.name)
        self.profile = self.root / 'profile'
        self.profile.mkdir(mode=0o700)
        review.write_new(self.profile / 'not-a-credential.json', {})
        marker = self.profile / '.second-life-profile'
        marker.write_text('second-life-private-v1\n'); marker.chmod(0o600)
        self.packet = review.packet_for(review.event_from_report(report()), NOW)
        self.log = self.root / 'wire.jsonl'
        self.scenario = 'success'
        self.created = 0
        self.processes = []
        self.checkout = patch.object(review, 'check_checkout'); self.checkout.start()

    def tearDown(self):
        self.checkout.stop()
        for process in self.processes:
            if process.poll() is None: process.kill(); process.wait()
        self.temp.cleanup()

    def factory(self, root, cli, on_complete):
        self.created += 1
        parent = self
        class FakeProfile:
            def spawn(self, args):
                parent.assertEqual(args, ['acp', '--agent-engine', 'v3', '--auth-method', 'cli'])
                process = subprocess.Popen([sys.executable, str(CI / 'tests/fake_kiro_review_acp.py'),
                    parent.scenario, str(parent.log)], stdin=subprocess.PIPE, stdout=subprocess.PIPE,
                    stderr=subprocess.DEVNULL, start_new_session=True, bufsize=0)
                parent.processes.append(process)
                return process
            def close(self): pass
        profile = FakeProfile()
        client = PrivateKiro(profile, factory=lambda profile: review.CapturingACP(profile, on_complete))
        client.max_prompts = 1
        return client, profile

    def run_review(self, **changes):
        options = dict(packet=self.packet, profile_root=self.profile, cli=Path('/not-launched'),
                       consent=self.packet['consentSha256'], enabled=True, acknowledge_lag=True,
                       now=NOW, factory=self.factory)
        options.update(changes)
        return review.run_review(**options)

    def records(self):
        return [review.read_json(path, review.MAX_RECEIPT_BYTES) for path in self.root.glob('.second-life-ci-*/*.json')]

    def methods(self):
        return [json.loads(line)['method'] for line in self.log.read_text().splitlines()] if self.log.exists() else []

    def test_enable_exact_consent_lag_all_required_no_process(self):
        for changes in ({'enabled': False}, {'acknowledge_lag': False}, {'consent': '0' * 64}):
            with self.assertRaises(review.ReviewError): self.run_review(**changes)
        self.assertEqual(self.created, 0)
        self.assertEqual(self.records(), [])

    def test_checkout_mismatch_no_process(self):
        with patch.object(review, 'check_checkout', side_effect=review.ReviewError('changed')):
            with self.assertRaises(review.ReviewError): self.run_review()
        self.assertEqual(self.created, 0)

    def test_missing_existing_profile_never_creates_it(self):
        missing = self.root / 'missing'
        with self.assertRaises((review.BridgeError, OSError)): self.run_review(profile_root=missing)
        self.assertFalse(missing.exists())
        self.assertEqual(self.created, 0)

    def test_real_fake_acp_one_prompt_and_three_usage_checks(self):
        result = self.run_review()
        self.assertEqual(result['status'], 'completed')
        self.assertEqual(result['freeCreditsBefore'], 3900)
        self.assertEqual(self.methods().count('session/prompt'), 1)
        self.assertEqual(self.methods().count('_kiro/account/getUsage'), 3)
        self.assertIn('Fixture advisory', self.records()[0]['response'])
        self.assertTrue(all(process.poll() is not None for process in self.processes))

    def test_same_event_never_replays_even_with_new_timestamp(self):
        self.run_review()
        event = copy.deepcopy(self.packet['event']); event['completedAt'] = (NOW + timedelta(hours=1)).isoformat()
        packet = review.packet_for(event, NOW + timedelta(hours=1))
        with self.assertRaises(FileExistsError):
            self.run_review(packet=packet, consent=packet['consentSha256'], now=NOW + timedelta(hours=1))
        self.assertEqual(self.created, 1)

    def test_profile_path_alias_has_same_ledger_and_replay_block(self):
        self.run_review()
        alias = self.profile / '..' / self.profile.name
        self.assertEqual(review.existing_profile(alias), self.profile)
        with self.assertRaisesRegex(review.ReviewError, 'usage_lag_cooldown'):
            self.run_review(profile_root=alias)
        self.assertEqual(self.created, 1)
        first = review.Ledger(self.profile)
        try:
            with self.assertRaises(BlockingIOError): review.Ledger(alias)
        finally:
            first.close()

    def test_new_ledger_parent_fsynced_before_reservation(self):
        seen = []
        original = os.fsync
        def sync(fd):
            seen.append(os.readlink('/proc/self/fd/' + str(fd)))
            return original(fd)
        with patch.object(review.os, 'fsync', side_effect=sync):
            ledger = review.Ledger(self.profile)
            ledger.close()
        self.assertIn(str(self.profile.parent), seen)

    def test_postflight_plus_cleanup_failure_still_retains_complete_answer(self):
        self.scenario = 'post-usage-unknown'
        normal_factory = self.factory
        def failing_factory(root, cli, on_complete):
            client, profile = normal_factory(root, cli, on_complete)
            real_factory = client.factory
            def transport(profile):
                acp = real_factory(profile)
                original_close = acp.close
                def close():
                    original_close()
                    raise review.BridgeError('cleanup_unconfirmed_stop_server', 503)
                acp.close = close
                return acp
            client.factory = transport
            return client, profile
        with self.assertRaises(review.BridgeError): self.run_review(factory=failing_factory)
        record = self.records()[0]
        self.assertEqual(record['status'], 'cleanup_unconfirmed')
        self.assertIn('Fixture advisory', record['response'])
        self.assert_next_blocked('unresolved_prior_attempt')

    def test_paid_overages_unknown_exhausted_signedout_unsafe_block_before_prompt(self):
        for scenario in ('paid', 'overages', 'pre-usage-unknown', 'exhausted', 'signed-out', 'unsafe'):
            with self.subTest(scenario=scenario):
                self.scenario = scenario
                # Each independent fixture is a distinct owner/profile; no ledger reset.
                self.profile = self.root / scenario; self.profile.mkdir(mode=0o700)
                marker = self.profile / '.second-life-profile'; marker.write_text('second-life-private-v1\n'); marker.chmod(0o600)
                with self.assertRaises(review.BridgeError): self.run_review()
        self.assertNotIn('session/prompt', self.methods())
        self.assertTrue(all(row['status'] == 'blocked_before_prompt' for row in self.records()))

    def test_postflight_failure_preserves_answer_blocks_next_event(self):
        self.scenario = 'post-usage-unknown'
        result = self.run_review()
        self.assertEqual(result['status'], 'completed_usage_unverified')
        self.assertIn('Fixture advisory', result['response'])
        self.assertIsNone(result['freeCreditsAfter'])
        self.assert_next_blocked('unresolved_prior_attempt')

    def assert_next_blocked(self, code):
        event = copy.deepcopy(self.packet['event']); event['commit'] = 'b' * 40
        packet = review.packet_for(event, NOW)
        with self.assertRaisesRegex(review.ReviewError, code):
            self.run_review(packet=packet, consent=packet['consentSha256'])
        self.assertEqual(self.created, 1)

    def test_tool_attempt_cancelled_and_uncertain_global_block(self):
        self.scenario = 'tool'
        with self.assertRaises(review.BridgeError): self.run_review()
        self.assertEqual(self.records()[0]['status'], 'sent_or_uncertain')
        self.assert_next_blocked('unresolved_prior_attempt')

    def test_disconnect_is_uncertain_not_resend(self):
        self.scenario = 'disconnect'
        with self.assertRaises(review.BridgeError): self.run_review()
        self.assertTrue(self.records()[0]['promptMayHaveBeenSent'])
        self.assert_next_blocked('unresolved_prior_attempt')

    def test_success_still_enforces_usage_reporting_cooldown(self):
        self.run_review()
        self.assert_next_blocked('usage_lag_cooldown')

    def test_single_owner_ledger_lock_and_reserved_crash_block(self):
        ledger = review.Ledger(self.profile)
        try:
            with self.assertRaises(BlockingIOError): review.Ledger(self.profile)
            ledger.reserve(self.packet, NOW)
        finally:
            ledger.close()
        with self.assertRaisesRegex(review.ReviewError, 'unresolved_prior_attempt'):
            self.run_review(now=NOW + timedelta(hours=1))
        self.assertEqual(self.created, 0)

    def test_maximum_unicode_and_escaped_response_ledger_round_trip(self):
        for index, character in enumerate(('😀', '\x01')):
            profile = self.root / ('large-' + str(index)); profile.mkdir(mode=0o700)
            ledger = review.Ledger(profile)
            try:
                record = ledger.reserve(self.packet, NOW)
                record.update(status='completed', response=character * review.MAX_OUTPUT)
                ledger.save(record)
                self.assertLess(ledger.target.stat().st_size, review.MAX_RECEIPT_BYTES)
                event = copy.deepcopy(self.packet['event']); event['commit'] = 'b' * 40
                packet = review.packet_for(event, NOW)
                next_record = ledger.reserve(packet, NOW + timedelta(hours=1))
                self.assertEqual(next_record['status'], 'reserved')
            finally:
                ledger.close()

    def test_daily_attempt_limit_before_another_process(self):
        for index in range(3):
            event = copy.deepcopy(self.packet['event']); event['commit'] = str(index) * 40
            packet = review.packet_for(event, NOW)
            self.run_review(packet=packet, consent=packet['consentSha256'], now=NOW + timedelta(hours=index))
        event = copy.deepcopy(self.packet['event']); event['commit'] = 'f' * 40
        packet = review.packet_for(event, NOW)
        with self.assertRaisesRegex(review.ReviewError, 'daily_attempt_limit'):
            self.run_review(packet=packet, consent=packet['consentSha256'], now=NOW + timedelta(hours=4))
        self.assertEqual(self.created, 3)

    def test_reservation_saved_before_factory_and_prompt(self):
        def broken(root, cli, on_complete):
            self.assertEqual(self.records()[0]['status'], 'reserved')
            raise RuntimeError('private-sentinel')
        with self.assertRaises(RuntimeError): self.run_review(factory=broken)
        record = self.records()[0]
        self.assertEqual(record['status'], 'blocked_before_prompt')
        self.assertNotIn('private-sentinel', str(record))


if __name__ == '__main__':
    unittest.main()
