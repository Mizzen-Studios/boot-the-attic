"""Real, bounded local SDL 1.2 DOSBox framebuffer/keyboard sessions.

Assistant-authored. Network containment is NOT a hostile-code sandbox. Only run
trusted COM binaries. Frame transport is BMP snapshots (up to 10fps), not audio,
cycle-accurate hardware or emulator save states. No third-party code download.
"""
from __future__ import annotations
import os
from pathlib import Path
import resource
import runpy
import signal
import struct
import subprocess
import sys
import tempfile
import threading
import time

ROOT = Path(__file__).resolve().parent
KEYS = {'Enter':13,'Escape':27,'Backspace':8,'Tab':9,' ':32,
        'ArrowUp':273,'ArrowDown':274,'ArrowRight':275,'ArrowLeft':276,
        'Insert':277,'Home':278,'End':279,'PageUp':280,'PageDown':281,
        'Delete':127,'Shift':304,'Control':306,'Alt':308}
KEYS.update({f'F{i}':281+i for i in range(1,13)})


def worker(folder, emulator, library, guard, ttl):
    os.umask(0o077)
    resource.setrlimit(resource.RLIMIT_CORE, (0,0))
    resource.setrlimit(resource.RLIMIT_CPU, (60,60))
    resource.setrlimit(resource.RLIMIT_FSIZE, (4*1024*1024,4*1024*1024))
    resource.setrlimit(resource.RLIMIT_AS, (536870912,536870912))
    resource.setrlimit(resource.RLIMIT_NOFILE, (64,64))
    # Kill the emulator if the server dies, even without ordinary cleanup.
    import ctypes
    libc=ctypes.CDLL(None)
    if libc.prctl(1, signal.SIGKILL, 0, 0, 0):
        raise RuntimeError('Cannot install parent-death cleanup.')
    if os.getppid()==1:
        raise RuntimeError('Parent exited before startup.')
    runpy.run_path(guard)['restrict_network']()
    env={'PATH':'/usr/bin:/bin','LANG':'C','LC_ALL':'C',
         'HOME':folder+'/home','XDG_CONFIG_HOME':folder+'/home',
         'SDL_VIDEODRIVER':'dummy','SDL_AUDIODRIVER':'dummy',
         'SECOND_LIFE_IPC':folder,'LD_PRELOAD':folder+'/capture.so'}
    if library != '-': env['LD_LIBRARY_PATH']=library
    args=[emulator,'-conf',folder+'/dosbox.conf','-noconsole',
          '-c',f'mount c "{folder}/drive"','-c','config -securemode',
          '-c','c:','-c','PROGRAM.COM','-c','exit']
    os.execve(emulator,args,env)


class LiveSession:
    def __init__(self, binary, emulator_path, library_path, guard_path, config, ttl=120):
        if not isinstance(binary,bytes) or not 0<len(binary)<=65280:
            raise ValueError('COM binary must contain 1–65280 bytes.')
        if not isinstance(ttl,(int,float)) or not 0<ttl<=120:
            raise ValueError('Session lifetime must be at most 120 seconds.')
        self.lock=threading.RLock()
        self.created=time.monotonic()
        self.deadline=self.created+ttl
        self.paused=False
        self.disposed=False
        self.reason=''
        self.process=None
        self.key_count=0
        self._tmp=tempfile.TemporaryDirectory(prefix='second-life-live-')
        self.folder=Path(self._tmp.name)
        try:
            (self.folder/'home').mkdir(mode=0o700)
            (self.folder/'drive').mkdir(mode=0o700)
            (self.folder/'drive/PROGRAM.COM').write_bytes(binary)
            (self.folder/'dosbox.conf').write_text(config)
            (self.folder/'keys').touch(mode=0o600)
            compiled=subprocess.run(['/usr/bin/gcc','-shared','-fPIC','-O2','-Wall','-Wextra',
                '-o',str(self.folder/'capture.so'),str(ROOT/'native/sdl_capture.c'),'-ldl'],
                capture_output=True,timeout=15)
            if compiled.returncode:
                raise RuntimeError('SDL capture shim compilation failed: '+compiled.stderr.decode()[:2000])
            # Linux PDEATHSIG follows the creating thread, not just its process.
            # HTTP request threads are short-lived, so keep the actual launcher
            # alive until DOSBox exits while still killing it on server death.
            launched = threading.Event()
            launch_errors = []
            def launch():
                try:
                    with (self.folder/'emulator.log').open('wb') as log:
                        self.process=subprocess.Popen([sys.executable,str(Path(__file__).resolve()),'--worker',
                            str(self.folder),str(Path(emulator_path).resolve()),
                            str(Path(library_path).resolve()) if library_path else '-',str(Path(guard_path).resolve()),str(ttl)],
                            cwd=self.folder,env={'PATH':'/usr/bin:/bin','LANG':'C'},stdin=subprocess.DEVNULL,
                            stdout=log,stderr=log,close_fds=True,start_new_session=True)
                except BaseException as exc:
                    launch_errors.append(exc)
                finally:
                    launched.set()
                if self.process is not None:
                    self.process.wait()
            self._launcher=threading.Thread(target=launch,daemon=True)
            self._launcher.start()
            launched.wait()
            if launch_errors:
                raise launch_errors[0]
            # Do not report success until an actual SDL BMP exists.
            until=min(self.deadline,time.monotonic()+8)
            while time.monotonic()<until:
                if self.process.poll() is not None:
                    raise RuntimeError('DOSBox exited before producing a framebuffer.')
                if (self.folder/'frame.bmp').exists(): break
                time.sleep(.04)
            else: raise RuntimeError('DOSBox framebuffer startup timed out.')
            self.frame()
            self._watch=threading.Thread(target=self._watchdog,daemon=True)
            self._watch.start()
        except BaseException:
            self.dispose('startup failed')
            raise

    def _watchdog(self):
        while not self.disposed:
            if time.monotonic()>=self.deadline:
                self.dispose('session lifetime expired'); return
            if self.process.poll() is not None:
                self.dispose('program exited'); return
            time.sleep(.05)

    def status(self):
        with self.lock:
            alive=not self.disposed and self.process is not None and self.process.poll() is None
            return {'active':alive,'paused':self.paused if alive else False,
                    'remainingSeconds':max(0,round(self.deadline-time.monotonic(),1)) if alive else 0,
                    'reason':self.reason,'transport':'Real DOSBox SDL framebuffer, BMP snapshots; no audio',
                    'trustedCodeOnly':True}

    def frame(self):
        with self.lock:
            if self.disposed: raise RuntimeError('Session is stopped.')
            data=(self.folder/'frame.bmp').read_bytes()
            if len(data)>4*1024*1024 or data[:2]!=b'BM':
                raise RuntimeError('Invalid DOSBox framebuffer.')
            return data

    def key(self, key, down=True):
        with self.lock:
            if not self.status()['active']: raise RuntimeError('Session is stopped.')
            if self.paused: raise RuntimeError('Resume before sending keys.')
            if not isinstance(key,str) or not isinstance(down,bool): raise ValueError('Invalid keyboard event.')
            code=KEYS.get(key)
            if code is None and len(key)==1 and 32<=ord(key)<=126:
                code=ord(key.lower())
            if code is None: raise ValueError('Unsupported key.')
            if self.key_count>=4096: raise ValueError('Session keyboard event limit reached.')
            with (self.folder/'keys').open('ab',buffering=0) as stream:
                stream.write(struct.pack('=ii',code,int(down)))
            self.key_count+=1

    def pause(self, paused=True):
        if not isinstance(paused,bool): raise ValueError('paused must be boolean.')
        with self.lock:
            if not self.status()['active']: raise RuntimeError('Session is stopped.')
            os.killpg(self.process.pid,signal.SIGSTOP if paused else signal.SIGCONT)
            self.paused=paused
            return self.status()

    def dispose(self, reason='stopped'):
        with self.lock:
            if self.disposed: return
            self.disposed=True
            self.reason=reason
            if self.process is not None:
                try: os.killpg(self.process.pid,signal.SIGKILL)
                except ProcessLookupError: pass
                self.process.wait(timeout=3)
            self._tmp.cleanup()


if __name__=='__main__':
    if len(sys.argv)==7 and sys.argv[1]=='--worker': worker(*sys.argv[2:])
    else: raise SystemExit('Internal worker only.')
