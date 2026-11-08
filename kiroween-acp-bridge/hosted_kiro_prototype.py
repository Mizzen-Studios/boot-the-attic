"""Disabled, in-memory hosted-session prototype. Fake workers ONLY.

No HTTP listener, CLI import, shell, filesystem, network, credentials or billing.
This module is deliberately not mounted by either server or the browser UI.
An eventual host must supply verified app-session middleware and call sweep()
periodically. This is a lifecycle contract, NOT production authentication or
tenant isolation. See HOSTED-KIRO-PROTOTYPE.md before considering integration.
"""
from __future__ import annotations

from dataclasses import dataclass, field
import json
import math
import re
import secrets
import threading
import time


FAKE_REPLY = '[FAKE WORKER] Lifecycle test only. No Kiro request was sent.'
ID = re.compile(r'^[A-Za-z0-9_-]{43}$')
REQUEST_ID = re.compile(r'^[A-Za-z0-9_-]{16,64}$')
ERROR_STATUSES = {
    'hosted_prototype_disabled': 503, 'authentication_required': 401,
    'prototype_capacity': 503, 'session_not_found': 404,
    'cleanup_unconfirmed': 503, 'active_session_limit': 429,
    'session_quota': 429, 'invalid_request': 400, 'duplicate_request': 409,
    'session_not_ready': 409, 'request_cancelled': 409, 'prompt_quota': 429,
    'session_expired': 409, 'request_timeout': 409, 'worker_failed': 502,
    'service_stopped': 409, 'authentication_revoked': 409,
    'invalid_headers': 400, 'origin_not_allowed': 403, 'method_not_allowed': 405,
    'csrf_required': 403, 'invalid_body': 400, 'json_required': 415,
    'route_not_found': 404, 'prototype_failure': 500,
}


class SessionError(Exception):
    """Only fixed, module-owned error codes are safe to serialize."""
    def __init__(self, code, status=409):
        super().__init__(code)
        self.code, self.status = code, status


@dataclass(frozen=True, repr=False)
class VerifiedAppSession:
    """Trusted middleware output, never deserialized from request JSON/headers.

    `valid_until` uses the manager's monotonic clock. The middleware must check
    real signature/session revocation on EVERY request, derive stable principal
    IDs and convert its verified absolute expiry to this clock. This prototype
    deliberately provides no real login, token verification or credential store.
    """
    issuer: str
    tenant: str
    subject: str
    login_session: str
    valid_until: float
    csrf_token: str

    @property
    def principal(self):
        return self.issuer, self.tenant, self.subject

    @property
    def owner(self):
        return *self.principal, self.login_session


@dataclass(frozen=True)
class Limits:
    active_per_user: int = 1
    session_records: int = 128
    user_records: int = 128
    sessions_per_window: int = 3
    prompts_per_window: int = 20
    prompts_per_session: int = 20
    window_seconds: int = 3600
    lifetime_seconds: int = 600
    idle_seconds: int = 120
    prompt_seconds: int = 30
    prompt_characters: int = 24000

    def __post_init__(self):
        if any(type(value) is not int or value < 1 for value in vars(self).values()):
            raise ValueError('Positive integer limits required')
        # These are hard ceilings even in the fake prototype.
        if any(getattr(self, name) > value for name, value in {
                'active_per_user': 2, 'session_records': 256,
                'user_records': 256, 'sessions_per_window': 10,
                'prompts_per_window': 100, 'prompts_per_session': 40,
                'window_seconds': 86400, 'lifetime_seconds': 600,
                'idle_seconds': 120, 'prompt_seconds': 30,
                'prompt_characters': 24000}.items()):
            raise ValueError('Prototype hard ceiling exceeded')


class FakeWorker:
    """An inert test double, never a runtime provider or a Kiro adapter.

    Events and failure switches are deterministic test controls, not client API.
    The worker never echoes or retains a prompt or receives an account identity.
    """
    def __init__(self):
        self.started = threading.Event()
        self.release = threading.Event()
        self.release.set()
        self.destroyed = False
        self.destroy_calls = 0
        self.fail_destroy = False
        self.fail_reply = False
        self.transient_state = {'fake_profile': 'in-memory placeholder'}

    def reply(self, prompt, cancel, disconnected):
        self.started.set()
        while not self.release.wait(0.005):
            if cancel.is_set() or disconnected.is_set():
                raise SessionError('request_cancelled')
        if self.fail_reply:
            raise RuntimeError('Untrusted worker error must never leave boundary')
        if cancel.is_set() or disconnected.is_set() or self.destroyed:
            raise SessionError('request_cancelled')
        return {'text': FAKE_REPLY}

    def destroy(self):
        self.destroy_calls += 1
        if self.fail_destroy:
            return False
        self.transient_state.clear()
        self.destroyed = True
        self.release.set()
        return True


@dataclass(repr=False)
class _Attempt:
    identifier: str
    cancel: threading.Event = field(default_factory=threading.Event)


@dataclass(repr=False)
class _Session:
    identifier: str
    owner: tuple
    expires: float
    idle: float
    worker: FakeWorker
    state: str = 'ready'
    reason: str = ''
    attempts: set = field(default_factory=set)
    pending: _Attempt | None = None


@dataclass
class _Quota:
    until: float
    sessions: int = 0
    prompts: int = 0


class HostedSessionPrototype:
    def __init__(self, *, enabled=False, limits=None, clock=time.monotonic):
        # No environment flag, real-provider factory or accidental truthy enable.
        if type(enabled) is not bool:
            raise ValueError('Explicit boolean opt-in required')
        self.enabled = enabled
        self.limits = limits or Limits()
        self.clock = clock
        self._sessions = {}
        self._quotas = {}
        self._revoked = set()
        self._lock = threading.RLock()
        self._closed = False

    def _check(self, auth):
        if not self.enabled or self._closed:
            raise SessionError('hosted_prototype_disabled', 503)
        if (type(auth) is not VerifiedAppSession
                or any(type(value) is not str or not 1 <= len(value) <= 256
                       for value in (*auth.owner, auth.csrf_token))
                or type(auth.valid_until) not in (float, int)
                or not math.isfinite(auth.valid_until)
                or auth.valid_until <= self.clock()):
            raise SessionError('authentication_required', 401)
        if auth.owner in self._revoked:
            raise SessionError('authentication_required', 401)

    def _destroy(self, session, reason):
        if session.state in ('destroyed', 'cleanup_blocked'):
            return
        session.state, session.reason = 'destroying', reason
        if session.pending:
            session.pending.cancel.set()
        # Exact in-module fake worker only. No caller-supplied factory/adapter.
        try:
            cleaned = type(session.worker) is FakeWorker and session.worker.destroy() is True
        except Exception:
            cleaned = False
        session.state = 'destroyed' if cleaned else 'cleanup_blocked'

    def _sweep(self, now):
        for session in list(self._sessions.values()):
            if session.state in ('ready', 'busy') and now >= min(session.expires, session.idle):
                self._destroy(session, 'session_expired')
            # Tombstones retain duplicates until expiry; pending callers retain
            # their own record and cannot accidentally deliver a late response.
            if session.state == 'destroyed' and not session.pending and now >= session.expires:
                del self._sessions[session.identifier]
        principals = {session.owner[:3] for session in self._sessions.values()}
        for key, quota in list(self._quotas.items()):
            if now >= quota.until and key not in principals:
                del self._quotas[key]

    def sweep(self):
        """Host scheduler seam: expire idle workers even with no user traffic."""
        with self._lock:
            self._sweep(self.clock())

    def _quota(self, principal):
        quota = self._quotas.get(principal)
        now = self.clock()
        if quota is None:
            if len(self._quotas) >= self.limits.user_records:
                raise SessionError('prototype_capacity', 503)
            quota = self._quotas[principal] = _Quota(now + self.limits.window_seconds)
        elif now >= quota.until:
            quota.until = now + self.limits.window_seconds
            quota.sessions = quota.prompts = 0
        return quota

    def _owned(self, auth, identifier):
        self._check(auth)
        self._sweep(self.clock())
        session = self._sessions.get(identifier) if type(identifier) is str and ID.fullmatch(identifier) else None
        # Wrong principal/login and nonexistent IDs have identical behavior.
        if session is None or session.owner != auth.owner:
            raise SessionError('session_not_found', 404)
        # Verified middleware can shorten expiry (e.g. renewed token policy),
        # but no request extends this worker's original authorization lifetime.
        session.expires = min(session.expires, auth.valid_until)
        return session

    @staticmethod
    def _view(session):
        return {'sessionId': session.identifier, 'state': session.state,
                'mode': 'fake-only', 'liveKiro': False,
                'attempts': len(session.attempts)}

    def create(self, auth):
        with self._lock:
            self._check(auth)
            now = self.clock()
            self._sweep(now)
            owned = [s for s in self._sessions.values() if s.owner[:3] == auth.principal]
            if any(s.state == 'cleanup_blocked' for s in owned):
                raise SessionError('cleanup_unconfirmed', 503)
            if sum(s.state != 'destroyed' for s in owned) >= self.limits.active_per_user:
                raise SessionError('active_session_limit', 429)
            if len(self._sessions) >= self.limits.session_records:
                raise SessionError('prototype_capacity', 503)
            quota = self._quota(auth.principal)
            if quota.sessions >= self.limits.sessions_per_window:
                raise SessionError('session_quota', 429)
            identifier = secrets.token_urlsafe(32)
            if identifier in self._sessions:
                raise SessionError('prototype_capacity', 503)
            quota.sessions += 1
            session = _Session(identifier, auth.owner,
                               min(now + self.limits.lifetime_seconds, auth.valid_until),
                               now + self.limits.idle_seconds, FakeWorker())
            self._sessions[identifier] = session
            return self._view(session)

    def status(self, auth, identifier):
        with self._lock:
            return self._view(self._owned(auth, identifier))

    def cancel(self, auth, identifier):
        with self._lock:
            session = self._owned(auth, identifier)
            self._destroy(session, 'request_cancelled')
            return self._view(session)

    def revoke_login(self, auth):
        """Trusted logout/revocation hook; does not depend on unexpired login.

        The host must invoke this with its previously verified session record,
        never a client-supplied subject. No public route accepts that record.
        """
        if (type(auth) is not VerifiedAppSession
                or any(type(value) is not str or not 1 <= len(value) <= 256 for value in auth.owner)):
            raise SessionError('authentication_required', 401)
        with self._lock:
            # Also deny work resolved by middleware before logout but not yet
            # allocated. Another token for this login may have a later expiry,
            # so revocation tombstones live for the whole process lifetime.
            if auth.owner not in self._revoked and len(self._revoked) >= self.limits.user_records:
                return {**self.close(), 'revocationCapacityExceeded': True}
            self._revoked.add(auth.owner)
            for session in self._sessions.values():
                if session.owner == auth.owner:
                    self._destroy(session, 'authentication_revoked')
            return {'cleanupComplete': all(s.state == 'destroyed' for s in self._sessions.values()
                                            if s.owner == auth.owner),
                    'revocationCapacityExceeded': False, 'mode': 'fake-only', 'liveKiro': False}

    def _deadline(self, session, attempt, reason):
        with self._lock:
            if session.pending is attempt:
                self._destroy(session, reason)

    def prompt(self, auth, identifier, request_id, prompt, *, disconnected=None):
        disconnected = disconnected if disconnected is not None else threading.Event()
        with self._lock:
            session = self._owned(auth, identifier)
            if (type(request_id) is not str or not REQUEST_ID.fullmatch(request_id)
                    or type(prompt) is not str or not 1 <= len(prompt) <= self.limits.prompt_characters):
                raise SessionError('invalid_request', 400)
            if request_id in session.attempts:
                raise SessionError('duplicate_request', 409)
            if session.state != 'ready':
                raise SessionError('session_not_ready', 409)
            if disconnected.is_set():
                self._destroy(session, 'request_cancelled')
                raise SessionError('request_cancelled')
            quota = self._quota(auth.principal)
            if (quota.prompts >= self.limits.prompts_per_window
                    or len(session.attempts) >= self.limits.prompts_per_session):
                raise SessionError('prompt_quota', 429)
            # Consume BEFORE dispatch. Failure/cancellation never refunds/retries.
            quota.prompts += 1
            session.attempts.add(request_id)
            attempt = session.pending = _Attempt(request_id)
            session.state = 'busy'
            remaining = min(session.expires, session.idle) - self.clock()
            timeout = min(self.limits.prompt_seconds, remaining)
            deadline = self.clock() + timeout
            reason = 'session_expired' if remaining <= self.limits.prompt_seconds else 'request_timeout'
            timer = threading.Timer(max(0, timeout), self._deadline, (session, attempt, reason))
            timer.daemon = True
            try:
                timer.start()
            except Exception:
                self._destroy(session, 'worker_failed')
                session.pending = None
                raise SessionError('worker_failed', 502) from None
        result, failed = None, False
        try:
            result = session.worker.reply(prompt, attempt.cancel, disconnected)
        except Exception:
            failed = True  # Never serialize raw exception, stderr or traceback.
        finally:
            timer.cancel()
        with self._lock:
            self._sweep(self.clock())
            # A delayed timer may lose the scheduling race to a completed reply.
            # Always enforce the deadline again before publishing any text.
            if self.clock() >= deadline:
                self._destroy(session, reason)
            if disconnected.is_set():
                self._destroy(session, 'request_cancelled')
            session.pending = None
            if session.state != 'busy':
                code = 'cleanup_unconfirmed' if session.state == 'cleanup_blocked' else session.reason
                raise SessionError(code or 'request_cancelled', 503 if code == 'cleanup_unconfirmed' else 409)
            # Reject untrusted worker fields instead of returning a diagnostic
            # envelope. Fake output is an exact literal, not arbitrary content.
            if failed or type(result) is not dict or result != {'text': FAKE_REPLY}:
                self._destroy(session, 'worker_failed')
                raise SessionError('worker_failed', 502)
            session.state = 'ready'
            session.idle = self.clock() + self.limits.idle_seconds
            return {'text': FAKE_REPLY, 'mode': 'fake-only', 'liveKiro': False}

    def close(self):
        with self._lock:
            self._closed = True
            for session in self._sessions.values():
                self._destroy(session, 'service_stopped')
            return {'cleanupComplete': all(s.state == 'destroyed' for s in self._sessions.values()),
                    'mode': 'fake-only', 'liveKiro': False}


def _unique(pairs):
    result = {}
    for key, value in pairs:
        if key in result:
            raise ValueError('Duplicate key')
        result[key] = value
    return result


class HostedRequestPrototype:
    """Unmounted same-origin JSON contract, not an HTTP/authentication server.

    resolve_session is trusted middleware: a real host would supply its verified,
    revocation-aware app-session resolver. Tests supply an opaque-token registry.
    It must never trust user/tenant/profile headers or JSON. TLS, secure cookies,
    ingress/header/framing limits and regular sweep are NOT provided here.
    """
    def __init__(self, manager, resolve_session, *, origin):
        if not re.fullmatch(r'https://[a-zA-Z0-9.-]+(?::[0-9]{1,5})?', origin):
            raise ValueError('Exact HTTPS origin required')
        self.manager, self.resolve_session, self.origin = manager, resolve_session, origin

    def handle(self, *, method, path, headers, body=b'', disconnected=None):
        response_headers = {'Content-Type': 'application/json', 'Cache-Control': 'no-store',
                            'X-Content-Type-Options': 'nosniff'}
        def response(status, payload):
            return status, response_headers, payload
        try:
            if not self.manager.enabled or self.manager._closed:
                raise SessionError('hosted_prototype_disabled', 503)
            # List-of-pairs retains duplicate headers; normalize BEFORE checking.
            normalized = {}
            if type(headers) not in (list, tuple) or len(headers) > 32:
                raise SessionError('invalid_headers', 400)
            for name, value in headers:
                if type(name) is not str or not re.fullmatch(r'[A-Za-z0-9-]{1,64}', name):
                    raise SessionError('invalid_headers', 400)
                name = name.lower()
                if name in normalized or type(value) is not str or len(value) > 4096:
                    raise SessionError('invalid_headers', 400)
                normalized[name] = value
            if (normalized.get('origin') != self.origin
                    or normalized.get('sec-fetch-site', 'same-origin') != 'same-origin'):
                raise SessionError('origin_not_allowed', 403)
            auth = self.resolve_session(normalized)
            self.manager._check(auth)
            if method not in ('GET', 'POST', 'DELETE'):
                raise SessionError('method_not_allowed', 405)
            if method != 'GET':
                csrf = normalized.get('x-csrf-token', '')
                if not secrets.compare_digest(csrf.encode(), auth.csrf_token.encode()):
                    raise SessionError('csrf_required', 403)
            if (type(body) is not bytes or len(body) > 150000
                    or normalized.get('transfer-encoding') is not None):
                raise SessionError('invalid_body', 400)
            payload = {}
            if method == 'POST':
                if normalized.get('content-type') != 'application/json':
                    raise SessionError('json_required', 415)
                try:
                    payload = json.loads(body, object_pairs_hook=_unique,
                                         parse_constant=lambda _: (_ for _ in ()).throw(ValueError()))
                except (ValueError, UnicodeError, RecursionError):
                    raise SessionError('invalid_body', 400) from None
                if type(payload) is not dict:
                    raise SessionError('invalid_body', 400)
            elif body:
                raise SessionError('invalid_body', 400)
            base = '/prototype/kiro/sessions'
            if path == base and method == 'POST':
                if payload:
                    raise SessionError('invalid_request', 400)
                return response(201, self.manager.create(auth))
            match = re.fullmatch(re.escape(base) + r'/([A-Za-z0-9_-]{43})(/prompt)?', path)
            if match:
                identifier, action = match.groups()
                if method == 'GET' and action is None:
                    return response(200, self.manager.status(auth, identifier))
                if method == 'DELETE' and action is None:
                    return response(200, self.manager.cancel(auth, identifier))
                if method == 'POST' and action == '/prompt':
                    if set(payload) != {'requestId', 'text', 'consent'} or payload['consent'] is not True:
                        raise SessionError('invalid_request', 400)
                    return response(200, self.manager.prompt(auth, identifier, payload['requestId'],
                                    payload['text'], disconnected=disconnected))
            raise SessionError('route_not_found', 404)
        except SessionError as error:
            # Resolver/provider exceptions are not trusted diagnostic strings,
            # even when they happen to use our exception class.
            code = error.code if type(error.code) is str and error.code in ERROR_STATUSES else 'prototype_failure'
            return response(ERROR_STATUSES[code], {'error': code, 'mode': 'fake-only', 'liveKiro': False})
        except Exception:
            return response(500, {'error': 'prototype_failure', 'mode': 'fake-only', 'liveKiro': False})
