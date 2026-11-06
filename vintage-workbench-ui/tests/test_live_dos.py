"""Real emulator integration, never substitutes a mock for the framebuffer."""
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import time
import unittest

sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
import live_dos
import server

BASE=Path(__file__).resolve().parents[3]
VENDOR=BASE/'vintage-dos-proof/vendor/dosbox/usr/bin/dosbox'
LIB=BASE/'vintage-dos-proof/vendor/dosbox/usr/lib/x86_64-linux-gnu'
SOURCE=''' .code16
.arch i8086
.global _start
_start:
mov $0x0013, %ax
int $0x10
mov $0x0c04, %ax
mov $10, %cx
mov $10, %dx
xor %bx, %bx
int $0x10
waitkey:
xor %ax, %ax
int $0x16
mov $0x0c02, %ax
mov $10, %cx
mov $10, %dx
xor %bx, %bx
int $0x10
jmp waitkey
'''

class LiveTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.emulator=VENDOR if VENDOR.exists() else server.emulator_configuration()[0]
        if not cls.emulator.exists(): raise unittest.SkipTest('Real DOSBox not installed')
        cls.library=LIB if VENDOR.exists() else server.emulator_configuration()[2]
        with tempfile.TemporaryDirectory() as folder:
            f=Path(folder)
            (f/'a.s').write_text(SOURCE)
            subprocess.run(['/usr/bin/as','--32','-o',str(f/'a.o'),str(f/'a.s')],check=True)
            subprocess.run(['/usr/bin/ld','-m','elf_i386','-T',str(server.PROOF/'src/com.ld'),'-o',str(f/'a.com'),str(f/'a.o')],check=True)
            cls.binary=(f/'a.com').read_bytes()

    def session(self,**kwargs):
        s=live_dos.LiveSession(self.binary,self.emulator,self.library,server.GUARD,server.CONFIG,**kwargs)
        self.addCleanup(s.dispose)
        return s

    def test_pixels_keyboard_pause_and_dispose(self):
        from PIL import Image
        from io import BytesIO
        s=self.session()
        def colors(): return set(Image.open(BytesIO(s.frame())).convert('RGB').getdata())
        until=time.monotonic()+5
        while (170,0,0) not in colors() and time.monotonic()<until: time.sleep(.1)
        self.assertIn((170,0,0),colors())
        self.assertNotIn((0,170,0),colors())
        s.pause(True)
        frozen=s.frame()
        time.sleep(.2)
        self.assertEqual(s.frame(),frozen)
        with self.assertRaises(RuntimeError): s.key('a')
        s.pause(False)
        s.key('a',True); s.key('a',False)
        until=time.monotonic()+3
        while (0,170,0) not in colors() and time.monotonic()<until: time.sleep(.1)
        self.assertIn((0,170,0),colors())
        pid=s.process.pid; folder=s.folder
        s.dispose()
        self.assertIsNotNone(s.process.poll())
        self.assertFalse(folder.exists())
        with self.assertRaises(ProcessLookupError): os.kill(pid,0)
        with self.assertRaises(RuntimeError): s.frame()
        s.dispose()

    def test_lifetime_including_paused(self):
        s=self.session(ttl=2)
        s.pause(True)
        until=time.monotonic()+4
        while not s.disposed and time.monotonic()<until: time.sleep(.05)
        self.assertFalse(s.status()['active'])
        self.assertEqual(s.reason,'session lifetime expired')
        self.assertIsNotNone(s.process.poll())

    def test_invalid_input(self):
        s=self.session()
        for key,down in [('F99',True),('a',1),(None,True)]:
            with self.assertRaises(ValueError): s.key(key,down)
        with self.assertRaises(ValueError): s.pause('yes')
        with self.assertRaises(ValueError): live_dos.LiveSession(b'',self.emulator,self.library,server.GUARD,server.CONFIG)

    def test_startup_failure(self):
        before=set(Path('/tmp').glob('second-life-live-*'))
        with self.assertRaises(RuntimeError):
            live_dos.LiveSession(self.binary,'/does/not/exist',None,server.GUARD,server.CONFIG)
        self.assertEqual(set(Path('/tmp').glob('second-life-live-*')),before)

if __name__=='__main__': unittest.main()
