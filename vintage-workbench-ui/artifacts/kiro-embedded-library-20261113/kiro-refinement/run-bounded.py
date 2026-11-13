#!/usr/bin/env python3
"""Single reviewed text-only Kiro generation. Portal Free accounting; no ACP usage API."""
import base64,datetime,hashlib,json,os,pathlib,re,selectors,signal,subprocess,tempfile,time
ROOT=pathlib.Path('/workspace/kiro-embedded-library-refinement-20261113');RUN=ROOT/'run'
RUN.mkdir(mode=0o700,exist_ok=False)
SAFE={'autopilot':'off','memoryReflection':'off','contentCollection':'disabled'}
report={'checkedAt':datetime.datetime.now(datetime.timezone.utc).isoformat(),'kind':'bounded_text_only_development','modelRequestsAttempted':0,'modelRequestsCompleted':0,'billingChanged':False,'usageApiCalled':False,'usageSource':'authenticated_portal','rpcMethodsSent':[],'permissionsApproved':0,'permissionRequestsDenied':0,'toolEvents':0,'outputBytes':0,'textOnlySafetyVerified':False}
packet=json.loads((ROOT/'packet.json').read_text());prompt=packet['prompt'];raw=prompt.encode()
assert len(raw)==packet['promptBytes'] and hashlib.sha256(raw).hexdigest()==packet['promptSha256']
assert len(packet['sourceManifest'])==8
report.update({'baseCommit':packet['baseCommit'],'baseTree':packet['baseTree']})
report.update({'promptSha256':hashlib.sha256(raw).hexdigest(),'promptBytes':len(raw),'sourceManifest':packet['sourceManifest']})
portal=json.loads((ROOT/'portal-preflight.json').read_text())
stamp=datetime.datetime.fromisoformat(portal['checkedAt'].replace('Z','+00:00'))
assert 0 <= (datetime.datetime.now(datetime.timezone.utc)-stamp).total_seconds() <= 900,'Portal evidence is not fresh'
assert portal['accountMatchesRequested'] is True and portal['plan']=='Kiro Free' and portal['planPriceUsdPerMonth']==0
assert portal['bonusCredits']['creditsRemainingCalculated']>=20 and portal['bonusCredits']['daysRemainingDisplayed']>0
assert portal['overageEvidence']['currentPlanIsFree'] is True and portal['overageEvidence']['pageStatesOveragesAreForPaidPlans'] is True
report['portalPreflight']=portal
agentpath=pathlib.Path('/workspace/kiro-home/.kiro/agents/second-life-text.json')
agentraw=agentpath.read_bytes();agent=json.loads(agentraw)
assert agent['tools']==[] and agent['excludedTools']==['*'] and agent['mcpServers']=={}
assert agent['resources']==[] and agent['hooks']==[] and agent['includePowers'] is False and agent['includeMcpJson'] is False
assert {'capability':'all','effect':'deny'} in agent['permissions']['rules']
report['agentSha256']=hashlib.sha256(agentraw).hexdigest()
source=pathlib.Path('/workspace/kiro-setup/login-only.sh').read_text();old='/usr/bin/timeout 900 /kiro-cli login --social google --use-device-flow';assert source.count(old)==1
launch=source.replace(old,'/usr/bin/timeout --kill-after=3 720 /kiro-cli acp --agent-engine v3 --auth-method cli')
diag=tempfile.TemporaryFile();p=subprocess.Popen(['bash','-c',launch],stdin=subprocess.PIPE,stdout=subprocess.PIPE,stderr=diag,start_new_session=True,bufsize=0)
sel=selectors.DefaultSelector();sel.register(p.stdout,selectors.EVENT_READ)
buf=b'';next_id=0;sid=None;tentative_ids=set();tools_empty=False;safe_verified=False;active_prompt=False;text_parts=[]
def save():
 data=json.dumps(report,indent=2)+'\n'
 tmp=RUN/'receipt.tmp';tmp.write_text(data);tmp.chmod(0o600);tmp.replace(RUN/'receipt.json')
def send(obj):p.stdin.write((json.dumps(obj)+'\n').encode());p.stdin.flush()
def config_state(options):
 if not isinstance(options,list):raise RuntimeError('missing_configuration')
 return {r.get('id'):r.get('currentValue') for r in options if isinstance(r,dict)}
def verify_safe(options):
 if not isinstance(options,list):raise RuntimeError('missing_configuration')
 for key,value in SAFE.items():
  rows=[r for r in options if isinstance(r,dict) and r.get('id')==key]
  if len(rows)!=1 or rows[0].get('currentValue')!=value:raise RuntimeError('unsafe_configuration')
 state=config_state(options)
 if state.get('mode')!='second-life-text':raise RuntimeError('wrong_mode')
 return state
def handle(obj):
 global tools_empty
 method=obj['method'];params=obj.get('params',{})
 if 'id' in obj:
  if method=='session/request_permission':
   report['permissionRequestsDenied']+=1
   send({'jsonrpc':'2.0','id':obj['id'],'result':{'outcome':{'outcome':'cancelled'}}})
  else:send({'jsonrpc':'2.0','id':obj['id'],'error':{'code':-32601,'message':'Client capability unavailable'}})
  raise RuntimeError('agent_request_refused')
 incoming=params.get('sessionId') if isinstance(params,dict) else None
 if incoming is not None:
  if sid is not None and incoming!=sid:raise RuntimeError('wrong_session')
  tentative_ids.add(incoming)
 if method=='_kiro/tools/didChange':
  if not isinstance(params,dict) or params.get('tags') not in ({},[]):raise RuntimeError('tools_catalog_not_empty')
  tools_empty=True
 elif method=='session/update':
  update=params.get('update',{});kind=update.get('sessionUpdate')
  if kind in ('tool_call','tool_call_update'):
   report['toolEvents']+=1;raise RuntimeError('tool_event_refused')
  if kind=='current_mode_update' and update.get('currentModeId')!='second-life-text':raise RuntimeError('mode_changed')
  if kind=='config_option_update' and safe_verified:verify_safe(update.get('configOptions'))
  if kind=='agent_message_chunk':
   if not active_prompt:raise RuntimeError('answer_outside_prompt')
   content=update.get('content',{})
   if content.get('type')!='text' or not isinstance(content.get('text'),str):raise RuntimeError('nontext_answer')
   piece=content['text'];report['outputBytes']+=len(piece.encode())
   if report['outputBytes']>180000:raise RuntimeError('output_too_large')
   text_parts.append(piece)
   with (RUN/'streamed-response.txt').open('a') as stream:stream.write(piece)
   save()
  # Other status, reasoning, and metering updates are not executable and are not copied.
 elif method in ['_kiro/customAgent/not_found','_kiro/customAgent/config_error','_kiro/error/rate_limit','_kiro/openExternalUrl']:
  raise RuntimeError('runtime_reported_blocker')
 # All other notifications are ignored, never treated as instructions.
def call(method,params,seconds=35):
 global buf,next_id
 assert method in ['initialize','session/new','session/set_config_option','session/prompt']
 next_id+=1;report['rpcMethodsSent'].append(method);save()
 send({'jsonrpc':'2.0','id':next_id,'method':method,'params':params})
 deadline=time.monotonic()+seconds
 while time.monotonic()<deadline:
  if b'\n' in buf:
   line,buf=buf.split(b'\n',1)
   if not line.strip():continue
   obj=json.loads(line)
   if not isinstance(obj,dict):raise RuntimeError('invalid_protocol')
   if 'method' in obj:handle(obj);continue
   if obj.get('id')!=next_id:raise RuntimeError('unexpected_response')
   if 'error' in obj:
    report['rpcErrorCode']=obj['error'].get('code')
    raise RuntimeError('rpc_error')
   result=obj.get('result')
   if not isinstance(result,dict):raise RuntimeError('invalid_response')
   return result
  for _,_ in sel.select(timeout=.2):
   data=os.read(p.stdout.fileno(),65536)
   if not data:raise RuntimeError('process_exited_without_response')
   buf+=data
   if len(buf)>1048576:raise RuntimeError('protocol_limit')
  if p.poll() is not None and b'\n' not in buf:raise RuntimeError('process_exited_without_response')
 raise RuntimeError('request_timeout')
try:
 init=call('initialize',{'protocolVersion':1,'clientCapabilities':{},'clientInfo':{'name':'second-life-embedded-library-refinement','version':'1.0'}},seconds=100)
 if init.get('protocolVersion')!=1:raise RuntimeError('unsupported_protocol')
 report['usageAdvertised']='_kiro/account/getUsage' in init.get('agentCapabilities',{}).get('_meta',{}).get('kiro',{}).get('extensionMethods',[])
 result=call('session/new',{'cwd':'/workspace','mcpServers':[],'additionalDirectories':[],'_meta':{'kiro':{'modeId':'second-life-text'}}})
 sid=result.get('sessionId');report['sessionId']=sid;save()
 if not isinstance(sid,str) or not 1<=len(sid)<=256:raise RuntimeError('invalid_session')
 if tentative_ids and tentative_ids!={sid}:raise RuntimeError('wrong_session')
 if result.get('modes',{}).get('currentModeId')!='second-life-text':raise RuntimeError('text_mode_not_verified')
 options=result.get('configOptions')
 for key,value in SAFE.items():
  rows=[r for r in options if isinstance(r,dict) and r.get('id')==key] if isinstance(options,list) else []
  if len(rows)!=1 or not any(isinstance(o,dict) and o.get('value')==value for o in rows[0].get('options',[])):raise RuntimeError('safety_option_not_advertised')
  result=call('session/set_config_option',{'sessionId':sid,'configId':key,'value':value})
  options=result.get('configOptions')
  if config_state(options).get(key)!=value:raise RuntimeError('safety_option_not_verified')
 report['safetyState']=verify_safe(options)
 if not tools_empty:raise RuntimeError('empty_tool_catalog_not_verified')
 if agentpath.read_bytes()!=agentraw:raise RuntimeError('agent_changed')
 safe_verified=True;report['textOnlySafetyVerified']=True;report['toolCatalogEmpty']=True
 # This exclusive marker makes a second invocation fail before any repeated prompt.
 marker=os.open(ROOT/'embedded-library-refinement-prompt.attempted',os.O_WRONLY|os.O_CREAT|os.O_EXCL|os.O_NOFOLLOW,0o600)
 os.write(marker,report['promptSha256'].encode());os.close(marker)
 report['modelRequestsAttempted']=1;report['promptSentAt']=datetime.datetime.now(datetime.timezone.utc).isoformat();save()
 active_prompt=True
 prompt_content=[{'type':'text','text':prompt}]
 images=packet.get('referenceImages',[])
 image_supported=init.get('agentCapabilities',{}).get('promptCapabilities',{}).get('image') is True
 report['imageInputAdvertised']=image_supported
 report['referenceImagesSent']=[]
 if image_supported:
  for image in images:
   image_bytes=base64.b64decode(image['data'],validate=True)
   assert len(image_bytes)==image['bytes'] and hashlib.sha256(image_bytes).hexdigest()==image['sha256']
   assert image['mimeType']=='image/jpeg'
   prompt_content.append({'type':'image','data':image['data'],'mimeType':image['mimeType']})
   report['referenceImagesSent'].append({'name':image['name'],'sha256':image['sha256'],'bytes':image['bytes']})
 save()
 result=call('session/prompt',{'sessionId':sid,'prompt':prompt_content},420)
 active_prompt=False
 report['stopReason']=result.get('stopReason')
 if result.get('stopReason')!='end_turn':raise RuntimeError('noncompleted_turn')
 if not text_parts:raise RuntimeError('empty_answer')
 report['modelRequestsCompleted']=1;report['outcome']='response_received_pending_review_and_portal_postflight'
except Exception as e:
 report.update({'outcome':'blocked_or_interrupted','reason':str(e) if isinstance(e,RuntimeError) else type(e).__name__})
finally:
 if p.poll() is None:
  os.killpg(p.pid,signal.SIGTERM)
  try:p.wait(timeout=3)
  except subprocess.TimeoutExpired:os.killpg(p.pid,signal.SIGKILL);p.wait(timeout=3)
 report['cleanupConfirmed']=p.poll() is not None;report['processExitCode']=p.returncode
 sel.close();diag.seek(0);err=diag.read(32768);diag.close()
 report['stderrBytes']=len(err);report['stderrSha256']=hashlib.sha256(err).hexdigest()
 response=''.join(text_parts).encode();report['responseSha256']=hashlib.sha256(response).hexdigest()
 fd=os.open(RUN/'original-response.txt',os.O_WRONLY|os.O_CREAT|os.O_EXCL,0o600)
 with os.fdopen(fd,'wb') as f:f.write(response)
 report['completedAt']=datetime.datetime.now(datetime.timezone.utc).isoformat();save()
 print(json.dumps({k:v for k,v in report.items() if k not in ['sourceManifest','portalPreflight']},sort_keys=True))
