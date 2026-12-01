"""Product static serving/module wiring. Native runtime is no longer a product route."""
import http.client
import hashlib
from pathlib import Path
import re
import threading
import unittest
from urllib.parse import urljoin
import serve

class RoomRouteTests(unittest.TestCase):
    def setUp(self):
        self.server=serve.StaticServer(('127.0.0.1',0))
        self.thread=threading.Thread(target=self.server.serve_forever,daemon=True);self.thread.start()
        self.addCleanup(self.close)
    def close(self):self.server.shutdown();self.server.server_close();self.thread.join(3)
    def request(self,route,method='GET',host=None):
        c=http.client.HTTPConnection('127.0.0.1',self.server.server_port,timeout=10)
        try:
            c.request(method,route,headers={} if host is None else {'Host':host})
            r=c.getresponse();return r.status,{k.lower():v for k,v in r.getheaders()},r.read()
        finally:c.close()
    def test_product_landing_and_module_graph(self):
        code,headers,body=self.request('/');self.assertEqual(code,200)
        self.assertIn(b'url=./room.html',body);self.assertNotIn(b'tokenInput',body)
        pending=['/emulators/browser-atari800-worker.js','/compilers/atari800-compiler-worker.js','/emulators/browser-spectrum-worker.js','/compilers/spectrum-compiler-worker.js','/emulators/v86-dos-worker.js','/emulators/browser-atari2600-worker.js','/compilers/atari2600-compiler-worker.js','/room.js','/browser-gameboy.js','/browser-dos-page.js','/emulators/browser-nes-worker.js','/compilers/cc65-worker.js','/emulators/browser-c64-worker.js','/compilers/c64-compiler-worker.js'];visited=set();catalog_dynamic=set()
        while pending:
            route=pending.pop()
            if route in visited:continue
            visited.add(route);code,headers,body=self.request(route)
            self.assertEqual(code,200,route);self.assertEqual(headers['content-type'],'text/javascript',route)
            for spec in re.findall(r'^\s*(?:import|export)\s+(?:[^;]*?\s+from\s*)?["\']([^"\']+)["\']',body.decode(),re.M):
                self.assertTrue(spec.startswith(('./','../')),spec);pending.append(urljoin(route,spec))
            if route=='/machine-catalog.js':
                # Only the catalog's literal relative import('...') roots are followed. Other dynamic imports are not.
                found=set(urljoin(route,spec) for spec in re.findall(r'\bimport\(\s*["\'](\.{1,2}/[^"\']+)["\']\s*\)',body.decode()))
                catalog_dynamic=found;pending.extend(found)
        self.assertIn('/machine-catalog.js',visited)
        # Explicit classification: 7 compiler + 7 adapter modules, plus validator-only modules that are
        # imported by the catalog but are neither a compiler nor an adapter.
        compiler_modules={'/compilers/browser-'+n+'.js' for n in ('atari800-compiler','spectrum-compiler','atari2600-compiler','rgbds','nasm','cc65','c64-compiler')}
        adapter_modules={'/emulators/browser-'+n+'.js' for n in ('atari800','spectrum','atari2600','dos','gameboy','nes','c64')}
        validator_only_modules={'/emulators/dos-media.mjs'}
        self.assertEqual((len(compiler_modules),len(adapter_modules)),(7,7))
        self.assertEqual(catalog_dynamic,compiler_modules|adapter_modules|validator_only_modules,sorted(catalog_dynamic))
        self.assertEqual(len(catalog_dynamic-validator_only_modules),14,sorted(catalog_dynamic))
        self.assertTrue(any(p.startswith('/compilers/') for p in catalog_dynamic));self.assertTrue(any(p.startswith('/emulators/') for p in catalog_dynamic))
        self.assertTrue(catalog_dynamic<=visited)
        for path in ('/first-creation-guide.mjs','/first-creation-state.mjs','/kiro-workbench.js','/kiro-proposals.mjs','/modern-workbench.mjs','/workspace-workbench.mjs','/workspace-source.mjs','/room-controls.mjs'):
            self.assertIn(path,visited)
        for path in ('/emulators/atari800-machine.mjs','/emulators/atari800-media.mjs','/emulators/atari800-audio.mjs','/emulators/atari800-format.mjs','/vendor/atari800/atari800.mjs','/compilers/atari800-compiler-core.mjs'):
            self.assertIn(path,visited)
        self.assertNotIn('/emulators/atari800-core.mjs',visited)
        self.assertNotIn('/vendor/6502ts/cpu.mjs',visited)
        for path in ('/emulators/browser-spectrum.js','/emulators/spectrum-core.mjs','/emulators/spectrum-format.mjs','/vendor/minzx/z80.mjs','/compilers/browser-spectrum-compiler.js','/compilers/spectrum-compiler-core.mjs'):
            self.assertIn(path,visited)
        for path in ('/emulators/atari2600-core.mjs','/emulators/atari2600-format.mjs','/vendor/6502ts/hardware.mjs','/compilers/atari2600-compiler-core.mjs'):
            self.assertIn(path,visited)
        self.assertIn('/emulators/v86-dos-worker.js',visited);self.assertIn('/vendor/v86/libv86.mjs',visited);self.assertIn('/emulators/browser-gameboy.js',visited);self.assertIn('/emulators/browser-dos.js',visited)
        self.assertIn('/compilers/browser-rgbds.js',visited);self.assertIn('/compilers/browser-nasm.js',visited)
        self.assertIn('/compilers/browser-cc65.js',visited);self.assertIn('/emulators/browser-nes.js',visited)
        self.assertIn('/emulators/browser-nes.js',visited);self.assertIn('/compilers/browser-cc65.js',visited)
        self.assertIn('/emulators/nes-core.mjs',visited);self.assertIn('/compilers/cc65-core.mjs',visited)
        for path in ('/emulators/browser-c64.js','/emulators/c64-core.mjs','/emulators/c64-format.mjs','/compilers/browser-c64-compiler.js','/compilers/c64-compiler-core.mjs'):
            self.assertIn(path,visited)
    def test_local_wasm_and_source_assets(self):
        for path in ('vendor/atari800/atari800.wasm','vendor/binjgb/binjgb.wasm','vendor/v86/v86.wasm','vendor/v86/v86-fallback.wasm','vendor/rgbds/rgbasm-DJFpVymF.wasm','vendor/rgbds/rgblink-w5-xozLA.wasm','vendor/rgbds/rgbfix-CIGuq3nM.wasm','vendor/cc65/ca65.wasm','vendor/cc65/ld65.wasm','vendor/chips/c64.wasm'):
            code,headers,body=self.request('/'+path);self.assertEqual(code,200,path)
            self.assertEqual(headers['content-type'],'application/wasm');self.assertEqual(body[:4],b'\x00asm')
            self.assertIn("worker-src 'self'",headers['content-security-policy'])
            self.assertIn("'wasm-unsafe-eval'",headers['content-security-policy'])
        code,headers,body=self.request('/vendor/v86/v86-yield-worker.js')
        self.assertEqual(code,200);self.assertEqual(headers['content-type'],'text/javascript')
        self.assertEqual(next(x.strip() for x in headers['content-security-policy'].split(';') if x.strip().startswith('worker-src')),"worker-src 'self'")
        self.assertIn(b'postMessage(e.data.tick)',body)
        self.assertEqual(self.request('/examples/signal-garden.asm')[0],200)
        for path in ('/examples/spectrum-lights.asm','/vendor/minzx/LICENSE','/vendor/minzx/MOLLY-HOWELL-LICENSE.md','/vendor/minzx/README-SECOND-LIFE.md'):
            self.assertEqual(self.request(path)[0],200,path)
        self.assertEqual(self.request('/vendor/minzx/zx48.rom')[0],404)
        self.assertEqual(self.request('/vendor/atari800/README.md')[0],200)
        self.assertEqual(self.request('/vendor/6502ts/upstream/LICENSE.md')[0],200)
        self.assertEqual(self.request('/vendor/6502ts/README-SECOND-LIFE.md')[0],200)
        for path in ('/first-creation-guide.css','/kiro-workbench.css','/modern-workbench.css','/workspace-workbench.css','/clean-workbench.css'):
            code,headers,body=self.request(path);self.assertEqual(code,200,path);self.assertIn('text/css',headers['content-type'])
        self.assertEqual(self.request('/examples/ghost-garden.asm')[0],200)
        self.assertEqual(self.request('/examples/lantern-patrol.asm')[0],200)
        self.assertEqual(self.request('/programs/dos/KEYPROOF.COM')[0],200)
        self.assertEqual(self.request('/examples/firefly-field.asm')[0],200)
        for path,size in (('basic_generic.rom',8192),('kernal_generic.rom',8192),('chargen_openroms.rom',4096)):
            code,headers,body=self.request('/vendor/open-roms/'+path)
            self.assertEqual(code,200,path);self.assertEqual(len(body),size,path)
        for path in ('/programs/dos/KEYPROOF.asm','/examples/lantern-patrol.asm','/compilers/cc65-worker.js','/emulators/browser-nes-worker.js','/emulators/nes-core.mjs','/vendor/jsnes/src/nes.js','/vendor/cc65/wasishim.mjs'):
            self.assertEqual(self.request(path)[0],200,path)
        code,headers,body=self.request('/vendor/nasm/nasm-wasi.wasm');self.assertEqual(code,200)
        self.assertEqual(headers['content-type'],'application/wasm');self.assertEqual(body[:4],b'\x00asm')
        self.assertEqual((len(body),hashlib.sha256(body).hexdigest()),(1456366,'606b339d5230143017350f7f79d095020c228d235b5c1cf5b1b616a8119b25f1'))
        for path in ('manifest.json','README.md','WASI-BUILD-PROVENANCE.md','LICENSE.txt','nasm-2.16.03-source.tar.xz','rebuild-wasi.sh'):
            self.assertEqual(self.request('/vendor/nasm/'+path)[0],200,path)
        for path in ('NASM.EXE','CWSDPMI.EXE','djgpp-2.05-library-source.zip'):
            self.assertEqual(self.request('/vendor/nasm/'+path)[0],404,path)
    def test_nasm_asset_fetch_guards(self):
        # Static check only. Real cookie behaviour is exercised in Chrome and on protected Vercel.
        source=(Path(__file__).resolve().parents[1]/'src/compilers/nasm-wasi-worker.mjs').read_text()
        match=re.search(r'async function loadNasmWasm\(.*?\n}\n',source,re.S);self.assertIsNotNone(match);body=match.group(0)
        self.assertEqual(len(re.findall(r'\bfetch\(',body)),1)
        self.assertIn("url.origin !== globalThis.location?.origin",body)
        self.assertLess(body.index('url.origin !== globalThis.location?.origin'),body.index('fetch('))
        self.assertRegex(body,r"fetch\(url,\s*\{[^}]*credentials:\s*'same-origin'")
        self.assertNotIn("credentials: 'omit'",body);self.assertNotIn("credentials: 'include'",body)
        self.assertRegex(body,r"redirect:\s*'error'");self.assertRegex(body,r"referrerPolicy:\s*'no-referrer'")
        for guard in ('Number(declared) !== NASM_WASM_BYTES','length + value.length > NASM_WASM_BYTES','length !== NASM_WASM_BYTES','await sha256(bytes) !== NASM_WASM_SHA256'):
            self.assertIn(guard,body)
    def test_two_machine_lab_entry_is_static_and_never_runs(self):
        src=Path(__file__).resolve().parents[1]/'src'
        html=(src/'room.html').read_text(encoding='utf-8');surfaces=(src/'room-surfaces.js').read_text(encoding='utf-8')
        self.assertEqual(html.count('id="twoMachineLab"'),0)
        self.assertNotIn('Try the two-machine lab',html);self.assertNotIn('two-machine-lab-cta',html)
        for sheet in ('room.css','room-immersive.css'):self.assertNotIn('two-machine-lab-cta',(src/sheet).read_text(encoding='utf-8'),sheet)
        self.assertEqual(html.count('id="twoMachineLabStatus"'),1);self.assertIn('id="roomStartLearning"',html)
        self.assertNotIn("$('twoMachineLab')",surfaces)
        self.assertIn('id="signalLessonCta"',html)
        self.assertIn("get('lesson')==='compare'",surfaces)
        self.assertIn("get('lesson')==='trace'",(src/'signal-lesson.mjs').read_text(encoding='utf-8'))
        # The lab reads the Run button's CSS class to detect existing run state, so the class name may appear.
        # Guard activation instead: the only click the lab opener issues is the Foundry panel toggle.
        match=re.search(r'function openTwoMachineLab\(\)\{.*?\n  \}\n',surfaces,re.S);self.assertIsNotNone(match);opener=match.group(0)
        self.assertEqual(re.findall(r'[\w$\)\]\'"]\s*\??\.click\(',opener),[")?.click("])
        self.assertIn("$('foundryToggle')?.click()",opener)
        self.assertNotRegex(opener,r'\.(?:requestSubmit|submit)\(|\bnew\s+(?:Mouse|Pointer)?Event\(\s*[\'"]click')
        self.assertNotRegex(opener,r"emit\([^)]*,\s*['\"]click['\"]")
    def test_no_runtime_api_or_private_files(self):
        for route in ('/api/bootstrap','/api/compile','/api/live/frame','/api/live/start','/server.py','/live_dos.py','/.connection-token','/.git/config','/../server.py','/%2e%2e/server.py','/vendor/%2e%2e/%2e%2e/server.py','/vendor/'):
            self.assertEqual(self.request(route)[0],404,route)
        self.assertEqual(self.request('/api/live/start','POST')[0],404)
        self.assertEqual(self.request('/room.html',host='evil.invalid')[0],403)
        with self.assertRaises(ValueError):serve.StaticServer(('0.0.0.0',0))
        source=(Path(__file__).resolve().parents[1]/'src/room.js').read_text()
        self.assertNotRegex(source,r'/api/(?:live|compile|build|bootstrap)|Bearer |\.connection-token')

if __name__=='__main__':unittest.main()
