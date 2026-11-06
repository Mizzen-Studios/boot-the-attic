"""Integration tests execute the actual installed DOSBox, with network guard."""
import concurrent.futures
import hashlib
import http.client
import json
import os
import time
from pathlib import Path
import sys
import threading
import tempfile
import subprocess
import signal
from unittest import mock
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import server

SOURCE = (server.PROOF / 'src/PROOF.S').read_text()


class EmulatorSelectionTests(unittest.TestCase):
    def test_verified_vendor_is_preferred(self):
        with mock.patch.object(Path, 'exists', return_value=True):
            self.assertEqual(server.emulator_configuration(),
                             (server.VENDORED_DOSBOX, 'DOSBox 0.74-3', server.VENDORED_LIB))

    def test_system_fallback_has_no_unverified_version_or_vendor_libraries(self):
        with mock.patch.object(Path, 'exists', autospec=True,
                               side_effect=lambda path: path == server.SYSTEM_DOSBOX):
            self.assertEqual(server.emulator_configuration(),
                             (Path('/usr/bin/dosbox'), 'DOSBox', None))

    def test_missing_emulator_is_labelled_unavailable(self):
        with mock.patch.object(Path, 'exists', return_value=False):
            self.assertEqual(server.emulator_configuration(),
                             (Path('/usr/bin/dosbox'), 'DOSBox (not installed)', None))


class BuildTests(unittest.TestCase):
    def test_real_baseline_changed_banner_and_repeat(self):
        baseline = server.build(SOURCE, 'A')
        self.assertTrue(baseline['ok'], baseline)
        self.assertIn('REAL 16-BIT DOS BUILD', baseline['output'])
        self.assertIn('0x41', baseline['output'])
        again = server.build(SOURCE, '~')
        self.assertTrue(again['ok'], again)
        self.assertIn('0x7E', again['output'])
        self.assertEqual(baseline['binary'], again['binary'])
        self.assertNotEqual(baseline['buildId'], again['buildId'])
        changed = server.build(SOURCE.replace('REAL 16-BIT DOS BUILD', 'EDITED 8086 PROGRAM'), ' ')
        self.assertTrue(changed['ok'], changed)
        self.assertIn('EDITED 8086 PROGRAM', changed['output'])
        self.assertIn('0x20', changed['output'])
        self.assertNotEqual(changed['binary']['sha256'], baseline['binary']['sha256'])
        self.assertEqual(changed['sourceSha256'], hashlib.sha256(SOURCE.replace('REAL 16-BIT DOS BUILD', 'EDITED 8086 PROGRAM').encode()).hexdigest())

    def test_compile_error(self):
        result = server.build(SOURCE.replace('push %cs', 'not_an_instruction %cs'), 'A')
        self.assertFalse(result['ok'])
        self.assertIn('assemble exited', result['diagnostics'])
        self.assertEqual(result['binary']['bytes'], 0)

    def test_386_instruction_rejected(self):
        result = server.build(SOURCE.replace('push %cs', 'push %eax'), 'A')
        self.assertFalse(result['ok'])
        self.assertIn('assemble exited', result['diagnostics'])

    def test_infinite_loop_bounded(self):
        result = server.build('.code16\n.arch i8086\n.section .text\n.global _start\n_start:\n jmp _start\n', 'A')
        self.assertFalse(result['ok'])
        self.assertLess(result['elapsedMs'], 7000)
        self.assertTrue(result['binary']['sha256'])
        self.assertTrue('status' in result['diagnostics'] or 'timed out' in result['diagnostics'])
        with self.assertRaises(ChildProcessError):
            os.waitpid(-1, os.WNOHANG)

    def test_invalid_inputs_and_source(self):
        for value in ['', '\n', 'AB', 'é', None, 1]:
            with self.subTest(input=value), self.assertRaises(ValueError):
                server.validate(SOURCE, value)
        for suffix in ['\n.include "secret"', '\n.incbin "secret"', '\n.macro x\n.endm', '\n.arch i386', '\n.code32', '\n foo: .include "secret"', '\n.set x,1', '\n.byte 1; .include "secret"', '\n.ascii "a"\\\n.include "secret"', '\n.file "secret"', '\n.rept 9999999\n.endr']:
            with self.subTest(suffix=suffix), self.assertRaises(ValueError):
                server.validate(SOURCE + suffix, 'A')
        for value in ['', 'x' * 32769, None, SOURCE.replace('.code16', ''), SOURCE + '\x00', 'push %eax\n' + SOURCE]:
            with self.assertRaises(ValueError):
                server.validate(value, 'A')


class StartupTests(unittest.TestCase):
    def assert_token_cleanup(self, stop_signal, ignored_sigint=False):
        with tempfile.TemporaryDirectory() as name:
            code = "import sys; from pathlib import Path; sys.path.insert(0, sys.argv[1]); import server; server.ROOT=Path(sys.argv[2]); sys.argv=['server.py','--port','0']; server.main()"
            if ignored_sigint:
                code = 'import signal; signal.signal(signal.SIGINT, signal.SIG_IGN); ' + code
            process = subprocess.Popen([sys.executable, '-u', '-c', code, str(server.ROOT), name], stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True)
            try:
                self.assertIn('http://127.0.0.1:', process.stdout.readline())
                self.assertIn('connection field', process.stdout.readline())
                token_path = Path(name) / '.connection-token'
                self.assertEqual(token_path.stat().st_mode & 0o777, 0o600)
                self.assertGreaterEqual(token_path.stat().st_size, 33)
                process.send_signal(stop_signal)
                process.communicate(timeout=5)
                self.assertEqual(process.returncode, 0)
                self.assertFalse(token_path.exists())
            finally:
                if process.poll() is None:
                    process.kill()
                process.communicate()

    def test_token_permissions_and_sigterm_cleanup(self):
        self.assert_token_cleanup(signal.SIGTERM)

    def test_token_permissions_and_sigint_cleanup(self):
        self.assert_token_cleanup(signal.SIGINT)

    def test_sigint_cleanup_with_inherited_ignore(self):
        self.assert_token_cleanup(signal.SIGINT, ignored_sigint=True)

    def test_ui_receipt_selection_requires_authored_files(self):
        with tempfile.TemporaryDirectory() as name:
            path = Path(name) / 'receipt.json'
            with mock.patch.object(server, 'UI_RECEIPT', path):
                self.assertIn('bridge-policy', server.receipt()['scope'])
                record = {'engine': 'Kiro CLI v3', 'modelRequests': 1, 'freeCreditsAfter': 1.0,
                          'observedCreditDelta': 0.1, 'authoredFiles': {'src/app.js': 'test-hash'}}
                path.write_text(json.dumps(record))
                self.assertIn('frontend', server.receipt()['scope'])
                self.assertFalse(server.receipt()['currentEntitlementVerified'])
                record['error'] = 'failed'
                path.write_text(json.dumps(record))
                self.assertIn('bridge-policy', server.receipt()['scope'])


class HTTPTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.server = server.Server(('127.0.0.1', 0), 'test-private-token')
        cls.thread = threading.Thread(target=cls.server.serve_forever, daemon=True)
        cls.thread.start()

    @classmethod
    def tearDownClass(cls):
        cls.server.shutdown()
        cls.server.server_close()
        cls.thread.join()

    def request(self, path='/api/bootstrap', method='GET', payload=None, headers=None, auth=True):
        conn = http.client.HTTPConnection('127.0.0.1', self.server.server_port, timeout=12)
        h = {'Authorization': 'Bearer test-private-token'} if auth else {}
        if payload is not None:
            h['Content-Type'] = 'application/json'
            payload = json.dumps(payload)
        h.update(headers or {})
        conn.request(method, path, body=payload, headers=h)
        response = conn.getresponse()
        result = (response.status, dict(response.getheaders()), response.read())
        conn.close()
        return result

    def test_auth_host_origin_and_routes(self):
        self.assertEqual(self.request(auth=False)[0], 401)
        self.assertEqual(self.request(headers={'Authorization': 'Bearer wrong'})[0], 401)
        self.assertEqual(self.request(headers={'Host': 'evil.example'})[0], 403)
        self.assertEqual(self.request(headers={'Origin': 'http://evil.example'})[0], 403)
        self.assertEqual(self.request(headers={'Origin': 'null'})[0], 403)
        status, headers, body = self.request(headers={'Origin': f'http://127.0.0.1:{self.server.server_port}'})
        self.assertEqual(status, 200)
        data = json.loads(body)
        self.assertFalse(data['status']['liveKiro'])
        self.assertTrue(data['receipt']['historical'])
        self.assertIn('No build output is loaded', data['initialOutput'])
        self.assertIn('Content-Security-Policy', headers)
        self.assertNotIn('Access-Control-Allow-Origin', headers)
        for path in ['/../server.py', '/.connection-token', '/api/download/../../server.py', '/api/bootstrap?token=anything']:
            self.assertEqual(self.request(path)[0], 404)
        self.assertEqual(self.request('/api/receipt')[0], 200)

    def test_build_download_and_concurrency(self):
        server.BUILD_LOCK.acquire()
        try:
            self.assertEqual(self.request('/api/build', 'POST', {'source': SOURCE, 'input': 'A'})[0], 409)
        finally:
            server.BUILD_LOCK.release()
        status, _, body = self.request('/api/build', 'POST', {'source': SOURCE, 'input': 'B'})
        self.assertEqual(status, 200)
        result = json.loads(body)
        self.assertTrue(result['ok'], result)
        self.assertIn('0x42', result['output'])
        path = '/api/download/' + result['buildId']
        self.assertEqual(self.request(path, auth=False)[0], 401)
        status, _, binary = self.request(path)
        self.assertEqual(status, 200)
        self.assertEqual(hashlib.sha256(binary).hexdigest(), result['binary']['sha256'])
        self.assertEqual(len(binary), result['binary']['bytes'])
        self.assertEqual(self.request('/api/download/' + '0' * 32)[0], 404)

    def test_overlapping_http_builds(self):
        loop = '.code16\n.arch i8086\n.section .text\n.global _start\n_start:\n jmp _start\n'
        with concurrent.futures.ThreadPoolExecutor(max_workers=1) as pool:
            future = pool.submit(self.request, '/api/build', 'POST', {'source': loop, 'input': 'A'})
            deadline = time.monotonic() + 2
            while not server.BUILD_LOCK.locked() and time.monotonic() < deadline:
                time.sleep(0.01)
            self.assertTrue(server.BUILD_LOCK.locked())
            self.assertEqual(self.request('/api/build', 'POST', {'source': SOURCE, 'input': 'A'})[0], 409)
            status, _, body = future.result(timeout=8)
            self.assertEqual(status, 200)
            self.assertFalse(json.loads(body)['ok'])
        self.assertFalse(server.BUILD_LOCK.locked())

    def test_bad_request(self):
        for payload in [{'source': SOURCE, 'input': 'two'}, {'source': SOURCE, 'input': 'A', 'command': 'echo x'}, [], {}]:
            self.assertEqual(self.request('/api/build', 'POST', payload)[0], 400)


if __name__ == '__main__':
    unittest.main(verbosity=2)
