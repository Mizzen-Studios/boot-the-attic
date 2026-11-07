"""Fake ACP peer for offline CI-review tests. No Kiro or network access."""
import json
from pathlib import Path
import sys

scenario, logfile = sys.argv[1:]
settings = [{'id': key, 'currentValue': value, 'options': [{'value': value}]} for key, value in
            (('autopilot', 'off'), ('memoryReflection', 'off'), ('contentCollection', 'disabled'))]
usage_count = 0

def send(value):
    print(json.dumps({'jsonrpc': '2.0', **value}), flush=True)

for line in sys.stdin:
    request = json.loads(line)
    with Path(logfile).open('a') as stream:
        stream.write(json.dumps(request) + '\n')
    method, params = request['method'], request['params']
    result = {}
    if method == 'initialize':
        result = {'protocolVersion': 1, 'agentCapabilities': {'_meta': {'kiro': {
            'extensionMethods': ['_kiro/account/getUsage']}}}}
        if scenario == 'signed-out':
            result = {'protocolVersion': 1, 'authMethods': [{'id': 'login', 'name': 'Log in'}]}
    elif method == '_kiro/account/getUsage':
        usage_count += 1
        used, total = (3990, 4000) if scenario == 'exhausted' else (100, 4000)
        result = {'success': True, 'data': {'planName': 'KIRO PRO' if scenario == 'paid' else 'KIRO FREE',
            'overagesEnabled': scenario == 'overages', 'overageCapable': False, 'isEnterprise': False,
            'addOnCredits': [], 'usageBreakdowns': [{'resourceType': 'CREDIT', 'used': 50, 'limit': 50,
            'currentOverages': 0, 'overageCharges': 0}], 'bonusCredits': [
                {'total': total, 'used': used, 'daysUntilExpiry': 20}]}}
        if scenario == 'post-usage-unknown' and usage_count == 3:
            result = {'success': False}
        if scenario == 'pre-usage-unknown':
            result['data'].pop('overageCapable')
    elif method == 'session/new':
        result = {'sessionId': 'review-fixture', 'modes': {'currentModeId': 'second-life-text'},
                  'configOptions': [] if scenario == 'unsafe' else settings}
    elif method == 'session/set_config_option':
        result = {'configOptions': settings}
    elif method == 'session/prompt':
        assert params['sessionId'] == 'review-fixture'
        assert params['prompt'][0]['text'].startswith('Review this completed local')
        if scenario == 'disconnect':
            sys.exit(0)
        if scenario == 'tool':
            send({'id': 'tool-request', 'method': 'session/request_permission', 'params': {}})
            continue
        send({'method': 'session/update', 'params': {'sessionId': 'review-fixture', 'update': {
            'sessionUpdate': 'agent_message_chunk', 'content': {'type': 'text',
            'text': 'Fixture advisory: verify real Kiro acceptance separately. No live model ran.'}}}})
        result = {'stopReason': 'end_turn'}
    else:
        sys.exit(2)
    send({'id': request['id'], 'result': result})
