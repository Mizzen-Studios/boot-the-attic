#!/usr/bin/env python3
"""Serve browser-local static assets on loopback. No build/emulator/API routes."""
from __future__ import annotations
import argparse
import http.server
from pathlib import Path
import urllib.parse

ROOT = Path(__file__).resolve().parent / 'src'

class StaticHandler(http.server.SimpleHTTPRequestHandler):
    extensions_map={**http.server.SimpleHTTPRequestHandler.extensions_map,'.js':'text/javascript','.mjs':'text/javascript','.wasm':'application/wasm','.asm':'text/plain','.S':'text/plain','.md':'text/plain'}
    def __init__(self,*args,**kwargs):super().__init__(*args,directory=str(ROOT),**kwargs)
    def log_message(self,*_):pass
    def list_directory(self,path):self.send_error(404,'No directory listing.');return None
    def end_headers(self):
        self.send_header('Cache-Control','no-store')
        self.send_header('X-Content-Type-Options','nosniff')
        self.send_header('Referrer-Policy','no-referrer')
        self.send_header('Content-Security-Policy',"default-src 'none'; script-src 'self' 'wasm-unsafe-eval'; worker-src 'self'; style-src 'self'; connect-src 'self'; img-src 'self' data: blob:; base-uri 'none'; frame-ancestors 'none'; form-action 'none'")
        super().end_headers()
    def do_GET(self):
        expected=f'127.0.0.1:{self.server.server_port}'
        if self.headers.get_all('Host')!=[expected]:self.send_error(403,'Invalid loopback host.');return
        raw=urllib.parse.urlsplit(self.path).path
        path=urllib.parse.unquote(raw)
        if any(x in ('.','..') or x.startswith('.') for x in path.split('/') if x) or '\\' in path or path.startswith('/api/'):
            self.send_error(404,'Unknown asset.');return
        resolved=(ROOT/path.lstrip('/')).resolve()
        if not resolved.is_relative_to(ROOT.resolve()):self.send_error(404,'Unknown asset.');return
        # SimpleHTTPRequestHandler selects directory indexes after translate_path.
        # Validate that implicit selection too; an index symlink must not expose
        # files outside src (including the separate private Kiro profile).
        if resolved.is_dir():
            for index in ('index.html','index.htm'):
                candidate=resolved/index
                if candidate.is_file():
                    if not candidate.resolve().is_relative_to(ROOT.resolve()):
                        self.send_error(404,'Unknown asset.');return
                    break
        super().do_GET()
    def do_HEAD(self):
        # The same policy as GET; ordinary browser assets do not need HEAD here.
        self.send_error(405,'Use GET.')
    def do_POST(self):self.send_error(404,'No application API exists; computation runs in your browser.')

class StaticServer(http.server.ThreadingHTTPServer):
    daemon_threads=True
    def __init__(self,address):
        if address[0]!='127.0.0.1':raise ValueError('This development server binds only loopback.')
        super().__init__(address,StaticHandler)

def main():
    parser=argparse.ArgumentParser(description=__doc__);parser.add_argument('--port',type=int,default=8779);args=parser.parse_args()
    with StaticServer(('127.0.0.1',args.port)) as server:
        print(f'Browser-local workroom: http://127.0.0.1:{server.server_port}/',flush=True)
        print('Static assets only. No runtime token, native emulator or compilation server.',flush=True)
        try:server.serve_forever()
        except KeyboardInterrupt:pass

if __name__=='__main__':main()

