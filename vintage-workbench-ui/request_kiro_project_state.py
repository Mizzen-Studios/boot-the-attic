"""One explicit private text-only development request for the new disk state module."""
from pathlib import Path
import hashlib,json,os,sys,tempfile
ROOT=Path(__file__).resolve().parent
sys.path.insert(0,str(ROOT.parent/'kiroween-acp-bridge'))
import kiro_development_run as dev
from workbench_policy import free_credit_gate
# The authorized account environment is outside the source checkout; never bundle it.
dev.PRIVATE=ROOT.parents[1]/'kiro-private'
EVIDENCE=ROOT/'artifacts/kiro-disk-authorship'
PROMPT='''Author a pure JavaScript ES module for a new private vintage-computer 3D workbench. No tools, browsing, files, or command execution; reply text only. Output ONLY JSON {"files":[{"path":"project-state.js","content":"..."}],"summary":"..."}. Write complete dependency-free code, maximum 14 KB. This module handles source-project documents only, NOT real floppy disk images/emulator snapshots. Use immutable snapshots to avoid async save races. Export createProject(machineId, source) and ProjectStore class. Machine ids exactly dos,c64,atari. Shape {format:'second-life-project',version:1,machineId,source,input:'A',name:'Untitled',savedAt:null}; validate exact schema, max UTF-8 source 32768 bytes, printable ASCII source incl tabs/newline, input exactly one printable ASCII, name 1-80 trimmed characters, savedAt null or valid ISO timestamp string. Export parseProject(text), serializeProject(project) with strict invalid/extra key rejection. Export ProjectStore(initialProject) with current snapshot getter, dirty getter based source/input/name/machine vs last saved snapshot; edit({source?,input?,name?}) validates, markSaved(snapshot) marks saved baseline only if current content still matches snapshot, otherwise preserve dirty; replace(project) validates and establishes loaded clean baseline. snapshot getter returns clone so no mutation leaks. No storage, network, DOM, dates auto-generated, filesystem calls or model calls. Fresh project clean until edited. No permissive silent defaults for imported JSON. createProject may supply shape defaults. Include concise module comments and exports. Your code will be tested/adapted, with original hashes preserved. This is the scoped new-project brief only, no existing private user files. Important avoid marking newer edits saved if an older save finishes later.'''
def save(name,value):
    with (EVIDENCE/name).open('x') as f:f.write(value if isinstance(value,str) else json.dumps(value,indent=2))
def gate(usage):
    d=free_credit_gate(usage)
    if not d.allowed:raise RuntimeError('Free-only gate denied: '+d.reason)
    return d.remaining_free_credits

def main():
    dev.reject_historical_execution()
    EVIDENCE.mkdir(parents=True,exist_ok=True)
    if (EVIDENCE/'request.txt').exists():raise RuntimeError('Prior request exists; inspect outcome rather than repeat.')
    save('request.txt',PROMPT)
    save('source-manifest.json',{'sourceFiles':[],'promptSha256':hashlib.sha256(PROMPT.encode()).hexdigest(),'purpose':'New source-project state module; text only'})
    receipt={'engine':'Kiro CLI v3','modelRequests':0,'automaticToolApprovals':0,'publicDeployment':False}
    session=None
    try:
        with tempfile.TemporaryDirectory(prefix='kiro-disk-author-') as empty:
            session=dev.DevSession(empty)
            init=session.request('initialize',{'protocolVersion':1,'clientCapabilities':{},'clientInfo':{'name':'second-life-disk-author','version':'0.1.0'}})
            if init.get('protocolVersion')!=1:raise RuntimeError('Protocol mismatch')
            before=session.usage();receipt['freeCreditsBefore']=gate(before);save('credits-before.json',before)
            session.session_id=session.request('session/new',{'cwd':empty,'mcpServers':[]})['sessionId']
            for config,value in [('autopilot','off'),('memoryReflection','off'),('contentCollection','disabled')]:
                result=session.request('session/set_config_option',{'sessionId':session.session_id,'configId':config,'value':value})
                if {x.get('id'):x.get('currentValue') for x in result.get('configOptions',[])}.get(config)!=value:raise RuntimeError('Session restriction unconfirmed')
            receipt['sessionConfiguration']={'autopilot':'off','memoryReflection':'off','contentCollection':'disabled'}
            print('Free-only balance and restricted session verified. One bounded project-state authorship request starting.',flush=True)
            receipt['modelRequests']=1
            response=session.request('session/prompt',{'sessionId':session.session_id,'prompt':[{'type':'text','text':PROMPT}]},timeout=240)
            raw=''.join(session.text);save('response.txt',raw)
            payload=json.loads(raw);files=payload.get('files')
            if not isinstance(files,list) or len(files)!=1 or files[0].get('path')!='project-state.js' or not isinstance(files[0].get('content'),str) or len(files[0]['content'])>30000:raise RuntimeError('Invalid output')
            save('response.json',payload)
            path=ROOT/'src/project-state.js'
            with path.open('x') as f:f.write(files[0]['content'])
            receipt['authoredFiles']={'src/project-state.js':hashlib.sha256(files[0]['content'].encode()).hexdigest()}
            receipt['stopReason']=response.get('stopReason')
            after=session.usage();save('credits-after.json',after);receipt['freeCreditsAfter']=gate(after)
            receipt['observedCreditDelta']=round(receipt['freeCreditsBefore']-receipt['freeCreditsAfter'],4);receipt['usageReportingMayLag']=True
    except Exception as e:
        receipt['error']=str(e);raise
    finally:
        if session:
            receipt['toolRequestsCancelled']=session.tool_requests;receipt['toolEvents']=session.tool_events;session.close()
        save('receipt.json',receipt);print(json.dumps(receipt,indent=2),flush=True)
if __name__=='__main__':main()
