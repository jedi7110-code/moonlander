import {CabinFight,ease} from './curtis-incident.js';
import {combatLane} from './incident-path.js';
import {stairTrip,rightStairTrip} from './stair-trip.js';
import {DECK,FLOORS,EVA_PASSAGE,CABIN_AISLE,CABIN_FLOOR_Y} from './layout.js';
import {EVA_BAY} from './eva.js';
import {feedingFrame,BITES,FEED_END} from './incident-feeding.js';
import {miloWalkState,planMiloWalk} from './milo-gait.js';
import {MOURNING,OVER_HIM} from './incident-lines.js';
import {SET_DOWN} from './incident-mourning.js';

export const DISPOSAL_END=32.4;
export {FEED_END};
const innerTimes=[8.85,12.04],chamberTimes=[13,18.85];
// Lowered onto the trolley [from, to]: the last two centimetres each falls by itself, and its lamp comes on when it is locked.
// The first is on it when the picture comes up.
export const LOADED=[null,[2.6,4.24],[4.95,6.42]],LOCKED=[0,4.72,7.35];
const disposalCues=[
  [SET_DOWN-MOURNING,'pickup',{volume:.5,pitch:.8}],
  ...LOADED.slice(1).map(([,to])=>[to,'load']),...LOCKED.slice(1).map(at=>[at-.135,'lock']), // (the clamps go home as the lamp comes on)
  ...[...innerTimes,...chamberTimes].map(at=>[at,'hatch']),
  [19.86,'vent'] // (the last that is heard out there: with the air gone, the outer door and the capsules make no sound)
].sort(([a],[b])=>a-b);
// The film shot by shot, each from its moment on, straight cuts between: over Curtis first, then from the dark.
// (where the camera stands: incident-disposal.js)
const over=(id,seconds)=>OVER_HIM[id]+seconds-MOURNING;
export const SHOTS=[
  [-Infinity,'over'],[over('moon',2.2),'claw'],[over('infected',-.7),'face'],[over('leave',2.5),'below'],[over('fit',-.5),'above'],
  [2.93,'stack'],[5.15,'lowered'],[7,'lamps'],
  [8.84,'reveal'],[10.9,'beside'],[13.15,'behind'],[15.6,'chamber'],
  [19.7,'vented'],[21.83,'open'],[23.95,'outside'],[25.7,'window'],[28.5,'adrift']
];
const PARTS={over:'farewell',claw:'farewell',face:'farewell',below:'farewell',above:'farewell',stack:'load',lowered:'load',lamps:'load',
  reveal:'push',beside:'push',behind:'push',chamber:'push',vented:'release',open:'release',outside:'release',window:'release',adrift:'release'};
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
  const [cut,shot]=SHOTS.findLast(([from])=>t>=from);
  const fade=(a,b)=>ease(a,b,t);
  // How far above its place each capsule still is (m).
  const above=LOADED.map(times=>times?.40*(1-fade(times[0],times[1]-.16))+.020*(1-Math.max(0,Math.min(1,(t-times[1]+.065)/.065))**2):0);
  return {shot,part:PARTS[shot],since:t-cut,above,inner:slide(...innerTimes),transfer:slide(...chamberTimes),
    plug:fade(21.83,22.92),launch:Math.max(0,t-23.06),
    black:fade(2.46,2.91)-fade(2.95,3.7)+fade(30.7,32.1)};
}

export class IncidentEnding {
  constructor(fight){
    this.patrol=fight.life===0?new CurtisPatrol(fight):null;
    this.age=this.patrol?0:-MOURNING; // (first he speaks: incident-mourning.js)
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
    for(const [at,id,how] of disposalCues)if(last<at&&this.age>=at)sound.play(id,how);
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
