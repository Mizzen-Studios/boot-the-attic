"""HTTP regressions for shared static/private-Kiro asset containment."""
from __future__ import annotations

from contextlib import contextmanager
from dataclasses import dataclass
from http.client import HTTPConnection
from pathlib import Path
import sys
import tempfile
import threading
from typing import Iterator
import unittest
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import serve
import serve_kiro


@dataclass
class ProfileStub:
    root: Path


@dataclass
class KiroStub:
    profile: ProfileStub


class StaticAssetBoundaryTests(unittest.TestCase):
    @contextmanager
    def server(self, private: bool) -> Iterator[tuple[Path, int]]:
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            assets = root / 'src'
            assets.mkdir()
            profile = root / 'private-profile'
            profile.mkdir()
            (profile / 'credentials').write_text('PRIVATE_CANARY', encoding='utf-8')
            with patch.object(serve, 'ROOT', assets), patch.object(serve_kiro, 'ROOT', assets):
                server = (serve_kiro.KiroServer(KiroStub(ProfileStub(profile))) if private
                          else serve.StaticServer(('127.0.0.1', 0)))
                thread = threading.Thread(target=server.serve_forever, daemon=True)
                thread.start()
                try:
                    yield root, server.server_port
                finally:
                    server.shutdown()
                    server.server_close()
                    thread.join(timeout=2)

    def get(self, port: int, path: str) -> tuple[int, bytes]:
        connection = HTTPConnection('127.0.0.1', port, timeout=2)
        try:
            connection.request('GET', path)
            response = connection.getresponse()
            return response.status, response.read()
        finally:
            connection.close()

    def test_external_directory_indexes_are_not_served(self) -> None:
        for private in (False, True):
            for index in ('index.html', 'index.htm'):
                for directory in ('', 'nested'):
                    with self.subTest(private=private, index=index, directory=directory):
                        with self.server(private) as (root, port):
                            folder = root / 'src' / directory
                            folder.mkdir(exist_ok=True)
                            (folder / index).symlink_to(root / 'private-profile' / 'credentials')
                            status, body = self.get(port, '/' + directory + '/')
                            self.assertEqual(status, 404)
                            self.assertNotIn(b'PRIVATE_CANARY', body)

    def test_direct_symlink_and_symlink_directory_remain_blocked(self) -> None:
        for private in (False, True):
            with self.subTest(private=private), self.server(private) as (root, port):
                (root / 'src' / 'leak.txt').symlink_to(root / 'private-profile' / 'credentials')
                (root / 'src' / 'leak-dir').symlink_to(root / 'private-profile', target_is_directory=True)
                for path in ('/leak.txt', '/leak-dir/credentials'):
                    status, body = self.get(port, path)
                    self.assertEqual(status, 404)
                    self.assertNotIn(b'PRIVATE_CANARY', body)

    def test_internal_index_symlinks_and_regular_assets_work(self) -> None:
        for private in (False, True):
            with self.subTest(private=private), self.server(private) as (root, port):
                (root / 'src' / 'room.html').write_text('PUBLIC_ROOM', encoding='utf-8')
                (root / 'src' / 'index.html').symlink_to(root / 'src' / 'room.html')
                for path in ('/', '/room.html'):
                    self.assertEqual(self.get(port, path), (200, b'PUBLIC_ROOM'))

    def test_regular_index_takes_precedence_over_unused_external_fallback(self) -> None:
        for private in (False, True):
            with self.subTest(private=private), self.server(private) as (root, port):
                (root / 'src' / 'index.html').write_text('PUBLIC_INDEX', encoding='utf-8')
                (root / 'src' / 'index.htm').symlink_to(root / 'private-profile' / 'credentials')
                self.assertEqual(self.get(port, '/'), (200, b'PUBLIC_INDEX'))


if __name__ == '__main__':
    unittest.main()
