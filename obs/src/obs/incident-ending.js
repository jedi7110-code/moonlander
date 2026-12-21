import {CabinFight,ease} from './curtis-incident.js';
import {combatLane} from './incident-path.js';
import {stairTrip,rightStairTrip} from './stair-trip.js';
import {DECK,FLOORS,EVA_PASSAGE,CABIN_AISLE,CABIN_FLOOR_Y} from './layout.js';
import {EVA_BAY} from './eva.js';
import {feedingFrame,BITES,FEED_END} from './incident-feeding.js';
import {miloWalkState,planMiloWalk} from './milo-gait.js';

export const DISPOSAL_END=29;
export {FEED_END};
const innerTimes=[8.85,12.04],chamberTimes=[13,18.85];
const disposalCues=[
  [3.55,'cutter'],[5.07,'cutter'],[6.55,'pickup'],[7.19,'pickup'],[7.85,'pickup'],
  ...[...innerTimes,...chamberTimes].map(at=>[at,'hatch']),
  [19.86,'vent'],[21.83,'hatch'],[23.06,'impact']
];
const feeding=[[.37,'snarl'],[2.53,'impact'],...BITES.map(at=>[at,'bite']),[10.38,'growl']];

// The original combat snapshot stays frozen at impact. The wanderer owns
// its own clock, targets and stair queue, with no living player to follow.
export class CurtisPatrol extends CabinFight {
  constructor(fight){
    super(fight.guard);
    for(const key of ['time','stride','curtisX','miloX','side','floor','wreckSide','brokenAt','tableSide','tableBrokenAt'])
      this[key]=fight[key];
    this.startX=this.curtisX;this.age=0;this.turn=0;this.feeding=null;
    this.nextCall=15;
  }
  get gap(){return 3;}
  advance(dt,input,sound){
    const last=this.age;
    this.time+=dt;this.age+=dt;
    if(last<FEED_END){
      const t=this.age;
      this.curtisX=this.startX+(this.miloX+this.side*.54-this.startX)*ease(.12,1.94,t);
      this.feeding=feedingFrame(t);
      for(const [at,id] of feeding){
        if(last<at&&t>=at)sound(id,{pitch:.79+at*.032});
      }
      return;
    }
    this.feeding=null;
    if(this.age>=this.nextCall){
      sound('snarl',{pursuit:true,volume:.72});
      this.nextCall+=10+Math.random()*8;
    }
    const route=this.curtisStairs;
    if(route){
      this.followStairs(dt*.64,sound);
      if(!this.curtisStairs){
        this.floor=route.trip.toFloor;this.side=route.trip.side;
        this.returnToBridge=this.floor===1&&route.trip.fromFloor===2&&this.side<0;
      }
      return;
    }
    if(this.turn){
      this.turn+=dt;
      this.turnYaw=-this.side*Math.PI*(.5-ease(.8,2.23,this.turn));
      if(this.turn>=2.62){this.turn=0;this.turnYaw=null;this.side*=-1;}
      return;
    }
    if(this.intercept(dt,sound))return;
    // Only the left tower reaches operations. Turn near the middle
    // of the lounge on the return from storage to visit all three decks.
    const right=this.side<0;
    const turnBack=right&&(this.floor===0||this.returnToBridge);
    const limit=right?(turnBack?4.84:11.9):-11.9;
    const left=(this.curtisX-limit)*this.side;
    if(left>0){
      this.curtisX-=this.side*Math.min(left,dt*(.92+.31*Math.sin(this.age*.66)));
      return;
    }
    if(turnBack){this.returnToBridge=false;this.turn=dt;return;}
    const to=this.floor!==1?1:right?2:0;
    const trip=(right?rightStairTrip:stairTrip)(this.floor,to,combatLane(this.floor,to,-this.side));
    this.queuePursuit(trip);
  }
}

// One push through both bulkheads. Once parked, only Milo backs out.
const push=planMiloWalk(9.69,1.45),retreat=planMiloWalk(2.77,1.53);
export function transportFrame(t){
  const progress=(start,end)=>Math.max(0,Math.min(1,(t-start)/(end-start)));
  const forward=miloWalkState(push,push.duration*progress(9.12,16.55));
  const cartX=5.8+forward.x;
  const grip=1-ease(16.38,16.79,t);
  if(t<16.73)return {cartX,miloX:cartX-1.14,miloZ:EVA_BAY.depth,gait:forward,grip};
  const gait=miloWalkState(retreat,retreat.duration*(1-progress(16.73,19.04)));
  const miloZ=EVA_BAY.depth+(CABIN_AISLE.crewZ-EVA_BAY.depth)*ease(17.91,19.04,t);
  return {cartX,miloX:11.58+gait.x,miloZ,gait,grip};
}

export function disposalFrame(t){
  const slide=(from,to,duration=.83)=>ease(from,from+duration,t)-ease(to,to+duration,t);
  const shot=t<2.94?'farewell':t<6.35?'divide':t<8.84?'seal':t<19.7?'carry':t<25.12?'release':'space';
  const fade=(a,b)=>ease(a,b,t);
  return {shot,inner:slide(...innerTimes),transfer:slide(...chamberTimes),
    plug:fade(21.83,22.92),launch:Math.max(0,t-23.06),
    black:fade(2.46,2.91)-fade(2.95,3.34)+fade(8.28,8.78)-fade(8.85,9.3)+fade(27.56,28.86)};
}

export class IncidentEnding {
  constructor(fight){
    this.age=0;
    this.patrol=fight.life===0?new CurtisPatrol(fight):null;
  }
  step(dt,sound){
    const last=this.age;
    this.age+=dt;
    if(this.patrol){
      const p=this.patrol,route=p.curtisStairs,previous=p.stride;
      p.update(dt,{},sound.play);
      sound.syncPursuit(p,previous,route);
      return;
    }
    for(const [at,id] of disposalCues)if(last<at&&this.age>=at)sound.play(id);
  }
  get done(){return !this.patrol&&this.age>=DISPOSAL_END;}
}

// Start the normal walk at the last visible pose on the suit-room side.
// The cabin's traffic system handles the turn and opens the inner door.
export function resumeCabin(incident,view){
  const {actor,brain,cat,curtis,droid,fight}=incident;
  if(Number.isFinite(fight.brokenAt))droid?.disable();
  const encounter=cat.curtisEncounter;
  if(encounter.active)encounter.finish(cat);
  encounter.story=null;
  curtis.dispose();
  curtis.steps=[];curtis.due=Infinity;
  const floor=DECK.OPERATIONS,{miloX,miloZ}=transportFrame(DISPOSAL_END);
  const yaw=Math.PI/2;
  Object.assign(actor,{floor,y:FLOORS[floor].y,x:700+miloX/.022,facing:1,
    queue:[],onArrive:null,gait:null,turn:null,viewYaw:yaw,waitingForVisitor:false});
  Object.assign(brain,{cur:null,actStation:null,state:'goingTo',actKey:'going'});
  actor.goTo({floor,x:EVA_PASSAGE.x-62},()=>brain._toIdle());
  incident.active=false;
  incident.fight=null;

  // The regular view was still following the pre-fight lounge position
  // behind the film. Reframe under black before removing the overlay.
  const {milo}=view;
  milo.position.set(miloX,CABIN_FLOOR_Y[floor],miloZ);
  milo.rotation.set(0,yaw,0);
  // The blend cache contains the lounge pose sampled behind the movie.
  // Its world-space offset would drag Milo across decks on the first frame.
  view.miloPoseBlend.reset();
  milo.userData.turnRootPosition=milo.position.clone();
  view.setMode('milo');
  view.center.copy(milo.position);view.center.y+=.9;
  view.targetCenter.copy(view.center);view.viewHeight=view.targetHeight;
}
