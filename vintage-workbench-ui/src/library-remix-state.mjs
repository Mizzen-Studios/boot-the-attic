// Session-only evidence. Runtime start and frame must describe the same compiled
// build, epoch and exact workspace. Learner observations are never machine proof.
export const REMIX_STEPS=Object.freeze(['Run the original','Notice the field','Make one edit','Run your remix','Explain the change','Keep your source']);
export function createLibraryRemixState(){
  let lesson=null,baseline=null,edited=null,observed=false,explanation='',pending=null;
  function start({item,source,epoch=0}){
    if(item.id!=='nes-snek'||source.split(item.change.fromText).length!==2)throw Error('This guided remix needs the pinned SNEK source.');
    lesson={item,source,changed:source.replace(item.change.fromText,item.change.toText),epoch};
    baseline=edited=pending=null;observed=false;explanation='';
  }
  function matches(state,source){return !!lesson&&state.machineId===lesson.item.machineId&&state.source===source&&state.entryFileId==='main'&&state.entryPath==='main.asm';}
  function snapshot(state){
    if(!lesson)return {active:false};
    const original=matches(state,lesson.source),changed=matches(state,lesson.changed),compatible=original||changed;
    const editedCurrent=changed&&edited&&state.buildCurrent&&state.build?.binarySha256===edited.binarySha256&&state.build?.workspaceIdentity===edited.workspaceIdentity;
    let step=!baseline?0:!observed?1:!changed?2:!editedCurrent?3:!explanation?4:!state.savedInBrowser?5:6;
    return {active:true,compatible,original,changed,editedCurrent:!!editedCurrent,step,item:lesson.item,baseline,edited,explanation,observed};
  }
  function observe(type,event,state){
    if(!lesson||!['started','frame'].includes(type))return;
    const build=event.build;
    if(event.machineId!==lesson.item.machineId||event.epoch<=lesson.epoch||event.epoch!==state.epoch||build!==state.build||!state.buildCurrent||build?.kind!=='compiled'||!build.sourceSha256||!build.binarySha256||!build.workspaceIdentity)return;
    const kind=matches(state,lesson.source)&&build.source===lesson.source?'baseline':baseline&&observed&&matches(state,lesson.changed)&&build.source===lesson.changed?'edited':null;
    if(!kind||kind==='edited'&&build.binarySha256===baseline.binarySha256)return;
    if(!pending||pending.build!==build||pending.epoch!==event.epoch)pending={build,epoch:event.epoch,started:false,frame:false,kind};
    pending[type==='started'?'started':'frame']=true;
    if(pending.started&&pending.frame){
      const proof=Object.freeze({sourceSha256:build.sourceSha256,binarySha256:build.binarySha256,workspaceIdentity:build.workspaceIdentity,bytes:build.program.length,epoch:event.epoch});
      if(kind==='baseline')baseline=proof;else edited=proof;
    }
  }
  function notice(state){if(snapshot(state).step===1&&matches(state,lesson.source))observed=true;}
  function explain(value,state){const progress=snapshot(state),text=String(value).trim();if(progress.editedCurrent&&text.length>=20&&text.length<=1500)explanation=text;return !!explanation;}
  function receipt(state){const progress=snapshot(state);if(!progress.editedCurrent||!explanation)throw Error('Run the exact remix and record your explanation first.');const publicProof=proof=>({sourceSha256:proof.sourceSha256,binarySha256:proof.binarySha256,bytes:proof.bytes,runtimeStarted:true,firstFrame:true});return {format:'second-life-library-remix',version:1,game:lesson.item.title,upstream:lesson.item.upstreamURL,revision:lesson.item.upstreamRevision,change:lesson.item.change,baseline:publicProof(baseline),edited:publicProof(edited),learnerObservation:observed,learnerExplanation:explanation,sourceSavedInThisBrowser:!!state.savedInBrowser,note:'Session runtime start and first-frame evidence, not a pixel comparison or gameplay certification. Explanation is self-reported, not graded. Source projects and native cartridges are separate; downloads require checking on disk.'};}
  return Object.freeze({start,snapshot,observe,notice,explain,receipt});
}
