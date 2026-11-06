from __future__ import annotations
import concurrent.futures
import http.client
import json
import os
from pathlib import Path
import signal
import socket
import subprocess
import sys
import tempfile
import threading
import time
import unittest
from unittest import mock

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from bridge import Bridge, BridgeError, LocalServer, child_environment, summarize_collection

FIXTURE = str(Path(__file__).with_name("fake_agent.py"))


class TestSupport(unittest.TestCase):
    def setUp(self):
        self.directory = tempfile.TemporaryDirectory(prefix="bridge-test-")
        self.private = Path(self.directory.name)
        for folder in ("home", "runtime", "tmp", "xdg-runtime"):
            (self.private / folder).mkdir(mode=0o700)
        self.bridges = []

    def tearDown(self):
        for bridge in self.bridges:
            bridge.disconnect()
        self.directory.cleanup()

    def make(self, scenario="good", timeout=2):
        bridge = Bridge(Path(sys.executable), self.private, timeout=timeout,
                        test_command=[sys.executable, "-I", FIXTURE, scenario])
        self.bridges.append(bridge)
        return bridge


class BridgeTests(TestSupport):
    def test_initialize_and_session_are_distinct_idempotent_and_sanitized(self):
        bridge = self.make()
        self.assertEqual(bridge.status()["state"], "disconnected")
        status = bridge.start()
        proc = bridge.transport.proc
        self.assertEqual(status["state"], "initialized")
        self.assertEqual(status["authentication"]["status"], "initialize_does_not_verify_login")
        self.assertTrue(status["safety"]["networkGuardInstalled"])
        self.assertEqual(bridge.start()["generation"], status["generation"])
        self.assertIs(bridge.transport.proc, proc)
        status = bridge.new_session()
        self.assertEqual(status["state"], "session_created")
        self.assertEqual(status["agent"]["reportedMode"], "autopilot")
        self.assertEqual(status["agent"]["contentCollection"], "reported_enabled")
        self.assertNotIn("SECRET_MARKER", json.dumps(status))
        self.assertFalse(status["safety"]["supervisedModelExecutionVerified"])
        self.assertFalse(status["safety"]["filesystemSandbox"])
        self.assertEqual(bridge.new_session(), status)
        workspace = bridge.workspace
        self.assertEqual(bridge.transport.sequence, 2)
        bridge.disconnect()
        self.assertIsNotNone(proc.poll())
        self.assertFalse(workspace.exists())
        bridge.disconnect()

    def test_new_session_requires_initialize(self):
        bridge = self.make()
        with self.assertRaisesRegex(BridgeError, "initialize_first"):
            bridge.new_session()
        self.assertEqual(bridge.status()["state"], "disconnected")

    def test_permission_cancellation_and_no_client_file_capabilities(self):
        bridge = self.make("permission")
        status = bridge.start()
        self.assertEqual(status["events"], {"permissionRequestsCancelled": 1,
                         "clientCapabilitiesDenied": 1, "notificationsDiscarded": 1})
        self.assertNotIn("SECRET_MARKER", json.dumps(status))
        bridge.new_session()

    def test_sensitive_environment_is_not_inherited(self):
        with mock.patch.dict(os.environ, {"KIRO_API_KEY": "SECRET_MARKER", "AWS_SECRET_ACCESS_KEY": "SECRET_MARKER",
                                          "HTTP_PROXY": "SECRET_MARKER", "SSH_AUTH_SOCK": "SECRET_MARKER"}):
            self.assertNotIn("SECRET_MARKER", json.dumps(child_environment(self.private)))
            self.make().start()  # Fixture also checks inside guarded child.

    def test_prompt_and_authenticate_are_rejected_even_in_transport(self):
        bridge = self.make()
        bridge.start()
        for method in ("session/prompt", "authenticate", "session/set_mode", "fs/read_text_file"):
            with self.assertRaisesRegex(BridgeError, "method_not_allowed"):
                bridge.transport.request(method, {})
        self.assertEqual(bridge.transport.sequence, 1)

    def test_error_and_auth_error_do_not_disclose_raw_output(self):
        bridge = self.make("error")
        with self.assertRaisesRegex(BridgeError, "agent_rejected_request"):
            bridge.start()
        self.assertNotIn("SECRET_MARKER", json.dumps(bridge.status()))
        bridge = self.make("auth")
        bridge.start()
        with self.assertRaisesRegex(BridgeError, "authentication_required_or_unavailable"):
            bridge.new_session()
        self.assertEqual(bridge.status()["authentication"]["status"], "required_or_unavailable")
        self.assertNotIn("SECRET_MARKER", json.dumps(bridge.status()))

    def test_protocol_failure_timeout_crash_and_limits_cleanup(self):
        for scenario, expected in (("stall", "agent_timeout"), ("wrong_id", "agent_timeout"),
                                   ("crash", "agent_disconnected"), ("huge", "agent_output_limit"),
                                   ("malformed", "invalid_agent_protocol"), ("protocol", "unsupported_protocol")):
            with self.subTest(scenario=scenario):
                bridge = self.make(scenario, timeout=0.7)
                with self.assertRaises(BridgeError) as failure:
                    bridge.start()
                self.assertEqual(failure.exception.code, expected)
                self.assertEqual(bridge.status()["state"], "failed")
                self.assertIsNotNone(bridge.transport.proc.poll())
                bridge.disconnect()

    def test_concurrent_start_is_rejected(self):
        bridge = self.make("slow")
        with concurrent.futures.ThreadPoolExecutor() as pool:
            first = pool.submit(bridge.start)
            deadline = time.monotonic() + 2
            while not bridge.operation.locked() and time.monotonic() < deadline:
                time.sleep(.01)
            with self.assertRaisesRegex(BridgeError, "operation_in_progress"):
                bridge.start()
            self.assertEqual(first.result(timeout=3)["state"], "initialized")

    def test_disconnect_interrupts_inflight_and_old_result_cannot_restore_state(self):
        bridge = self.make("stall", timeout=10)
        with concurrent.futures.ThreadPoolExecutor() as pool:
            first = pool.submit(bridge.start)
            deadline = time.monotonic() + 3
            while bridge.transport is None and time.monotonic() < deadline:
                time.sleep(.01)
            transport = bridge.transport
            started = time.monotonic()
            bridge.disconnect()
            with self.assertRaises(BridgeError):
                first.result(timeout=2)
            self.assertLess(time.monotonic() - started, 2)
            self.assertEqual(bridge.status()["state"], "disconnected")
            self.assertIsNotNone(transport.proc.poll())
        bridge.command = [sys.executable, "-I", FIXTURE, "good"]
        self.assertEqual(bridge.start()["state"], "initialized")

    def test_process_group_descendant_terminated(self):
        bridge = self.make("descendant")
        bridge.start()
        pid = int((bridge.workspace / "descendant.pid").read_text())
        bridge.disconnect()
        # A reparented zombie is stopped but may await the environment's init.
        deadline = time.monotonic() + 2
        while time.monotonic() < deadline:
            path = Path(f"/proc/{pid}/stat")
            if not path.exists() or path.read_text().split()[2] == "Z":
                break
            time.sleep(.02)
        else:
            self.fail("Descendant remains running")

    def test_private_directory_required(self):
        self.private.chmod(0o755)
        with self.assertRaisesRegex(BridgeError, "private_directory_required"):
            self.make()
        self.private.chmod(0o700)

    def test_network_guard_is_fail_closed(self):
        import offline_guard
        with mock.patch.object(offline_guard.ctypes.util, "find_library", return_value=None):
            with self.assertRaisesRegex(RuntimeError, "libseccomp"):
                offline_guard.restrict_network()
        with mock.patch.object(offline_guard.sys, "platform", "darwin"):
            with self.assertRaisesRegex(RuntimeError, "Linux"):
                offline_guard.restrict_network()

    def test_shutdown_is_terminal_for_delayed_requests(self):
        bridge = self.make("stall", timeout=10)
        with concurrent.futures.ThreadPoolExecutor() as pool:
            pending = pool.submit(bridge.start)
            deadline = time.monotonic() + 3
            while bridge.transport is None and time.monotonic() < deadline:
                time.sleep(.01)
            bridge.shutdown()
            with self.assertRaises(BridgeError):
                pending.result(timeout=2)
        self.assertTrue(bridge.status()["shuttingDown"])
        self.assertEqual(bridge.status()["state"], "disconnected")
        for operation in (bridge.start, bridge.new_session):
            with self.assertRaisesRegex(BridgeError, "bridge_shutting_down"):
                operation()
        self.assertIsNone(bridge.transport)

    def test_constructor_failure_does_not_leak_workspace(self):
        bridge = self.make()
        before = set(Path(tempfile.gettempdir()).glob("kiro-bridge-empty-*"))
        with mock.patch("bridge.Transport", side_effect=BridgeError("offline_guard_failed", 503)):
            for _ in range(3):
                with self.assertRaisesRegex(BridgeError, "offline_guard_failed"):
                    bridge.start()
                self.assertIsNone(bridge.workspace)
        self.assertEqual(set(Path(tempfile.gettempdir()).glob("kiro-bridge-empty-*")), before)

    def test_required_syscall_resolution_fails_closed(self):
        import offline_guard
        fake = mock.MagicMock()
        fake.seccomp_init.return_value = 1
        fake.seccomp_syscall_resolve_name.side_effect = lambda name: -1 if name == b"io_uring_setup" else 100
        fake.seccomp_rule_add.return_value = 0
        fake.seccomp_rule_add_array.return_value = 0
        with mock.patch.object(offline_guard.ctypes, "CDLL", return_value=fake):
            with self.assertRaisesRegex(RuntimeError, "Required syscall"):
                offline_guard.restrict_network()
        fake.seccomp_load.assert_not_called()

    def test_failed_guard_load_fails_closed(self):
        import offline_guard
        fake = mock.MagicMock()
        fake.seccomp_init.return_value = 1
        fake.seccomp_syscall_resolve_name.return_value = 100
        fake.seccomp_rule_add.return_value = 0
        fake.seccomp_rule_add_array.return_value = 0
        fake.seccomp_load.return_value = -1
        with mock.patch.object(offline_guard.ctypes, "CDLL", return_value=fake):
            with self.assertRaisesRegex(RuntimeError, "Cannot load"):
                offline_guard.restrict_network()

    def test_private_home_symlink_cannot_escape(self):
        with tempfile.TemporaryDirectory() as external:
            (self.private / "home").rmdir()
            (self.private / "home").symlink_to(external)
            with self.assertRaisesRegex(BridgeError, "private_directory_escape"):
                self.make()
            (self.private / "home").unlink()

    def test_collection_unknown_is_not_reported_disabled(self):
        self.assertEqual(summarize_collection({}), "not_verified")


class HttpTests(TestSupport):
    # These tests use the same fake process implementation, never real Kiro.
    def setUp(self):
        super().setUp()
        self.bridge = self.make()
        self.server = LocalServer(self.bridge)
        self.thread = threading.Thread(target=self.server.serve_forever, kwargs={"poll_interval": .01}, daemon=True)
        self.thread.start()

    def tearDown(self):
        self.server.shutdown()
        self.server.server_close()
        self.thread.join(timeout=2)
        super().tearDown()

    def request(self, method, path, body=None, overrides=None):
        headers = {"Authorization": "Bearer " + self.server.token,
                   "Host": self.server.expected_host}
        if method == "POST":
            headers["Content-Type"] = "application/json"
        headers.update(overrides or {})
        conn = http.client.HTTPConnection("127.0.0.1", self.server.server_port, timeout=4)
        try:
            conn.request(method, path, body=body, headers=headers)
            response = conn.getresponse()
            return response.status, dict(response.getheaders()), json.loads(response.read())
        finally:
            conn.close()

    def test_http_success_and_local_binding(self):
        self.assertEqual(self.server.server_address[0], "127.0.0.1")
        for path, state in (("/v1/start", "initialized"), ("/v1/session", "session_created"), ("/v1/disconnect", "disconnected")):
            code, headers, body = self.request("POST", path, b"{}")
            self.assertEqual(code, 200)
            self.assertEqual(body["state"], state)
            self.assertEqual(headers["Cache-Control"], "no-store")
            self.assertNotIn("Access-Control-Allow-Origin", headers)
        self.assertEqual(self.request("GET", "/v1/status")[0], 200)

    def test_agent_survives_http_start_handler_exit(self):
        self.assertEqual(self.request("POST", "/v1/start", b"{}")[0], 200)
        time.sleep(.2)  # Let the spawning HTTP worker thread end completely.
        self.assertEqual(self.request("GET", "/v1/status")[2]["state"], "initialized")
        self.assertEqual(self.request("POST", "/v1/session", b"{}")[2]["state"], "session_created")

    def test_unauthorized_host_origin_and_cross_site(self):
        cases = [({"Authorization": "Bearer wrong"}, 401), ({"Host": "attacker.example"}, 403),
                 ({"Origin": "https://attacker.example"}, 403), ({"Origin": "null"}, 403),
                 ({"Sec-Fetch-Site": "cross-site"}, 403), ({"Sec-Fetch-Site": "same-site"}, 403)]
        for headers, expected in cases:
            with self.subTest(headers=list(headers)):
                code, response_headers, body = self.request("POST", "/v1/start", b"{}", headers)
                self.assertEqual(code, expected)
                self.assertIsNone(self.bridge.transport)
                self.assertNotIn(self.server.token, json.dumps(body))
        self.assertEqual(self.request("GET", "/v1/status", overrides={"Origin": self.server.expected_origin})[0], 200)

    def test_no_arbitrary_rpc_prompt_path_or_token_query(self):
        for path in ("/v1/prompt", "/v1/authenticate", "/rpc", "/v1/status?token=secret"):
            self.assertEqual(self.request("POST", path, b"{}")[0], 404)
        for body in (b'{"prompt":"secret"}', b'{"cwd":"/private"}', b'{"method":"authenticate"}', b"[]", b"", b"null"):
            self.assertEqual(self.request("POST", "/v1/start", body)[0], 400)
        self.assertIsNone(self.bridge.transport)

    def test_content_type_size_framing_and_preflight(self):
        self.assertEqual(self.request("POST", "/v1/start", b"{}", {"Content-Type": "text/plain"})[0], 415)
        self.assertEqual(self.request("POST", "/v1/start", b" " * 1025)[0], 413)
        self.assertEqual(self.request("POST", "/v1/start", b"{}", {"Transfer-Encoding": "chunked"})[0], 400)
        self.assertEqual(self.request("POST", "/v1/start", b"{}", {"Expect": "100-continue"})[0], 417)
        self.assertEqual(self.request("OPTIONS", "/v1/start")[0], 501)
        self.assertEqual(self.request("GET", "/v1/status", b"{}")[0], 400)

    def test_duplicate_headers(self):
        for name, value in (("Host", self.server.expected_host), ("Origin", self.server.expected_origin),
                            ("Authorization", "Bearer " + self.server.token), ("Content-Length", "2")):
            conn = http.client.HTTPConnection("127.0.0.1", self.server.server_port, timeout=4)
            conn.putrequest("POST", "/v1/start", skip_host=True)
            headers = {"Host": self.server.expected_host, "Authorization": "Bearer " + self.server.token,
                       "Origin": self.server.expected_origin, "Content-Length": "2", "Content-Type": "application/json"}
            for header, content in headers.items():
                conn.putheader(header, content)
            conn.putheader(name, value)
            conn.endheaders(b"{}")
            response = conn.getresponse()
            self.assertEqual(response.status, 400)
            response.read()
            conn.close()

    def test_separate_server_token_rejected(self):
        second = LocalServer(self.bridge)
        try:
            self.assertNotEqual(second.token, self.server.token)
            self.assertEqual(self.request("GET", "/v1/status", overrides={"Authorization": "Bearer " + second.token})[0], 401)
        finally:
            second.server_close()


if __name__ == "__main__":
    unittest.main()
