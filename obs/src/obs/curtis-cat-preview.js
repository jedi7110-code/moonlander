import {CURTIS_CAT,CurtisCatEncounter} from './curtis-cat-encounter.js';
import {PAIN_DURATION} from './curtis-pain.js';
import {FLOORS,CAT_PORT} from './layout.js';

// Opt-in previews of the visit and the injury gesture. Normal cabin visits use the
// unmodified arrival/departure schedule and never create these controls.
export function createCurtisCatPreview({view,curtis,cat,actor,brain}){
  const preview=new URLSearchParams(location.search).get('preview');
  const outcome=preview==='curtis-disposal'||preview==='curtis-roam';
  const incident=preview==='curtis-infection'||outcome,pain=preview==='curtis-pain';
  if(!incident&&!pain&&preview!=='curtis-cat')return null;
  const panel=document.createElement('aside');panel.setAttribute('aria-label',pain?'カーティスの右腕の痛み':'カーティスと猫の場面');
  panel.style.cssText='position:absolute;right:12px;top:64px;z-index:40;background:#152128e8;color:#f4e7ce;padding:12px 16px;border:1px solid #758886;border-radius:8px;font:13px sans-serif;display:grid;gap:10px';
  const status=document.createElement('div');status.textContent='場面を準備中…';
  const rate=document.createElement('select');rate.setAttribute('aria-label','場面の再生速度');
  for(const [label,value]of [['通常速度',1],['ゆっくり見る',.25]]){const option=new Option(label,value);rate.add(option);}
  const replay=document.createElement('button');replay.textContent='もう一度見る';replay.disabled=true;
  panel.append(status,rate,replay);if(!incident)document.getElementById('viewport').append(panel);
  let started=false,failed=false;
  const begin=()=>{
    if(!curtis.ready||!view.startupLighting.done)return;
    started=true;replay.disabled=true;
    brain.openingWake=null;brain.bunkVisit=null;cat.finishBunkWake();
    actor.floor=incident?CURTIS_CAT.floor:0;actor.y=FLOORS[actor.floor].y;actor.x=incident?700+1.55/.022:510;actor.queue=[];actor.onArrive=null;
    for(const key of Object.keys(brain.needs))brain.needs[key]=95;
    brain.health.nextIncident=Infinity;brain.environment.nextFault=Infinity;brain.state='idle';if(incident||pain)brain.idleDelay=Infinity;
    cat.mouseChase?.cancel(cat);
    cat.curtisEncounter=new CurtisCatEncounter();
    Object.assign(cat,{mode:'idle',modeTime:0,remaining:30,pendingMove:null,playHost:null,playRelease:null,restYaw:null,hunger:100});
    Object.assign(cat.motion,{floor:CURTIS_CAT.floor,y:FLOORS[CURTIS_CAT.floor].y,x:700+6.1/.022,z:CAT_PORT.walkZ,
      queue:[],onArrive:null,destination:null,onDestination:null,turn:null,onSofa:false,elevation:0,hop:null,portal:null,heading:-Math.PI/2});
    delete cat.motion.pendingHeading;
    curtis.steps=[];curtis.visits=1;curtis.beginVisit({catVisit:!pain&&!incident,incident});
    curtis.steps.splice(0,curtis.steps.findIndex(s=>s.kind===(pain||incident?'relax':'catEncounter')));
    curtis.position={...curtis.step.from};curtis.age=0;curtis.yaw=0;curtis.gait=null;curtis.turn=null;curtis.passOffset=0;curtis.ladderClaim=false;
    view.curtis.root.rotation.y=0;
    view.setMode('manual');
    if(outcome){
      curtis.step.gather=false;curtis.step.duration=Infinity;
      const story=view.incident;
      void story.prepare().then(()=>{
        view.incidentScene.previewEnding(preview==='curtis-roam');
      }).catch(error=>console.error('Ending preview failed',error));
      return;
    }
    if(pain){
      curtis.step.painAt=1.2;curtis.step.duration=Infinity;
      cat.motion.x=700-5/.022;
      view.center.set(curtis.position.x,4.18,.05);view.targetCenter.copy(view.center);
      view.viewHeight=view.targetHeight=Math.max(1.96,1.6*view.height/view.width);
      view.zoom=view.fitHeight/view.viewHeight;return;
    }
    view.center.set(incident?4.15:5.1,4.25,.8);view.targetCenter.copy(view.center);
    view.viewHeight=view.targetHeight=incident?Math.max(3.1,6.8*view.height/view.width):4.6;view.zoom=view.fitHeight/view.viewHeight;
  };
  replay.addEventListener('click',begin);
  void view.prepareCurtis().then(()=>{curtis.ready=true;}).catch(error=>{failed=true;status.textContent='場面を準備できませんでした';console.error(error);});
  const labels={idle:'猫がカーティスに気づく',approach:'カーティスのそばへ',notice:'手を差し出すカーティス',startle:'異変に気づいて怯える',flee:'走って逃げる',watch:'離れた場所から警戒する',done:'場面終了',cancelled:'場面を中断'};
  return {get rate(){return Number(rate.value);},update(){
    if(!started&&!failed)begin();
    if(!started||incident)return;
    if(pain){
      const age=curtis.age-curtis.step.painAt;
      replay.disabled=age<PAIN_DURATION;
      status.textContent=age<0?'ラウンジで休憩中':replay.disabled?'右腕の痛みをこらえる':'場面終了';
      return;
    }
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
