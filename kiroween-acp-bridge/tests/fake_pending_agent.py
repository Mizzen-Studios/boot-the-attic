"""Synthetic stdio peer for idle-notification tests. Never launches Kiro."""
import json
import os
import sys
import time

settings = json.loads(sys.argv[1])
trigger = int(sys.argv[2])
with os.fdopen(int(sys.argv[3]), 'rb') as source:
    wire = source.read()


def encoded(value):
    return (json.dumps({'jsonrpc': '2.0', **value}) + '\n').encode()


def write(data):
    while data:
        data = data[os.write(sys.stdout.fileno(), data):]


for line in sys.stdin:
    message = json.loads(line)
    # The production adapter may send a permission denial, never an approval.
    if 'method' not in message:
        continue
    if message['method'] == 'session/new':
        response = encoded({'id': message['id'], 'result': {'sessionId': 'idle-fixture'}})
        if settings.get('coalesced'):
            write(response + wire)
            continue
        prefix = settings.get('prefix', 0)
        write(response + wire[:prefix])
        # The parent explicitly releases queued bytes after receiving the RPC
        # response, so these tests do not depend on a guessed startup sleep.
        os.read(trigger, 1)
        remaining = wire[prefix:]
        for size in settings.get('chunks', []):
            write(remaining[:size])
            remaining = remaining[size:]
            time.sleep(.01)
        write(remaining)
    else:
        write(encoded({'id': message['id'], 'result': {}}))
