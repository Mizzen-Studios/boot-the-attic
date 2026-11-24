"""Real HTTP companion tests. No credentials, CLI startup or model calls."""
from contextlib import contextmanager
import http.client
import json
from pathlib import Path
import sys
import tempfile
import threading
from types import SimpleNamespace
import unittest
from unittest.mock import Mock

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from serve_kiro import KiroServer, PREVIEW_ORIGIN


class KiroPreviewTransportTests(unittest.TestCase):
    @contextmanager
    def serve(self, *, enabled):
        with tempfile.TemporaryDirectory() as root:
            kiro = Mock()
            kiro.profile = SimpleNamespace(root=Path(root))
            kiro.status.return_value = {'state': 'disconnected'}
            kiro.prompt.return_value = {'text': 'isolated fixture'}
            with KiroServer(kiro, allow_preview=enabled) as server:
                thread = threading.Thread(target=server.serve_forever, kwargs={'poll_interval': 0.02})
                thread.start()
                try:
                    yield server, kiro
                finally:
                    server.shutdown()
                    thread.join()

    @staticmethod
    def request(server, method='GET', route='status', headers=None, body=None):
        conn = http.client.HTTPConnection('127.0.0.1', server.server_port, timeout=2)
        try:
            conn.request(method, '/api/kiro/' + route, body, headers or {})
            response = conn.getresponse()
            data = response.read()
            return response.status, dict(response.getheaders()), json.loads(data) if data else None
        finally:
            conn.close()

    def test_off_by_default_and_local_auth_still_works(self):
        with self.serve(enabled=False) as (server, kiro):
            token = {'Authorization': 'Bearer ' + server.token}
            code, headers, _ = self.request(server, headers={**token, 'Origin': PREVIEW_ORIGIN})
            self.assertEqual(code, 403)
            self.assertNotIn('Access-Control-Allow-Origin', headers)
            kiro.status.assert_not_called()
            self.assertEqual(self.request(server, headers=token)[0], 200)

    def test_preflight_does_not_call_account_or_run_model(self):
        with self.serve(enabled=True) as (server, kiro):
            checks = {'Origin': PREVIEW_ORIGIN, 'Access-Control-Request-Method': 'POST',
                      'Access-Control-Request-Headers': 'authorization,content-type',
                      'Access-Control-Request-Private-Network': 'true'}
            status, headers, _ = self.request(server, 'OPTIONS', 'prompt', checks)
            self.assertEqual(status, 204)
            self.assertEqual(headers['Access-Control-Allow-Origin'], PREVIEW_ORIGIN)
            self.assertEqual(headers['Access-Control-Allow-Private-Network'], 'true')
            self.assertNotIn('Access-Control-Allow-Credentials', headers)
            for change in ({'Origin': PREVIEW_ORIGIN + '.example'},
                           {'Host': 'rebind.example'},
                           {'Access-Control-Request-Headers': 'authorization,content-type,x-extra'}):
                self.assertEqual(self.request(server, 'OPTIONS', 'prompt', {**checks, **change})[0], 403)
            self.assertEqual(self.request(server, 'OPTIONS', 'arbitrary', checks)[0], 403)
            self.assertEqual(kiro.mock_calls, [])

    def test_browser_origin_host_and_bearer_required_for_live_action(self):
        with self.serve(enabled=True) as (server, kiro):
            headers = {'Origin': PREVIEW_ORIGIN, 'Authorization': 'Bearer ' + server.token,
                       'Sec-Fetch-Site': 'cross-site', 'Content-Type': 'application/json'}
            body = {'text': 'fixture', 'consent': True, 'requestId': 'fixture'}
            for change, wanted in (({'Origin': 'https://evil.example'}, 403),
                                   ({'Origin': 'null'}, 403),
                                   ({'Host': 'rebind.example'}, 403),
                                   ({'Authorization': 'Bearer wrong'}, 401)):
                self.assertEqual(self.request(server, 'POST', 'prompt', {**headers, **change}, json.dumps(body))[0], wanted)
            kiro.prompt.assert_not_called()
            code, response, reply = self.request(server, 'POST', 'prompt', headers, json.dumps(body))
            self.assertEqual(code, 200)
            self.assertEqual(response['Cache-Control'], 'no-store')
            self.assertEqual(response['Access-Control-Allow-Origin'], PREVIEW_ORIGIN)
            self.assertEqual(reply, {'text': 'isolated fixture'})
            kiro.prompt.assert_called_once_with(body)


if __name__ == '__main__':
    unittest.main()
