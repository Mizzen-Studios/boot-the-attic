#!/usr/bin/env python3
"""Observe one unchanged production Profile startup; never change host policy."""
import sys
sys.dont_write_bytecode = True
import json
import os
from pathlib import Path
import subprocess
import tempfile

source = Path(sys.argv[1]).resolve()
sys.path.insert(0, str(source/'kiroween-acp-bridge'))
sys.path.insert(0, str(source/'ci'))
from private_kiro import Profile
from run_kiro_offline import child_environment
facts = {}
for name in ('/proc/sys/kernel/apparmor_restrict_unprivileged_userns',
             '/proc/sys/kernel/unprivileged_userns_clone',
             '/proc/sys/user/max_user_namespaces',
             '/sys/module/apparmor/parameters/enabled'):
    try: facts[name] = Path(name).read_text().strip()
    except OSError as error: facts[name] = type(error).__name__
print(json.dumps({'readOnlyHostFacts': facts}, indent=2), flush=True)
with tempfile.TemporaryDirectory(prefix='second-life-profile-diagnostic-') as home:
    env = child_environment(Path(home))
    os.environ.clear()
    os.environ.update(env)
    root = Path(home)/'fixture'
    root.mkdir(mode=0o700)
    canary = root/'host-canary'
    canary.write_text('synthetic host canary')
    profile = Profile(root/'profile', Path('/usr/bin/python3'))
    try:
        code = f'import os; assert not os.path.exists({str(canary)!r}); assert os.path.isdir("/profile/home"); print("isolated")'
        command = profile.command(['-c', code])
        print(json.dumps({'unchangedProductProfileCommand':command, 'diagnosticDifference':'capture stderr instead of discarding it'}, indent=2), flush=True)
        process = subprocess.run(command, env=profile.environment(), cwd=profile.root,
            stdin=subprocess.DEVNULL, stdout=subprocess.PIPE, stderr=subprocess.PIPE,
            close_fds=True, start_new_session=True, umask=0o077, timeout=10, text=True)
        print(json.dumps({'returncode':process.returncode, 'stdout':process.stdout,
                          'stderr':process.stderr, 'securitySettingsChanged':False,
                          'productSourceChanged':False}, indent=2), flush=True)
        raise SystemExit(0 if process.returncode==0 and process.stdout=='isolated\n' else 1)
    finally:
        profile.close()
