"""Authenticated HTTP integration against genuine GNU binutils and DOSBox."""
import hashlib
import http.client
from io import BytesIO
import json
from pathlib import Path
import threading
import time
import unittest
from unittest.mock import patch

import server
from test_live_dos import SOURCE, VENDOR, LIB


class LiveAPITests(unittest.TestCase):
    def setUp(self):
        if not VENDOR.exists() and not server.emulator_configuration()[0].exists():
            self.skipTest('Real DOSBox not installed')
        if VENDOR.exists():
            self.vendor = patch.object(server, 'VENDORED_DOSBOX', VENDOR)
            self.library = patch.object(server, 'VENDORED_LIB', LIB)
            self.vendor.start(); self.library.start()
            self.addCleanup(self.vendor.stop); self.addCleanup(self.library.stop)
        self.server = server.Server(('127.0.0.1', 0), 'test-token')
        self.thread = threading.Thread(target=self.server.serve_forever, daemon=True)
        self.thread.start()
        self.addCleanup(self.close)

    def close(self):
        self.server.shutdown(); self.server.server_close(); self.thread.join(3)

    def request(self, route, payload=None, auth=True, extra=None):
        headers = {'Authorization': 'Bearer test-token'} if auth else {}
        if payload is not None: headers['Content-Type'] = 'application/json'
        headers.update(extra or {})
        conn = http.client.HTTPConnection('127.0.0.1', self.server.server_port, timeout=20)
        try:
            conn.request('GET' if payload is None else 'POST', route,
                         body=None if payload is None else json.dumps(payload), headers=headers)
            response = conn.getresponse(); raw = response.read()
            return response.status, json.loads(raw) if response.getheader('Content-Type') == 'application/json' else raw
        finally: conn.close()

    def start(self):
        code, result = self.request('/api/live/start', {'source': SOURCE})
        self.assertEqual(code, 200, result); self.assertTrue(result['ok'], result)
        return result['sessionId']

    def test_compile_download_validation_and_authentication(self):
        for route in ('/api/live/status', '/api/live/frame'):
            self.assertEqual(self.request(route, auth=False)[0], 401)
            self.assertEqual(self.request(route, extra={'Origin': 'http://evil.example'})[0], 403)
        for route, payload in (('/api/live/start', {'source': SOURCE}),
                               ('/api/compile', {'source': SOURCE}),
                               ('/api/live/key', {'sessionId': 'x', 'key': 'a', 'down': True}),
                               ('/api/live/pause', {'sessionId': 'x', 'paused': True}),
                               ('/api/live/stop', {'sessionId': 'x'})):
            self.assertEqual(self.request(route, payload, auth=False)[0], 401)
            self.assertEqual(self.request(route, payload, extra={'Origin': 'http://evil.example'})[0], 403)
        self.assertEqual(self.request('/api/live/frame')[0], 409)
        for source in (SOURCE+'\n.include "/etc/passwd"', SOURCE+'\n.incbin "/etc/passwd"'):
            self.assertEqual(self.request('/api/live/start', {'source': source})[0], 400)
        code, result = self.request('/api/compile', {'source': SOURCE})
        self.assertEqual(code, 200); self.assertTrue(result['ok'], result)
        code, binary = self.request('/api/download/'+result['buildId'])
        self.assertEqual(code, 200)
        self.assertEqual(hashlib.sha256(binary).hexdigest(), result['binary']['sha256'])
        self.assertIsNone(self.request('/api/live/status')[1]['status'])
        self.assertEqual(self.request('/api/compile', {'source': SOURCE, 'path': '/tmp/x'})[0], 400)
        code, result = self.request('/api/live/start', {'source': SOURCE+'\ninvalid_opcode'})
        self.assertEqual(code, 200); self.assertFalse(result['ok'])

    def test_real_frames_keys_pause_and_repeated_lifecycle(self):
        from PIL import Image
        for _ in range(2):
            sid = self.start(); session = self.server.live; folder = session.folder
            def colors():
                code, frame = self.request('/api/live/frame')
                self.assertEqual(code, 200)
                return set(Image.open(BytesIO(frame)).convert('RGB').getdata())
            until = time.monotonic()+5
            while (170, 0, 0) not in colors() and time.monotonic()<until: time.sleep(.1)
            self.assertIn((170, 0, 0), colors())
            self.assertEqual(self.request('/api/live/start', {'source': SOURCE})[0], 409)
            self.assertEqual(self.request('/api/live/pause', {'sessionId': sid, 'paused': True})[0], 200)
            self.assertEqual(self.request('/api/live/start', {'source': SOURCE})[0], 409)
            self.assertEqual(self.request('/api/live/key', {'sessionId': sid, 'key': 'a', 'down': True})[0], 409)
            self.assertEqual(self.request('/api/live/pause', {'sessionId': sid, 'paused': False})[0], 200)
            self.assertEqual(self.request('/api/live/stop', {'sessionId': 'stale'})[0], 409)
            self.assertEqual(self.request('/api/live/key', {'sessionId': sid, 'key': 'F99', 'down': True})[0], 400)
            for down in (True, False):
                self.assertEqual(self.request('/api/live/key', {'sessionId': sid, 'key': 'a', 'down': down})[0], 200)
            until = time.monotonic()+3
            while (0, 170, 0) not in colors() and time.monotonic()<until: time.sleep(.1)
            self.assertIn((0, 170, 0), colors())
            self.assertEqual(self.request('/api/live/stop', {'sessionId': sid})[0], 200)
            self.assertFalse(folder.exists()); self.assertIsNotNone(session.process.poll())
            self.assertEqual(self.request('/api/live/frame')[0], 409)

    def test_shutdown_reaps_paused_emulator(self):
        sid = self.start(); session = self.server.live
        self.request('/api/live/pause', {'sessionId': sid, 'paused': True})
        self.server.server_close()
        self.assertIsNotNone(session.process.poll())
        self.assertFalse(session.folder.exists())
        self.assertEqual(session.reason, 'server shutdown')


if __name__ == '__main__': unittest.main()
