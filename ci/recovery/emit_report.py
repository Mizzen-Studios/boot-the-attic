#!/usr/bin/env python3
"""Emit bounded gate evidence in ordinary logs; never upload artifacts or caches."""
import base64
import gzip
import hashlib
import json
from pathlib import Path
import sys

path = Path(sys.argv[1]) / 'report.json'
if not path.is_file():
    print('No product gate report: prerequisite or reconstruction stage did not finish.')
    raise SystemExit(0)
data = path.read_bytes()
report = json.loads(data)
print(json.dumps({key: report.get(key) for key in ('status', 'source', 'sourceAtEnd', 'checkoutAtEnd',
    'inventoryComplete', 'plannedInventorySha256', 'activeSuite', 'runnerError', 'startedAt', 'completedAt')}, indent=2))
for suite in report.get('suites', []):
    print(suite['name'], suite['status'], suite['seconds'])
    if suite['status'] != 'passed':
        log = path.parent / suite['log']
        if log.is_file():
            print('\n'.join(log.read_text(errors='replace').splitlines()[-100:]))
# Preserve exact structured evidence without a billed artifact upload.
encoded = base64.b64encode(gzip.compress(data, mtime=0)).decode()
print('SECOND_LIFE_REPORT_JSON_SHA256='+hashlib.sha256(data).hexdigest())
print('SECOND_LIFE_REPORT_GZIP_BASE64_BEGIN')
for start in range(0, len(encoded), 4096):
    print(encoded[start:start+4096])
print('SECOND_LIFE_REPORT_GZIP_BASE64_END')
