import {CURTIS_CAT,CurtisCatEncounter} from './curtis-cat-encounter.js';
import {FLOORS,CAT_PORT} from './layout.js';

// Opt-in preview of the real second-visit step. Normal cabin visits use the
// unmodified arrival/departure schedule and never create these controls.
export function createCurtisCatPreview({view,curtis,cat,actor,brain}){
  if(new URLSearchParams(location.search).get('preview')!=='curtis-cat')return null;
  const panel=document.createElement('aside');panel.setAttribute('aria-label','カーティスと猫の場面');
  panel.style.cssText='position:absolute;right:12px;top:64px;z-index:40;background:#152128e8;color:#f4e7ce;padding:12px 16px;border:1px solid #758886;border-radius:8px;font:13px sans-serif;display:grid;gap:10px';
  const status=document.createElement('div');status.textContent='場面を準備中…';
  const rate=document.createElement('select');rate.setAttribute('aria-label','場面の再生速度');
  for(const [label,value]of [['通常速度',1],['ゆっくり見る',.25]]){const option=new Option(label,value);rate.add(option);}
  const replay=document.createElement('button');replay.textContent='もう一度見る';replay.disabled=true;
  panel.append(status,rate,replay);document.getElementById('viewport').append(panel);
  let started=false,failed=false;
  const begin=()=>{
    if(!curtis.ready||!view.startupLighting.done)return;
    started=true;replay.disabled=true;
    brain.openingWake=null;brain.bunkVisit=null;cat.finishBunkWake();
    actor.floor=0;actor.y=FLOORS[0].y;actor.x=510;actor.queue=[];actor.onArrive=null;
    for(const key of Object.keys(brain.needs))brain.needs[key]=95;
    brain.health.nextIncident=Infinity;brain.environment.nextFault=Infinity;brain.state='idle';
    cat.mouseChase?.cancel(cat);
    cat.curtisEncounter=new CurtisCatEncounter();
    Object.assign(cat,{mode:'idle',modeTime:0,remaining:30,pendingMove:null,playHost:null,playRelease:null,restYaw:null,hunger:100});
    Object.assign(cat.motion,{floor:CURTIS_CAT.floor,y:FLOORS[CURTIS_CAT.floor].y,x:700+6.1/.022,z:CAT_PORT.walkZ,
      queue:[],onArrive:null,destination:null,onDestination:null,turn:null,onSofa:false,elevation:0,hop:null,portal:null,heading:-Math.PI/2});
    delete cat.motion.pendingHeading;
    curtis.steps=[];curtis.visits=1;curtis.beginVisit();
    curtis.steps.splice(0,curtis.steps.findIndex(s=>s.kind==='catEncounter'));
    curtis.position={...curtis.step.from};curtis.age=0;curtis.yaw=0;curtis.gait=null;curtis.turn=null;curtis.passOffset=0;curtis.ladderClaim=false;
    view.curtis.root.rotation.y=0;
    view.setMode('manual');view.center.set(5.1,4.25,.8);view.targetCenter.copy(view.center);
    view.viewHeight=view.targetHeight=4.6;view.zoom=view.fitHeight/4.6;
  };
  replay.addEventListener('click',begin);
  void view.prepareCurtis().then(()=>{curtis.ready=true;}).catch(error=>{failed=true;status.textContent='場面を準備できませんでした';console.error(error);});
  const labels={idle:'猫がカーティスに気づく',approach:'カーティスのそばへ',notice:'手を差し出すカーティス',startle:'異変に気づいて怯える',flee:'走って逃げる',watch:'離れた場所から警戒する',done:'場面終了',cancelled:'場面を中断'};
  return {get rate(){return Number(rate.value);},update(){
    if(!started&&!failed)begin();
    if(!started)return;
    const event=cat.curtisEncounter;status.textContent=labels[event.phase];
    if(view.mode==='manual'){
      const escaping=['flee','watch','done'].includes(event.phase)||(event.phase==='startle'&&event.age>.8);
      const x=escaping?CURTIS_CAT.escapeX:(cat.motion.x-700)*.022,width=Math.max(3.2,Math.abs(x-CURTIS_CAT.x)+2.4);
      view.targetCenter.set((x+CURTIS_CAT.x)/2,4.25,.8);
      view.targetHeight=Math.max(3.4,width/(view.width/view.height));
    }
    panel.dataset.curtisCatPhase=event.phase;
    replay.disabled=!['done','cancelled'].includes(event.phase);
  }};
}
