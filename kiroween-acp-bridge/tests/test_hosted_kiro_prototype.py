"""Offline fake workers and fake verified-session middleware; never live Kiro."""
import ast
from dataclasses import replace
import json
from pathlib import Path
import sys
import threading
import unittest
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import hosted_kiro_prototype as hosted


class Clock:
    def __init__(self):
        self.now = 1000.0

    def __call__(self):
        return self.now


class LifecycleTests(unittest.TestCase):
    def setUp(self):
        self.clock = Clock()
        self.manager = hosted.HostedSessionPrototype(enabled=True, clock=self.clock)
        self.auth = hosted.VerifiedAppSession('issuer', 'tenant-a', 'alice', 'login-1',
                                              self.clock() + 7200, 'csrf-secret')
        self.addCleanup(self.manager.close)

    def create(self, auth=None):
        return self.manager.create(auth or self.auth)['sessionId']

    def error(self, expected, function, *args, **kwargs):
        with self.assertRaises(hosted.SessionError) as caught:
            function(*args, **kwargs)
        self.assertEqual(caught.exception.code, expected)
        return caught.exception

    def background(self, identifier, *, disconnected=None):
        worker = self.manager._sessions[identifier].worker
        worker.release.clear()
        result = {}
        def run():
            try:
                result['value'] = self.manager.prompt(self.auth, identifier, 'request-00000001',
                                                      'private source', disconnected=disconnected)
            except hosted.SessionError as error:
                result['error'] = error.code
        thread = threading.Thread(target=run, daemon=True)
        thread.start()
        self.assertTrue(worker.started.wait(1))
        def cleanup():
            worker.release.set()
            thread.join(2)
        self.addCleanup(cleanup)
        return thread, result, worker

    def test_disabled_by_default_and_no_truthy_opt_in(self):
        self.error('hosted_prototype_disabled', hosted.HostedSessionPrototype().create, self.auth)
        for value in ('true', 1, None):
            with self.assertRaises(ValueError):
                hosted.HostedSessionPrototype(enabled=value)

    def test_limits_cannot_disable_bounds(self):
        for name, value in [('active_per_user', 0), ('prompt_seconds', 31),
                            ('session_records', 257), ('prompts_per_session', True)]:
            with self.assertRaises(ValueError):
                hosted.Limits(**{name: value})

    def test_no_live_or_environment_execution_imports(self):
        source = Path(hosted.__file__).read_text()
        tree = ast.parse(source)
        imports = {name.name for node in ast.walk(tree) if isinstance(node, ast.Import) for name in node.names}
        imports |= {node.module for node in ast.walk(tree) if isinstance(node, ast.ImportFrom)}
        self.assertFalse(imports & {'private_kiro', 'subprocess', 'os', 'socket', 'urllib', 'requests'})
        root = Path(hosted.__file__).resolve().parents[1]
        for name in ('serve.py', 'serve_kiro.py', 'src/kiro.js', 'src/kiro-workbench.js'):
            self.assertNotIn('hosted_kiro_prototype', (root / 'vintage-workbench-ui' / name).read_text())

    def test_only_verified_context_type_and_unexpired_identity_accepted(self):
        bad = [None, vars(self.auth), replace(self.auth, subject=''),
               replace(self.auth, valid_until=self.clock()), replace(self.auth, valid_until=float('nan')),
               replace(self.auth, valid_until=float('inf')), replace(self.auth, valid_until=True)]
        for auth in bad:
            self.error('authentication_required', self.manager.create, auth)
        self.assertEqual(self.manager._sessions, {})

    def test_owner_includes_issuer_tenant_subject_and_login(self):
        identifier = self.create()
        for field in ('issuer', 'tenant', 'subject', 'login_session'):
            stranger = replace(self.auth, **{field: 'different'})
            for function, args in [(self.manager.status, ()), (self.manager.cancel, ()),
                                   (self.manager.prompt, ('request-00000001', 'secret'))]:
                self.assertEqual(self.error('session_not_found', function, stranger, identifier, *args).status, 404)
        self.assertEqual(self.manager.status(self.auth, identifier)['state'], 'ready')

    def test_same_subject_different_tenants_get_distinct_workers(self):
        alice = self.create()
        bob = self.create(replace(self.auth, tenant='tenant-b'))
        self.assertNotEqual(alice, bob)
        self.assertIsNot(self.manager._sessions[alice].worker, self.manager._sessions[bob].worker)

    def test_unknown_and_foreign_identifiers_match(self):
        identifier = self.create()
        unknown = 'z' * 43
        foreign = replace(self.auth, subject='bob')
        first = self.error('session_not_found', self.manager.status, foreign, identifier)
        second = self.error('session_not_found', self.manager.status, foreign, unknown)
        self.assertEqual((first.code, first.status), (second.code, second.status))

    def test_active_limit_survives_different_login_session(self):
        self.create()
        self.error('active_session_limit', self.create, replace(self.auth, login_session='new-login'))

    def test_concurrent_create_reserves_quota_atomically(self):
        barrier = threading.Barrier(8)
        successes, errors = [], []
        def create():
            barrier.wait()
            try:
                successes.append(self.create())
            except hosted.SessionError as error:
                errors.append(error.code)
        threads = [threading.Thread(target=create) for _ in range(8)]
        for thread in threads:
            thread.start()
        for thread in threads:
            thread.join(2)
        self.assertEqual(len(successes), 1)
        self.assertEqual(errors, ['active_session_limit'] * 7)

    def test_creation_quota_survives_cancel_and_relogin(self):
        for i in range(3):
            auth = replace(self.auth, login_session=f'login-{i}')
            identifier = self.create(auth)
            self.manager.cancel(auth, identifier)
        self.error('session_quota', self.create, replace(self.auth, login_session='next-login'))

    def test_quota_reset_and_expired_tombstones_pruned(self):
        for _ in range(3):
            self.manager.cancel(self.auth, self.create())
        self.clock.now += 3600
        self.manager.sweep()
        self.assertEqual(self.manager._sessions, {})
        self.assertEqual(self.manager._quotas, {})
        self.create()

    def test_global_record_and_user_caps_fail_closed(self):
        for field in ('session_records', 'user_records'):
            manager = hosted.HostedSessionPrototype(enabled=True, clock=self.clock,
                                                    limits=hosted.Limits(**{field: 1}))
            self.addCleanup(manager.close)
            manager.create(self.auth)
            self.error('prototype_capacity', manager.create, replace(self.auth, subject='bob'))

    def test_auth_expiry_caps_session_lifetime(self):
        auth = replace(self.auth, valid_until=self.clock() + 5)
        identifier = self.create(auth)
        worker = self.manager._sessions[identifier].worker
        self.clock.now += 5
        self.manager.sweep()
        self.assertTrue(worker.destroyed)
        self.assertNotIn(identifier, self.manager._sessions)
        self.error('authentication_required', self.manager.status, auth, identifier)

    def test_status_polling_never_extends_idle_deadline(self):
        identifier = self.create()
        worker = self.manager._sessions[identifier].worker
        self.clock.now += 119
        self.assertEqual(self.manager.status(self.auth, identifier)['state'], 'ready')
        self.clock.now += 1
        self.manager.sweep()
        self.assertTrue(worker.destroyed)
        self.assertEqual(self.manager.status(self.auth, identifier)['state'], 'destroyed')

    def test_successful_prompts_refresh_idle_but_not_max_lifetime(self):
        identifier = self.create()
        for i in range(5):
            self.clock.now += 110
            self.manager.prompt(self.auth, identifier, f'request-0000000{i}', 'text')
        self.clock.now += 50
        worker = self.manager._sessions[identifier].worker
        self.manager.sweep()
        self.assertTrue(worker.destroyed)

    def test_revoke_login_only_destroys_matching_login(self):
        first = self.create()
        other = self.create(replace(self.auth, subject='bob'))
        self.manager.revoke_login(self.auth)
        self.assertTrue(self.manager._sessions[first].worker.destroyed)
        self.assertFalse(self.manager._sessions[other].worker.destroyed)

    def test_revoke_expired_auth_still_destroys_immediately(self):
        identifier = self.create()
        self.manager.revoke_login(replace(self.auth, valid_until=self.clock() - 1))
        self.assertTrue(self.manager._sessions[identifier].worker.destroyed)

    def test_revoked_login_cannot_recreate_with_previously_resolved_auth(self):
        identifier = self.create()
        self.manager.revoke_login(self.auth)
        self.error('authentication_required', self.create)
        self.error('authentication_required', self.create, replace(self.auth, valid_until=90000))
        self.assertTrue(self.manager._sessions[identifier].worker.destroyed)

    def test_revocation_before_any_worker_blocks_all_later_allocation(self):
        self.manager.revoke_login(self.auth)
        self.error('authentication_required', self.create)
        self.assertEqual(self.manager._sessions, {})

    def test_new_login_remains_usable_without_reviving_old_context(self):
        self.manager.revoke_login(self.auth)
        fresh = replace(self.auth, login_session='fresh-login')
        identifier = self.create(fresh)
        self.assertEqual(self.manager.status(fresh, identifier)['state'], 'ready')
        self.error('authentication_required', self.create)

    def test_revocation_capacity_closes_all_and_reports_uncertain_cleanup(self):
        for fail_cleanup in (False, True):
            manager = hosted.HostedSessionPrototype(enabled=True, clock=self.clock,
                                                    limits=hosted.Limits(user_records=1))
            self.addCleanup(manager.close)
            manager.revoke_login(self.auth)
            fresh = replace(self.auth, login_session='fresh-login')
            identifier = manager.create(fresh)['sessionId']
            manager._sessions[identifier].worker.fail_destroy = fail_cleanup
            result = manager.revoke_login(fresh)
            self.assertTrue(result['revocationCapacityExceeded'])
            self.assertEqual(result['cleanupComplete'], not fail_cleanup)
            self.assertEqual(len(manager._revoked), 1)
            self.error('hosted_prototype_disabled', manager.create, replace(self.auth, login_session='third-login'))

    def test_cancellation_scrubs_fake_worker_and_is_idempotent(self):
        identifier = self.create()
        worker = self.manager._sessions[identifier].worker
        self.manager.cancel(self.auth, identifier)
        self.manager.cancel(self.auth, identifier)
        self.assertEqual(worker.destroy_calls, 1)
        self.assertEqual(worker.transient_state, {})

    def test_cleanup_failure_quarantines_owner_and_capacity(self):
        identifier = self.create()
        worker = self.manager._sessions[identifier].worker
        worker.fail_destroy = True
        self.assertEqual(self.manager.cancel(self.auth, identifier)['state'], 'cleanup_blocked')
        self.manager.cancel(self.auth, identifier)
        self.clock.now += 3601
        self.manager.sweep()
        self.error('cleanup_unconfirmed', self.create, replace(self.auth, login_session='fresh-login'))
        self.assertEqual(worker.destroy_calls, 1)
        self.assertIn(identifier, self.manager._sessions)
        self.assertFalse(self.manager.close()['cleanupComplete'])

    def test_shutdown_prevents_reopening(self):
        identifier = self.create()
        self.assertTrue(self.manager.close()['cleanupComplete'])
        self.assertTrue(self.manager._sessions[identifier].worker.destroyed)
        self.error('hosted_prototype_disabled', self.create)

    def test_prompt_is_labeled_fixed_fake_output_without_echo(self):
        identifier = self.create()
        result = self.manager.prompt(self.auth, identifier, 'request-00000001', 'TOKEN, source, email, path')
        self.assertEqual(result, {'text': hosted.FAKE_REPLY, 'mode': 'fake-only', 'liveKiro': False})
        self.assertNotIn('TOKEN', repr(vars(self.manager._sessions[identifier].worker)))

    def test_prompt_validation_and_no_implicit_retry(self):
        identifier = self.create()
        for request_id, text in [('', 'text'), ('request-00000001', ''),
                                 ('request-00000001', 'x' * 24001), ('request-00000001', {})]:
            self.error('invalid_request', self.manager.prompt, self.auth, identifier, request_id, text)
        self.manager.prompt(self.auth, identifier, 'request-00000001', 'text')
        self.error('duplicate_request', self.manager.prompt, self.auth, identifier, 'request-00000001', 'changed')
        self.assertEqual(self.manager.status(self.auth, identifier)['attempts'], 1)

    def test_prompt_limits_per_session_and_per_principal(self):
        self.manager.limits = hosted.Limits(prompts_per_session=1, prompts_per_window=2)
        first = self.create()
        self.manager.prompt(self.auth, first, 'request-00000001', 'text')
        self.error('prompt_quota', self.manager.prompt, self.auth, first, 'request-00000002', 'text')
        self.manager.cancel(self.auth, first)
        auth = replace(self.auth, login_session='another-login')
        second = self.create(auth)
        self.manager.prompt(auth, second, 'request-00000003', 'text')
        self.manager.cancel(auth, second)
        third = self.create(auth)
        self.error('prompt_quota', self.manager.prompt, auth, third, 'request-00000004', 'text')

    def test_worker_failure_consumes_attempt_and_returns_no_raw_error(self):
        identifier = self.create()
        self.manager._sessions[identifier].worker.fail_reply = True
        self.error('worker_failed', self.manager.prompt, self.auth, identifier, 'request-00000001', 'text')
        self.assertEqual(self.manager._quotas[self.auth.principal].prompts, 1)
        self.assertEqual(self.manager.status(self.auth, identifier)['state'], 'destroyed')

    def test_unexpected_worker_envelopes_never_cross_boundary(self):
        identifier = self.create()
        with patch.object(hosted.FakeWorker, 'reply', return_value={'text': 'secret', 'accessToken': 'secret'}):
            error = self.error('worker_failed', self.manager.prompt, self.auth, identifier, 'request-00000001', 'text')
        self.assertNotIn('secret', str(error))

    def test_concurrent_prompt_is_refused_and_cancel_suppresses_late_answer(self):
        identifier = self.create()
        thread, result, worker = self.background(identifier)
        self.error('session_not_ready', self.manager.prompt, self.auth, identifier, 'request-00000002', 'text')
        self.manager.cancel(self.auth, identifier)
        thread.join(2)
        self.assertFalse(thread.is_alive())
        self.assertEqual(result, {'error': 'request_cancelled'})
        self.assertEqual(worker.destroy_calls, 1)
        self.assertEqual(self.manager._quotas[self.auth.principal].prompts, 1)

    def test_client_disconnect_destroys_worker(self):
        identifier = self.create()
        disconnected = threading.Event()
        thread, result, worker = self.background(identifier, disconnected=disconnected)
        disconnected.set()
        thread.join(2)
        self.assertEqual(result, {'error': 'request_cancelled'})
        self.assertTrue(worker.destroyed)

    def test_already_disconnected_never_dispatches(self):
        identifier = self.create()
        disconnected = threading.Event()
        disconnected.set()
        self.error('request_cancelled', self.manager.prompt, self.auth, identifier, 'request-00000001',
                   'text', disconnected=disconnected)
        self.assertFalse(self.manager._sessions[identifier].worker.started.is_set())

    def test_expiry_during_prompt_cancels_without_new_traffic(self):
        identifier = self.create()
        thread, result, worker = self.background(identifier)
        self.clock.now += 120
        self.manager.sweep()
        thread.join(2)
        self.assertEqual(result, {'error': 'session_expired'})
        self.assertTrue(worker.destroyed)

    def test_real_deadline_terminates_fake_inflight_request(self):
        self.manager.limits = hosted.Limits(prompt_seconds=1)
        identifier = self.create()
        thread, result, worker = self.background(identifier)
        thread.join(3)
        self.assertFalse(thread.is_alive())
        self.assertEqual(result, {'error': 'request_timeout'})
        self.assertTrue(worker.destroyed)

    def test_delayed_timer_never_allows_late_reply(self):
        identifier = self.create()
        def slow_reply(*args):
            self.clock.now += 31
            return {'text': hosted.FAKE_REPLY}
        with patch.object(hosted.threading, 'Timer'), patch.object(hosted.FakeWorker, 'reply', side_effect=slow_reply):
            self.error('request_timeout', self.manager.prompt, self.auth, identifier, 'request-00000001', 'text')
        self.assertTrue(self.manager._sessions[identifier].worker.destroyed)

    def test_timer_start_failure_cleans_up_without_dispatch(self):
        identifier = self.create()
        with patch.object(hosted.threading, 'Timer') as timer:
            timer.return_value.start.side_effect = RuntimeError('thread unavailable')
            self.error('worker_failed', self.manager.prompt, self.auth, identifier, 'request-00000001', 'text')
        worker = self.manager._sessions[identifier].worker
        self.assertFalse(worker.started.is_set())
        self.assertTrue(worker.destroyed)
        self.assertIsNone(self.manager._sessions[identifier].pending)

    def test_shutdown_interrupts_inflight_request(self):
        identifier = self.create()
        thread, result, worker = self.background(identifier)
        self.manager.close()
        thread.join(2)
        self.assertEqual(result, {'error': 'service_stopped'})
        self.assertTrue(worker.destroyed)


class RequestBoundaryTests(unittest.TestCase):
    def setUp(self):
        self.clock = Clock()
        self.manager = hosted.HostedSessionPrototype(enabled=True, clock=self.clock)
        self.auth = hosted.VerifiedAppSession('issuer', 'tenant', 'alice', 'login', 9000, 'csrf-token')
        self.registry = {'opaque-cookie': self.auth}
        self.api = hosted.HostedRequestPrototype(self.manager, lambda headers: self.registry.get(headers.get('cookie')),
                                                 origin='https://workbench.example')
        self.addCleanup(self.manager.close)

    def request(self, method='POST', path='/prototype/kiro/sessions', payload=None, extra=(), body=None):
        headers = [('Origin', 'https://workbench.example'), ('Cookie', 'opaque-cookie'),
                   ('Content-Type', 'application/json'), ('X-CSRF-Token', 'csrf-token')]
        headers = [(name, value) for name, value in headers if name.lower() not in {n.lower() for n, _ in extra}]
        headers.extend(extra)
        if body is None:
            body = json.dumps({} if payload is None else payload).encode() if method == 'POST' else b''
        return self.api.handle(method=method, path=path, headers=headers, body=body)

    def identifier(self):
        status, _, payload = self.request()
        self.assertEqual(status, 201)
        return payload['sessionId']

    def test_end_to_end_fake_contract(self):
        identifier = self.identifier()
        route = f'/prototype/kiro/sessions/{identifier}'
        self.assertEqual(self.request('GET', route)[2]['state'], 'ready')
        self.assertEqual(self.request('POST', route + '/prompt',
                                     {'requestId': 'request-00000001', 'text': 'source', 'consent': True})[2]['text'], hosted.FAKE_REPLY)
        self.assertEqual(self.request('DELETE', route)[2]['state'], 'destroyed')

    def test_default_manager_exposes_no_auth_or_worker(self):
        manager = hosted.HostedSessionPrototype()
        api = hosted.HostedRequestPrototype(manager, lambda _: self.fail('Resolver called while disabled'),
                                            origin='https://workbench.example')
        self.assertEqual(api.handle(method='POST', path='/prototype/kiro/sessions', headers=[])[0], 503)
        self.assertEqual(manager._sessions, {})

    def test_forged_headers_cannot_create_identity(self):
        response = self.request(extra=[('Cookie', 'unknown'), ('X-User-Id', 'alice'), ('X-Tenant-Id', 'tenant')])
        self.assertEqual(response[0], 401)
        self.assertEqual(self.manager._sessions, {})

    def test_revoked_cookie_is_rechecked_on_every_request(self):
        identifier = self.identifier()
        del self.registry['opaque-cookie']
        self.assertEqual(self.request('GET', f'/prototype/kiro/sessions/{identifier}')[0], 401)

    def test_logout_between_authentication_and_create_cannot_allocate(self):
        resolved, proceed = threading.Event(), threading.Event()
        def resolve(_):
            resolved.set()
            if not proceed.wait(2):
                raise RuntimeError('test synchronization timed out')
            return self.auth
        self.api.resolve_session = resolve
        responses = []
        thread = threading.Thread(target=lambda: responses.append(self.request()), daemon=True)
        thread.start()
        self.assertTrue(resolved.wait(1))
        self.manager.revoke_login(self.auth)
        proceed.set()
        thread.join(2)
        self.assertFalse(thread.is_alive())
        self.assertEqual(responses[0][0], 401)
        self.assertEqual(self.manager._sessions, {})

    def test_all_client_owned_identity_worker_and_profile_fields_rejected(self):
        for key in ('userId', 'tenant', 'profile', 'cli', 'workerId', 'sessionId', 'command', 'provider'):
            self.assertEqual(self.request(payload={key: 'attacker-chosen'})[0], 400)
        self.assertEqual(self.manager._sessions, {})

    def test_csrf_and_origin_exactness(self):
        for origin in ('http://workbench.example', 'https://workbench.example.evil', 'null', ''):
            self.assertEqual(self.request(extra=[('Origin', origin)])[0], 403)
        for token in ('', 'wrong'):
            self.assertEqual(self.request(extra=[('X-CSRF-Token', token)])[0], 403)
        self.assertEqual(self.request(extra=[('Sec-Fetch-Site', 'cross-site')])[0], 403)

    def test_duplicates_and_ambiguous_json_are_rejected(self):
        self.assertEqual(self.api.handle(method='POST', path='/prototype/kiro/sessions',
                                        headers=[('Origin', 'x'), ('origin', 'x')])[0], 400)
        for body in (b'{"userId":1,"userId":2}', b'{"x":NaN}', b'[]', b'null', b'\xff', b'{' * 2000):
            self.assertEqual(self.request(body=body)[0], 400)

    def test_size_framing_type_and_unknown_routes(self):
        self.assertEqual(self.request(body=b' ' * 150001)[0], 400)
        self.assertEqual(self.request(extra=[('Transfer-Encoding', 'chunked')])[0], 400)
        self.assertEqual(self.request(extra=[('Content-Type', 'text/plain')])[0], 415)
        self.assertEqual(self.request('PUT')[0], 405)
        self.assertEqual(self.request(path='/api/kiro/login')[0], 404)
        self.assertEqual(self.request(path='/prototype/kiro/sessions?userId=alice')[0], 404)

    def test_consent_and_extra_prompt_fields_rejected(self):
        identifier = self.identifier()
        path = f'/prototype/kiro/sessions/{identifier}/prompt'
        payload = {'requestId': 'request-00000001', 'text': 'secret', 'consent': True}
        for changes in ({'consent': False}, {'consent': 1}, {'profile': '/private'}):
            self.assertEqual(self.request(path=path, payload={**payload, **changes})[0], 400)
        self.assertFalse(self.manager._sessions[identifier].worker.started.is_set())

    def test_public_response_is_allowlisted_no_identity_or_cache(self):
        status, headers, payload = self.request()
        self.assertEqual(status, 201)
        self.assertEqual(set(payload), {'sessionId', 'state', 'mode', 'liveKiro', 'attempts'})
        self.assertEqual(headers['Cache-Control'], 'no-store')
        self.assertNotIn('Access-Control-Allow-Origin', headers)
        for secret in ('csrf-token', 'opaque-cookie', 'alice', 'issuer', 'tenant'):
            self.assertNotIn(secret, json.dumps(payload))

    def test_middleware_exception_is_redacted(self):
        def broken(_):
            raise RuntimeError('token=DO-NOT-REVEAL /private/profile')
        self.api.resolve_session = broken
        response = self.request()
        self.assertEqual(response[0], 500)
        self.assertNotIn('DO-NOT-REVEAL', json.dumps(response))

    def test_our_exception_class_cannot_smuggle_worker_diagnostics(self):
        def broken(_):
            raise hosted.SessionError('token=DO-NOT-REVEAL /private/profile', 418)
        self.api.resolve_session = broken
        response = self.request()
        self.assertEqual(response[0], 500)
        self.assertEqual(response[2]['error'], 'prototype_failure')
        self.assertNotIn('DO-NOT-REVEAL', json.dumps(response))

    def test_middleware_cannot_override_error_status(self):
        def broken(_):
            raise hosted.SessionError('authentication_required', 200)
        self.api.resolve_session = broken
        self.assertEqual(self.request()[0], 401)

    def test_header_count_and_names_are_bounded(self):
        for headers in ([('x', 'y')] * 33, [('bad header', 'x')], [('a' * 65, 'x')]):
            response = self.api.handle(method='POST', path='/prototype/kiro/sessions', headers=headers)
            self.assertEqual(response[0], 400)


if __name__ == '__main__':
    unittest.main()
