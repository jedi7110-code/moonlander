import {BUNK_BED,BUNK_WAY} from './recline.js';
import {BED_ENTRY_SECONDS,bedEntryMotion} from './bed-entry.js';
import {angleDelta,headingEase,smooth} from './heading.js';
import {planMiloWalk,miloWalkState} from './milo-gait.js';
import {CREW_WALK_SPEED} from './pace.js';
import {CAT_BERTH} from './layout.js';
import {DESCENT,descentPlace} from './lucy-descent.js';

// Going to bed in the berth in the wall, and getting up again. He turns to it, walks up to it from the aisle, turns
// round and sits down on its sill; throws the blanket open, lies down leg by leg and draws the blanket over himself.
// Getting up is the same way back, and he leaves the bed made.
const WALK=planMiloWalk(BUNK_WAY.walkDepth-BUNK_WAY.standingDepth,CREW_WALK_SPEED*.022);
// s of the turn to the wall and of the turn round in front of it, before and after the walk
export const BUNK_TURNS=Object.freeze({face:1.35,round:1.75});
// Lucy, rolled up on him, takes her time to get to her feet.
export const CAT_WAKE_RISE=1.8;
export const BUNK_PHASE_SECONDS={approaching:BUNK_TURNS.face+WALK.duration+BUNK_TURNS.round,sitting:2,settled:.3,unfolding:2,lowering:BED_ENTRY_SECONDS,covering:2.9,closing:1.8,
  waking:3.3,leaving:DESCENT.over,uncovering:2.5,rising:BED_ENTRY_SECONDS,seated:.3,folding:2,standing:1.9,departing:WALK.duration};
// (only with Lucy on him does he wait until she has jumped down)
const BUNK_STAY=2.76;
export const BUNK_PATIENCE=9;
export const BUNK_TRANSITION_DECAY=BUNK_STAY/Object.values(BUNK_PHASE_SECONDS).reduce((sum,seconds)=>sum+seconds,0);
const NEXT={approaching:'sitting',sitting:'settled',settled:'unfolding',unfolding:'lowering',lowering:'covering',covering:'closing',closing:'sleeping',
  waking:'leaving',leaving:'uncovering',uncovering:'rising',rising:'seated',seated:'folding',folding:'standing',standing:'departing',departing:'done'};
// Where he goes on when he is called away meanwhile: each move is finished first.
const CANCELLED={approaching:'departing',sitting:'standing',settled:'standing',unfolding:'folding',lowering:'rising',covering:'uncovering',closing:'waking'};
const LYING=new Set(['covering','closing','sleeping','waking','leaving','uncovering']);
const SEATED=new Set(['settled','unfolding','lowering',...LYING,'rising','seated','folding']);

export class BunkVisit {
  // withCat: Lucy lies on him and jumps down before he throws the blanket off. clear: is the way out into the aisle free?
  constructor({entered=()=>{},exited=()=>{},clear=()=>true,startAsleep=false,sequential=true,withCat=startAsleep}={}){
    this.phase=startAsleep?'sleeping':'approaching';this.age=0;this.entered=entered;this.exited=exited;this.clear=clear;this.waited=0;this.exitRequested=false;
    this.sequential=sequential;this.withCat=withCat;
    this.seconds=sequential?BUNK_PHASE_SECONDS:{...BUNK_PHASE_SECONDS,lowering:3,rising:3};
  }
  requestExit(){
    this.exitRequested=true;
    if(this.phase==='sleeping'){this.phase='waking';this.age=0;}
  }
  update(dt){
    let remaining=Math.max(0,dt);
    while(remaining>0&&this.phase!=='sleeping'&&this.phase!=='done'){
      // (up and standing before the berth, he waits a little while somebody goes by)
      if(this.phase==='departing'&&this.age===0&&this.waited<BUNK_PATIENCE&&!this.clear()){this.waited+=remaining;break;}
      const duration=this.seconds[this.phase],step=Math.min(remaining,duration-this.age);
      this.age+=step;remaining-=step;
      if(this.age<duration-1e-9)break;
      let phase=(this.exitRequested&&CANCELLED[this.phase])||NEXT[this.phase];
      if(phase==='leaving'&&!this.withCat)phase=NEXT.leaving;
      this.phase=phase;this.age=0;
      if(this.phase==='sleeping'){
        if(this.exitRequested){this.phase='waking';}else this.entered();
      }
      if(this.phase==='done')this.exited();
    }
  }
  // On his feet: where he stands, which way he faces, the walk or the turn he is in.
  get walk(){
    const {phase,age}=this,{walkDepth:far,standingDepth:near}=BUNK_WAY,start=this.startYaw??Math.PI/2;
    const going=(from,way,t)=>{const state=miloWalkState(WALK,t);return{depth:from+way*state.x,gait:t>0&&t<WALK.duration?state:null,walkDistance:state.u*WALK.cycle.C};};
    if(phase==='departing')return{yaw:0,...going(near,1,age)};
    if(phase==='done')return{yaw:0,depth:far,gait:null};
    if(phase!=='approaching')return{yaw:0,depth:near,gait:null};
    const t=age-BUNK_TURNS.face,to=angleDelta(start,Math.PI);
    if(t<0){const progress=age/BUNK_TURNS.face;return{yaw:start+to*headingEase(progress),depth:far,gait:null,turn:{from:start,to:start+to,progress}};}
    if(t<WALK.duration)return{yaw:Math.PI,...going(far,-1,t)};
    const progress=Math.min(1,(t-WALK.duration)/BUNK_TURNS.round);
    return{yaw:Math.PI*(1-headingEase(progress)),depth:near,gait:null,turn:progress<1?{from:Math.PI,to:0,progress}:null};
  }
  get pose(){
    const phase=this.phase,u=Math.max(0,Math.min(1,this.age/(this.seconds[phase]??1))),t=smooth(u);
    const recline=phase==='lowering'?t:phase==='rising'?1-t:LYING.has(phase)?1:0;
    const seat=phase==='sitting'?t:phase==='standing'?1-t:SEATED.has(phase)?1:0;
    const entry=phase==='lowering'?u:phase==='rising'?1-u:recline;
    const motion=bedEntryMotion(entry),turn=this.sequential?motion.turn:smooth((recline-.24)/.48);
    const shift=this.sequential?motion.depth:turn,walk=this.walk;
    const depth=(walk.depth+(BUNK_WAY.seatDepth-walk.depth)*seat)*(1-shift)+BUNK_BED.depth*shift;
    // How far his hands are with the blanket, 0..1 each: throwing it open where he sits, drawing it over himself as he lies.
    const opening=phase==='unfolding'?u:phase==='folding'?1-u:null,covering=phase==='covering'?u:phase==='uncovering'?1-u:null;
    return {phase,age:this.age,walk,moving:Boolean(walk.gait)&&seat===0,seat,recline,turn,depth,...(this.sequential?{entry,bedDepth:BUNK_BED.depth}:{}),occupied:seat>0,
      opening,covering,blanket:blanketState(phase,opening,covering),
      asleep:phase==='sleeping'?1:phase==='closing'?t:phase==='waking'?1-t:0,
      // (how far the lamp has been turned up for him: as he comes up to it, and down again as he walks off)
      near:phase==='approaching'?t:phase==='departing'?1-t:phase==='done'?0:1,
      light:phase==='sleeping'?.05:phase==='closing'?1-.95*t:phase==='waking'?.05+.95*t:1};
  }
}
// Lucy on him in the opening, until she stands in front of the berth: how high over its deck and how far in; while she gets
// down, `descent`: what her body goes by. (null: elsewhere)
export const CAT_LANDED=DESCENT.seconds-DESCENT.over;
export function catAtBerth({phase,age}){
  const {y,z}=CAT_BERTH,{from}=DESCENT;
  if(phase==='sleeping')return{y,z};
  // (rolled up she lies higher than where her paws find hold)
  if(phase==='waking'){const up=smooth(age/CAT_WAKE_RISE);return{y:y+(from.y-y)*up,z:z+(from.z-z)*up};}
  if(phase!=='leaving'&&phase!=='uncovering')return null;
  const t=Math.min(DESCENT.seconds,age+(phase==='uncovering'?DESCENT.over:0)),at=descentPlace(t);return{...at,descent:{age:t,...at}};
}
// The blanket goes with the hand that holds it: from TAKEN of the time on, until he lets go at the end.
// 0 the made bed, 1 thrown open, 2 over him.
export const BLANKET_TAKEN=.24;
export const blanketLed=u=>{const t=Math.max(0,Math.min(1,(u-BLANKET_TAKEN)/(1-BLANKET_TAKEN)));return t*t*(3-2*t);};
function blanketState(phase,opening,covering){
  if(opening!==null)return blanketLed(opening);
  if(covering!==null)return 1+blanketLed(covering);
  return ['lowering','rising','seated'].includes(phase)?1:['closing','sleeping','waking','leaving'].includes(phase)?2:0;
}
