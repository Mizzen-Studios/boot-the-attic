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
def emit(obj):print(json.dumps(dict(jsonrpc='2.0',**obj)),flush=True)
for line in sys.stdin:
 msg=json.loads(line); method=msg.get('method'); p=msg.get('params',{}); result={}
 if method=='initialize': result={'protocolVersion':1}
 elif method=='_kiro/account/getUsage':result=usage
 elif method=='session/new':result={'sessionId':'private-session-id-not-for-browser'}
 elif method=='session/set_config_option': result={'configOptions':[{'id':p['configId'],'currentValue': 'wrong' if scenario=='unsafe' else p['value']}]}
 elif method=='session/prompt':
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
 emit({'id':msg['id'],'result':result})
