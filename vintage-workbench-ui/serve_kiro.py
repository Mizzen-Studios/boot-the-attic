#!/usr/bin/env python3
"""Optional private Kiro server. Browser compilers/emulators stay entirely local."""
import argparse
import hmac
import json
import os
from pathlib import Path
import secrets
import signal
import sys
import tempfile
import threading
import urllib.parse

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'kiroween-acp-bridge'))
from bridge import BridgeError
from private_kiro import PrivateKiro, Profile, private_file, error_guidance
from serve import StaticHandler, ROOT
from http.server import ThreadingHTTPServer


PREVIEW_ORIGIN = 'https://boot-the-attic-github-preview-ols-ols4.vercel.app'
STATUS_ROUTE = '/api/kiro/status'
POST_ROUTES = frozenset('/api/kiro/' + name for name in ('login', 'connect', 'disconnect', 'prompt'))


class KiroHandler(StaticHandler):
    protocol_version = 'HTTP/1.0'

    def setup(self):
        super().setup()
        self.connection.settimeout(5)

    def _preview_request(self):
        return (self.server.allow_preview and
                self.headers.get_all('Origin') == [PREVIEW_ORIGIN] and
                self.headers.get_all('Host') == [self.server.expected_host])

    def _response_policy(self):
        if self._preview_request():
            self.send_header('Access-Control-Allow-Origin', PREVIEW_ORIGIN)
        self.send_header('Vary', 'Origin, Access-Control-Request-Method, Access-Control-Request-Headers, Access-Control-Request-Private-Network')
        self.send_header('Cache-Control', 'no-store')

    def do_OPTIONS(self):
        method = self.headers.get_all('Access-Control-Request-Method')
        headers = self.headers.get_all('Access-Control-Request-Headers', [])
        pna = self.headers.get_all('Access-Control-Request-Private-Network', [])
        permitted = ((method == ['GET'] and self.path == STATUS_ROUTE) or
                     (method == ['POST'] and self.path in POST_ROUTES))
        expected = ['authorization'] if method == ['GET'] else ['authorization', 'content-type']
        if (not self._preview_request() or not permitted or len(headers) != 1 or
                sorted(part.strip().lower() for part in headers[0].split(',')) != expected or
                pna not in ([], ['true']) or self.headers.get_all('Content-Length', []) not in ([], ['0']) or
                self.headers.get('Transfer-Encoding') is not None or self.headers.get('Expect') is not None):
            return self._reply(403, {'error': 'preflight_not_allowed'})
        self.send_response(204)
        self._response_policy()
        self.send_header('Access-Control-Allow-Methods', method[0])
        self.send_header('Access-Control-Allow-Headers', ', '.join(expected))
        if pna:
            self.send_header('Access-Control-Allow-Private-Network', 'true')
        self.send_header('Content-Length', '0')
        self.end_headers()

    def _reply(self, code, body):
        data = json.dumps(body, separators=(',', ':')).encode()
        self.send_response(code)
        self._response_policy()
        self.send_header('Content-Type', 'application/json')
        self.send_header('Content-Length', str(len(data)))
        self.send_header('Connection', 'close')
        self.end_headers()
        self.wfile.write(data)
        self.close_connection = True

    def _authorize(self):
        for name in ('Host', 'Origin', 'Authorization', 'Content-Type', 'Content-Length', 'Sec-Fetch-Site'):
            if len(self.headers.get_all(name, [])) > 1:
                raise BridgeError('duplicate_header', 400)
        if self.headers.get('Host') != self.server.expected_host:
            raise BridgeError('host_not_allowed', 403)
        if not self._preview_request() and self.headers.get('Origin') not in (None, self.server.expected_origin):
            raise BridgeError('origin_not_allowed', 403)
        if not self._preview_request() and self.headers.get('Sec-Fetch-Site') not in (None, 'same-origin', 'none'):
            raise BridgeError('cross_site_not_allowed', 403)
        if not hmac.compare_digest(self.headers.get('Authorization', '').encode(), ('Bearer ' + self.server.token).encode()):
            raise BridgeError('unauthorized', 401)
        if self.headers.get('Transfer-Encoding') is not None or self.headers.get('Expect') is not None:
            raise BridgeError('invalid_framing', 400)

    def do_GET(self):
        if self.path.startswith('/api/'):
            try:
                self._authorize()
                if self.path != '/api/kiro/status' or self.headers.get('Content-Length') not in (None, '0'):
                    raise BridgeError('unknown_route', 404)
                self._reply(200, self.server.kiro.status())
            except BridgeError as error:
                self._reply(error.status, {'error': error.code, 'message': error_guidance(error.code)})
            return
        super().do_GET()

    def _error_body(self, code, attempted_action=False):
        body = {'error': code, 'message': error_guidance(code)}
        # Authorization/framing failures must not disclose account diagnostics.
        if attempted_action:
            failure = self.server.kiro.status().get('lastFailure')
            if failure and failure['code'] == code:
                body['message'] = failure['message']
                body['diagnostic'] = failure
        return body

    def do_POST(self):
        attempted_action = False
        try:
            self._authorize()
            if self.headers.get('Content-Type') != 'application/json':
                raise BridgeError('json_required', 415)
            length = self.headers.get('Content-Length', '')
            if not length.isascii() or not length.isdecimal() or not 1 <= int(length) <= 150000:
                raise BridgeError('invalid_length', 413)
            raw = self.rfile.read(int(length))
            if len(raw) != int(length):
                raise BridgeError('incomplete_body', 400)
            def unique(pairs):
                result = {}
                for k, v in pairs:
                    if k in result:
                        raise ValueError('duplicate')
                    result[k] = v
                return result
            try:
                body = json.loads(raw, object_pairs_hook=unique)
            except (ValueError, RecursionError, UnicodeError):
                raise BridgeError('invalid_json', 400) from None
            if self.path == '/api/kiro/prompt':
                attempted_action = True
                result = self.server.kiro.prompt(body)
            else:
                if body != {}:
                    raise BridgeError('empty_body_required', 400)
                action = {'/api/kiro/login': self.server.kiro.start_login,
                          '/api/kiro/connect': self.server.kiro.connect,
                          '/api/kiro/disconnect': self.server.kiro.disconnect}.get(self.path)
                if action is None:
                    raise BridgeError('unknown_route', 404)
                attempted_action = True
                result = action()
            self._reply(200, result)
        except BridgeError as error:
            self._reply(error.status, self._error_body(error.code, attempted_action))
        except Exception:
            self._reply(503, self._error_body('private_bridge_error', attempted_action))


class KiroServer(ThreadingHTTPServer):
    daemon_threads = True
    allow_reuse_address = False
    def __init__(self, kiro, port=0, *, allow_preview=False):
        if kiro.profile.root.is_relative_to(ROOT.resolve()):
            raise BridgeError('profile_must_be_outside_static_assets', 500)
        self.kiro = kiro
        self.allow_preview = allow_preview
        self.token = secrets.token_urlsafe(32)
        self.slots = threading.BoundedSemaphore(16)
        super().__init__(('127.0.0.1', port), KiroHandler)
        self.expected_host = f'127.0.0.1:{self.server_port}'
        self.expected_origin = f'http://{self.expected_host}'

    def process_request(self, request, address):
        if not self.slots.acquire(False):
            self.shutdown_request(request)
            return
        try:
            super().process_request(request, address)
        except Exception:
            self.slots.release()
            raise

    def process_request_thread(self, request, address):
        try:
            super().process_request_thread(request, address)
        finally:
            self.slots.release()

    def handle_error(self, *_):
        pass


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--cli', type=Path, required=True, help='Existing official Kiro CLI; not installed by this app')
    parser.add_argument('--profile-root', type=Path, required=True, help='NEW private directory outside this repository; never an existing Kiro home')
    parser.add_argument('--port', type=int, default=8779)
    parser.add_argument('--allow-preview', action='store_true',
                        help='Allow pairing from the official protected Boot the Attic preview on port 8779')
    args = parser.parse_args()
    if args.allow_preview and args.port != 8779:
        parser.error('The preview connector requires port 8779.')
    # Child-created credential/runtime files inherit an owner-only umask.
    os.umask(0o077)
    if args.profile_root.resolve().is_relative_to(Path(__file__).resolve().parents[1]):
        parser.error('The profile must be outside the source repository and static assets.')
    profile = Profile(args.profile_root, args.cli)
    kiro = PrivateKiro(profile)
    server = KiroServer(kiro, args.port, allow_preview=args.allow_preview)
    with tempfile.TemporaryDirectory(prefix='second-life-pair-') as private:
        tokenfile = Path(private) / 'pair-token'
        private_file(tokenfile, server.token)
        print(f'Private workroom: {server.expected_origin}/room.html', flush=True)
        print(f'Kiro sign-in and chat: {server.expected_origin}/kiro.html', flush=True)
        print(f'Pairing token file (owner only): {tokenfile}', flush=True)
        if args.allow_preview:
            print(f'Or pair from the protected preview: {PREVIEW_ORIGIN}/room.html', flush=True)
        print('Paste only into Kiro pairing on an address printed above. Never share the local control token.', flush=True)
        def stop(*_):
            raise KeyboardInterrupt
        signal.signal(signal.SIGTERM, stop)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass
        finally:
            kiro.shutdown()
            server.server_close()
            profile.close()


if __name__ == '__main__':
    main()
