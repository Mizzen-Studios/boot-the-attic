"""One bounded, free-only, text-only Kiro authorship request for new GB homebrew."""
from pathlib import Path
import hashlib,json,sys,tempfile
ROOT=Path(__file__).resolve().parent
sys.path.insert(0,str(ROOT.parent/'kiroween-acp-bridge'))
import kiro_development_run as dev
from workbench_policy import free_credit_gate
# Existing authorized account only. Credentials remain outside source checkout.
dev.PRIVATE=ROOT.parents[1]/'kiro-private'
EVIDENCE=ROOT/'artifacts/kiro-gameboy-authorship'
PROMPT='''Write a complete original Game Boy DMG homebrew demonstration in modern RGBDS assembly. This new private SECOND LIFE project uses RGBDS WebAssembly and binjgb MIT WebAssembly entirely in a browser. No tools, browsing, command execution, or files: reply code text only, without markdown fences or a JSON wrapper. Maximum 180 lines. The deliverable will be saved as ghost-garden.asm, built with rgbasm, rgblink, rgbfix -v -p 0, then run in the authentic emulator. The emulator may skip the boot ROM; rely on explicit initialization.
Create a charming minimal pixel ghost on a patterned background, all tile graphics defined as original DB bytes in source. Use one visible 8x8 hardware sprite tile, four direction keys to move, and A to change the background palette. Include clear comments for beginners and editable named constants START_X, START_Y, PALETTE_NORMAL and PALETTE_ALTERNATE. No include files, commercial assets, copied game code, ROM/BIOS blobs, macros from external projects, or external library. Use SECTION header ROM0[$100], nop/jp Start and pad header to $150 with ds $150 - @,0. Define all needed registers as constants or literal ldh offsets. ROM-only 32K, no MBC/SRAM. Set stack, disable interrupts, safely disable LCD while initializing VRAM, clear background tile map and OAM, copy original background/ghost tiles into VRAM, set BGP/OBP0 and LCDC correctly for unsigned tile data/sprites/bg. Update OAM only during VBlank; avoid duplicate rapid frame steps and clamp coordinates to keep sprite on screen. Correct active-low P1 selection for D-pad and A; restore joypad selection afterwards. No interrupt-dependent HALT loop unless interrupts are fully initialized. Entire program must build cleanly in current RGBDS. Preserve registers needed by copy/fill loops. Do not generate machine-code bytes as a substitute for real source assembly. Include a header comment saying it is original Kiro-authored demo source for SECOND LIFE, MIT-licensed for this project, no third-party game assets. We will test and adapt it, preserving original response hashes. This is a scoped new-project brief only; no existing private user files are supplied.'''
def write(name,value):
    with (EVIDENCE/name).open('x') as f:f.write(value if isinstance(value,str) else json.dumps(value,indent=2))
def balance(usage):
    result=free_credit_gate(usage)
    if not result.allowed:raise RuntimeError('Free-only gate denied: '+result.reason)
    return result.remaining_free_credits

def main():
    dev.reject_historical_execution()
    EVIDENCE.mkdir(parents=True,exist_ok=True)
    if (EVIDENCE/'request.txt').exists():raise RuntimeError('Prior request exists; inspect outcome instead of repeating.')
    write('request.txt',PROMPT)
    write('source-manifest.json',{'sourceFiles':[],'promptSha256':hashlib.sha256(PROMPT.encode()).hexdigest(),'purpose':'Original new Game Boy homebrew source, text only'})
    receipt={'engine':'Kiro CLI v3','modelRequests':0,'automaticToolApprovals':0,'publicDeployment':False}
    session=None
    try:
        with tempfile.TemporaryDirectory(prefix='second-life-gb-author-') as empty:
            session=dev.DevSession(empty)
            init=session.request('initialize',{'protocolVersion':1,'clientCapabilities':{},'clientInfo':{'name':'second-life-gb-author','version':'0.1.0'}})
            if init.get('protocolVersion')!=1:raise RuntimeError('Protocol mismatch')
            before=session.usage();receipt['freeCreditsBefore']=balance(before);write('credits-before.json',before)
            session.session_id=session.request('session/new',{'cwd':empty,'mcpServers':[]})['sessionId']
            for config,value in [('autopilot','off'),('memoryReflection','off'),('contentCollection','disabled')]:
                result=session.request('session/set_config_option',{'sessionId':session.session_id,'configId':config,'value':value})
                if {x.get('id'):x.get('currentValue') for x in result.get('configOptions',[])}.get(config)!=value:raise RuntimeError('Session restriction unconfirmed')
            receipt['sessionConfiguration']={'autopilot':'off','memoryReflection':'off','contentCollection':'disabled'}
            print('Free-only balance and restricted session verified; one original GB sample request starting.',flush=True)
            receipt['modelRequests']=1
            response=session.request('session/prompt',{'sessionId':session.session_id,'prompt':[{'type':'text','text':PROMPT}]},timeout=240)
            raw=''.join(session.text);write('response.asm',raw)
            receipt['responseSha256']=hashlib.sha256(raw.encode()).hexdigest();receipt['stopReason']=response.get('stopReason')
            # Capture accounting regardless of later artifact validation problems.
            after=session.usage();write('credits-after.json',after);receipt['freeCreditsAfter']=balance(after)
            receipt['observedCreditDelta']=round(receipt['freeCreditsBefore']-receipt['freeCreditsAfter'],4);receipt['usageReportingMayLag']=True
            if not raw or len(raw.encode())>22000 or '```' in raw:raise RuntimeError('Unexpected response form; preserve and inspect manually.')
            path=ROOT/'src/examples/ghost-garden.asm'
            with path.open('x') as f:f.write(raw)
            receipt['authoredFiles']={'src/examples/ghost-garden.asm':receipt['responseSha256']}
    except Exception as e:
        receipt['error']=str(e);raise
    finally:
        if session:
            receipt['toolRequestsCancelled']=session.tool_requests;receipt['toolEvents']=session.tool_events;session.close()
        write('receipt.json',receipt);print(json.dumps(receipt,indent=2),flush=True)
if __name__=='__main__':main()
