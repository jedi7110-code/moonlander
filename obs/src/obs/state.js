import {FLOORS,LADDER_X,LADDER_WAY,getStation,CAT_BERTH,CAT_PORT,CAT_BOWL,CAT_SOFA,LOUNGE_SEAT,CABIN_AISLE} from './layout.js';
import {CAT_RISE_TIME,restRemaining} from './cat-rest.js';
import {CABIN_PACE,CREW_WALK_SPEED,LADDER_PACE,LADDER_LANDING,LADDER_ENTRY} from './pace.js';
import {createCatTurn,sampleCatTurn,angleDelta} from './cat-turn.js';
import {APPROVED_RESTS,approvedRestRelease} from './cat-approved-rest.js';
import {BUNK_PHASE_SECONDS,CAT_LANDED,CAT_WAKE_RISE} from './bunk-visit.js';
import {SOFA_DESCENT,sofaDescentPlace} from './lucy-descent.js';
import {actorWalkway,inConsolePassage,CONSOLE_PASSAGE,LOUNGE_TABLE_PASSAGE,STAIR_LEAD,leadAlong} from './cabin-walkway.js';
import {worldActor,nextActor,CAT_CLEARANCE,CREW_CLEARANCE} from './curtis-traffic.js';
import {CurtisCatEncounter} from './curtis-cat-encounter.js';
import {CabinMouseChase} from './mouse-chase.js';
import {humanTripDistance,humanTripStride} from './human-stair-gait.js';
import {MiloWalker,turnsFirst} from './milo-gait.js';
import {laneAhead,laneFacing} from './lane-walk.js';
import {miloWalkData} from './mocap-walk.js';
import {smooth,turnSeconds} from './heading.js';
import {STAIR_TRAFFIC} from './stair-traffic.js';
import {crewLadderPath,climbAhead} from './ladder-traffic.js';

const toPx=x=>x/.022+700,toPxY=y=>870-y/.016;

export const CAT_WALK_SPEED=18;
const CAT_FREE_REST_MODES=new Set(['look','groom','sleep','stretch','prone']);
// px: where she rests on the sofa, as far along it as she goes: midway between the two places where Milo sits, so that she
// touches him in neither, whichever way she lies; m: nearer than this to where he sits she is in his place
const SOFA_FAR=1054;
export const SOFA_ROOM=.5;
// m: how far out from the backrest she is drawn at the far end, more than at the edge where she gets up and down: she drifts out as
// she walks along there, and has room behind her whichever way she turns. And the ways she lies down on the sofa (eighths of a
// turn, 0: looking out): asleep along the backrest, not with her head or her legs in it; stretched out, and at the edge, not with her
// back to it.
const SOFA_OUT=.08,SOFA_WAYS={far:{sleep:[2,6],stretch:[1,2,3,4,5,6,7],prone:[1,2,3,4,5,6,7]},edge:{sleep:[2],any:[2,3,5,6]}};
// What her tail keeps clear of there (lucy-ginger-motion.js), each a plane: the way out of it across the ship, up and out into the
// cabin, and how far along that it lies at the height of the seat. The front of the backrest, which leans back, and Milo's arm.
const SOFA_BACK=Object.freeze({way:[0,.175,1],at:-.269}),MILO_HALF=.30;
const CAT_REST_YAWS=Array.from({length:8},(_,i)=>i*Math.PI/4);
const CAT_WAKE_PREP_SECONDS=.3,CAT_WAKE_LAND_SECONDS=CAT_LANDED;

// Where the robot stands at work in or next to the crew's aisle lane (the
// galley, the incinerator), the crew walks round it: the lane bends away from
// the robot the way it bends round the lounge sofa (crewWalkway). The bend is
// only set or taken away while Milo is outside it, so he never jumps sideways.
export const ROBOT_DETOUR=Object.freeze({near:.56,clear:.62,halfWidth:1.25,drift:.4,space:.5,brush:.4,limit:10,moment:1.5});
function robotDetour(actor,droid){
  const route=actor.loungeAvoidance;
  if(route&&!route.robot)return;
  const p=droid?.position,x=(actor.x-700)*.022,D=ROBOT_DETOUR;
  if(route){
    // Keep the bend while Milo is in it (see robotBendDrift).
    if(Math.abs(x-route.x)<route.halfWidth&&route.floor===actor.floor)return;
    actor.loungeAvoidance=null;
  }
  const walk=actor.queue[0];
  if(!p||droid.docked||!['work','turn'].includes(droid.step?.kind)||walk?.type!=='walk')return;
  if(Math.abs(p.y-(870-FLOORS[actor.floor].y)*.016)>.6||Math.abs(p.z-CABIN_AISLE.crewZ)>=D.near||Math.abs(x-p.x)<D.halfWidth)return;
  // only to walk past: where Milo is going to stop next to the robot (a
  // station, the start of a stair trip) he stays on his lane
  if(Math.abs((walk.x-700)*.022-p.x)<D.halfWidth)return;
  actor.loungeAvoidance={robot:true,floor:actor.floor,x:p.x,halfWidth:D.halfWidth,depth:p.z+D.clear};
}
// The robot has come to work in Milo's lane where he already stands too close to it to bend round
// (robotDetour sets the bend only while he is outside it) and his walk goes on past it: he steps
// back out of the bend's reach first, and then walks round it. True if so.
function robotBackOff(actor,droid){
  const walk=actor.queue[0],p=droid?.position,D=ROBOT_DETOUR,x=(actor.x-700)*.022;
  if(walk?.type!=='walk'||walk.backOff||actor.loungeAvoidance||!p||!['work','turn'].includes(droid.step?.kind))return false;
  if(Math.abs(p.y-(870-FLOORS[actor.floor].y)*.016)>.6||Math.abs(p.z-CABIN_AISLE.crewZ)>=D.near||Math.abs(x-p.x)>=D.halfWidth)return false;
  const to=(walk.x-700)*.022,way=Math.sign(p.x-x);
  if(!way||Math.sign(to-x)!==way||Math.abs(to-p.x)<D.halfWidth)return false;
  actor.queue.unshift({type:'walk',x:toPx(p.x-way*(D.halfWidth+.05)),backOff:true});
  return true;
}
// Milo and Curtis coming head-on where they cannot pass (in front of the lounge table Milo's way
// bulges out to Curtis's passing lane): held up there by Curtis, who waits for him in turn, Milo
// steps back the way he came (VISITOR_BACK_OFF.step metres) and then walks on. True if so.
// In front of the lounge table Milo's way bulges out to 0.32 m from Lucy's lane: walking there he
// stops short of her standing or walking in her lane (CAT_CROWD.pass from her, as far ahead as he
// still goes), and she, after CAT_CROWD.after seconds, gives way along her lane, away from him.
export const CAT_CROWD=Object.freeze({pass:.45,after:.6,between:4,letPast:16});
// How far out from the middle of the table that is: on the right up to the coffee machine, where Curtis turns off; on the
// left far enough down the open aisle for him to step aside for Milo there.
const letPastAt=side=>LOUNGE_TABLE_PASSAGE.x+side*(LOUNGE_TABLE_PASSAGE.halfWidth+(side>0?.9:2.4));
function crowdsCat(actor,m,dt){
  if(actor.queue[0]?.type!=='walk'||!m||m.hidden||m.onSofa||m.elevation>0||m.onStairTrip?.()||m.portal||m.hop||m.crossing||m.waitingForCrew)return false;
  if(m.floor!==actor.floor||Math.abs(m.z-CAT_PORT.walkZ)>.05)return false;
  const from=worldActor(actor),to=nextActor(actor,dt,(actor.reach??0)*.022+.05),cx=(m.x-700)*.022;
  const before=Math.hypot(from.x-cx,from.z-m.z),after=Math.hypot(to.x-cx,to.z-m.z);
  return after<CAT_CROWD.pass&&after<before-1e-9;
}
// Lucy caught there between the two of them, who both want past: she can get by neither, and neither by her. Once all
// three have stood like that for CAT_CROWD.between seconds Milo goes back the way he came, out from in front of the
// table, and she comes out after him, out of Curtis's way (CatMotion.update). There he lets the two of them past, for
// CAT_CROWD.letPast seconds at most.
function stepOutForBoth(actor,m,dt){
  const curtis=m.visitor,walk=actor.queue[0],R=LOUNGE_TABLE_PASSAGE,x=(actor.x-700)*.022,cat=(m.x-700)*.022,away=Math.sign(x-cat);
  const still=actor.x===actor.stoodAt?.milo&&m.x===actor.stoodAt?.lucy;
  actor.stoodAt={milo:actor.x,lucy:m.x};
  const caught=still&&walk?.type==='walk'&&!walk.backOff&&!actor.letPast&&actor.floor===R.floor&&m.floor===R.floor&&!m.onSofa&&!m.hop&&
    curtis?.active&&curtis.waiting&&curtis.step?.kind==='walk'&&Math.abs(curtis.trafficPosition.y-(870-actor.y)*.016)<.6&&
    away&&Math.sign(walk.x-actor.x)===-away&&Math.sign(curtis.trafficPosition.x-cat)===-away&&
    Math.abs(x-R.x)<R.halfWidth+.6&&Math.abs(curtis.trafficPosition.x-x)<VISITOR_BACK_OFF.reach;
  actor.caughtWait=caught?(actor.caughtWait??0)+dt:0;
  if(actor.caughtWait<CAT_CROWD.between)return;
  actor.queue.unshift({type:'walk',x:toPx(letPastAt(away)),backOff:true});
  actor.letPast={side:away,left:CAT_CROWD.letPast};actor.caughtWait=0;
}
function lettingPast(actor,m,dt){
  const past=actor.letPast,curtis=m.visitor,R=LOUNGE_TABLE_PASSAGE;
  const walk=actor.queue[0];if(!past||walk?.backOff)return false;
  // (sent somewhere else meanwhile, he goes)
  if(walk?.type!=='walk'||Math.sign(walk.x-actor.x)!==-past.side){actor.letPast=null;return false;}
  past.left-=dt;
  const out=Math.abs(letPastAt(past.side)-R.x)-.2,coming=x=>Math.abs(x-R.x)<out;
  if(past.left>0&&actor.floor===R.floor&&((curtis?.active&&curtis.step?.kind==='walk'&&coming(curtis.trafficPosition.x))||(m.floor===R.floor&&!m.onSofa&&m.busy&&coming((m.x-700)*.022))))return true;
  actor.letPast=null;return false;
}
// (left, right: no farther along the deck than that. On the right it must leave Curtis room to turn in to the coffee machine.)
export const VISITOR_BACK_OFF=Object.freeze({after:1,step:1.6,reach:2.5,left:-11,right:11.4});
function visitorBackOff(actor,curtis){
  const walk=actor.queue[0],D=VISITOR_BACK_OFF;
  if(walk?.type!=='walk'||walk.backOff||!curtis?.active||!curtis.waiting||curtis.step?.kind!=='walk')return false;
  const p=curtis.trafficPosition,s=curtis.step,x=(actor.x-700)*.022,way=Math.sign(walk.x-actor.x);
  // (on the bend at the end of the table he may already be level with Milo; and he may be turning off, straight across the aisle)
  if(!way||Math.abs(p.y-(870-actor.y)*.016)>.6||(p.x-x)*way<-.4||Math.abs(p.x-x)>D.reach||Math.sign(s.to.x-s.from.x)===way)return false;
  let back=Math.max(D.left,Math.min(D.right,x-way*D.step));
  // (on his way out from the ladder: back to it at most, not past it)
  if(actor.ladderSide)back=actor.ladderSide*Math.max(0,actor.ladderSide*back);
  if(Math.abs(back-x)<.3)return false;
  actor.queue.unshift({type:'walk',x:toPx(back),backOff:true});
  return true;
}
// If the robot moves on to a work spot next to the first one while Milo is in its bend, the bend
// drifts over to it, as he walks along it: in the same tick as a step of his (standing, his lane
// does not slide away under him).
function robotBendDrift(actor,droid,dt){
  const route=actor.loungeAvoidance,p=droid?.position,D=ROBOT_DETOUR;
  if(!route?.robot||!p||droid.step?.kind!=='work'||route.floor!==actor.floor||Math.abs((actor.x-700)*.022-route.x)>=route.halfWidth)return;
  if(Math.abs(p.y-(870-FLOORS[actor.floor].y)*.016)>=.6||Math.abs(p.z-CABIN_AISLE.crewZ)>=D.near||Math.abs(p.x-route.x)>=D.halfWidth)return;
  const step=D.drift*dt,toward=(a,b)=>a+Math.max(-step,Math.min(step,b-a));
  actor.loungeAvoidance={...route,x:toward(route.x,p.x),depth:toward(route.depth,p.z+D.clear)};
}

export function advanceCabinTraffic(actor,cat,dt,droid=null){
  if(dt<=0)return;
  robotDetour(actor,droid);
  actor.waitingForCat=cat.motion.blocksCrew(actor,dt);
  const crowding=!actor.waitingForCat&&!actor.onStairs&&crowdsCat(actor,cat.motion,dt);
  if(crowding)actor.waitingForCat=true;
  actor.catCrowdWait=crowding?(actor.catCrowdWait??0)+dt:0;
  stepOutForBoth(actor,cat.motion,dt);
  // walking in the cabin, the crew gives way to anyone on a stair trip
  actor.waitingForStairs=Boolean(actor.queue[0]?.type==='walk'&&actor.stairs?.blocksBystander(actor,worldActor(actor),nextActor(actor,dt),dt));
  // ... and does not walk into the robot (the robot goes first: it crosses
  // the lane, Milo walks along it). After ROBOT_DETOUR.limit seconds Milo
  // goes on; on the way to the stairs he takes the ladder instead when the
  // robot is at them.
  let blocked=false;
  if(!actor.waitingForStairs&&actor.queue[0]?.type==='walk'&&droid&&!droid.docked&&!droid.onStairTrip?.()){
    const from=worldActor(actor),to=nextActor(actor,dt),p=droid.position;
    const before=Math.hypot(from.x-p.x,from.z-p.z),after=Math.hypot(to.x-p.x,to.z-p.z),level=Math.abs(p.y-from.y)<.6;
    // The stretch the robot is about to walk: Milo stays out of it; if he is
    // already in it he walks on to clear it and may brush past the robot.
    const goal=droid.step?.kind==='walk'?droid.step.to:null;let inWay=false;
    if(goal&&level){
      const dx=goal.x-p.x,dz=goal.z-p.z,length=Math.hypot(dx,dz),reach=Math.min(length,2.5);
      const gap=q=>{const u=length<1e-6?0:Math.max(0,Math.min(reach,((q.x-p.x)*dx+(q.z-p.z)*dz)/length));return Math.hypot(q.x-p.x-dx/Math.max(length,1e-6)*u,q.z-p.z-dz/Math.max(length,1e-6)*u);};
      inWay=gap(from)<ROBOT_DETOUR.clear;
      // (a robot that stands to let him by is not about to walk it: waiting for it there, they would both wait)
      blocked=!inWay&&!droid.lettingCrewPass&&gap(to)<ROBOT_DETOUR.clear;
    }
    actor.inRobotWay=inWay;
    if(!blocked)blocked=level&&after<(inWay?ROBOT_DETOUR.brush:ROBOT_DETOUR.space)&&after<before-1e-9;
  }else actor.inRobotWay=false;
  actor.robotWait=blocked?(actor.robotWait??0)+dt:0;
  // (a robot that is itself held up is not going to move out of the way: Milo only waits a moment for it)
  const patience=droid?.waiting?ROBOT_DETOUR.moment:ROBOT_DETOUR.limit;
  if(blocked&&actor.robotWait>1&&actor.queue[1]?.type==='stairs'&&!actor.queue[1].entered)actor.stairsFallback(actor.queue[1]);
  else if(blocked&&actor.robotWait>1&&robotBackOff(actor,droid))actor.waitingForStairs=true;
  else if(blocked&&actor.robotWait<patience)actor.waitingForStairs=true;
  // held up for the ladder by somebody using it: round by the stairs when they are usable
  if(actor.waitingForDroid||actor.waitingForVisitor)actor.ladderToStairs?.();
  actor.visitorWait=actor.waitingForVisitor?(actor.visitorWait??0)+dt:0;
  if(actor.visitorWait>VISITOR_BACK_OFF.after&&visitorBackOff(actor,cat.motion.visitor??droid?.visitor)){actor.visitorWait=0;actor.waitingForVisitor=false;}
  // On the stair tower only the stair traffic holds the crew (as it does the cat): no one in
  // the aisle stops him mid-flight.
  if(actor.onStairs)actor.waitingForHatch=actor.waitingForCat=actor.waitingForDroid=actor.waitingForVisitor=false;
  const held=actor.waitingForHatch||actor.waitingForCat||actor.waitingForDroid||actor.waitingForVisitor||actor.waitingForStairs||lettingPast(actor,cat.motion,dt);
  // (a planned walk is not frozen where it is: held, it comes to a stop in step)
  const x=actor.x;
  if(actor.planned)actor.update(dt,Boolean(held));
  else if(!held)actor.update(dt);
  if(actor.x!==x)robotBendDrift(actor,droid,dt);
  cat.update(dt,actor,droid);
}

// The planned walk (see milo-gait.js): Milo walks from standing to standing.
export const CREW_GAIT=Object.freeze({
  arrive:.5,      // px: this close to where a walk was to end, it has arrived
  startRoom:.6,   // m a walk needs to stop again after its first step: standing, the crew does not set off into less room
  turnFrom:.05,   // rad: facing this far off the way to go, the crew comes round with the first steps
  inLine:.3,      // rad: facing no farther than this off the lane where he stands, only the bend ahead makes it more
  turnSettle:.05, // s after that turn before the first step
  stairRun:.3,    // m of a stair trip's own first stretch (straight along the aisle) a walk may still use to get into stride
  release:.35,    // s a walk held up goes on stopping after it is let go (no stop-and-go while the way clears)
});
export class CrewMotion {
  // planned: walk in planned bouts (start from standing, stop in step, turn before setting
  // off) instead of sliding along at a constant speed. The cabin's Milo does; the cat and
  // the plain studies keep the constant speed.
  constructor({floor=getStation('console').floor,x=360,walkSpeed=CREW_WALK_SPEED,climbSpeed=38*LADDER_PACE,planned=false}={}) {
    this.floor=floor;this.x=x;this.y=FLOORS[floor].y;this.walkSpeed=walkSpeed;this.climbSpeed=climbSpeed;
    this.walkDistance=0;
    this.queue=[];this.onArrive=null;this.facing=1;this.commandVersion=0;this.lead=null;
    // (starting right at the ladder, he stands before its rungs, not out in the aisle)
    this.ladderSide=x===LADDER_X?1:0;
    this.planned=planned;this.gait=null;this.gaitDirection=1;this.turn=null;this.viewYaw=null;this.bouts=0;
  }
  // (a planned walk that has to give way to a climb or a new errand first comes to a stop)
  get busy(){return this.queue.length>0||Boolean(this.gait);}
  get climbing(){return this.queue[0]?.type==='climb'&&!this.gait;}
  // walking a stair trip (between two decks by the left stair tower)
  get onStairs(){const s=this.queue[0];return s?.type==='stairs'&&s.entered?s:null;}
  onStairTrip(){return this.queue[0]?.type==='stairs';}
  // (the 2D base brain shows a symbol over the actor and knocks: nothing in the cabin)
  setSymbol(){}
  knock(){}
  goTo(target,onArrive) {
    // Shared 2D brain callbacks still supply their original station objects.
    // Resolve named destinations to the 3D layout without changing the 2D data.
    target=getStation(target?.id)??target;
    if(!target||!FLOORS[target.floor])return;
    this.commandVersion++;
    // A stair trip in progress is finished first; plan the rest from its end.
    const current=this.onStairs;
    if(current){
      // (a jam before the stair itself re-plans to this newest target)
      current.target=target;
      this.queue=[current,...(current.floor===target.floor&&!target.loungeAccess?[{type:'walk',x:target.x}]:[{type:'replan',target}])];
      this.onArrive=onArrive||null;return;
    }
    if(target.loungeAccess&&target.floor!==this.floor){
      this.loungeTableAccess=false;this.queue=this.routeTo(target);this.onArrive=onArrive||null;return;
    }
    if(target.loungeAccess)this.loungeTableAccess=true;
    else if(this.loungeTableAccess&&this.floor!==1)this.loungeTableAccess=false;
    else if(this.loungeTableAccess){
      // Leave the adjacent cushion by its own left-side entrance, then
      // rejoin the table bypass. Switching lanes beside the cushion snaps
      // the body into the table route while it is still next to the seat.
      this.queue=[{type:'walk',x:toPx(LOUNGE_TABLE_PASSAGE.x-LOUNGE_TABLE_PASSAGE.halfWidth)},
        {type:'replan',target,leaveLoungeAccess:true}];
      this.onArrive=onArrive||null;return;
    }
    this.queue=this.planRoute(target);this.onArrive=onArrive||null;
  }
  // Floor changes take the stair tower when a shared CabinStairs is attached
  // and the stairs are usable; otherwise (and in plain studies) the ladder.
  // `ladder`: the stairs have been given up (no going back to them); `stairs`:
  // the ladder is taken, by the stairs whenever they are usable.
  // (`beside`: the stairs only by a tower on his side of the ladder, see CabinStairs.tripBeside)
  planRoute(target,options){return this.byLadderWay(this.plainRoute(target,options));}
  // The way in to the ladder and out again is a line of its own (cabin-walkway.js): it is taken from
  // its outer end only, and left there. ladderSide says that he is on it, and on which side.
  get besideLadder(){return Math.abs(this.x-LADDER_X)*.022<LADDER_WAY.outer-1e-9;}
  byLadderWay(queue){
    const out=side=>({type:'walk',x:LADDER_X+side*(LADDER_WAY.outer+.02)/.022}),near=x=>Math.abs(x-LADDER_X)*.022<LADDER_WAY.outer;
    const climb=queue.findIndex(seg=>seg.type==='climb'),level=this.y===FLOORS[this.floor].y;
    // off the ladder to a place close beside it: out to the aisle first, then along that
    if(climb>=0&&queue[climb+1]?.type==='walk'&&queue[climb+1].x!==LADDER_X&&near(queue[climb+1].x))
      queue.splice(climb+1,0,out(Math.sign(queue[climb+1].x-LADDER_X)));
    if(!level||!this.besideLadder)return queue;
    const first=queue[0];
    if(climb>=0){
      // walking past just now, and to the ladder after all: on to where its line leaves the aisle, and in from there
      if(!this.ladderSide)queue.splice(0,queue[0].type==='walk'?1:0,out(Math.sign(this.x-LADDER_X)||this.facing),{type:'walk',x:LADDER_X});
      return queue;
    }
    if(!this.ladderSide||first?.type!=='walk'||first.x===LADDER_X&&this.x===LADDER_X)return queue;
    if(this.x===LADDER_X)this.ladderSide=Math.sign(first.x-LADDER_X)||this.ladderSide;
    // out on the side he is on, and from there in the aisle, wherever that is
    if((first.x-LADDER_X)*this.ladderSide>=LADDER_WAY.outer/.022)return queue;
    return [out(this.ladderSide),...queue];
  }
  // Each tick: in the aisle he takes the ladder's line only when the ladder is where he goes next.
  keepLadderWay(){
    const seg=this.queue[0];
    if(seg?.type==='climb'){
      // (off it, he goes out to the side the rest of the route is on)
      const next=this.queue[1];this.ladderSide=Math.sign((next?.x??this.x)-LADDER_X)||this.ladderSide||this.facing;
    }else if(!this.besideLadder)this.ladderSide=seg?.type==='walk'&&seg.x===LADDER_X&&this.queue[1]?.type==='climb'?Math.sign(this.x-LADDER_X):0;
  }
  plainRoute(target,{ladder=false,stairs=false,beside=false}={}){
    const queue=[],atFloor=this.y===FLOORS[this.floor].y;
    if(!ladder&&this.stairs&&atFloor&&target.floor!==this.floor){
      const fromX=(this.x-700)*.022,toX=(target.x-700)*.022,walker={speed:this.walkSpeed*.022,climb:this.climbSpeed*.016,transfer:LADDER_ENTRY.seconds+LADDER_LANDING.seconds};
      let trip=beside?this.stairs.tripBeside(this.floor,target.floor,fromX,toX):this.stairs.trip(this.floor,target.floor,fromX,toX);
      // (when the ladder is the quicker way and nobody else is using it, the ladder; in use, the
      // stairs by a tower on his side of it, or else the ladder after all)
      let ladder=!trip||!stairs&&this.stairs.prefersLadder(trip,fromX,toX,walker,this);
      if(!ladder&&!stairs&&!beside&&this.stairs.prefersLadder(trip,fromX,toX,walker)){
        trip=this.stairs.tripBeside(this.floor,target.floor,fromX,toX);ladder=!trip;
      }
      if(!ladder&&this.stairs.available(this,trip)){
        if(this.x!==toPx(trip.from.x))queue.push({type:'walk',x:toPx(trip.from.x)});
        queue.push({type:'stairs',trip,floor:target.floor,t:0,entered:false,target});
        queue.push({type:'walk',x:target.x});return queue;
      }
    }
    // Retargeting on a ladder preserves the current height, including mid-climb.
    if(this.y!==FLOORS[target.floor].y){
      if(this.x!==LADDER_X)queue.push({type:'walk',x:LADDER_X});
      // (sent elsewhere while he is still getting on it, he goes on getting on it at the same pace)
      const y=FLOORS[target.floor].y,now=this.queue?.[0],goesOn=now?.type==='climb'&&now.mounting&&this.y!==now.startY&&Math.sign(y-this.y)===Math.sign(this.y-now.startY);
      queue.push({type:'climb',floor:target.floor,y,startY:goesOn?now.startY:this.y,
        mounting:goesOn||this.y===FLOORS[this.floor].y,target,fallback:ladder});
    }
    queue.push({type:'walk',x:target.x});return queue;
  }
  // The route to a target. The table-access lane is taken on the lounge's deck: a lounge-access
  // errand from another deck goes the way there, then plans the rest from there.
  routeTo(target,options){
    const queue=this.planRoute(target,options);
    return target.loungeAccess&&target.floor!==this.floor?[...queue.slice(0,-1),{type:'replan',target}]:queue;
  }
  stairsFallback(seg){this.queue=this.routeTo(seg.target,{ladder:true});}
  // The ladder as others see it (CabinStairs.ladderBusy): the stretch he is climbing, or is
  // standing at the foot of, or is held up beside it waiting for; otherwise null.
  ladderUse(){
    if(!climbAhead(this))return null;
    const near=Math.abs(this.x-LADDER_X)*.022<1.5;
    return this.climbing||((this.waitingForDroid||this.waitingForVisitor)&&near)?crewLadderPath(this):null;
  }
  // Held up on the way to the ladder, or at its foot, by somebody using it: by the stairs
  // instead when they are usable (not after giving the stairs up for the ladder). True if so.
  ladderToStairs(){
    if(!this.stairs||this.y!==FLOORS[this.floor].y)return false;
    const climb=climbAhead(this);
    if(!climb?.target||climb.fallback||!climb.mounting||!this.stairs.ladderBusy(this,crewLadderPath(this)))return false;
    const queue=this.routeTo(climb.target,{stairs:true,beside:true});
    if(!queue.some(seg=>seg.type==='stairs'))return false;
    this.queue=queue;return true;
  }
  // Is the trip frame `f` on the aisle line (where a crew member off a trip stands)?
  inAisle(f){return Math.abs(f.z-actorWalkway(this,f.x).z)<1e-3;}
  // Travel wanted on a stair trip this step. The trip is walked at the cabin
  // speed the walker arrived with (a change of health takes effect after it).
  stairTravel(seg,dt){const speed=seg.arrival.speed;return speed*seg.trip.pace(seg.t,speed)*dt;}
  // The crew walks onto and off a stair trip without breaking step.
  get walksThrough(){return true;}
  // The walk counter (which drives the walk cycle and the footstep sounds)
  // follows the trip's footfalls: they slow down and shorten at the stairs.
  // (a planned walk may join the trip a little way along its first stretch: seg.t)
  beginStairWalk(seg){seg.arrival={speed:this.walkSpeed*.022,entry:this.walkDistance*.022-seg.t};}
  stairWalk(seg){this.walkDistance=humanTripDistance(seg.trip,Math.min(seg.t,seg.trip.length),seg.arrival)/.022;}
  // One step along the stair trip at the head of the queue.
  stairStep(seg,dt){
    if(!seg.entered){
      // (someone may have come to stand at the entrance since the route was planned)
      if(this.stairs.blockedAtStart(this,seg.trip)){this.stairsFallback(seg);return;}
      this.stairs.enter(this,this.stairKind??'crew',seg.trip,seg.t);seg.entered=true;seg.joined=seg.t;this.beginStairWalk(seg);
    }
    if(seg.backing){
      // Stepping back along the entry stretch until he stands in the aisle again (at most to
      // where he joined the trip, no further than STAIR_TRAFFIC.turnBack), still a walker there,
      // before taking the ladder: the crew's place across the deck is the aisle's, and leaving
      // the trip anywhere else would put him back in the aisle in one tick.
      // (not closer to anyone, see CabinStairs.backHeld: he stands meanwhile, and after
      // STAIR_TRAFFIC.body.limit seconds gives the stairs up from where he stands)
      const back=Math.max(seg.joined??0,seg.t-this.walkSpeed*.022*.5*Math.max(0,dt));
      const held=this.stairs.backHeld(this,back);
      seg.backWait=held?(seg.backWait??0)+Math.max(0,dt):0;this.stairWaiting=held;
      if(held&&seg.backWait<STAIR_TRAFFIC.body.limit)return;
      if(!held){seg.t=back;this.stairs.walker(this).t=seg.t;}
      const f=seg.trip.frame(seg.t);this.x=toPx(f.x);this.y=toPxY(f.y);this.stairWalk(seg);
      if(held||seg.t<=(seg.joined??0)||this.inAisle(f)){this.stairWaiting=false;this.stairs.giveUp(this);this.stairsFallback(seg);}
      return;
    }
    const want=this.stairTravel(seg,Math.max(0,dt));
    const {travel,waiting,stuck}=this.stairs.advance(this,want,dt);
    this.stairWaiting=waiting;
    if(stuck){
      // The stairs are jammed at the entrance: take the ladder from there.
      this.stairWaiting=false;
      if(seg.t>(seg.joined??0)&&!this.inAisle(seg.trip.frame(seg.t))){seg.backing=true;return;}
      this.stairs.giveUp(this);this.stairsFallback(seg);return;
    }
    seg.t=this.stairs.walker(this).t;
    const f=seg.trip.frame(Math.min(seg.t,seg.trip.length));
    this.x=toPx(f.x);this.y=toPxY(f.y);this.stairWalk(seg,travel);
    if(Math.abs(f.dx)>.2)this.facing=Math.sign(f.dx);
    if(seg.t>=seg.trip.length){
      const over=(seg.t-seg.trip.length)/(this.walkSpeed*.022),through=this.walksThrough;
      this.stairs.leave(this);this.floor=seg.floor;this.x=toPx(seg.trip.to.x);this.y=FLOORS[seg.floor].y;
      this.queue.shift();
      if(this.planned)this.leaveStairs(seg);
      else if(!this.busy){const callback=this.onArrive;this.onArrive=null;callback?.();}
      // walking straight on into the cabin (or to a route planned on the
      // stairs): spend the rest of this step there
      else if(through&&over>0&&['walk','replan'].includes(this.queue[0].type))this.advance(over);
    }
  }
  get curvedCrewWalk(){return Boolean(this.loungeAvoidance)||inConsolePassage(this.floor,(this.x-700)*.022+(CONSOLE_PASSAGE.x>(this.x-700)*.022?1:-1))||Boolean(this.ladderSide&&this.besideLadder)||(!this.loungeTableAccess&&this.floor===1&&
    Math.abs((this.x-700)*.022-LOUNGE_TABLE_PASSAGE.x)<LOUNGE_TABLE_PASSAGE.halfWidth+1);}
  walkStep(dt){
    // (a planned walk cannot stop on the spot: the traffic looks as far ahead as it still goes)
    if(this.planned)return Math.max(this.reach,1e-6);
    const s=this.queue[0],step=this.walkSpeed*Math.max(0,dt);
    if(s?.type!=='walk'||!this.curvedCrewWalk)return step;
    const limit=Math.min(Math.abs(s.x-this.x),step);
    return limit?this.walkwayDx(step,Math.sign(s.x-this.x),limit):0;
  }
  // px along the aisle (at most `limit`) that take `step` px of walking along the lane's
  // curves from here. Solve the actual displacement, including tight turns at the table,
  // rather than estimating their changing slope with one full step.
  walkwayDx(step,direction,limit=step){
    const x=(this.x-700)*.022,from=actorWalkway(this,x).z;
    const distance=dx=>Math.hypot(dx,(actorWalkway(this,x+direction*dx*.022).z-from)/.022);
    if(distance(limit)<=step+1e-9)return limit;
    let low=0,high=limit;
    for(let i=0;i<22;i++){const mid=(low+high)/2;if(distance(mid)>step)high=mid;else low=mid;}
    return low;
  }

  update(dt,hold=false) {
    // (a planned walk that was being held up comes to its stop before it sets off again)
    this.heldFor=hold?CREW_GAIT.release:Math.max(0,(this.heldFor??0)-dt);
    // (the lead into the stairs is over once he is on them, or back in the aisle on his way elsewhere)
    if(this.lead&&!this.queue.slice(0,2).some(s=>s.trip===this.lead.trip)&&!this.offAisle)this.lead=null;
    this.advance(dt,hold||Boolean(this.planned&&this.gait?.halting&&this.heldFor>0));
  }
  arrived(){if(!this.queue.length){const callback=this.onArrive;this.onArrive=null;callback?.();}}
  // ---- The planned walk
  // what the walk shows now (for the pose), or null while standing
  // (with the lane from here on, for the feet to come down on: lane-walk.js)
  get walkPose(){return this.gait?.pose?{...this.gait.pose,lane:ahead=>laneAhead(this,ahead)}:null;}
  // px the crew still travels at least: as far as a walk under way needs to stop, or the
  // room a first step takes
  get reach(){
    if(!this.planned)return 0;
    if(this.gait)return this.gait.stopReach/.022;
    const s=this.queue[0];return s?.type==='walk'?Math.min(Math.abs(s.x-this.x),CREW_GAIT.startRoom/.022):0;
  }
  // metres along the lane from here to x (px)
  pathLength(to){
    const a=(this.x-700)*.022,b=(to-700)*.022,n=Math.max(1,Math.ceil(Math.abs(b-a)/.05));
    let sum=0,z=actorWalkway(this,a).z;
    for(let i=1;i<=n;i++){const next=actorWalkway(this,a+(b-a)*i/n).z;sum+=Math.hypot((b-a)/n,next-z);z=next;}
    return sum;
  }
  moveAlong(metres,direction){if(metres>0)this.x+=direction*this.walkwayDx(metres/.022,direction);}
  // which way along the aisle a stair trip sets off
  tripDirection(trip){return Math.sign(trip.frame(.2).x-trip.from.x)||1;}
  // Held up as he walks into a stair trip, he comes to his stop a little past its start. From
  // there he sets off straight into it: going back for those few centimetres he turned round
  // twice, and stood seven seconds at the stairs. seg: the walk to the trip's start.
  leadIn(seg,trip){
    const lead=this.lead?.trip===trip?this.lead:{trip,direction:this.tripDirection(trip)};
    const past=leadAlong(lead,this.floor,(this.x-700)*.022);
    if(past!==null&&past<=CREW_GAIT.arrive*.022)return;
    // (only on the trip's own line: further along the aisle, or beside it, he goes to its start)
    if(past===null||past>STAIR_LEAD.from||(lead!==this.lead&&(past>STAIR_LEAD.straight||Math.abs(actorWalkway(this).z-trip.from.z)>1e-3))){seg.x=toPx(trip.from.x);return;}
    seg.x=this.x;lead.from=past;this.lead=lead;
  }
  // Is he past the start of the stairs where their way has left the aisle's line?
  get offAisle(){return Boolean(this.lead)&&leadAlong(this.lead,this.floor,(this.x-700)*.022)>STAIR_LEAD.straight;}
  // Does the walk to this segment's end go on beyond it without stopping? (Into a stair trip,
  // or past a waypoint of the lounge route when the way goes on in the same direction.)
  walksOn(seg,direction){
    const next=this.queue[1];
    // (a trip that sets off the other way is entered from standing: stop at its start and turn)
    // (nor from off the aisle, on the way of another trip he had set off into: back into the aisle first)
    if(next?.type==='stairs')return !next.entered&&this.tripDirection(next.trip)===direction&&(this.lead?.trip===next.trip||!this.offAisle);
    if(next?.type==='replan')return next.target.floor===this.floor&&Math.sign(next.target.x-seg.x)===direction;
    return false;
  }
  replan(seg){
    if(seg.leaveLoungeAccess)this.loungeTableAccess=false;
    // (a lounge-access target given on a stair trip takes the access lane from the trip's end)
    if(seg.target.loungeAccess)this.loungeTableAccess=true;
    const callback=this.onArrive;this.queue=this.planRoute(seg.target);this.onArrive=callback;
  }
  // One tick of a walk under way.
  walkOn(walker,seg,dt,hold){
    const direction=this.gaitDirection;let goOn=!hold&&seg?.type==='walk',open=false,stairs=null;
    walker.speed=this.walkSpeed*.022;
    if(goOn){
      const ahead=(seg.x-this.x)*direction;
      open=this.walksOn(seg,direction);
      stairs=open&&walker.open&&this.queue[1]?.type==='stairs'?this.queue[1]:null;
      // (where it is to go now lies behind: stop, then turn round. On the way into a stair
      // trip it may be a little past the entrance, still getting into stride.)
      if(ahead<-CREW_GAIT.arrive&&!stairs)goOn=false;
      else{
        // Someone has come to stand at the stair entrance: decide for the ladder while the
        // walk can still stop short of it.
        if(stairs&&walker.remaining<=walker.stopDistance+.15&&!stairs.committed){
          if(this.stairs.blockedAtStart(this,stairs.trip)){this.stairsFallback(stairs);return this.walkOn(walker,this.queue[0],dt,hold);}
          stairs.committed=true;
        }
        if(ahead>CREW_GAIT.arrive)walker.retarget(this.pathLength(seg.x),{open});
        else if(!stairs)walker.retarget(0,{open});
      }
    }
    if(!goOn){
      // (coming to his stop past the start of the stairs, he does so on the trip's line)
      const trip=seg?.type==='walk'&&this.walksOn(seg,direction)?this.queue[1].trip:null;
      if(trip&&this.lead?.trip!==trip)this.lead={trip,direction};
      walker.halt();
    }
    this.moveAlong(walker.step(dt),direction);
    this.walkDistance=walker.phaseDistance/.022;
    // (setting off from past the start of the trip: that start is not where he is going)
    const lead=this.lead&&this.queue[1]?.trip===this.lead.trip&&direction===this.lead.direction?this.lead:null;
    if(lead?.from!==undefined&&seg)seg.x=this.x;
    if(walker.done){
      this.gait=null;
      if(seg?.type==='walk'&&Math.abs(seg.x-this.x)<=CREW_GAIT.arrive){this.x=seg.x;this.queue.shift();this.arrived();}
      else if(!seg)this.arrived();
      return;
    }
    if(goOn&&open&&walker.open&&walker.remaining<=0){
      // walking on: into the stair trip (which goes on in the plain cycle at this phase), or
      // on along a route planned from here
      const next=this.queue[1];
      if(next?.type==='stairs'){
        // A walk that set off close to the entrance is not in full stride yet: it takes its
        // next steps on the trip's own first stretch, which runs straight on along the aisle.
        const along=lead?leadAlong(lead,this.floor,(this.x-700)*.022):null,past=along??Math.max(0,(this.x-seg.x)*direction)*.022,ready=walker.pose.plain>.99&&walker.pose.walk>.99&&!walker.pose.turned.body;
        if(!ready&&past-(lead?.from??0)<CREW_GAIT.stairRun&&past<STAIR_LEAD.join)return;
        if(this.stairs.blockedAtStart(this,next.trip)){this.stairsFallback(next);return;}
        // (the view takes up what little the two walks differ by at this moment)
        this.queue.shift();this.gait=null;this.poseSeam=true;next.t=past;this.stairStep(next,0);
      // (on along a route planned from where this step took it, a little past the waypoint: put
      // back on the waypoint, the root would go back within the tick)
      }else if(next?.type==='replan'){this.queue.shift();this.replan(next);}
    }
  }
  // Out of a stair trip (walked in the plain cycle) into a planned walk that comes to rest.
  leaveStairs(seg){
    const u=this.walkDistance*.022/miloWalkData.cycleDistance,stride=humanTripStride(seg.trip,seg.trip.length,seg.arrival);
    if(this.queue[0]?.type==='replan')this.replan(this.queue[0]);
    // (arriving where the trip ends: stop, and step back to that place if need be)
    if(!this.queue.length)this.queue=[{type:'walk',x:this.x}];
    const next=this.queue[0],direction=this.facing||1,ahead=next.type==='walk'?(next.x-this.x)*direction:0;
    this.gaitDirection=direction;
    this.gait=MiloWalker.resume(u,ahead>CREW_GAIT.arrive?this.pathLength(next.x):0,this.walkSpeed*.022,{stride,open:ahead>CREW_GAIT.arrive&&this.walksOn(next,direction),clean:true});
    this.gait.cameBy=seg.trip;
  }
  advancePlanned(dt,hold){
    for(let pass=0;pass<4;pass++){
      const seg=this.queue[0];
      if(this.gait){this.walkOn(this.gait,seg,dt,hold);return;}
      if(!seg)return;
      if(seg.type==='replan'){this.replan(seg);this.keepLadderWay();continue;}
      // Standing where a stair trip starts: set off along its first stretch (the trip takes
      // over once the walk is in stride).
      if(seg.type==='stairs'&&!seg.entered){this.queue.unshift({type:'walk',x:this.x});continue;}
      if(seg.type!=='walk'){if(!hold)this.advanceLegacy(dt);return;}
      if(this.queue[1]?.type==='stairs'&&!this.queue[1].entered)this.leadIn(seg,this.queue[1].trip);
      const here=Math.abs(seg.x-this.x)<=CREW_GAIT.arrive,stairs=here&&this.queue[1]?.type==='stairs'&&!this.queue[1].entered?this.queue[1]:null;
      if(here&&!stairs){this.x=seg.x;this.queue.shift();this.turn=null;this.arrived();if(this.queue.length)continue;return;}
      const direction=stairs?this.tripDirection(stairs.trip):Math.sign(seg.x-this.x);this.facing=direction;
      // Facing another way he comes round as he sets off, with his first two steps (milo-gait.js; the view reports where he faces).
      // Only with too little room for them he turns on the spot first (turnsFirst, milo-turn.js).
      this.gaitDirection=direction;
      const yaw=actorWalkway(this).yaw??direction*Math.PI/2,length=stairs?0:this.pathLength(seg.x),open=Boolean(stairs)||this.walksOn(seg,direction);
      const facing=laneFacing(ahead=>laneAhead(this,ahead)),short=()=>Number.isFinite(this.viewYaw)?Math.atan2(Math.sin(facing-this.viewYaw),Math.cos(facing-this.viewYaw)):0,delta=short();
      if(this.turn&&Math.abs(Math.atan2(Math.sin(yaw-this.turn.yaw),Math.cos(yaw-this.turn.yaw)))>.05)this.turn=null;
      if(!this.turn&&turnsFirst(delta,length,open))this.turn={yaw,left:turnSeconds(delta)+CREW_GAIT.turnSettle};
      if(this.turn){this.turn.left-=dt;if(this.turn.left>0)return;this.turn=null;this.viewYaw=yaw;}
      if(hold)return;
      if(stairs&&this.stairs.blockedAtStart(this,stairs.trip)){this.queue.shift();this.stairsFallback(stairs);continue;}
      // (all but in line with a lane that bends right there, he does not turn: he follows the bend)
      const left=short(),off=Number.isFinite(this.viewYaw)?Math.atan2(Math.sin(yaw-this.viewYaw),Math.cos(yaw-this.viewYaw)):0,along=Math.abs(off)<CREW_GAIT.inLine&&Math.abs(left)>CREW_GAIT.inLine,turn=!along&&Math.abs(left)>CREW_GAIT.turnFrom?left:0;
      this.gait=MiloWalker.start(stairs?0:this.pathLength(seg.x),this.walkSpeed*.022,{open,turn,vary:++this.bouts,clean:true});
    }
  }
  advance(dt,hold=false){
    this.keepLadderWay();
    if(this.planned)this.advancePlanned(dt,hold);
    else this.advanceLegacy(dt);
  }
  advanceLegacy(dt){
    const seg=this.queue[0];if(!seg)return;
    if(seg.type==='stairs'){this.stairStep(seg,dt);return;}
    if(seg.type==='replan'){
      this.replan(seg);
      if(this.walksThrough&&this.queue[0]?.type==='walk')this.advance(dt);
      return;
    }
    const key=seg.type==='climb'?'y':'x',speed=seg.type==='climb'?this.climbSpeed:this.walkSpeed;
    const delta=seg[key]-this[key];let landingSpeed=1;
    if(seg.type==='climb'){
      // Ease into the final weight transfer in both directions; keep the rest of the climb's pace.
      const remaining=Math.abs(delta)*.016,t=Math.max(0,Math.min(1,(remaining-LADDER_LANDING.height)/(LADDER_LANDING.slowFrom-LADDER_LANDING.height)));
      const finalSpeed=LADDER_LANDING.height/.016/LADDER_LANDING.seconds/speed;
      landingSpeed=finalSpeed+(1-finalSpeed)*t*t*(3-2*t);
    }
    const mounting=seg.type==='climb'&&seg.mounting&&Math.abs(this.y-seg.startY)*.016<LADDER_ENTRY.miloHeight-1e-8;
    const step=mounting?Math.min(LADDER_ENTRY.miloHeight/.016-Math.abs(this.y-seg.startY),LADDER_ENTRY.miloHeight/.016/LADDER_ENTRY.seconds*dt):(seg.type==='walk'?this.walkStep(dt):speed*landingSpeed*dt);
    if(key==='x'){
      const dx=Math.sign(delta)*Math.min(Math.abs(delta),step),x=(this.x-700)*.022;
      const from=actorWalkway(this,x).z;
      const to=actorWalkway(this,x+dx*.022).z;
      this.walkDistance+=this.curvedCrewWalk?Math.hypot(dx,(to-from)/.022):Math.abs(dx);
    }
    if(key==='x'&&Math.abs(delta)>.01)this.facing=Math.sign(delta);
    if(Math.abs(delta)<=step){
      this[key]=seg[key];if(seg.type==='climb')this.floor=seg.floor;this.queue.shift();if(!this.busy){const callback=this.onArrive;this.onArrive=null;callback?.();}
      // walking straight on into a stair trip: spend the rest of this step on it
      else if(this.walksThrough&&seg.type==='walk'&&this.queue[0].type==='stairs'&&step>0)this.advance(dt*(1-Math.abs(delta)/step));
    }
    else this[key]+=Math.sign(delta)*step;
  }
}

// A cat held by the visitor this long turns back this far along its lane
// (kept inside the aisle, in pixels) to let him pass.
// (open: from this depth on nothing stands in the cabin, she can step aside there; past: how far beside the visitor she then stands)
export const CAT_GIVE_WAY=Object.freeze({after:2.5,distance:1.4,min:30,max:1370,open:1.5,past:.82});
// Off from before the sofa (CatMotion.veering): the round she walks (m), for as far out as this and turned no farther than that
const SOFA_VEER=Object.freeze({radius:.55,until:1.05,most:.7});
// s a cat waiting by a stair entrance waits before asking again
const CAT_STAIR_RETRY=1;
export class CatMotion extends CrewMotion {
  constructor({turns=false,...options}={}){super({floor:CAT_SOFA.floor,x:1035,walkSpeed:CAT_WALK_SPEED,...options});this.turns=turns;this.heading=null;this.turn=null;this.onSofa=this.floor===CAT_SOFA.floor&&this.x>=CAT_SOFA.seatX;this.elevation=this.onSofa?LOUNGE_SEAT.top:0;this.z=this.onSofa?LOUNGE_SEAT.centerDepth:CAT_PORT.walkZ;this.hop=null;this.portalWalkDistance=0;this.depthWalkDistance=0;this.portal=null;this.destination=null;this.onDestination=null;this.waitingForCrew=false;}
  get busy(){return Boolean(this.chase||this.turn||this.portal||this.hop)||this.stairWait!=null||super.busy;}
  face(yaw){
    if(!this.turns)return false;
    if(this.heading===null){this.heading=yaw;return false;}
    if(this.turn){this.pendingHeading=yaw;return true;}
    if(Math.abs(angleDelta(this.heading,yaw))<1e-7){this.heading+=angleDelta(this.heading,yaw);return false;}
    // (right about on the sofa she turns by the backrest, nose first: the other way her rump would go through it)
    const turn=this.turn=createCatTurn(this.heading,yaw),way=Math.sin(this.heading)<0?-1:1;
    if(this.onSofa&&Math.abs(Math.abs(turn.delta)-Math.PI)<1e-6&&turn.delta*way<0)turn.delta+=way*2*Math.PI;
    return true;
  }
  get turnPose(){
    if(this.turn)return sampleCatTurn(this.turn);
    const p=this.portal;
    if(this.turns&&p&&['turnIn','turnOut'].includes(p.phase)){
      const turn=createCatTurn(p.phase==='turnIn'?p.yaw:0,p.phase==='turnIn'?Math.PI:this.facing*Math.PI/2,{duration:p.duration});
      turn.age=p.age;return sampleCatTurn(turn);
    }
    return null;
  }
  get stairKind(){return 'cat';}
  get curvedCrewWalk(){return false;}
  // A calm cat keeps about 0.5 m/s up and down the flights (stair study).
  stairTravel(seg,dt){return this.walkSpeed*.022*1.25*dt;}
  get walksThrough(){return false;}
  beginStairWalk(){}
  stairWalk(seg,travel){this.walkDistance+=travel/.022;}
  // Jammed stairs: the cat takes its wall passage instead (stairs avoided now), or, while the
  // passages are closed, waits by the entrance until the stairs are usable again.
  stairsFallback(){this.queue=[];this.plan();}
  // (she keeps her own place across the deck, this.z, from the trip: no stepping back first)
  inAisle(){return true;}
  stairStep(seg,dt){
    super.stairStep(seg,dt);
    if(this.queue[0]===seg){const f=seg.trip.frame(seg.t);this.z=f.z;this.heading=f.yaw;}
    else if(this.floor===seg.floor&&this.y===FLOORS[seg.floor].y){this.z=seg.trip.to.z;this.heading=seg.trip.frame(seg.trip.length).yaw;}
  }
  get passageWalkSeconds(){return Math.abs(CAT_PORT.walkZ-CAT_PORT.turnInset-CAT_PORT.insideZ)/(this.walkSpeed*.022);}
  get hidden(){return ['close','transit','reopen'].includes(this.portal?.phase);}
  goTo(target,onArrive){
    if(!target||!FLOORS[target.floor])return;
    // (stay: no farther than here. In her lane before the sofa that is not a place on it)
    this.commandVersion++;this.destination={floor:target.floor,x:target.x,z:target.z??CAT_PORT.walkZ,stay:Boolean(target.stay)};this.onDestination=onArrive||null;
    // Finish an occupied passage or stair trip before following a changed
    // destination (a trip re-plans from its end: onArrive -> plan()).
    if(this.onStairTrip())this.onArrive=()=>this.plan();
    else if(!this.portal&&!this.hop)this.plan();
  }
  plan(){
    if(!this.destination)return;
    const wantsSofa=this.destination.stay?this.onSofa:this.destination.floor===CAT_SOFA.floor&&this.destination.x>=CAT_SOFA.seatX;
    if(this.onSofa!==wantsSofa&&this.floor===CAT_SOFA.floor){
      const up=!this.onSofa;
      this.queue=[];
      if(up&&this.z!==CAT_PORT.walkZ)this.queue.push({type:'depth',z:CAT_PORT.walkZ});
      this.queue.push({type:'walk',x:up?CAT_SOFA.floorX:CAT_SOFA.seatX});
      if(up)this.queue.push({type:'depth',z:CAT_SOFA.approachZ});
      this.onArrive=()=>{this.facing=up?1:-1;this.hop={up,phase:'prepare',age:0,duration:.14};};return;
    }
    const crossing=this.destination.floor!==this.floor;
    // Change decks by the stair tower when it is usable (not from the sofa);
    // the wall passage otherwise, while it is open (CAT_PORT.open).
    if(crossing&&this.stairs&&!this.onSofa&&this.y===FLOORS[this.floor].y){
      const trip=this.stairs.trip(this.floor,this.destination.floor,(this.x-700)*.022,(this.destination.x-700)*.022,{fromZ:CAT_PORT.walkZ,toZ:CAT_PORT.walkZ});
      if(this.stairs.available(this,trip)){
        this.queue=[];
        if(this.z!==CAT_PORT.walkZ)this.queue.push({type:'depth',z:CAT_PORT.walkZ});
        if(this.x!==toPx(trip.from.x))this.queue.push({type:'walk',x:toPx(trip.from.x)});
        this.queue.push({type:'stairs',trip,floor:this.destination.floor,t:0,entered:false,target:this.destination});
        this.onArrive=()=>this.plan();return;
      }
      if(!CAT_PORT.open){
        // (stairs only: she goes to the entrance and waits there until they are usable)
        this.queue=[];
        if(this.z!==CAT_PORT.walkZ)this.queue.push({type:'depth',z:CAT_PORT.walkZ});
        if(Math.abs(this.x-toPx(trip.from.x))>.5)this.queue.push({type:'walk',x:toPx(trip.from.x)});
        this.onArrive=()=>{this.stairWait=CAT_STAIR_RETRY;};
        if(!this.queue.length){this.onArrive=null;this.stairWait=CAT_STAIR_RETRY;}
        return;
      }
    }
    this.queue=[];
    if(!this.onSofa&&this.z!==CAT_PORT.walkZ&&(crossing||this.destination.x!==this.x))this.queue.push({type:'depth',z:CAT_PORT.walkZ});
    this.queue.push({type:'walk',x:crossing?CAT_PORT.x:this.destination.x});
    if(!crossing&&!this.onSofa&&(this.destination.z!==CAT_PORT.walkZ||(this.destination.x===this.x&&this.z!==this.destination.z)))this.queue.push({type:'depth',z:this.destination.z});
    this.onArrive=()=>{
      if(crossing){this.portal={from:this.floor,to:this.destination.floor,phase:'turnIn',age:0,duration:4,yaw:this.heading??this.facing*Math.PI/2};return;}
      const callback=this.onDestination;this.destination=null;this.onDestination=null;callback?.();
    };
  }
  // On the sofa: how much farther out than her place she is drawn, and what she has behind her there.
  get seatOut(){return this.onSofa&&!this.hop?SOFA_OUT*Math.max(0,Math.min(1,(this.x-CAT_SOFA.seatX)/(SOFA_FAR-CAT_SOFA.seatX))):0;}
  get seatWalls(){
    if(!this.onSofa&&!this.hop)return null;
    const x=(this.x-700)*.022,side=Math.sign(x-this.mateX);
    return Number.isFinite(this.mateX)&&side?[SOFA_BACK,{way:[side,0,0],at:side*this.mateX+MILO_HALF,round:true}]:[SOFA_BACK];
  }
  // On her way down from the sofa: how far she is with it, for descend() in lucy-descent.js; otherwise null.
  get descent(){
    const h=this.hop;if(!h?.started||h.up)return null;
    const age=h.phase==='prepare'?0:h.age+(h.phase==='land'?SOFA_DESCENT.over:0),{y,along,yaw}=sofaDescentPlace(age);
    return{age,y,z:along,yaw,way:SOFA_DESCENT};
  }
  // Just down from the sofa she stands close before it, aslant: turned on the spot her tail would go through the seat. She
  // walks off the way she stands and comes round to straight out on the way.
  get veering(){
    const s=this.queue[0],h=this.heading;
    return Boolean(this.turns&&s?.type==='depth'&&s.z>this.z&&this.floor===CAT_SOFA.floor&&!this.onSofa&&!this.hop&&!this.portal&&!this.turn&&this.z<SOFA_VEER.until&&h&&Math.abs(h)<SOFA_VEER.most);
  }
  // (her tail would trail through the seat behind her)
  get tailUp(){return Boolean(this.descent)||this.veering;}
  get laneYaw(){const segment=this.queue[0];return segment?.type==='depth'?(segment.z<this.z?Math.PI:0):null;}
  get crossing(){
    // On the stair tower the stair traffic keeps the distances.
    if(this.onStairs)return null;
    const segment=this.queue[0];
    let min=this.x,max=this.x,seconds=0,active=false,sofa=false;
    if(this.hop){min=CAT_SOFA.floorX;max=CAT_SOFA.seatX;seconds=1;sofa=true;active=this.hop.up||this.hop.started||this.hop.phase!=='prepare';}
    else if(this.portal&&!this.hidden){seconds=this.portal.duration-this.portal.age;active=this.portal.age>0;}
    else if(segment?.type==='depth'&&Math.abs(segment.z-this.z)>.001){
      if(Math.min(this.z,segment.z)>CABIN_AISLE.catZ-.08&&!segment.started)return null;
      // (in progress once she has stepped, or while she stands in the aisle; standing at the bowl,
      // behind the aisle, she has not begun: she waits for whoever is in the way, see atBowlSpot)
      seconds=Math.abs(segment.z-this.z)/(this.walkSpeed*.022)+.4;active=Boolean(segment.started)||(this.z<CABIN_AISLE.catZ-.08&&!this.atBowlSpot);
      if(this.floor===CAT_SOFA.floor&&!this.destination?.stay&&this.destination?.x>=CAT_SOFA.seatX){max=CAT_SOFA.seatX;seconds+=1;sofa=true;}
    }else if(!this.onSofa&&!this.portal&&this.z<CABIN_AISLE.catZ-.08){active=true;}
    else return null;
    const clearance=!this.busy?60:CABIN_AISLE.crossingClearance;
    return{min:min-clearance,max:max+clearance,from:min,to:max,seconds,active,sofa};
  }
  crewInCrossing(actor,seconds){
    const crossing=this.crossing;
    if(!crossing||!actor||actor.floor!==this.floor||Math.abs(actor.y-this.y)>45)return false;
    const target=actor.queue[0]?.type==='walk'?actor.queue[0].x:actor.x;
    const end=actor.x+Math.sign(target-actor.x)*Math.min(Math.abs(target-actor.x),Math.max(actor.walkSpeed*seconds,actor.reach??0));
    // Someone standing where he stays (no walk ahead) is in the way only as close as a body: she
    // passes him at CAT_CLEARANCE, the distance the visitor keeps from her too. (Should he set
    // off towards her crossing, his first step reaches into the band and holds him.) Not on the
    // way up to the sofa: the crew's lounge seat is there, and his authored way in and out of it
    // (brain.loungeEntry/loungeExit) runs between the seat and the aisle away from actor.x, and
    // no hold stops it; there the whole band counts.
    if(end===actor.x&&!crossing.sofa)return Math.max(crossing.from-actor.x,actor.x-crossing.to,0)*.022<CAT_CLEARANCE;
    return Math.max(actor.x,end)>=crossing.min&&Math.min(actor.x,end)<=crossing.max;
  }
  // Standing at the bowl, behind the crew aisle in the galley's corner: in nobody's way on the aisle
  // (the droid, which comes up to the bowl itself, still waits for her).
  get atBowlSpot(){return this.floor===CAT_BOWL.floor&&Math.abs(this.x-CAT_BOWL.approachX)<1&&Math.abs(this.z-CAT_BOWL.depth)<.05;}
  get atBowl(){return !this.busy&&this.atBowlSpot;}
  blocksCrew(actor,dt){return Boolean(this.crossing?.active&&!this.atBowl&&this.crewInCrossing(actor,dt));}
  droidInCrossing(droid,seconds){
    const crossing=this.crossing;if(!crossing||!droid?.position)return false;
    const floorY=(870-this.y)*.016,minX=(crossing.min-LADDER_X)*.022,maxX=(crossing.max-LADDER_X)*.022;
    const intersects=(a,b)=>Math.max(a.x,b.x)>=minX&&Math.min(a.x,b.x)<=maxX&&
      Math.max(a.y,b.y)>=floorY-.45&&Math.min(a.y,b.y)<=floorY+.55&&
      Math.max(a.z,b.z)>=Math.min(this.z,CAT_PORT.insideZ)-.4&&Math.min(a.z,b.z)<=CAT_PORT.walkZ+.4;
    let from=droid.position,remaining=Math.max(0,seconds);
    if(intersects(from,from))return true;
    // Reserve the entire crossing, including an approaching turn/next segment.
    for(let i=0;i<droid.steps.length&&remaining>0;i++){
      const step=droid.steps[i],age=i===0?droid.age:0,duration=step.duration-age;
      const used=Math.min(remaining,duration),u=step.to?Math.min(1,(age+used)/step.duration):0;
      const to=step.to?{x:step.from.x+(step.to.x-step.from.x)*u,y:step.from.y+(step.to.y-step.from.y)*u,z:step.from.z+(step.to.z-step.from.z)*u}:from;
      if(intersects(from,to))return true;
      remaining-=used;from=to;
    }
    return false;
  }
  blocksDroid(droid,dt){return Boolean(this.crossing?.active&&this.droidInCrossing(droid,dt));}
  advanceTurn(dt){
    this.turn.age=Math.min(this.turn.duration,this.turn.age+dt);this.heading=sampleCatTurn(this.turn).yaw;
    if(this.turn.age===this.turn.duration){
      this.turn=null;
      if(this.pendingHeading!==undefined){const target=this.pendingHeading;delete this.pendingHeading;this.face(target);}
    }
  }
  update(dt,actor=null,droid=null){
    if(dt<=0)return;
    // (she waits for the crew or the droid only in a tick that reaches that check below: one that
    // ends earlier, in a turn on the spot, a give-way or a stair wait, leaves no stale wait behind,
    // which would have the droid held by her crossing while she counted as waiting for it)
    this.waitingForCrew=this.waitingForDroid=false;
    // On the stair tower only the stair traffic holds the cat.
    if(!this.onStairTrip()&&this.visitor?.blocksCat(this,dt)){
      // Met head-on in the aisle (the visitor's path round the lounge table
      // runs too close to the cat's lane to pass): after a moment the cat turns
      // back and gives way, then goes on to where it was going.
      this.visitorHold=(this.visitorHold??0)+dt;
      // (giving way to Milo she has come up against the visitor; Milo goes back now: so does she, after him)
      if(this.retreating&&actor?.queue?.[0]?.backOff&&this.visitorHold>=CAT_GIVE_WAY.after&&Math.sign(this.queue[0].x-this.x)===Math.sign(this.visitor.trafficPosition.x/.022+700-this.x))this.queue.shift();
      const s=this.queue[0];
      // (a visitor who walks as planned does not walk past her either: she also gives way from her
      // lane while resting in it, or before a crossing she has not begun. Never along the sofa seat.)
      const lane=!this.onSofa&&(s?.type==='walk'||(this.visitor.planned&&(!s||(s.type==='depth'&&!s.started))&&Math.abs(this.z-CAT_PORT.walkZ)<.05));
      if(this.visitorHold>=CAT_GIVE_WAY.after&&lane&&!this.retreating&&!this.turn&&!this.hop&&!this.portal&&!this.chase){
        const away=Math.sign(this.x-700-(this.visitor.trafficPosition.x/.022))||-Math.sign((s?.x??this.x)-this.x)||1;
        // (while Milo lets the two of them past the lounge table, she goes all the way out from in front of it)
        const out=actor?.letPast?.side===away?toPx(letPastAt(away)):this.x;
        const x=Math.max(CAT_GIVE_WAY.min,Math.min(CAT_GIVE_WAY.max,(out-this.x)*away>0?out:this.x+away*CAT_GIVE_WAY.distance/.022));
        // (a depth step was planned from where she stands: she comes back here before taking it)
        if(Math.abs(x-this.x)>4){this.queue.unshift({type:'walk',x,giveWay:true},...(s?.type==='depth'?[{type:'walk',x:this.x}]:[]));this.visitorHold=0;}
      }
      // On her way out to her lane, down from the sofa, and he stands in it, stepped aside for her, before the very place he
      // wants to go in by: neither gets past the other. She walks round him.
      else if(this.visitorHold>=CAT_GIVE_WAY.after&&this.visitor.planned&&this.visitor.waiting&&s?.type==='depth'&&s.started&&s.z>this.z&&this.z>=CAT_GIVE_WAY.open&&!this.retreating&&!this.turn&&!this.hop&&!this.portal&&!this.chase){
        const him=this.visitor.trafficPosition.x,from=(this.x-700)*.022,to=him+(Math.sign(from-him)||1)*CAT_GIVE_WAY.past,x=toPx(to);
        const inWay=(p,r)=>Boolean(p)&&Math.abs(p.y-(870-this.y)*.016)<.6&&Math.hypot(Math.max(Math.min(from,to)-p.x,p.x-Math.max(from,to),0),p.z-this.z)<r;
        if(Math.abs(to-him)>Math.abs(from-him)&&x>CAT_GIVE_WAY.min&&x<CAT_GIVE_WAY.max&&!inWay(actor&&!actor.settled?worldActor(actor):null,CREW_CLEARANCE)&&!inWay(droid?.position,CREW_CLEARANCE)){
          // (and if she was only to go straight out, back to there along her lane)
          if(!this.queue.some(q=>q.type==='walk'))this.queue.splice(1,0,{type:'walk',x:this.x});
          this.queue.unshift({type:'walk',x,giveWay:true});this.visitorHold=0;
        }
      }
      // (a turn on the spot comes nearer nobody: she finishes it, and can then give way)
      else if(this.turn&&this.visitor.planned)this.advanceTurn(dt);
      return;
    }
    this.visitorHold=0;
    // Milo held up by her in his way in front of the lounge table (CAT_CROWD): she gives way.
    if((actor?.catCrowdWait??0)>=CAT_CROWD.after&&!this.retreating&&!this.turn&&!this.hop&&!this.portal&&!this.chase&&!this.onSofa){
      const s=this.queue[0],away=Math.sign(this.x-actor.x)||Math.sign(this.x-(s?.x??this.x))||1;
      const x=Math.max(CAT_GIVE_WAY.min,Math.min(CAT_GIVE_WAY.max,this.x+away*CAT_GIVE_WAY.distance/.022));
      if(Math.abs(x-this.x)>4){this.queue.unshift({type:'walk',x,giveWay:true},...(s?.type==='depth'?[{type:'walk',x:this.x}]:[]));actor.catCrowdWait=0;}
    }
    if(this.turn){this.advanceTurn(dt);return;}
    if(this.turns&&!this.portal){
      const segment=this.queue[0];let desired=null;
      if(this.hop){const sign=this.hop.up?1:-1;desired=Math.atan2((CAT_SOFA.seatX-CAT_SOFA.floorX)*.022*sign,(LOUNGE_SEAT.centerDepth-CAT_SOFA.approachZ)*sign);}
      else if(segment?.type==='depth'&&Math.abs(segment.z-this.z)>.001){if(!this.veering)desired=segment.z<this.z?Math.PI:0;}
      else if(segment?.type==='walk'&&Math.abs(segment.x-this.x)>.001)desired=Math.sign(segment.x-this.x)*Math.PI/2;
      if(desired!==null&&(!this.hop||this.hop.phase==='prepare')&&this.face(desired))return;
    }
    const crossing=this.crossing;
    this.waitingForCrew=Boolean(crossing&&!crossing.active&&!actor?.waitingForCat&&this.crewInCrossing(actor,crossing.seconds));
    this.waitingForDroid=Boolean(crossing&&!crossing.active&&!droid?.waitingForCat&&this.droidInCrossing(droid,crossing.seconds));
    if(this.waitingForCrew||this.waitingForDroid)return;
    // Nor does she walk up to Milo standing or walking where his way comes near her lane, in front
    // of the lounge table (CAT_CROWD): she stops short, and after a moment turns back out of his way.
    if(this.crowdsCrew(actor,dt)){
      this.crewCrowdWait=(this.crewCrowdWait??0)+dt;
      if(this.crewCrowdWait>=CAT_CROWD.after&&!this.retreating&&!this.turn&&!this.chase){
        const s=this.queue[0],away=Math.sign(this.x-actor.x)||-Math.sign(s.x-this.x)||1;
        const x=Math.max(CAT_GIVE_WAY.min,Math.min(CAT_GIVE_WAY.max,this.x+away*CAT_GIVE_WAY.distance/.022));
        if(Math.abs(x-this.x)>4){this.queue.unshift({type:'walk',x,giveWay:true});this.crewCrowdWait=0;}
      }
      return;
    }
    this.crewCrowdWait=0;
    if(this.hop){
      this.hop.started=true;
      while(dt>0&&this.hop){
        const h=this.hop,step=Math.min(dt,h.duration-h.age);h.age+=step;dt-=step;
        // Down she does not leap: to the edge of the seat, over it and down right before it (lucy-descent.js).
        if(!h.up&&h.phase!=='prepare'){
          const place=sofaDescentPlace(h.age+(h.phase==='land'?SOFA_DESCENT.over:0));
          this.x=place.x;this.z=place.z;this.elevation=place.y;
        }else if(h.phase==='flight'){
          const t=h.age/h.duration;
          this.x=CAT_SOFA.floorX+(CAT_SOFA.seatX-CAT_SOFA.floorX)*t;
          this.z=CAT_SOFA.approachZ+(LOUNGE_SEAT.centerDepth-CAT_SOFA.approachZ)*t;
          this.elevation=LOUNGE_SEAT.top*t+4*.30*t*(1-t);
        }
        if(h.age<h.duration)break;
        h.age=0;
        if(h.phase==='prepare'){h.phase='flight';h.duration=h.up?.56:SOFA_DESCENT.over;}
        else if(h.phase==='flight'){h.phase='land';h.duration=h.up?.18:SOFA_DESCENT.seconds-SOFA_DESCENT.over;this.onSofa=h.up;if(h.up){this.elevation=LOUNGE_SEAT.top;this.z=LOUNGE_SEAT.centerDepth;}}
        else{this.hop=null;this.plan();}
      }
      if(dt<=0||this.hop)return;
    }
    if(!this.portal){
      // (waiting by a stair entrance: ask again in a moment)
      if(this.stairWait!=null&&!this.queue.length){this.stairWait-=dt;if(this.stairWait<=0){this.stairWait=null;this.plan();}return;}
      this.stairWait=null;
      const segment=this.queue[0];
      if(segment?.type==='depth'){
        segment.started=true;
        const delta=segment.z-this.z,step=Math.min(Math.abs(delta),this.walkSpeed*.022*dt);
        if(this.veering){
          const h=this.heading;this.x+=Math.sin(h)*step/.022;this.z+=Math.cos(h)*step;this.heading=Math.sign(h)*Math.max(0,Math.abs(h)-step/SOFA_VEER.radius);
        }else this.z+=Math.sign(delta)*step;
        this.depthWalkDistance+=step;
        if(Math.abs(delta)<=step){this.z=segment.z;this.queue.shift();if(!this.busy){const callback=this.onArrive;this.onArrive=null;callback?.();}}
      }else super.update(dt);
      return;
    }
    while(dt>0&&this.portal){
      const p=this.portal,step=Math.min(dt,p.duration-p.age);p.age+=step;dt-=step;
      const t=p.age/p.duration,s=t*t*(3-2*t),previousZ=this.z;
      const turnZ=CAT_PORT.walkZ-CAT_PORT.turnInset;
      if(p.phase==='enter')this.z=t===1?CAT_PORT.insideZ:turnZ+(CAT_PORT.insideZ-turnZ)*t;
      if(p.phase==='transit')this.y=FLOORS[p.from].y+(FLOORS[p.to].y-FLOORS[p.from].y)*s;
      if(p.phase==='exit')this.z=CAT_PORT.insideZ+(turnZ-CAT_PORT.insideZ)*t;
      // Step inward while turning; the nose/tail never swing into the front wall.
      if(p.phase==='turnIn'||p.phase==='turnOut')this.z=CAT_PORT.walkZ-CAT_PORT.turnInset*Math.abs(Math.cos(this.passagePose.yaw));
      if(p.phase!=='transit')this.portalWalkDistance+=Math.abs(this.z-previousZ);
      // Navigation owns the same heading as the rendered passage. In particular
      // the final turn-out frame must survive removal of the portal object.
      this.heading=this.passagePose.yaw;
      if(p.age<p.duration)break;
      p.age=0;
      if(p.phase==='turnIn'){p.phase='open';p.duration=CAT_PORT.doorSeconds;return;}
      else if(p.phase==='open'){p.phase='enter';p.duration=this.passageWalkSeconds;return;}
      else if(p.phase==='enter'){p.phase='close';p.duration=CAT_PORT.doorSeconds;}
      else if(p.phase==='close'){p.phase='transit';p.duration=1.6+Math.abs(p.to-p.from)*1.5;}
      else if(p.phase==='transit'){this.floor=p.to;this.y=FLOORS[p.to].y;p.phase='reopen';p.duration=CAT_PORT.doorSeconds;}
      else if(p.phase==='reopen'){p.phase='exit';p.duration=this.passageWalkSeconds;return;}
      else if(p.phase==='exit'){p.phase='shut';p.duration=CAT_PORT.doorSeconds;}
      else if(p.phase==='shut'){p.phase='turnOut';p.duration=4;this.facing=Math.sign(this.destination.x-CAT_PORT.x)||1;}
      else{this.portal=null;this.z=CAT_PORT.walkZ;this.plan();}
    }
  }
  // giving way: walking back along her lane (whoever replaced the queue since)
  get retreating(){return this.queue[0]?.giveWay===true;}
  // Would her next step in her lane come within CAT_CROWD.pass of the crew, and nearer?
  crowdsCrew(actor,dt){
    const s=this.queue[0];
    if(!actor||s?.type!=='walk'||this.hop||this.portal||this.onSofa||this.elevation>0||this.onStairTrip()||actor.onStairs||actor.climbing||actor.settled)return false;
    if(actor.floor!==this.floor||Math.abs(this.z-CAT_PORT.walkZ)>.05)return false;
    const p=worldActor(actor),x=(this.x-700)*.022,next=x+Math.sign(s.x-this.x)*Math.min(Math.abs(s.x-this.x),this.walkSpeed*dt)*.022;
    const before=Math.hypot(x-p.x,this.z-p.z),after=Math.hypot(next-p.x,this.z-p.z);
    return after<CAT_CROWD.pass&&after<before-1e-9;
  }
  get passagePose(){
    const p=this.portal;if(!p)return null;
    const t=p.age/p.duration,s=t*t*(3-2*t);
    const yaw=this.turnPose?.yaw??(p.phase==='turnIn'?p.yaw+Math.atan2(Math.sin(Math.PI-p.yaw),Math.cos(Math.PI-p.yaw))*s:['open','enter','close'].includes(p.phase)?Math.PI:p.phase==='turnOut'?this.facing*Math.PI/2*s:0);
    // Walk upright across the cabin and only duck at the low duct opening.
    const nearMouth=Math.max(0,Math.min(1,(CAT_PORT.wallZ+.9-this.z)/.9));
    const crouch=nearMouth*nearMouth*(3-2*nearMouth);
    return{phase:p.phase,yaw,crouch};
  }
}

export class Supplies {
  constructor(){
    this.capacity={food:3,water:4,catfood:3};this.supplies={...this.capacity};
    this.delivery=null;this.deliveryCount=0;this.lastDelivery=null;this.onPhase=null;this.onDeliver=null;
    this.catBowl=0;
  }
  has(type){return this.supplies[type]>0;}
  take(type){if(!this.has(type))return false;this.supplies[type]--;if(type==='food')this.preparedMeals=0;return true;}
  eatCatFood(){if(this.catBowl>0){this.catBowl--;return true;}return this.take('catfood');}
  get depleted(){return Object.keys(this.capacity).some(type=>!this.has(type));}
  get needsDelivery(){return Object.keys(this.capacity).some(type=>this.supplies[type]<this.capacity[type]);}
  get phase(){return this.delivery?.phase||'idle';}
  request(){if(this.delivery||!this.needsDelivery)return false;this.delivery={id:++this.deliveryCount,phase:'queued',age:0};this.onPhase?.('queued');return true;}
  cancel(){if(!['queued','transmitting'].includes(this.phase))return false;this.delivery=null;this.onPhase?.('cancelled');return true;}
  transmit(){if(this.phase!=='queued')return false;this.setPhase('transmitting');return true;}
  setPhase(phase){this.delivery.phase=phase;this.delivery.age=0;this.onPhase?.(phase);}
  update(dt){
    if(!this.delivery||this.phase==='queued')return;
    const durations={transmitting:3,inbound:12,unloading:4};
    // Carry surplus time across stages so pausing/frame rate cannot change the order.
    while(dt>0&&this.delivery){
      const stage=this.delivery,step=Math.min(dt,durations[stage.phase]-stage.age);
      stage.age+=step;dt-=step;
      if(stage.phase==='unloading'&&stage.age>=2.1&&!stage.received){
        stage.received=true;this.supplies={...this.capacity};this.lastDelivery=stage.id;this.onDeliver?.();
      }
      if(stage.age<durations[stage.phase])break;
      if(stage.phase==='transmitting')this.setPhase('inbound');
      else if(stage.phase==='inbound')this.setPhase('unloading');
      else{this.delivery=null;this.onPhase?.('complete');}
    }
  }
}

export class CatRoutine {
  constructor(care,{random=Math.random,turns=false,mouseChase=false}={}){
    this.care=care;this.random=random;this.motion=new CatMotion({turns});
    // The cabin clears this until Lucy's grooming surface correction has loaded.
    this.groomAvailable=true;
    this.hunger=this.between(48,90);this.energy=this.between(35,80);this.groomNeed=this.between(20,80);this.curiosity=this.between(30,90);
    this.rest('sleep',this.between(8,16));this.companion=null;this.followLeft=0;this.retargetIn=0;
    this.bunkWake=null;
    this.curtisEncounter=new CurtisCatEncounter();
    this.mouseChase=mouseChase?new CabinMouseChase({random}):null;
  }
  beginBunkWake(visit){
    this.mouseChase?.cancel(this);
    this.energy=100; // Lucy shares the same rested opening as Milo.
    const bunk=getStation('bunk');
    this.motion.floor=bunk.floor;this.motion.x=bunk.x+CAT_BERTH.x;this.motion.y=FLOORS[bunk.floor].y;
    this.motion.queue=[];this.motion.onArrive=null;this.motion.destination=null;this.motion.onDestination=null;
    this.motion.portal=null;this.motion.hop=null;this.motion.turn=null;delete this.motion.pendingHeading;this.motion.onSofa=false;this.motion.elevation=0;this.motion.z=CAT_PORT.walkZ;
    this.mode='sleep';this.modeTime=4;this.remaining=100;this.pendingMove=null;this.playHost=null;this.playRelease=null;
    this.restYaw=CAT_BERTH.yaw;this.motion.heading=this.restYaw;this.bunkWake={visit};
  }
  finishBunkWake(){
    if(!this.bunkWake)return;
    // (called away while she still lies there, or after he has long gone, she is in her lane at once, as before)
    this.motion.z=['uncovering','rising','seated','folding','standing','departing'].includes(this.bunkWake.visit.phase)?CAT_BERTH.land:CAT_PORT.walkZ;
    this.bunkWake=null;this.motion.facing=1;
    this.mode='walk';this.modeTime=0;this.remaining=0;this.restYaw=null;this.pendingMove=null;
    this.motion.walkSpeed=CAT_WALK_SPEED;
    // Out to her lane from where she landed and along it, while Milo is still getting out of bed.
    // She keeps the way she faces when she lands, which is the way out: normal stepping turns handle the rest.
    this.motion.goTo({floor:CAT_SOFA.floor,x:CAT_SOFA.floorX},()=>this.rest('look',this.between(3,6)));
    if(this.motion.z===CAT_PORT.walkZ)this.motion.face(Math.PI/2);
  }
  get bunkHop(){
    const visit=this.bunkWake?.visit;if(!visit)return null;
    const prepareAt=BUNK_PHASE_SECONDS.waking-CAT_WAKE_PREP_SECONDS;
    if(visit.phase==='waking'&&visit.age>=prepareAt)return{up:false,phase:'prepare',age:visit.age-prepareAt,duration:CAT_WAKE_PREP_SECONDS,yaw:0};
    if(visit.phase==='leaving')return{up:false,phase:'flight',age:visit.age,duration:BUNK_PHASE_SECONDS.leaving,yaw:0};
    if(visit.phase==='uncovering'&&visit.age<CAT_WAKE_LAND_SECONDS)return{up:false,phase:'land',age:visit.age,duration:CAT_WAKE_LAND_SECONDS,yaw:0};
    return null;
  }
  between(min,max){return min+(max-min)*this.random();}
  get poseYaw(){return this.motion.turns?(this.motion.turnPose?.yaw??this.motion.heading):!this.motion.busy&&CAT_FREE_REST_MODES.has(this.mode)?this.restYaw:this.motion.laneYaw;}
  canPlayLounge(){return !this.curtisEncounter.requested&&!this.curtisEncounter.active&&!this.mouseChase?.controlled&&this.motion.floor===CAT_SOFA.floor&&!this.motion.portal&&!this.motion.hop&&this.hunger>35&&this.energy>25&&this.mode!=='fetch'&&!this.pendingMove&&Math.abs(this.motion.x-CAT_SOFA.seatX)<220;}
  inviteLounge(brain){
    this.playHost=brain;
    this.depart(()=>{
      if(this.playHost!==brain||!brain.isSeatedInLounge()||brain.leisure!=='cat')return;
      this.mode='joinPlay';this.modeTime=0;
      this.motion.goTo({floor:CAT_SOFA.floor,x:CAT_SOFA.seatX},()=>{
        if(this.playHost===brain&&brain.isSeatedInLounge()&&brain.leisure==='cat'){this.motion.facing=1;this.rest('play',40);}
        else this.rest('look',6);
      });
    },'play');
  }
  rest(mode,duration){
    if(APPROVED_RESTS[mode])duration=mode==='stretch'?8:Math.max(12,duration);
    this.mode=mode;this.modeTime=0;this.remaining=duration;this.motion.walkSpeed=CAT_WALK_SPEED;this.pendingMove=null;
    this.restYaw=null;
    if(CAT_FREE_REST_MODES.has(mode)){
      // Choose once on entry, not while resting. Navigation and bowl-facing stay separate.
      const ways=this.motion.onSofa&&SOFA_WAYS[this.motion.x>SOFA_FAR-1?'far':'edge'],fit=ways&&(ways[mode]??ways.any),fits=fit?fit.map(i=>CAT_REST_YAWS[i]):CAT_REST_YAWS;
      const choices=fits.length>1?fits.filter(yaw=>yaw!==this.lastRestYaw):fits;
      this.restYaw=choices[Math.floor(this.random()*choices.length)];this.lastRestYaw=this.restYaw;
    }
    this.motion.face(this.restYaw??this.motion.facing*Math.PI/2);
  }
  depart(run,kind){
    if(kind!=='mouse')this.mouseChase?.cancel(this);
    if(this.mode==='follow')this.motion.walkSpeed=CAT_WALK_SPEED;
    if(this.mode==='play'&&!this.motion.busy){this.pendingMove={run,kind};this.playHost=null;this.playRelease??={age:0};return;}
    if(!this.motion.busy&&APPROVED_RESTS[this.mode]&&this.remaining>0){
      this.pendingMove={run,kind};this.remaining=Math.min(this.remaining,approvedRestRelease(this.mode,this.modeTime));return;
    }
    if(!this.motion.busy&&['sleep','look','eat','groom'].includes(this.mode)&&this.remaining>0){
      this.pendingMove={run,kind};this.remaining=Math.min(this.remaining,CAT_RISE_TIME);return;
    }
    run();
  }
  canFollow(){
    const actor=this.companion;
    return actor?.busy&&!actor.climbing&&!actor.waitingForHatch&&actor.floor===this.motion.floor&&!this.motion.onSofa&&!this.motion.portal&&!this.motion.hop&&(actor.x-this.motion.x)*actor.facing>40;
  }
  follow(){
    this.depart(()=>{if(!this.canFollow()){this.rest('look',6);return;}this.mode='follow';this.modeTime=0;this.followLeft=this.between(8,18);this.retargetIn=0;},'follow');
  }
  endFollow(){this.motion.goTo({floor:this.motion.floor,x:this.motion.x,stay:true});this.rest('look',this.between(5,9));}
  choose(){
    // Fulfil actual needs, but sample their weights instead of repeating a fixed tour.
    const choices=[['fetch',(this.care.catBowl>0||this.care.has('catfood'))&&this.hunger<70?(100-this.hunger)**2/100:0],['sleep',1+(100-this.energy)**2/100],['groom',this.groomAvailable?1+this.groomNeed**2/100:0],['look',12+this.curiosity*.15],['stretch',8],['prone',10],['follow',this.canFollow()?18:0],['walk',5+this.curiosity**2/100]];
    let draw=this.random()*choices.reduce((sum,[,weight])=>sum+weight,0),mode='walk';
    for(const [candidate,weight]of choices){draw-=weight;if(draw<0){mode=candidate;break;}}
    if(mode==='fetch'){this.fetch();return;}
    if(mode==='follow'){this.follow();return;}
    if(mode!=='walk'){this.rest(mode,this.between(mode==='sleep'?12:6,mode==='sleep'?25:13));return;}
    const places=[{floor:CAT_SOFA.floor,x:840},{floor:getStation('medical').floor,x:940},{floor:2,x:1155},{floor:getStation('console').floor,x:510},{floor:CAT_SOFA.floor,x:SOFA_FAR}].filter(place=>place.floor!==this.motion.floor||Math.abs(place.x-this.motion.x)>40);
    const target=places[Math.floor(this.random()*places.length)];
    this.depart(()=>{this.mode='walk';this.modeTime=0;
      this.motion.goTo(target,()=>{const rest=this.random()<.35?'look':this.random()<(100-this.energy)/(100-this.energy+this.groomNeed+1)?'sleep':this.groomAvailable?'groom':'look';this.rest(rest,this.between(7,18));});
    },'walk');
  }
  update(dt,actor=null,droid=null){
    if(dt<=0)return;
    this.companion=actor;
    if(this.curtisEncounter.update(dt,this,actor,droid))return;
    const chasing=this.mouseChase?.update(dt,this);
    // (the faster pace belongs to following alone, whichever way following ended)
    if(this.mode!=='follow')this.motion.walkSpeed=CAT_WALK_SPEED;
    this.makeRoom(actor);this.motion.mateX=actor?.sofaX??NaN;
    if(this.waitForDroidFood&&!this.care.catBowlFilling){this.waitForDroidFood=false;this.fetch();}
    const wake=this.bunkWake?.visit;
    if(wake&&((wake.phase==='uncovering'&&wake.age>=CAT_WAKE_LAND_SECONDS)||['rising','seated','folding','standing','departing','done'].includes(wake.phase)))this.finishBunkWake();
    if(this.bunkWake){
      const {visit}=this.bunkWake;
      if(visit.phase==='sleeping'){this.mode='sleep';this.modeTime+=dt;this.remaining=100;}
      else if(visit.phase==='waking'){
        // Rise first, then plant the paws and face the landing before jumping.
        this.mode='sleep';this.modeTime+=dt;
        // (rolled up is full at .92 of the rest, lucy-ginger-motion.js: so she unrolls evenly over all of the time)
        const u=Math.min(1,visit.age/CAT_WAKE_RISE);this.remaining=restRemaining(.92*(1-u)+.08*(1-smooth(u*4)));
        if(visit.age>=CAT_WAKE_RISE){
          const turn=this.bunkWake.turn??=createCatTurn(this.motion.heading,0,{duration:BUNK_PHASE_SECONDS.waking-CAT_WAKE_RISE-CAT_WAKE_PREP_SECONDS});
          turn.age=Math.min(turn.duration,visit.age-CAT_WAKE_RISE);
          this.motion.heading=sampleCatTurn(turn).yaw;
          this.motion.turn=turn.age<turn.duration?turn:null;
        }
      }else{this.mode='idle';this.modeTime=0;this.remaining=100;this.motion.turn=null;this.motion.heading=0;}
      return;
    }
    const bounded=value=>Math.max(0,Math.min(100,value)),resting=!this.motion.busy;
    if(!this.motion.turnPose)this.modeTime+=dt;this.hunger=bounded(this.hunger-dt*.36*CABIN_PACE.catDecay);
    this.energy=bounded(this.energy+dt*(resting&&this.mode==='sleep'?3:-.25*CABIN_PACE.catDecay));
    this.groomNeed=bounded(this.groomNeed+dt*(resting&&this.mode==='groom'?-4:.22*CABIN_PACE.catDecay));
    this.curiosity=bounded(this.curiosity+dt*(this.motion.busy?-.8:.3));
    if(chasing)return;
    const hostSeated=this.playHost?.isSeatedInLounge()&&this.playHost.leisure==='cat';
    if(this.playHost&&!hostSeated&&this.mode!=='play'){
      this.playHost=null;
      if(this.pendingMove?.kind==='play')this.pendingMove=null;
      if(this.mode==='joinPlay'){
        this.mode='walk';this.modeTime=0;
        this.motion.goTo({floor:this.motion.floor,x:CAT_SOFA.floorX},()=>this.rest('look',6));
      }
    }
    // A seated host is behind the walking lane and beside the sofa landing.
    // Keep normal crossing reservations for standing crew and the droid.
    const joiningSeatedHost=this.mode==='joinPlay'&&hostSeated&&this.playHost.actor===actor;
    this.motion.update(dt,joiningSeatedHost?null:actor,droid);
    // Held before her way up to or down from the sofa by the crew (in the lounge: his way in and
    // out of his seat runs past her landing, see crewInCrossing), she would wait as long as he sits
    // there. After CAT_GIVE_WAY.after she settles where she is instead (on the seat she cannot give
    // way, CM-14) and decides afresh when that rest ends.
    const m=this.motion;
    this.sofaHeld=m.waitingForCrew&&m.crossing?.sofa?(this.sofaHeld??0)+dt:0;
    if(this.sofaHeld>=CAT_GIVE_WAY.after){
      this.sofaHeld=0;m.hop=null;m.queue=[];m.onArrive=null;m.destination=null;m.onDestination=null;m.waitingForCrew=false;
      this.rest('look',this.between(6,13));return;
    }
    if(this.motion.portal)this.motion.heading=this.motion.passagePose.yaw;
    if(this.motion.turn)return;
    if((actor?.waitingForCat||droid?.waitingForCat)&&!this.motion.busy&&!this.motion.onSofa&&this.motion.z!==CAT_PORT.walkZ&&!this.pendingMove){
      this.depart(()=>{this.mode='walk';this.modeTime=0;this.motion.goTo({floor:this.motion.floor,x:this.motion.x,stay:true},()=>this.rest('look',5));},'yield');
    }
    if(this.mode==='play'){
      if(this.playRelease){
        this.playRelease.age=Math.min(1.2,this.playRelease.age+dt);
        if(this.playRelease.age===1.2){this.playRelease=null;this.mode='look';this.modeTime=Math.min(this.modeTime,1.5);this.remaining=this.pendingMove?CAT_RISE_TIME:5;}
        return;
      }
      if(this.playHost?.isSeatedInLounge()&&this.playHost.leisure==='cat'&&this.hunger>25){this.remaining=5;this.curiosity=bounded(this.curiosity-dt*2);return;}
      this.playHost=null;this.playRelease={age:0};return;
    }
    if(this.mode==='follow'){
      this.followLeft-=dt;this.retargetIn-=dt;
      if(!actor?.busy||actor.climbing||actor.waitingForHatch||actor.floor!==this.motion.floor||this.followLeft<=0||this.hunger<25||(actor.x-this.motion.x)*actor.facing<25){this.endFollow();return;}
      this.motion.walkSpeed=Math.min(CAT_WALK_SPEED*1.6,actor.walkSpeed*1.12);
      if(this.retargetIn<=0){
        const x=Math.max(170,Math.min(this.motion.floor===CAT_SOFA.floor?CAT_SOFA.floorX:1220,actor.x-actor.facing*48));
        if(Math.abs(x-this.motion.x)>12)this.motion.goTo({floor:actor.floor,x});
        this.retargetIn=.6;
      }
      return;
    }
    if(this.mode==='fetch'||this.motion.busy)return;
    if(this.pendingMove){this.remaining-=dt;if(this.remaining<=0){const {run}=this.pendingMove;this.pendingMove=null;run();}return;}
    if(this.hunger<25&&(this.care.catBowl>0||this.care.has('catfood'))){this.fetch();return;}
    this.remaining-=dt;if(this.remaining>0)return;
    if(this.mode==='eat')this.groomNeed=Math.min(100,this.groomNeed+25);
    this.choose();
  }
  // Milo's seat beside the visitor (actor.seatX: about to take it, in it or getting up from it) is right at the edge where she
  // gets up onto the sofa and down again. She makes room for him, and stays at the far end until he has gone: getting down she
  // would have to go through him. What she was going to eat she then goes for.
  makeRoom(actor){
    const m=this.motion,going=m.destination;
    if(!Number.isFinite(actor?.seatX)||!m.onSofa||m.hop?.started||this.curtisEncounter.requested){if(this.foodAfter){this.foodAfter=false;this.fetch();}return;}
    if(going?going.floor===m.floor&&going.x===SOFA_FAR:Math.abs(m.x-SOFA_FAR)<1||this.pendingMove?.kind==='room')return;
    const run=()=>{this.mode='walk';this.modeTime=0;m.goTo({floor:m.floor,x:SOFA_FAR},()=>this.rest('look',this.between(6,13)));};
    if(going){this.foodAfter||=this.mode==='fetch';this.pendingMove=null;m.hop=null;run();}
    else if(this.pendingMove){this.foodAfter||=this.pendingMove.kind==='fetch';this.pendingMove={run,kind:'room'};}
    else this.depart(run,'room');
  }
  fetch(){if(this.curtisEncounter.active||this.curtisEncounter.requested){this.curtisEncounter.feedAfter=true;return;}if(this.care.catBowlFilling){this.waitForDroidFood=true;return;}if(this.mode==='fetch'||this.pendingMove?.kind==='fetch')return;this.depart(()=>{this.mode='fetch';this.modeTime=0;this.motion.walkSpeed=CAT_WALK_SPEED;this.motion.goTo({floor:CAT_BOWL.floor,x:CAT_BOWL.approachX,z:CAT_BOWL.depth},()=>{if(this.care.eatCatFood()){this.motion.facing=-1;this.hunger=100;this.rest('eat',8);}else this.rest(this.groomAvailable?'groom':'look',4);});},'fetch');}
}

export function currentAction(brain){return brain.bathroom?.id??brain.reclineExit?.id??(brain.hatchRepair?brain.cur?.id:brain.smokingVisit?(brain.smokingVisit.seated?'lounge':'smoking'):brain.bunkVisit?'bunk':brain.gymVisit?'gym':brain.consoleVisit?'console':brain.loungeEntry||brain.loungeStow||brain.loungeExit||brain.state==='playingGame'?'lounge':['reading','orderingSupply'].includes(brain.state)?'console':brain.state==='performing'?brain.cur?.id:null);}
export {FLOORS,getStation};
