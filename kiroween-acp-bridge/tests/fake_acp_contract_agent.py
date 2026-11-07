"""Deterministic ACP peer for local contract tests. Never runs Kiro or a network client."""
import json
from pathlib import Path
import sys
import time

scenario, record_path = sys.argv[1:]
record = Path(record_path)
settings = [{'id': key, 'type': 'select', 'currentValue': value,
             'options': [{'value': value, 'name': value}]} for key, value in
            (('autopilot', 'off'), ('memoryReflection', 'off'), ('contentCollection', 'disabled'))]
usage_count = 0


def log(direction, message):
    with record.open('a') as stream:
        stream.write(json.dumps({'direction': direction, 'message': message}) + '\n')


def receive():
    line = sys.stdin.readline()
    if not line:
        return None
    message = json.loads(line)
    log('client', message)
    return message


def send(message):
    envelope = {'jsonrpc': '2.0', **message}
    log('agent', envelope)
    encoded = (json.dumps(envelope, ensure_ascii=False) + '\n').encode('utf-8')
    if scenario == 'fragmented':
        # Real writes, deliberately split inside JSON and every UTF-8 byte.
        start = 0
        while start < len(encoded):
            width = 1 if encoded[start] >= 128 else 7
            # Never swallow the leading byte of a multibyte character in an
            # ASCII run; that sequence must exercise partial UTF-8 buffering.
            for offset, byte in enumerate(encoded[start:start + width]):
                if byte >= 128:
                    width = max(1, offset)
                    break
            sys.stdout.buffer.write(encoded[start:start + width])
            sys.stdout.buffer.flush()
            start += width
            time.sleep(.001)
    else:
        sys.stdout.buffer.write(encoded)
        sys.stdout.buffer.flush()


def usage():
    return {'success': True, 'data': {'planName': 'KIRO FREE',
        'overagesEnabled': scenario == 'paid' or (scenario == 'post-paid' and usage_count == 3),
        'overageCapable': False, 'isEnterprise': False, 'addOnCredits': [],
        'usageBreakdowns': [{'resourceType': 'CREDIT', 'used': 1, 'limit': 50,
                            'currentOverages': 0, 'overageCharges': 0}], 'bonusCredits': []}}


while (message := receive()) is not None:
    method, params = message['method'], message['params']
    result = {}
    if method == 'initialize':
        assert params == {'protocolVersion': 1, 'clientCapabilities': {},
                          'clientInfo': {'name': 'second-life-private', 'version': '0.1.0'}}
        result = {'protocolVersion': 1, 'agentCapabilities': {
            '_meta': {'kiro': {'extensionMethods': ['_kiro/account/getUsage']}}}}
        if scenario in ('signed-out', 'malformed-auth', 'missing-usage'):
            result['agentCapabilities'] = {}
        if scenario in ('signed-out', 'signed-in-auth-advertised'):
            # Deliberately untrusted fields: client must neither execute nor relay them.
            result['authMethods'] = [{'id': 'login', 'name': 'private-account-sentinel',
                'type': 'terminal', 'args': ['--untrusted-auth-command'],
                'env': {'SECRET_TOKEN': 'private-auth-sentinel'},
                'description': 'https://untrusted.invalid/private-auth-sentinel'}]
        if scenario == 'malformed-auth':
            result['authMethods'] = [{'id': 123, 'name': 'private-auth-sentinel'}]
        if scenario == 'malformed-methods':
            result['agentCapabilities']['_meta']['kiro']['extensionMethods'].append({'method': 'bad'})
        if scenario == 'version-two':
            result['protocolVersion'] = 2
    elif method == '_kiro/account/getUsage':
        assert params == {}
        usage_count += 1
        result = usage()
    elif method == 'session/new':
        assert params == {'cwd': '/profile/workspace', 'mcpServers': [],
                          '_meta': {'kiro': {'modeId': 'second-life-text'}}}
        result = {'sessionId': 'private-session-sentinel',
                  'modes': {'currentModeId': 'second-life-text'}, 'configOptions': settings}
        send({'method': 'session/update', 'params': {'sessionId': result['sessionId'],
              'update': {'sessionUpdate': 'future_optional_update', '_meta': {'opaque': 'do not relay'}}}})
    elif method == 'session/set_config_option':
        assert params['sessionId'] == 'private-session-sentinel'
        assert any(row['id'] == params['configId'] and row['currentValue'] == params['value'] for row in settings)
        result = {'configOptions': settings}
    elif method == 'session/prompt':
        assert params == {'sessionId': 'private-session-sentinel',
                          'prompt': [{'type': 'text', 'text': 'Explain this test loop.'}]}
        if scenario == 'slow':
            time.sleep(20)
        if scenario == 'drop':
            sys.exit(0)
        if scenario == 'auth-error':
            send({'id': message['id'], 'error': {'code': -32000, 'message': 'private-account-sentinel'}})
            continue
        if scenario in ('permission', 'token-request'):
            requested = 'session/request_permission' if scenario == 'permission' else '_kiro/auth/getAccessToken'
            send({'id': 'agent-request', 'method': requested,
                  'params': {'sessionId': 'private-session-sentinel'}})
            receive()  # Log explicit cancellation/error before the client terminates us.
            continue
        if scenario == 'empty-envelope':
            send({})
        for text in ('A local ', 'fixture answer. ✓' if scenario == 'fragmented' else 'fixture answer.'):
            send({'method': 'session/update', 'params': {'sessionId': 'private-session-sentinel',
                  'update': {'sessionUpdate': 'agent_message_chunk', 'content': {'type': 'text', 'text': text}}}})
        result = {'stopReason': 'end_turn'}
    else:
        raise AssertionError('Contract does not permit ' + method)
    send({'id': message['id'], 'result': result})
