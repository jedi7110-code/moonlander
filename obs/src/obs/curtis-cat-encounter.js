import {CAT_PORT,DECK} from './layout.js';
import {CabinStairs} from './stair-traffic.js';
import {createCatTurn} from './cat-turn.js';
import {RUN_SPEED} from './lucy-run-motion.js';

// Away from the ladder landing and the lounge table. Lucy keeps her own lane;
// the 68 cm gap leaves room for her head and Curtis's lowered hand.
export const CURTIS_CAT={floor:DECK.HABITATION,x:4.1,z:1.52,escapeX:-2.0,wait:240,firstChance:.6,chance:.8,radius:3};
// Between the supply hatch ledge (ends at 10.155) and the netted pallet (starts at 10.995).
export const LUCY_REFUGE={floor:DECK.LIFE_SUPPORT,x:10.575,z:-.55};
const pixels=x=>700+x/.022;
const smooth=(a,b,x)=>{const u=Math.max(0,Math.min(1,(x-a)/(b-a)));return u*u*(3-2*u);};

export class CurtisCatEncounter {
  constructor(){this.phase='idle';this.age=0;this.requested=false;this.active=false;this.completed=false;this.speed=0;this.distance=0;}
  get fear(){
    if(this.phase==='startle')return smooth(0,.22,this.age);
    if(this.phase==='flee')return 1-smooth(0,.7,this.age);
    if(this.phase==='watch')return .3*(1-smooth(2,4,this.age));
    return 0;
  }
  get reach(){
    if(this.phase==='notice')return smooth(.15,1.1,this.age)*(this.calm?1-smooth(1.4,2.3,this.age):1);
    if(this.phase==='startle')return 1-.65*smooth(.25,1.4,this.age);
    if(this.phase==='flee')return .35*(1-smooth(0,.6,this.age));
    return 0;
  }
  get run(){return this.active&&this.phase==='flee'?{distance:this.distance,speed:this.speed}:null;}
  stage(phase,cat){
    this.phase=phase;this.age=0;cat.modeTime=0;cat.remaining=0;
    cat.mode={approach:'curtisApproach',notice:'curtisNotice',startle:'curtisFear',flee:'curtisFlee',watch:'curtisWatch',hide:'prone'}[phase];
  }
  available(curtis){
    if(!curtis?.active)return false;
    if(this.story?.gathering)return this.story.curtis===curtis&&this.story.inviteLucy;
    return (curtis.visits>=2&&curtis.step?.kind==='catEncounter')||(this.story?.active&&curtis.step?.kind==='incident');
  }
  begin(cat,curtis){
    if(!this.available(curtis)){this.requested=false;return;}
    this.active=true;this.curtis=curtis;this.step=curtis.step;curtis.catEncounter=this;
    this.walkSpeed=cat.motion.walkSpeed;this.elapsed=0;this.distance=0;this.speed=0;
    cat.playHost=null;cat.restYaw=null;cat.pendingMove=null;
    this.stage('approach',cat);
    cat.motion.goTo({floor:CURTIS_CAT.floor,x:pixels(CURTIS_CAT.x),z:CAT_PORT.walkZ},()=>{
      if(!this.active)return;
      this.stage('notice',cat);
      const seat=curtis.trafficPosition;
      cat.motion.face(Math.atan2(seat.x-CURTIS_CAT.x,seat.z-cat.motion.z));
    });
  }
  fleeToStorage(cat){
    const m=cat.motion;
    // The household agents are paused. Use the left tower without the frozen
    // traffic reservations, then give the live traffic controller back.
    this.cabinStairs=m.stairs;
    m.stairs=new CabinStairs({right:false});
    m.goTo({...LUCY_REFUGE,x:pixels(LUCY_REFUGE.x)},()=>{
      m.stairs=this.cabinStairs;delete this.cabinStairs;
      m.walkSpeed=this.walkSpeed;this.speed=0;
      this.stage('hide',cat);cat.remaining=Infinity;
      m.turn=createCatTurn(m.heading??Math.PI,-.68,{duration:.81});
    });
  }
  finish(cat,{cancelled=false}={}){
    const m=cat.motion;
    if('cabinStairs' in this&&!m.onStairs){m.stairs=this.cabinStairs;delete this.cabinStairs;}
    this.active=false;this.requested=false;this.completed=!cancelled;this.phase=cancelled?'cancelled':'done';this.speed=0;
    m.walkSpeed=this.walkSpeed??m.walkSpeed;
    if(this.curtis){
      this.curtis.catEncounter=null;
      if(this.step.kind==='catEncounter'&&this.curtis.step===this.step)this.step.duration=this.curtis.age;
    }
    // goTo preserves an occupied stair trip/jump. Cancellation never drops Lucy
    // between decks or discards a crossing that is already in progress.
    if(cancelled){m.goTo({floor:m.floor,x:m.x,stay:true},()=>cat.rest('look',6));cat.mode='walk';}
    else cat.rest('look',6);
    if(this.feedAfter){this.feedAfter=false;cat.fetch();}
  }
  update(dt,cat,actor,droid){
    if(!(dt>0))return this.active;
    const c=cat.motion.visitor,m=cat.motion;
    if(!this.active){
      if(this.available(c)&&this.visit!==c.visits){
        this.visit=c.visits;this.completed=false;this.calm=false;this.phase='idle';this.age=0;
      }
      if(this.completed||!this.available(c)){
        if(cat.pendingMove?.kind==='curtis')cat.pendingMove=null;
        this.requested=false;
        if(this.feedAfter){this.feedAfter=false;cat.fetch();}
        return false;
      }
      if(this.requested)return false;
      // Finish sleep/play releases, jumps, passages and stair trips normally.
      if(cat.bunkWake||cat.pendingMove||(!this.story&&m.busy)||m.hop||m.portal||m.turn||(!this.story&&(cat.playHost||cat.mode==='fetch')))return false;
      if(cat.mode==='fetch')this.feedAfter=true;
      this.requested=true;
      cat.depart(()=>this.begin(cat,c),'curtis');
      return this.active;
    }
    if(!this.available(c)||(!this.story&&c.step!==this.step)){this.finish(cat,{cancelled:true});return true;}
    if(this.phase==='hide'){
      if(m.turn)m.update(dt);
      // Drop low quickly, then keep the approved eyes-open prone pose.
      else{this.age+=dt;cat.modeTime=Math.min(4,this.age*3);}
      return true;
    }
    // Existing mice keep moving while Lucy pays attention to Curtis.
    cat.mouseChase?.update(dt,cat);
    this.elapsed+=dt;
    if(!this.story?.active&&this.elapsed>CURTIS_CAT.wait-10){this.finish(cat,{cancelled:true});return true;}
    // An authored turn must finish before the sniff/startle clocks advance.
    if(!m.turn&&!(this.phase==='notice'&&this.story&&!this.story.active)){this.age+=dt;cat.modeTime+=dt;}
    if(this.phase==='notice'&&!m.turn){
      if(this.calm){
        if(this.age>=2.3){this.finish(cat);return true;}
      }else if(this.age>=(this.story?4.52:1.5))this.stage('startle',cat);
    }
    if(this.phase==='startle'&&this.age>=(this.story?.active?1.06:1.65)){
      this.stage('flee',cat);
      m.turn=createCatTurn(m.heading??Math.PI,-Math.PI/2,{duration:.65});
      delete m.pendingHeading;
      if(this.story)this.fleeToStorage(cat);
      else m.goTo({floor:CURTIS_CAT.floor,x:pixels(CURTIS_CAT.escapeX),z:CAT_PORT.walkZ},()=>{
        if(!this.active)return;
        this.speed=0;m.walkSpeed=this.walkSpeed;this.stage('watch',cat);m.face(Math.PI/2);
      });
    }
    if(this.phase==='flee'){
      const segment=m.queue[0];
      const steps=segment?.type==='stairs',tuck=segment?.type==='depth';
      const left=tuck?Math.abs(m.z-segment.z):Math.abs(m.x-(segment?.x??m.x))*.022;
      if(this.story&&m.floor===CURTIS_CAT.floor)m.stairs.update(dt);
      this.speed=m.turn?0:steps?RUN_SPEED/1.25:Math.min(tuck?1.45:RUN_SPEED,this.speed+4.8*dt,Math.sqrt(2*4.2*left));
      m.walkSpeed=Math.max(.02,this.speed)/.022;
    }else if(this.phase==='approach'&&this.story)m.walkSpeed=1.05/.022;
    else m.walkSpeed=this.walkSpeed;
    const before={x:m.x,z:m.z};
    m.update(dt,actor,droid);
    const travel=Math.hypot((m.x-before.x)*.022,m.z-before.z);
    this.distance+=travel;
    if(this.phase==='flee'){
      this.speed=m.onStairs?RUN_SPEED:travel/dt;
      if(this.story&&m.turn&&m.floor===LUCY_REFUGE.floor)m.turn.duration=Math.min(m.turn.duration,.57);
    }
    if(this.phase==='watch'&&!m.turn&&this.age>=4)this.finish(cat);
    return true;
  }
}
