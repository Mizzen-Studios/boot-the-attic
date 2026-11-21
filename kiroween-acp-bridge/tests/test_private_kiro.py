import http.client
import importlib.util
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import threading
import time
import unittest
import uuid
from unittest.mock import Mock, patch
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from bridge import BridgeError
from private_kiro import ACP,AGENT,PrivateKiro,Profile,device_details,terminate
FAKE=Path(__file__).with_name('fake_private_agent.py')
UI=Path(__file__).resolve().parents[2]/'vintage-workbench-ui'
sys.path.insert(0,str(UI))
from serve_kiro import KiroServer

class FakeProfile:
 def __init__(self,scenario='ok',root=Path('/tmp')):self.scenario=scenario;self.root=root;self.spawns=[]
 def spawn(self,args,login=False):
  self.spawns.append(args)
  scenario='login' if login and self.scenario=='ok' else self.scenario
  return subprocess.Popen([sys.executable,'-u',str(FAKE),scenario],stdin=subprocess.DEVNULL if login else subprocess.PIPE,stdout=subprocess.PIPE,stderr=subprocess.DEVNULL,start_new_session=True,bufsize=0)

class AdapterTests(unittest.TestCase):
 def setUp(self):self.app=PrivateKiro(FakeProfile())
 def tearDown(self):self.app.shutdown()
 def prompt(self):return {'text':'Explain this assembly','consent':True,'requestId':str(uuid.uuid4())}
 def test_connect_and_plain_text(self):
  self.assertEqual(self.app.connect()['state'],'ready')
  self.assertIn('<img',self.app.prompt(self.prompt())['text'])
  self.assertEqual(self.app.prompts,1)
  self.assertNotIn('private-session',json.dumps(self.app.status()))
  self.assertEqual(self.app.profile.spawns[0],['acp','--agent-engine','v3','--auth-method','cli'])
 def test_required_capabilities_fail_closed_before_prompt(self):
  for scenario,reason in [('missing-usage','free_usage_capability_not_advertised'),('malformed-capabilities','free_usage_capability_not_advertised'),('wrong-agent','text_only_agent_not_verified'),('missing-options','safe_session_config_not_advertised'),('wrong-option-value','safe_session_config_not_advertised')]:
   with self.subTest(scenario=scenario):
    self.app.profile.scenario=scenario
    with self.assertRaisesRegex(BridgeError,reason):self.app.connect()
    self.assertEqual(self.app.prompts,0)
    self.assertIsNone(self.app.transport)
 def test_startup_updates_bind_to_returned_session(self):
  self.app.profile.scenario='startup-update'
  self.assertEqual(self.app.connect()['state'],'ready')
  self.assertIn('text-only answer',self.app.prompt(self.prompt())['text'])
 def test_startup_updates_still_deny_foreign_tools_and_floods(self):
  for scenario,reason in [('startup-foreign','foreign_session_update'),('startup-tool','tool_attempt_blocked'),('startup-flood','startup_update_limit')]:
   with self.subTest(scenario=scenario):
    self.app.profile.scenario=scenario
    with self.assertRaisesRegex(BridgeError,reason):self.app.connect()
    self.assertIsNone(self.app.transport)
    self.assertEqual(self.app.prompts,0)
 def test_complete_safety_tuple_and_unique_rows_required(self):
  for scenario in ('regressed-option','duplicate-option'):
   with self.subTest(scenario=scenario):
    self.app.profile.scenario=scenario
    with self.assertRaisesRegex(BridgeError,'safe_session_config_not_verified'):self.app.connect()
    self.assertEqual(self.app.prompts,0)
 def test_mode_drift_denied(self):self.bad_response('mode-drift','text_only_agent_not_verified')
 def test_configuration_drift_denied(self):self.bad_response('config-drift','safe_session_config_not_verified')
 def test_missing_safety_snapshot_denied(self):self.bad_response('config-missing','safe_session_config_not_verified')
 def test_empty_safety_snapshot_denied(self):self.bad_response('config-empty','safe_session_config_not_verified')
 def test_paid_denied(self):
  self.app.profile.scenario='paid'
  with self.assertRaisesRegex(BridgeError,'free_credit_gate_denied'):self.app.connect()
  self.assertEqual(self.app.prompts,0)
 def test_configuration_fails_closed(self):
  self.app.profile.scenario='unsafe'
  with self.assertRaisesRegex(BridgeError,'safe_session_config_not_verified'):self.app.connect()
 def test_coalesced_post_usage_safety_events_block_before_prompt(self):
  for kind,code in [('tool_call','tool_attempt_blocked'),
                    ('current_mode_update','text_only_agent_not_verified'),
                    ('config_option_update','safe_session_config_not_verified'),
                    ('agent_message_chunk','unexpected_agent_text')]:
   with self.subTest(kind=kind):
    app=PrivateKiro(FakeProfile('coalesced-'+kind))
    try:
     app.connect();transport=app.transport
     with patch.object(transport,'send',wraps=transport.send) as send:
      with self.assertRaisesRegex(BridgeError,code):app.prompt(self.prompt())
      methods=[call.args[0].get('method') for call in send.call_args_list]
      self.assertNotIn('session/prompt',methods)
     self.assertEqual(app.prompts,0)
     self.assertIsNone(app.transport)
    finally:app.shutdown()
 def test_pending_frame_blocks_next_outbound_request(self):
  self.app.connect();transport=self.app.transport
  transport.buffer=b'{"jsonrpc":'
  with patch.object(transport,'send',wraps=transport.send) as send:
   with self.assertRaisesRegex(BridgeError,'unexpected_agent_data'):self.app.prompt(self.prompt())
   send.assert_not_called()
 def test_usage_rechecked_before_send(self):
  self.app.connect()
  with patch.object(self.app,'_usage',side_effect=BridgeError('free_credit_gate_denied',402)):
   with self.assertRaises(BridgeError):self.app.prompt(self.prompt())
  self.assertEqual(self.app.prompts,0)
 def test_completed_answer_survives_post_credit_failure(self):
  self.app.connect()
  with patch.object(self.app,'_usage',side_effect=[49,BridgeError('free_credit_gate_denied',402)]):
   answer=self.app.prompt(self.prompt())
  self.assertIn('text-only answer',answer['text'])
  self.assertIn('Do not resend',answer['notice'])
  self.assertEqual(answer['status']['state'],'disconnected_after_error')
  self.assertEqual(self.app.prompts,1)
 def test_completed_answer_survives_post_accounting_error(self):
  self.app.connect()
  with patch.object(self.app,'_usage',side_effect=[49,ConnectionError('accounting unavailable')]):
   answer=self.app.prompt(self.prompt())
  self.assertIn('text-only answer',answer['text'])
  self.assertIn('Do not resend',answer['notice'])
  self.assertEqual(answer['status']['state'],'disconnected_after_error')
 def test_invalid_prompts_and_consent(self):
  for body in ({}, {'text':'hello'},dict(self.prompt(),consent=False),dict(self.prompt(),text=''),dict(self.prompt(),text='a'*24001),dict(self.prompt(),path='/etc/passwd'),dict(self.prompt(),requestId=42)):
   with self.subTest(body=str(body)[:50]),self.assertRaises(BridgeError):self.app.prompt(body)
  self.assertEqual(self.app.profile.spawns,[])
 def test_deduplication_and_limit(self):
  self.app.connect();p=self.prompt();self.app.prompt(p)
  with self.assertRaisesRegex(BridgeError,'already_attempted'):self.app.prompt(p)
  self.app.max_prompts=1
  with self.assertRaisesRegex(BridgeError,'prompt_limit'):self.app.prompt(self.prompt())
 def test_permission_denied(self):self.bad_response('permission','tool_or_capability_attempt_blocked')
 def test_file_denied(self):self.bad_response('file','tool_or_capability_attempt_blocked')
 def test_internal_tool_denied(self):self.bad_response('tool','tool_attempt_blocked')
 def test_foreign_session(self):self.bad_response('foreign','foreign_session_update')
 def test_malformed_protocol(self):self.bad_response('malformed','invalid_agent_protocol')
 def test_large_protocol(self):self.bad_response('huge','agent_output_limit')
 def bad_response(self,scenario,code):
  self.app.profile.scenario=scenario;self.app.connect()
  with self.assertRaisesRegex(BridgeError,code):self.app.prompt(self.prompt())
  self.assertIsNone(self.app.transport)
  self.assertEqual(self.app.state,'disconnected_after_error')
 def test_cancel_prevents_late_response(self):
  self.app.profile.scenario='slow';self.app.connect();errors=[]
  def run():
   try:self.app.prompt(self.prompt())
   except Exception as error:errors.append(error)
  t=threading.Thread(target=run);t.start()
  until=time.monotonic()+2
  while self.app.state!='responding' and time.monotonic()<until:time.sleep(.01)
  self.app.disconnect();t.join(3)
  self.assertFalse(t.is_alive());self.assertTrue(errors);self.assertEqual(self.app.state,'disconnected')
 def test_shutdown_terminal(self):
  self.app.shutdown()
  with self.assertRaises(BridgeError):self.app.connect()
  with self.assertRaises(BridgeError):self.app.start_login()
 def test_official_device_flow(self):
  self.app.start_login();self.app.start_login();self.assertEqual(len(self.app.profile.spawns),1)
  self.assertEqual(self.app.profile.spawns[0],['login','--license','free','--use-device-flow'])
  time.sleep(.1);self.assertEqual(self.app.status()['login']['code'],'ABCD-EFGH')
  time.sleep(.3);self.assertEqual(self.app.status()['login']['state'],'completed_not_verified')
 def test_cancel_device_flow(self):
  self.app.start_login();self.app.disconnect();time.sleep(.4)
  self.assertEqual(self.app.status()['login']['state'],'not_checked_saved_login_preserved')
 def test_login_cleanup_blocks_new_workers(self):
  self.app.profile.scenario='login-stubborn';self.app.start_login();time.sleep(.1)
  proc=self.app.login_proc;t=threading.Thread(target=self.app.disconnect);t.start()
  deadline=time.monotonic()+2
  while not self.app.cleaning and time.monotonic()<deadline:time.sleep(.01)
  self.assertTrue(self.app.cleaning)
  with self.assertRaises(BridgeError):self.app.start_login()
  with self.assertRaises(BridgeError):self.app.connect()
  t.join(4);self.assertFalse(t.is_alive());self.assertIsNotNone(proc.poll())
  self.assertEqual(self.app.state,'disconnected');self.assertFalse(self.app.cleaning)
 def test_login_cleanup_timeout_is_terminal_across_disconnects(self):
  app=PrivateKiro(FakeProfile())
  watcher=Mock();watcher.is_alive.return_value=True;app.login_thread=watcher
  with self.assertRaisesRegex(BridgeError,'cleanup_unconfirmed_stop_server'):app.disconnect()
  self.assertEqual(app.state,'cleanup_unconfirmed');self.assertTrue(app.cleaning)
  with self.assertRaisesRegex(BridgeError,'cleanup_unconfirmed_stop_server'):app.disconnect()
  with self.assertRaises(BridgeError):app.start_login()
  with self.assertRaises(BridgeError):app.connect()
  with self.assertRaises(BridgeError):app.shutdown()
  self.assertTrue(app.closed);self.assertTrue(app.cleaning)
  self.assertEqual(app.state,'cleanup_unconfirmed');self.assertEqual(app.profile.spawns,[])
  watcher.join.assert_called_once_with(timeout=4)
 def test_transport_cleanup_error_is_terminal_across_disconnects(self):
  app=PrivateKiro(FakeProfile());app.transport=Mock();app.state='ready'
  app.transport.close.side_effect=BridgeError('termination_unconfirmed',503)
  with self.assertRaisesRegex(BridgeError,'cleanup_unconfirmed_stop_server'):app.disconnect()
  with self.assertRaisesRegex(BridgeError,'cleanup_unconfirmed_stop_server'):app.disconnect()
  with self.assertRaises(BridgeError):app.start_login()
  with self.assertRaises(BridgeError):app.connect()
  self.assertEqual(app.state,'cleanup_unconfirmed');self.assertTrue(app.cleaning)
  self.assertEqual(app.profile.spawns,[])
 def test_connect_failure_cleanup_error_blocks_new_workers(self):
  transport=Mock();transport.request.side_effect=BridgeError('agent_disconnected',503)
  transport.close.side_effect=BridgeError('termination_unconfirmed',503)
  factory=Mock(return_value=transport);app=PrivateKiro(FakeProfile(),factory=factory)
  with self.assertRaisesRegex(BridgeError,'cleanup_unconfirmed_stop_server'):app.connect()
  with self.assertRaises(BridgeError):app.connect()
  with self.assertRaises(BridgeError):app.start_login()
  with self.assertRaisesRegex(BridgeError,'cleanup_unconfirmed_stop_server'):app.disconnect()
  factory.assert_called_once();self.assertTrue(app.cleaning);self.assertEqual(app.state,'cleanup_unconfirmed')
 def test_failed_acp_close_never_reports_later_success(self):
  transport=ACP(self.app.profile)
  try:
   with patch('private_kiro.terminate',side_effect=subprocess.TimeoutExpired('fake-worker',2)):
    with self.assertRaises(subprocess.TimeoutExpired):transport.close()
   self.assertTrue(transport.closed);self.assertFalse(transport.cleanup_complete)
   with self.assertRaisesRegex(BridgeError,'cleanup_unconfirmed_stop_server'):transport.close()
   self.assertFalse(transport.cleanup_complete)
  finally:
   terminate(transport.proc);transport.selector.close()
 def test_reaped_process_is_never_signalled(self):
  proc=subprocess.Popen([sys.executable,'-c','pass'],stdin=subprocess.PIPE,stdout=subprocess.PIPE,start_new_session=True)
  proc.wait(timeout=3)
  with patch('private_kiro.os.killpg') as signal_group:
   terminate(proc)
  signal_group.assert_not_called()
 def test_login_watcher_exit_does_not_prove_process_cleanup(self):
  app=PrivateKiro(FakeProfile('login-stubborn'));proc=None
  try:
   app.start_login();proc=app.login_proc;watcher=app.login_thread
   with patch('private_kiro.terminate',side_effect=subprocess.TimeoutExpired('fake-login',2)):
    with self.assertRaisesRegex(BridgeError,'cleanup_unconfirmed_stop_server'):app.disconnect()
   self.assertFalse(watcher.is_alive());self.assertFalse(app.login_cleanup_complete)
   with self.assertRaises(BridgeError):app.disconnect()
   with self.assertRaises(BridgeError):app.connect()
   with self.assertRaises(BridgeError):app.start_login()
   self.assertEqual(app.state,'cleanup_unconfirmed');self.assertTrue(app.cleaning)
  finally:
   if proc is not None:terminate(proc)
 def test_two_apps_dont_share_sessions(self):
  other=PrivateKiro(FakeProfile())
  try:
   self.app.connect();self.assertIsNone(other.transport);self.assertEqual(other.prompts,0)
  finally:other.shutdown()

class ProfileTests(unittest.TestCase):
 def test_profile_lock_environment_and_isolation_command(self):
  with tempfile.TemporaryDirectory() as tmp:
   root=Path(tmp)/'profile';p=Profile(root,Path('/usr/bin/true'))
   try:
    with self.assertRaisesRegex(BridgeError,'profile_in_use'):Profile(root,Path('/usr/bin/true'))
    with patch.dict(os.environ,{'SECRET_KEY':'secret','AWS_SECRET_ACCESS_KEY':'secret','SSH_AUTH_SOCK':'secret'}):
     env=p.environment();self.assertNotIn('SECRET_KEY',env);self.assertNotIn('AWS_SECRET_ACCESS_KEY',env);self.assertNotIn('SSH_AUTH_SOCK',env)
    self.assertEqual(env['HOME'],'/profile/home')
    cmd=p.command(['--help']);self.assertIn('--unshare-pid',cmd);self.assertIn('--die-with-parent',cmd)
    self.assertEqual(json.loads(p.agent_path.read_text()),AGENT)
   finally:p.close()
 def test_existing_home_rejected(self):
  with tempfile.TemporaryDirectory() as tmp:
   with self.assertRaisesRegex(BridgeError,'dedicated_profile_required'):Profile(Path(tmp),Path('/usr/bin/true'))
 def test_nonprivate_root_rejected(self):
  with tempfile.TemporaryDirectory() as tmp:
   root=Path(tmp)/'p';root.mkdir()
   # Make this disposable fixture nonprivate even when CI inherits umask 077.
   root.chmod(0o755)
   with self.assertRaisesRegex(BridgeError,'owner_only'):Profile(root,Path('/usr/bin/true'))
 def test_symlink_rejected(self):
  with tempfile.TemporaryDirectory() as tmp:
   link=Path(tmp)/'link';link.symlink_to(tmp)
   with self.assertRaisesRegex(BridgeError,'symlink'):Profile(link,Path('/usr/bin/true'))
 def test_proxy_credentials_rejected(self):
  with tempfile.TemporaryDirectory() as tmp:
   p=Profile(Path(tmp)/'p',Path('/usr/bin/true'))
   try:
    with patch.dict(os.environ,{'HTTPS_PROXY':'https://user:secret@example.com'}):
     with self.assertRaisesRegex(BridgeError,'proxy_configuration'):p.environment()
   finally:p.close()
 def test_bubblewrap_actual_filesystem_boundary(self):
  with tempfile.TemporaryDirectory() as tmp:
   root=Path(tmp);secret=root/'host-canary';secret.write_text('private host contents')
   p=Profile(root/'p',Path('/usr/bin/python3'))
   try:
    code=f'import os; assert not os.path.exists({str(secret)!r}); assert os.path.isdir("/profile/home"); print("isolated")'
    proc=p.spawn(['-c',code]);out,_=proc.communicate(timeout=10)
    self.assertEqual(proc.returncode,0);self.assertEqual(out,b'isolated\n')
   finally:p.close()
 def test_bubblewrap_kills_detached_child(self):
  with tempfile.TemporaryDirectory() as tmp:
   p=Profile(Path(tmp)/'p',Path('/usr/bin/python3'))
   code="""import os,signal,time
if os.fork()==0:
 os.setsid()
 signal.signal(signal.SIGTERM,signal.SIG_IGN)
 while True:
  open('/profile/heartbeat','w').write(str(time.monotonic()))
  time.sleep(.03)
else:
 while True:time.sleep(1)
"""
   proc=p.spawn(['-c',code])
   try:
    heartbeat=p.root/'heartbeat';deadline=time.monotonic()+3
    while not heartbeat.exists() and time.monotonic()<deadline:time.sleep(.02)
    self.assertTrue(heartbeat.exists())
    terminate(proc);first=heartbeat.read_text();time.sleep(.15)
    self.assertEqual(heartbeat.read_text(),first)
   finally:
    if proc.poll() is None:terminate(proc)
    p.close()
 def test_exact_device_url_allowlist(self):
  self.assertEqual(device_details('https://view.awsapps.com/start/#/device?user_code=ABCD-EFGH')['code'],'ABCD-EFGH')
  for url in ('https://evil.example/','https://view.awsapps.com.evil/start/#/device','https://view.awsapps.com/start/#/device?token=secret','https://user@view.awsapps.com/start/#/device'):
   self.assertIsNone(device_details(url))

class HTTPTests(unittest.TestCase):
 def setUp(self):
  self.app=PrivateKiro(FakeProfile());self.server=KiroServer(self.app);self.thread=threading.Thread(target=self.server.serve_forever);self.thread.start()
 def tearDown(self):self.server.shutdown();self.app.shutdown();self.server.server_close();self.thread.join()
 def request(self,path='/api/kiro/status',method='GET',body=None,headers=None):
  conn=http.client.HTTPConnection('127.0.0.1',self.server.server_port,timeout=5)
  base={'Authorization':'Bearer '+self.server.token,'Content-Type':'application/json'};base.update(headers or {})
  conn.request(method,path,body=body,headers=base);r=conn.getresponse();data=r.read();conn.close();return r.status,data,r.getheaders()
 def test_status_and_static(self):
  code,data,headers=self.request();self.assertEqual(code,200);self.assertNotIn(self.server.token.encode(),data)
  self.assertEqual(self.request('/kiro.html')[0],200)
 def test_four_platform_assets_remain_browser_local(self):
  for path in ('room.js','compilers/browser-nasm.js','compilers/browser-rgbds.js','compilers/browser-cc65.js',
               'emulators/browser-dos.js','emulators/browser-gameboy.js','emulators/browser-nes.js',
               'vendor/v86/v86.wasm','vendor/binjgb/binjgb.wasm','vendor/cc65/ca65.wasm','vendor/cc65/ld65.wasm',
               'compilers/browser-c64-compiler.js','compilers/cc65-wasi.mjs','emulators/browser-c64.js','emulators/browser-c64-worker.js',
               'vendor/chips/c64.wasm','vendor/open-roms/basic_generic.rom','vendor/open-roms/kernal_generic.rom','vendor/open-roms/chargen_openroms.rom'):
   code,data,headers=self.request('/'+path)
   self.assertEqual(code,200,path);self.assertEqual(data,(UI/'src'/path).read_bytes(),path)
   self.assertIn("worker-src 'self'",dict(headers)['Content-Security-Policy'])
  for path in ('/api/compile','/api/build','/api/live/start','/api/bootstrap'):
   self.assertEqual(self.request(path)[0],404,path)
   self.assertEqual(self.request(path,'POST','{}')[0],404,path)
 def test_actionable_auth_error_and_status_never_expose_cli_details(self):
  self.app.profile.scenario='auth-initialize'
  code,data,_=self.request('/api/kiro/connect','POST','{}')
  self.assertEqual(code,502)
  response=json.loads(data)
  self.assertEqual(response['error'],'kiro_authentication_required')
  self.assertIn('Sign in',response['message']);self.assertNotIn('secret',data.decode())
  code,data,_=self.request()
  status=json.loads(data)
  self.assertEqual(status['lastFailure']['stage'],'initializing_protocol')
  self.assertFalse(status['lastFailure']['modelRequestMayHaveBeenSent'])
  self.assertNotIn('secret',data.decode());self.assertEqual(self.app.prompts,0)
 def test_prompt_error_warns_about_credits_only_after_authorized_action(self):
  self.app.profile.scenario='auth-prompt'
  self.assertEqual(self.request('/api/kiro/connect','POST','{}')[0],200)
  body=json.dumps({'text':'question','consent':True,'requestId':str(uuid.uuid4())})
  code,data,_=self.request('/api/kiro/prompt','POST',body)
  self.assertEqual(code,502);response=json.loads(data)
  self.assertTrue(response['diagnostic']['modelRequestMayHaveBeenSent'])
  self.assertIn('may have consumed',response['message']);self.assertNotIn('secret',data.decode())
  _,data,_=self.request('/api/kiro/prompt','POST',body,{'Authorization':'Bearer wrong'})
  self.assertNotIn('diagnostic',json.loads(data));self.assertNotIn('may have consumed',data.decode())
 def test_unknown_exception_response_is_sanitized(self):
  with patch.object(self.app,'factory',side_effect=OSError('secret-account-token')):
   code,data,_=self.request('/api/kiro/connect','POST','{}')
  self.assertEqual(code,503);self.assertEqual(json.loads(data)['error'],'private_bridge_error')
  self.assertNotIn('secret-account-token',data.decode())
 def test_wrong_token(self):self.assertEqual(self.request(headers={'Authorization':'Bearer wrong'})[0],401)
 def test_cross_origin(self):self.assertEqual(self.request(headers={'Origin':'https://evil.example'})[0],403)
 def test_dns_rebinding(self):self.assertEqual(self.request(headers={'Host':'evil.example'})[0],403)
 def test_same_site_wrong_context(self):self.assertEqual(self.request(headers={'Sec-Fetch-Site':'same-site'})[0],403)
 def test_unknown_query(self):self.assertEqual(self.request('/api/kiro/status?token=abc')[0],404)
 def test_no_cors_or_cookie(self):
  _,_,headers=self.request();self.assertFalse(any(k.lower() in ('set-cookie','access-control-allow-origin') for k,v in headers))
 def test_arbitrary_rpc_rejected(self):self.assertEqual(self.request('/api/kiro/connect','POST',json.dumps({'method':'anything'}))[0],400)
 def test_duplicate_json_keys(self):self.assertEqual(self.request('/api/kiro/connect','POST','{"x":1,"x":2}')[0],400)
 def test_connect_and_prompt(self):
  self.assertEqual(self.request('/api/kiro/connect','POST','{}')[0],200)
  body=json.dumps({'text':'assembly question','consent':True,'requestId':str(uuid.uuid4())})
  self.assertEqual(self.request('/api/kiro/prompt','POST',body)[0],200)
 def test_private_paths_not_served(self):
  for path in ('/../private_kiro.py','/.connection-token','/api/kiro/../status','/serve_kiro.py'):
   self.assertNotEqual(self.request(path)[0],200)
 def test_origin_exact(self):self.assertEqual(self.request(headers={'Origin':self.server.expected_origin})[0],200)

if __name__=='__main__':unittest.main()
