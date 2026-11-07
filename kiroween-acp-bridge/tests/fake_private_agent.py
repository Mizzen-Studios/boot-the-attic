import json,sys,time
scenario = sys.argv[1]
usage={'success': True, 'data': {'planName':'KIRO FREE','overagesEnabled':False,'overageCapable':False,'isEnterprise':False,'addOnCredits':[], 'usageBreakdowns':[{'resourceType':'CREDIT','used':1,'limit':50,'currentOverages':0,'overageCharges':0}], 'bonusCredits':[]}}
if scenario=='paid':usage['data']['overagesEnabled']=True
if scenario=='login-stubborn':
 import signal
 signal.signal(signal.SIGTERM,signal.SIG_IGN)
 print('https://view.awsapps.com/start/#/device?user_code=ABCD-EFGH',flush=True)
 while True:time.sleep(1)
if scenario=='login':
 print('Code: ABCD-EFGH\nhttps://view.awsapps.com/start/#/device?user_code=ABCD-EFGH',flush=True)
 time.sleep(.25)
 sys.exit(0)
if scenario=='login-unknown':
 print('https://evil.example/?token=secret',flush=True)
 time.sleep(.25)
 sys.exit(1)
settings = [{'id': key, 'type': 'select', 'currentValue': value, 'options': [{'value': value, 'name': value}]} for key, value in (('autopilot','off'),('memoryReflection','off'),('contentCollection','disabled'))]
def emit(obj):print(json.dumps(dict(jsonrpc='2.0',**obj)),flush=True)
usage_count = 0
for line in sys.stdin:
 msg=json.loads(line); method=msg.get('method'); p=msg.get('params',{}); result={}
 if scenario=='auth-initialize' and method=='initialize':
  emit({'id':msg['id'],'error':{'code':-32000,'message':'secret-account@example.com https://secret.invalid/token'}});continue
 if method=='_kiro/account/getUsage':usage_count += 1
 if method=='_kiro/account/getUsage' and (scenario=='unsolicited-text' or (scenario=='unsolicited-ready-text' and usage_count==2)):
  emit({'method':'session/update','params':{'sessionId':'private-session-id-not-for-browser','update':{'sessionUpdate':'agent_message_chunk','content':{'type':'text','text':'unsolicited secret'}}}})
 if method=='initialize':
  result={'protocolVersion':1,'agentCapabilities':{'_meta':{'kiro':{'extensionMethods':['_kiro/account/getUsage']}}}}
  if scenario=='missing-usage':result['agentCapabilities']={}
  if scenario=='malformed-capabilities':result['agentCapabilities']={'_meta':{'kiro':None}}
 elif method=='_kiro/account/getUsage':result=usage
 elif method=='session/new':
  assert p['_meta']['kiro']['modeId']=='second-life-text'
  if scenario in ('startup-update','startup-foreign','startup-tool','startup-flood'):
   for _ in range(65 if scenario=='startup-flood' else 1):
    emit({'method':'session/update','params':{'sessionId':'wrong-session' if scenario=='startup-foreign' else 'private-session-id-not-for-browser','update':{'sessionUpdate':'tool_call' if scenario=='startup-tool' else 'config_option_update','configOptions':settings}}})
  result={'sessionId':'private-session-id-not-for-browser','modes':{'currentModeId':'vibe' if scenario=='wrong-agent' else p['_meta']['kiro']['modeId']},'configOptions':[] if scenario=='missing-options' else settings}
  if scenario=='wrong-option-value':settings[0]['options']=[{'value':'on','name':'on'}]
 elif method=='session/set_config_option':
  for option in settings:
   if option['id']==p['configId']:option['currentValue']='wrong' if scenario=='unsafe' else p['value']
  if p['configId']=='contentCollection':
   if scenario=='regressed-option':settings[0]['currentValue']='on'
   if scenario=='duplicate-option':settings.append(dict(settings[0]))
  result={'configOptions':settings}
 elif method=='session/prompt':
  if scenario in ('auth-prompt','generic-error','malformed-error'):
   error={'code':-32000 if scenario=='auth-prompt' else -32603,'message':'secret-account@example.com https://secret.invalid/token'}
   if scenario=='malformed-error':error['code']=True
   emit({'id':msg['id'],'error':error});continue
  if scenario=='empty-answer':
   emit({'id':msg['id'],'result':{'stopReason':'end_turn'}});continue
  if scenario=='duplicate-json':
   print('{"jsonrpc":"2.0","id":'+str(msg['id'])+',"result":{},"result":{"stopReason":"end_turn"}}',flush=True);continue
  if scenario=='nonfinite-json':
   print('{"jsonrpc":"2.0","id":'+str(msg['id'])+',"result":{"value":NaN,"stopReason":"end_turn"}}',flush=True);continue
  if scenario=='mixed-envelope':
   emit({'id':msg['id'],'method':'unknown','result':{}});continue
  if scenario=='mode-drift':
   emit({'method':'session/update','params':{'sessionId':p['sessionId'],'update':{'sessionUpdate':'current_mode_update','currentModeId':'vibe'}}})
  if scenario in ('config-missing','config-empty'):
   emit({'method':'session/update','params':{'sessionId':p['sessionId'],'update':{'sessionUpdate':'config_option_update','configOptions':settings[:2] if scenario=='config-missing' else []}}})
  if scenario=='config-drift':
   emit({'method':'session/update','params':{'sessionId':p['sessionId'],'update':{'sessionUpdate':'config_option_update','configOptions':[{'id':'autopilot','currentValue':'on'}]}}})
  if scenario=='slow':time.sleep(10)
  if scenario=='permission':
   emit({'id':'agent-permission','method':'session/request_permission','params':{'secret':'never expose'}})
   denial=json.loads(sys.stdin.readline())
   assert denial['result']['outcome']['outcome']=='cancelled'
   continue
  if scenario=='file':
   emit({'id':'agent-file','method':'fs/read_text_file','params':{'path':'/etc/secret'}})
   json.loads(sys.stdin.readline());continue
  if scenario=='tool':
   emit({'method':'session/update','params':{'sessionId':p['sessionId'],'update':{'sessionUpdate':'tool_call'}}})
  if scenario=='malformed':print('not-json',flush=True);continue
  if scenario=='huge':print('a'*300000,flush=True);continue
  emit({'method':'session/update','params':{'sessionId':'other-user' if scenario=='foreign' else p['sessionId'],'update':{'sessionUpdate':'agent_message_chunk','content':{'type':'text','text':'<img src=x onerror=alert(1)> This is a text-only answer.'}}}})
  result={'stopReason':'end_turn'}
 if method=='_kiro/account/getUsage' and usage_count==2 and scenario.startswith('coalesced-'):
  kind=scenario.removeprefix('coalesced-')
  update={'sessionUpdate':kind}
  if kind=='current_mode_update':update['currentModeId']='vibe'
  if kind=='config_option_update':update['configOptions']=[{'id':'autopilot','currentValue':'on'}]
  if kind=='agent_message_chunk':update['content']={'type':'text','text':'unsolicited text'}
  frames=[dict(jsonrpc='2.0',id=msg['id'],result=result),dict(jsonrpc='2.0',method='session/update',params={'sessionId':'private-session-id-not-for-browser','update':update})]
  # One OS write makes the ordering deterministic, including under unbuffered IO.
  import os
  os.write(sys.stdout.fileno(), ('\n'.join(json.dumps(x) for x in frames)+'\n').encode())
 else: emit({'id':msg['id'],'result':result})
