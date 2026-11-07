"""One bounded, free-only, text-only Kiro authorship request for new GB homebrew."""
from pathlib import Path
import hashlib,json,sys,tempfile
ROOT=Path(__file__).resolve().parent
sys.path.insert(0,str(ROOT.parent/'kiroween-acp-bridge'))
import kiro_development_run as dev
from workbench_policy import free_credit_gate
# Existing authorized account only. Credentials remain outside source checkout.
dev.PRIVATE=ROOT.parents[1]/'kiro-private'
EVIDENCE=ROOT/'artifacts/kiro-nes-authorship'
PROMPT='Write a complete original Nintendo NES NROM homebrew in ca65 assembly for the new private SECOND LIFE browser-local project. Full genuine ca65/ld65 WASM assembles and links it, then authentic JSNES emulates it on the browser device. Reply source text only, no markdown fences, no JSON, no prose after code. No tools, browsing, commands or external files. Maximum 300 lines. All artwork and code must be original, MIT-licensed for this project; no commercial game assets, ROM blobs or third-party source. Include that authorship/licensing comment.\nCreate Lantern Patrol: a cute small lantern/ghost sprite on an original patterned night garden background. D-pad moves; A pressed edge toggles background palette. A second stationary sparkle sprite is optional. Define beginner-editable constants START_X=112, START_Y=112, PALETTE_NORMAL=$21, PALETTE_ALTERNATE=$16. All pixels should be understandable original 8x8 .byte tile definitions, no copied sprite. Clamp moving sprite X and Y so it stays safely inside the screen. Z on keyboard maps A in the browser. Sound is muted; do not depend on audio.\nAssembler/linker contract: .segment "HEADER" exactly 16 bytes: .byte $4e,$45,$53,$1a,2,1,1,0,0,0,0,0,0,0,0,0. This means 32 KiB PRG,8 KiB CHR,mapper0,vertical mirroring. .segment "ZEROPAGE" variables at $0000. .segment "BSS" starts $0200; reserve exactly 256 bytes for OAM via .align 256 only if safe, then other RAM. .segment "CODE" and optional "RODATA" map $8000-$FFF9. .segment "VECTORS" exactly .word NMI,Reset,IRQ at $FFFA. .segment "CHARS" exactly 8192 bytes, use a label at start and .res 8192-(*-start),0 to pad. No includes/incbin/external files, no target-specific library; standard ca65 .proc/.endproc or labels, .byte/.res/.repeat. Use only authentic 6502 instructions. NROM with no SRAM.\nHardware correctness: set stack/SEI/CLD; disable rendering and NMI initially, APU frame IRQ/DMC IRQ off; wait for two VBlanks, clear RAM safely without stomping active return stack; fill CPU OAM shadow with $FF so unused sprites hidden. Initialize PPU palettes, pattern nametable plus attribute table with rendering off. Clear latch with PPUSTATUS before VRAM address writes, set nametable base/scroll correctly. Sprite tile data and background tile data in CHR, PPUCTRL must choose correct pattern tables. Enable rendering and NMI only after initialization. NMI saves/restores A/X/Y, OAM DMA from $0200, applies palette changes only during VBlank, resets PPU scroll/latch, increments frame flag, RTI. Main loop waits for frame change; no nested NMI or interrupt-dependent deadlock. Joypad $4016 active-high read bits in hardware serial order A,B,Select,Start,Up,Down,Left,Right, correctly preserved; one palette toggle per A press. No obvious branch-range issues; use JMP for long loops. Source should assemble under modern ca65 and link using above segment mapping. We will test and adapt it with all original response hashes preserved. This is a new-project brief only; no private user files are supplied.'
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
    write('source-manifest.json',{'sourceFiles':[],'promptSha256':hashlib.sha256(PROMPT.encode()).hexdigest(),'purpose':'Original new NES homebrew source, text only'})
    receipt={'engine':'Kiro CLI v3','modelRequests':0,'automaticToolApprovals':0,'publicDeployment':False}
    session=None
    try:
        with tempfile.TemporaryDirectory(prefix='second-life-nes-author-') as empty:
            session=dev.DevSession(empty)
            init=session.request('initialize',{'protocolVersion':1,'clientCapabilities':{},'clientInfo':{'name':'second-life-nes-author','version':'0.1.0'}})
            if init.get('protocolVersion')!=1:raise RuntimeError('Protocol mismatch')
            before=session.usage();receipt['freeCreditsBefore']=balance(before);write('credits-before.json',before)
            session.session_id=session.request('session/new',{'cwd':empty,'mcpServers':[]})['sessionId']
            for config,value in [('autopilot','off'),('memoryReflection','off'),('contentCollection','disabled')]:
                result=session.request('session/set_config_option',{'sessionId':session.session_id,'configId':config,'value':value})
                if {x.get('id'):x.get('currentValue') for x in result.get('configOptions',[])}.get(config)!=value:raise RuntimeError('Session restriction unconfirmed')
            receipt['sessionConfiguration']={'autopilot':'off','memoryReflection':'off','contentCollection':'disabled'}
            print('Free-only balance and restricted session verified; one original NES sample request starting.',flush=True)
            receipt['modelRequests']=1
            response=session.request('session/prompt',{'sessionId':session.session_id,'prompt':[{'type':'text','text':PROMPT}]},timeout=240)
            raw=''.join(session.text);write('response.asm',raw)
            receipt['responseSha256']=hashlib.sha256(raw.encode()).hexdigest();receipt['stopReason']=response.get('stopReason')
            # Capture accounting regardless of later artifact validation problems.
            after=session.usage();write('credits-after.json',after);receipt['freeCreditsAfter']=balance(after)
            receipt['observedCreditDelta']=round(receipt['freeCreditsBefore']-receipt['freeCreditsAfter'],4);receipt['usageReportingMayLag']=True
            if not raw or len(raw.encode())>32000 or '```' in raw:raise RuntimeError('Unexpected response form; preserve and inspect manually.')
            path=ROOT/'src/examples/lantern-patrol.asm'
            with path.open('x') as f:f.write(raw)
            receipt['authoredFiles']={'src/examples/lantern-patrol.asm':receipt['responseSha256']}
    except Exception as e:
        receipt['error']=str(e);raise
    finally:
        if session:
            receipt['toolRequestsCancelled']=session.tool_requests;receipt['toolEvents']=session.tool_events;session.close()
        write('receipt.json',receipt);print(json.dumps(receipt,indent=2),flush=True)
if __name__=='__main__':main()
