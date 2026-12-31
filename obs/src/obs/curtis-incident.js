import {plannedPassage} from './station-step.js';
import {worldActor} from './curtis-traffic.js';
import {loungeWorldPose} from './lounge-conversation.js';
import {CURTIS_CAT} from './curtis-cat-encounter.js';
import {stairTrip,rightStairTrip} from './stair-trip.js';
import {combatLane,deckPath,fallPlace,passDroid,HATCH_STOP} from './incident-path.js';
import {STAIRS} from './stair-route.js';
import {CABIN_FLOOR_Y,LOUNGE_TABLE,DECK} from './layout.js';

export const DECK_Y=CABIN_FLOOR_Y[CURTIS_CAT.floor];
// FETCH_AT: from here he is on his own feet (incident-footwork.js), to the wall for the extinguisher and back from it.
export const MEET_X=2.83, FETCH_AT=12.78, CONTROL_AT=17.8;
// When nothing of Curtis is left (creature-change.js).
export const CHANGED_AT=12.9;
export const WATCH_X=MEET_X+.70;
// Distances are measured between the actors' feet. The enlarged head and
// planted fists occupy the first 1.55 m in front of Curtis.
export const CREATURE={width:1.93,height:2.10,depth:1.87,stop:2.46,contact:1.96,reach:2.66};
const pixels=x=>700+x/.022;
const clamp=(n,min,max)=>Math.min(max,Math.max(min,n));
export const ease=(a,b,t)=>{const u=clamp((t-a)/(b-a),0,1);return u*u*(3-2*u);};

// While Curtis screams, the film all but stands still: his first cry has the shot of him to itself, and he answers
// Milo in a second one. And while he changes it goes slowly (the user, 2026-12-30: "it develops too fast"): his arm at less
// than half the pace, the rest of him at a little over half. Everything else in it keeps its place on the film's own clock (t). What is on the screen runs on
// through both (screenTime): his words, his shaking, breath. [from, to] on the screen, and how slowly the film goes on.
const HOLDS=[{from:1.95,to:3.15,slow:.24},{from:5.70,to:11.42,slow:.005},{from:13.80,to:17.90,slow:.42},{from:18.20,to:23.60,slow:.55}],HOLD_EASE=.2;
export const ANSWER={from:6.42,to:11.44}; // the shot of him answering, on the screen's clock
const settled=u=>u*u*u*(1-u/2); // (the area under an ease)
function heldFor({from,to},s){
  const part=(a,b)=>clamp((s-a)/(b-a),0,1),e=HOLD_EASE,out=part(to-e,to);
  return e*settled(part(from,from+e))+(to-from-2*e)*part(from+e,to-e)+e*(out-settled(out));
}
export const filmTime=s=>HOLDS.reduce((t,hold)=>t-(1-hold.slow)*heldFor(hold,s),s);
export function screenTime(t){
  let low=t,high=t+HOLDS.reduce((sum,{from,to})=>sum+to-from,0);
  for(let k=0;k<44;k++){const mid=(low+high)/2;if(filmTime(mid)<t)low=mid;else high=mid;}
  return (low+high)/2;
}
const CONTROL_ON_SCREEN=screenTime(CONTROL_AT);
// How far the pain has hold of him: 0 to 1. The third time it does not let go of him any more (unseen, it sets in while
// the camera is on Lucy).
const agonyAt=s=>Math.max(ease(1.28,1.55,s)*(1-ease(3.85,4.4,s)),ease(6.0,6.6,s)*(1-ease(11.2,12.1,s)),ease(12.35,13.2,s));

// The camera and poses sample this same clock. The hand-off is a continuous
// pose, even if the tab is paused or the renderer misses a frame.
export function incidentFrame(t){
  const clock=t<CONTROL_AT?screenTime(t):t+CONTROL_ON_SCREEN-CONTROL_AT;
  const retreat=ease(9.5,12.7,t),dodge=ease(12.85,14.86,t),turn=ease(13.28,14.12,t),returning=ease(15.68,17.8,t);
  const leap=ease(12.95,13.8,t),land=ease(13.8,14.48,t);
  const advance=.81*leap-.21*land+.67*ease(16.3,17.8,t);
  return {
    // swell: the arm under the dressing, while he says so (unseen again before the change takes it)
    clock,agony:agonyAt(clock),swell:ease(6.3,8.6,clock)*(1-ease(11.5,12.8,clock)),
    shot:clock>=ANSWER.from&&clock<ANSWER.to?'answer':t<1.32?'gather':t<3.32?'pain':t<5.15?'concern':t<7.25?'cat':t<9.38?'arm':t<11.8?'spread':t<12.95?'face':t<14.58?'lunge':t<16.12?'pickup':'ready',
    phase:ease(7.2,9.72,t)+ease(9.66,12.42,t),
    // grip: how far he is bent over the arm, his good hand round it; tear: that hand thrown off it as it bursts open
    grip:1-ease(8.02,8.86,t),tear:ease(7.62,7.90,t),
    miloX:MEET_X-1.42*retreat-.56*dodge-.55*returning,
    miloZ:.78+.63*retreat-2.28*dodge+2.39*returning,
    yaw:1.08+.49*retreat+1.57*turn-1.57*ease(15.85,17.62,t),
    walk:-1.55*retreat-2.36*dodge+2.45*returning,
    advance,curtisX:CURTIS_CAT.x-advance,
    curtisYaw:-.32*ease(1,3,t)-1.25*ease(9.65,11.92,t),
    grab:ease(14.54,15.18,t),held:t>=15.25
  };
}

// His own cry, that ends as something else's; and the first sound that is none of his, as his face goes.
export const VOICE_CHANGE_AT=7.05,GROWL_AT=11.35;
export const MAX_HP={milo:3,curtis:6};
export const FALL_SECONDS=1.32;
const TABLE_GIVES=.34;                                     // s into his fall
// Metres per second. Even the fastest pursuit leaves room to disengage.
// (m/s²: how he gets up to it, and how he stops)
const PACE={gain:11.5,brake:15,run:2.58,backpedal:1.55,close:1.34,chase:1.90,stairApproach:2.42};
// The blow (s): it lands, he can walk again, turn about, and strike once more.
export const SWING={hit:.40,walk:.62,turn:.72,done:.94};
// Half of him beaten down, Curtis comes to himself inside it: once in a fight, and as a film (incident-waking.js). By its own
// clock (s): his hands lock before him; slowly his face goes up, and his head heaves up the cables that hang there; he sinks a
// little, clear of them, and only when they hang still do the convulsions come (the user, 2026-12-31: never both at once);
// he sees Milo, and they go slower while he speaks to him, until Milo answers; it has him again, his hands are back on the
// deck, and the fight goes on.
export const WAKING=Object.freeze({hits:MAX_HP.curtis/2,locks:.25,lifts:1.30,lets:2.85,fits:3.50,sees:5.65,answers:10.05,lost:14.10,slam:14.66,over:15.70,lane:2});
const WAKING_CUES=[[.28,'gasp'],[1.22,'strain'],[WAKING.lifts+.05,'heave'],[WAKING.lets+.22,'slump'],[4.57,'cry'],[WAKING.lost+.02,'roar'],[WAKING.slam,'stomp'],[WAKING.slam+.07,'stomp']];
export const SPRAY={start:.18,lower:.25,capacity:14,reach:4.85,speed:16};
// Keep a reproducible interception in the preview. Live visits use the
// service robot's world position at the start of the cutscene.
export const GUARD={x:-3.65,y:DECK_Y,z:1.13,reach:1.95,impact:.54,recovery:1.03};
// One step to clear the doorway. Curtis reaches the same deck behind Milo.
const EXIT_STEP=.82;
function stairSpeed(trip,at,curtis=false){
  const up=trip.direction>0;
  const flight=up?(curtis?1.12:1.36):(curtis?1.78:2.02);
  const open=curtis?PACE.stairApproach:PACE.run;
  const gap=trip.flightGap(at);
  // The ascending lane follows the longer, outer arc of the hairpin.
  if(trip.betweenFlights(at)&&gap>0)
    return (up?.86:.68)*flight*STAIRS.radius/(STAIRS.radius+trip.direction*trip.lane);
  return flight+(open-flight)*ease(0,1.45,gap);
}

// The creature stops at the back of the doorway, leaving room for Milo
// even if he stands still at the first playable position.
function chaserFrame({trip,chaser,end,endX}){
  const p=trip.frame(chaser);
  // Align the shoulders before the first rail, then clear the final post
  // before turning into the aisle. A long body cannot pivot on the post.
  if(chaser<trip.enterLength){
    const approach=deckPath(trip.fromFloor,p.x,true);
    const u=ease(-2.6,-.45,chaser);
    const start=trip.frame(trip.enterLength);
    // Curtis has already shifted across the aisle. Do not spend the
    // sideways part of Milo's connector walking on the spot.
    if(chaser>0)p.x=trip.from.x+(start.x-trip.from.x)*chaser/trip.enterLength;
    p.z=approach.z+(start.z-approach.z)*u;
    p.yaw=trip.side*Math.PI/2;
  }else if(chaser>=trip.exitStart){
    const out=deckPath(trip.toFloor,endX,true);
    const start=trip.frame(trip.exitStart);
    const u=(chaser-trip.exitStart)/(end-trip.exitStart);
    p.x=start.x+(endX-start.x)*ease(0,.66,u);
    p.z=start.z+(out.z-start.z)*ease(.26,1,u);
    p.yaw=-trip.side*Math.PI/2;
  }else{
    const [first,second]=trip.flights;
    p.fold=ease(first.t1-1.55,first.t1-.6,chaser)*(1-ease(second.t0-.9,second.t0+.15,chaser));
    const lead=.57,begin=first.t1-lead/first.flight.cos,finish=second.t0-lead;
    if(chaser<=begin||chaser>=second.t0)return p;
    if(chaser>=finish){
      const leave=trip.frame(second.t0);
      p.x=leave.x+(chaser-second.t0)*leave.dx;
      p.z=leave.z;p.yaw=leave.yaw;
      return p;
    }
    // A full turn centred on the hips sends the leading fists through
    // the end wall. Steer from the middle of the four contact points.
    const u=(chaser-begin)/(finish-begin);
    const bend=trip.frame(first.t1+(second.t0-first.t1)*u);
    p.x=bend.x-lead*bend.dx;
    p.z=bend.z-lead*bend.dz;
    p.yaw=bend.yaw;
  }
  return p;
}

export class CabinFight {
  get tableAge(){return this.time-this.tableBrokenAt;}
  get wreckAge(){return this.time-this.brokenAt;}
  guardInLane(y,z){
    return this.brokenAt===Infinity&&Math.abs(this.guard.y-y)<=.55&&Math.abs(this.guard.z-z)<=1.25;
  }
  get guardLimit(){
    if(!this.guardInLane(this.y,this.curtisZ)||(this.curtisX-this.guard.x)*this.side<GUARD.reach)return -Infinity;
    return this.guard.x*this.side+GUARD.reach;
  }
  get dodge(){
    const p=this.stairs?.trip.frame(this.stairs.at)??{x:this.miloX,y:this.y,z:1.52},g=this.guard;
    return (1-ease(.65,2.12,Math.abs(p.x-g.x)))*(1-ease(.2,.82,Math.abs(p.y-g.y)))*
      (1-ease(.90,1.25,Math.abs(p.z-g.z)))*(1-ease(.1,.55,this.wreckAge));
  }
  get passWreck(){
    if(Math.abs(this.guard.y-this.y)>.55||this.stairs||Math.abs(this.guard.z-1.52)>1.25)return 0;
    return ease(.05,.42,this.wreckAge)*(1-ease(1.46,2.72,Math.abs(this.miloX-this.guard.x+this.wreckSide*1.24)));
  }
  // (while Curtis comes to himself: under the cables along the open side, and Milo before him)
  get miloZ(){
    if(this.waking!==null)return Math.max(WAKING.lane-.04,passDroid(this.floor,this.miloX,this.guard,this.dodge,this.passWreck));
    return passDroid(this.floor,this.miloX,this.guard,this.dodge,this.passWreck);
  }
  get curtisPath(){
    const s=this.curtisStairs;
    const floor=s?(s.chaser<s.trip.exitStart?s.trip.fromFloor:s.trip.toFloor):this.floor;
    return deckPath(floor,this.curtisX,true);
  }
  get curtisZ(){return this.waking!==null?WAKING.lane:this.curtisStairs?.point.z??this.curtisPath.z;}
  get dodgeYaw(){
    const dx=this.miloX-this.guard.x;
    const u=clamp((Math.abs(dx)-.65)/1.47,0,1);
    const slope=(deckPath(this.floor,this.miloX+.04).z-deckPath(this.floor,this.miloX-.04).z)/.08;
    return -Math.atan(slope)+.43*Math.sign(dx)*4*u*(1-u)*(this.miloZ-deckPath(this.floor,this.miloX).z)/.61;
  }
  get curtisLife(){return MAX_HP.curtis-this.hits;}
  get down(){return this.life===0||this.curtisLife===0;}
  get finished(){return this.down&&this.fall>=FALL_SECONDS;}
  get curtisStairs(){return this.pursuit[0];}
  get gap(){
    if(!this.curtisStairs)return (this.curtisX-this.miloX)*this.side;
    // Distance along the route, including any deck Milo has already crossed.
    const last=this.pursuit.at(-1);
    const ahead=this.stairs?last.at-last.end:(last.endX-this.miloX)*this.side;
    return this.pursuit.reduce((d,s)=>d+s.end-s.chaser,ahead);
  }
  get y(){return CABIN_FLOOR_Y[this.floor];}
  get jet(){return this.spray>=SPRAY.start&&Number.isFinite(this.spray);}
  get aim(){return ease(0,1,this.hose);}
  discharge(dt,held,sound){
    if(!held||!this.remaining||this.hurt>=.34||this.swing<SWING.turn){
      this.spray=Infinity;this.hose=Math.max(0,this.hose-dt/SPRAY.lower);
      return;
    }
    this.facing=this.side;
    const wasOpen=this.jet;
    this.hose=Math.min(1,this.hose+dt/SPRAY.start);
    if(this.hose<1)return;
    if(!wasOpen){this.sprayAlarm=true;sound('spray');}
    const used=Math.min(dt,this.remaining);
    this.spray=(wasOpen?this.spray:SPRAY.start)+used;
    this.remaining=Math.max(0,this.remaining-used);
    if(this.remaining<1e-9)this.remaining=0;
  }
  get stairRoute(){
    const tower=this.side===1?stairTrip:rightStairTrip;
    const to=this.floor===1?2:1;
    return this.floor===0?null:tower(this.floor,to,combatLane(this.floor,to,-this.side));
  }
  constructor(guard=GUARD){
    this.guard={x:guard.x,y:guard.y,z:guard.z};
    this.wreckSide=1;this.smashYaw=0;
    const frame=incidentFrame(CONTROL_AT);
    this.miloX=frame.miloX;this.curtisX=frame.curtisX;this.facing=1;
    this.floor=CURTIS_CAT.floor;this.side=1;this.stairs=null;this.pursuit=[];
    this.travel=0;this.stride=0;this.stepWeight=0;this.velocity=0;this.pace=this.carry=0;this.time=0;this.life=MAX_HP.milo;this.hits=0;this.fall=0;
    this.swing=Infinity;this.spray=Infinity;this.pushed=0;this.sprayAlarm=false;this.remaining=SPRAY.capacity;this.hose=0;
    this.tableStrike=0;this.tableBrokenAt=this.tableCrushedAt=Infinity;this.tableSide=1;
    this.smash=0;this.brokenAt=Infinity;
    this.stun=0;this.hurt=0;this.pounce=0;this.cooldown=.9;this.result=null;this.waking=null;this.woke=false;
    this.holds=false; // (he has words to say, and does not go for Milo while they last: incident-battle.js)
  }
  strikeTable(dt,sound){
    if(!this.tableStrike){
      const route=this.curtisStairs;
      if(this.tableAge>=0||this.smash||this.pounce||route&&route.chaser>=0)return false;
      if((route?.trip.fromFloor??this.floor)!==DECK.HABITATION)return false;
      const side=route?-route.trip.side:this.side;
      const ahead=(this.curtisX-LOUNGE_TABLE.x)*side;
      if(ahead<LOUNGE_TABLE.width/2||ahead>LOUNGE_TABLE.width/2+1.55)return false;
      this.tableSide=side;
    }
    const before=this.tableStrike;
    this.tableStrike+=dt;
    if(before<GUARD.impact&&this.tableStrike>=GUARD.impact){
      this.tableBrokenAt=this.time;sound('table');
    }
    if(this.tableStrike>=GUARD.recovery)this.tableStrike=0;
    return true;
  }
  intercept(dt,sound){
    if(this.strikeTable(dt,sound))return true;
    if(!this.smash){
      if(this.brokenAt!==Infinity)return false;
      const p=this.curtisStairs?.point??{x:this.curtisX,y:this.y,z:this.curtisZ};
      const dx=this.guard.x-p.x,dz=this.guard.z-p.z;
      // Compare world height too: different flights can share the same X.
      if(!this.guardInLane(p.y,p.z)||Math.abs(dx)>GUARD.reach+.001)return false;
      this.smashYaw=Math.atan2(dx,dz);
      this.wreckSide=dx>0?-1:1;
      this.pounce=0;
    }
    const last=this.smash;
    this.smash+=dt;
    if(last<GUARD.impact&&this.smash>=GUARD.impact){
      this.brokenAt=this.time;sound('smash');
    }
    if(this.smash>=GUARD.recovery)this.smash=0;
    return true;
  }
  // Neither of them moves from where he stands, whatever is pressed.
  wake(dt,sound){
    const before=this.waking;this.waking+=dt;this.swing+=dt;this.velocity=0;
    for(const [at,id]of WAKING_CUES)if(before<at&&this.waking>=at)sound(id);
    if(this.waking>=WAKING.over){this.waking=null;this.cooldown=1.1;}
  }
  queuePursuit(trip){
    // Milo can start another trip before Curtis has cleared the previous one.
    // The negative part of each route is the walk across its starting deck.
    const startX=this.pursuit.at(-1)?.endX??this.curtisX;
    const chaser=(startX-trip.from.x)*trip.side;
    const end=trip.length-(trip.direction>0?.8:1.14);
    const endX=trip.to.x+trip.side*(CREATURE.contact-EXIT_STEP);
    const s={trip,chaser,end,endX};
    s.point=chaserFrame(s);
    this.pursuit.push(s);
    return s;
  }
  enterStairs(trip){
    const s=this.queuePursuit(trip);
    s.at=(trip.from.x-this.miloX)*this.side;
    s.exit=trip.length+EXIT_STEP;s.entry=incidentFrame(CONTROL_AT).walk+this.travel;
    this.stairs=s;
    this.pounce=this.stun=this.hurt=this.pushed=0;
    this.swing=this.spray=Infinity;
    this.facing=-this.side;
  }
  climb(dt){
    const s=this.stairs,{trip,at}=s;
    s.at=Math.min(s.exit,at+dt*stairSpeed(trip,at));
    this.travel+=s.at-at;this.velocity=(s.at-at)/dt;
    this.miloX=trip.frame(s.at).x;
    if(s.at>=s.exit){
      this.floor=trip.toFloor;this.side=trip.side;
      this.stairs=null;this.velocity=0;this.pace=0;this.carry=-this.side*PACE.run; // (he runs on, if he is told to)
    }
  }
  followStairs(dt,sound){
    const s=this.curtisStairs;
    if(this.intercept(dt,sound))return;
    const limit=s===this.stairs?s.at-3.15:s.end;
    s.chaser=Math.max(s.chaser,Math.min(limit,s.chaser+dt*stairSpeed(s.trip,s.chaser,true)));
    s.point=chaserFrame(s);this.curtisX=s.point.x;
    if(s.chaser>=s.end){
      this.pursuit.shift();
      this.cooldown=.8;
    }
  }
  update(dt,input={},sound=()=>{}){
    if(dt<=0||this.finished)return;
    const stairs=this.curtisStairs,behind=stairs?.chaser,x=this.curtisX,side=this.side;
    this.advance(dt,input,sound);
    // Count every displacement, including lunges and backward reactions.
    // The stair coordinate stays monotone when the route doubles back.
    const travel=stairs?stairs.chaser-behind:(x-this.curtisX)*side;
    this.stride+=travel;
    this.stepWeight=clamp(this.stepWeight+dt*(Math.abs(travel)>1e-6?8:-6),0,1);
  }
  advance(dt,{left,right,shift,attack,spray,up},sound){
    if(this.down){
      dt=Math.min(dt,FALL_SECONDS-this.fall);
      const before=this.fall;this.fall+=dt;this.time+=dt;
      // Beside the lounge table he comes down on it.
      if(this.curtisLife===0&&before<TABLE_GIVES&&this.fall>=TABLE_GIVES&&fallPlace(this.floor,this.curtisX,this.side,Math.min(2,this.curtisZ),this.gap).onTable){
        this.tableCrushedAt=this.time;if(this.tableAge<0){this.tableSide=this.side;this.tableBrokenAt=this.time;sound?.('table');}
      }
      this.velocity=0;this.swing+=dt;this.spray=Infinity;this.hose=0;
      this.hurt=Math.max(0,this.hurt-dt);this.stun=Math.max(0,this.stun-dt);
      this.pounce=Math.max(0,this.pounce-dt);
      return;
    }
    if(!this.time&&!left&&!right&&!attack&&!(spray&&this.remaining))return;
    this.time+=dt;
    if(this.waking!==null){this.wake(dt,sound);return;}
    if(this.stairs){this.climb(dt);this.followStairs(dt,sound);return;}
    this.hurt=Math.max(0,this.hurt-dt);this.stun=Math.max(0,this.stun-dt);
    this.cooldown=Math.max(0,this.cooldown-dt);
    this.pushed=Math.max(0,this.pushed-dt);
    // (once he has done reeling from that blow, on a level deck, and Milo is on his feet)
    if(!this.woke&&this.hits>=WAKING.hits&&!this.stun&&!this.hurt&&!this.curtisStairs&&this.swing>=SWING.done){
      this.woke=true;this.waking=0;this.pounce=this.pushed=this.smash=this.tableStrike=0;
      this.hose=0;this.spray=Infinity;this.pace=this.velocity=0;this.facing=this.side;return;
    }
    const side=this.side;
    const axis=up&&this.floor===1&&this.miloX<=-8?-1:Number(!!right)-Number(!!left);
    this.discharge(dt,spray,sound);
    if(this.swing>=SWING.turn&&!this.hose&&this.hurt<.34){
      if(shift)this.facing=side;
      else if(axis)this.facing=axis;
      // (after the blow that brings Curtis to himself none follows until that is over)
      if(attack&&this.swing>=SWING.done&&(this.woke||this.hits<WAKING.hits)){this.swing=0;sound('swing');}
    }
    if(this.carry){if(axis*this.carry>0&&!shift)this.pace=this.carry;this.carry=0;}
    const last=this.miloX;
    const speed=this.hurt>.36?-2.1*side:this.hose?-side*1.08*this.aim:
      axis*(shift?PACE.backpedal:PACE.run)*(this.swing<SWING.walk?.22:1);
    // Nobody is at full speed at once, nor stands still at once. A blow throws him back as it lands.
    const change=(speed-this.pace),most=dt*(speed*this.pace<0||Math.abs(speed)<Math.abs(this.pace)?PACE.brake:PACE.gain);
    this.pace=this.hurt>.36?speed:this.pace+clamp(change,-most,most);
    // Project along the aisle toward Curtis. After a stair turn the very
    // same distance and collision rules work with right and left exchanged.
    const trip=up&&this.floor===1&&side===1?stairTrip(1,0,combatLane(1,0,-1)):this.stairRoute;
    const limit=trip?trip.from.x*side:side<0?-HATCH_STOP:-10.8;
    const behind=this.pursuit.at(-1)?.endX??this.curtisX;
    this.miloX=side*clamp((last+this.pace*dt)*side,limit,behind*side-CREATURE.contact);
    this.velocity=(this.miloX-last)/dt;if(Math.abs(this.velocity)<Math.abs(this.pace))this.pace=this.velocity;this.travel+=(this.miloX-last)*this.facing;
    if(trip&&this.miloX*side<=limit+.001&&axis===-side&&this.swing>=SWING.walk&&!this.hose&&!this.hurt){
      this.enterStairs(trip);return;
    }
    const previous=this.swing;this.swing+=dt;
    // The controls already work on the destination floor. Hits cannot
    // cross decks, and Curtis keeps moving even if Milo is stationary.
    if(this.curtisStairs){this.followStairs(dt,sound);return;}
    if(previous<SWING.hit&&this.swing>=SWING.hit&&this.facing===side&&this.gap<=CREATURE.reach){
      this.tableStrike=this.smash=0;this.hits++;this.stun=.92;this.pounce=0;this.cooldown=1.32;sound('impact');
      sound(this.curtisLife?'flinch':'fall');
      if(!this.curtisLife){this.sprayAlarm=false;this.result='defeated';this.velocity=0;return;}
    }
    // The first droplets must reach the creature before interrupting it.
    const push=this.jet&&this.gap<=SPRAY.reach&&this.gap-1.6<=(this.spray-SPRAY.start)*SPRAY.speed;
    if(push){
      this.tableStrike=this.smash=0;this.pushed=.28;this.pounce=0;this.cooldown=.86;
    }
    if(push||this.stun>0){
      const retreat=push?3.25:4.6*ease(.43,.88,this.stun);
      // A robot behind Curtis stops the knockback. He can turn and
      // smash it when the pressure or stun wears off.
      const behind=(this.guard.x-this.curtisX)*side;
      const room=behind>0&&this.guardInLane(this.y,this.curtisZ)?behind-1.45:Infinity;
      this.curtisX+=side*Math.max(0,Math.min(dt*retreat,room,11.25-this.curtisX*side));
    }else if(this.pushed<=0){
      if(this.intercept(dt,sound))return;
      if(this.pounce>0){
        const before=this.pounce;this.pounce=Math.max(0,before-dt);
        if(before>.29&&before<.51)this.curtisX=side*Math.max(this.miloX*side+CREATURE.contact,this.curtisX*side-dt*2.15,this.guardLimit);
        if(before>.31&&this.pounce<=.31&&this.gap<CREATURE.reach){
          this.life--;this.hurt=.61;this.spray=Infinity;this.hose=0;sound(this.life?'hurt':'miloFall');
          if(this.life===0){this.result='caught';this.velocity=0;return;}
        }
      }else if(this.gap<CREATURE.stop+.16&&!this.cooldown&&!this.holds){
        this.pounce=.88;this.cooldown=2.1;sound('snarl');
      }else if(this.gap>CREATURE.stop){
        const speed=PACE.close+(PACE.chase-PACE.close)*ease(2.7,4.3,this.gap);
        const step=Math.min(this.gap-CREATURE.stop,dt*speed);
        const travel=Math.min(step,Math.max(0,this.curtisX*side-this.guardLimit));
        this.curtisX-=side*travel;
      }
    }
  }
}

// Confirm physical arrival on the same deck before handing off to the film.
export function miloNearCurtis(actor,brain,curtis){
  if(actor.floor!==CURTIS_CAT.floor||actor.climbing||actor.onStairs)return false;
  const seated=!actor.busy&&(brain.loungeEntry||brain.loungeExit||brain.loungeStow||brain.actStation==='lounge');
  const p=seated?loungeWorldPose(brain):worldActor(actor),q=curtis.trafficPosition;
  // Converting the aisle's pixel coordinate back to metres can make 3 m
  // read as 3.000000000000001 m.
  return Math.hypot(p.x-q.x,p.z-q.z)<=CURTIS_CAT.radius+1e-9;
}

export class CurtisIncident {
  // onChanged(): he has changed, and it was seen.
  constructor({actor,brain,curtis,cat,droid,prepare,onChanged=()=>{}}){
    Object.assign(this,{actor,brain,curtis,cat,droid,prepare,onChanged});
    this.time=0;this.active=false;this.ready=false;this.gathering=false;
  }
  invite(){
    const {curtis,cat,actor,brain}=this;
    this.gathering=true;this.seat=curtis.step;this.seat.gathering=true;this.startedAt=curtis.time;
    this.riseAt=null;this.togetherAt=null;this.inviteLucy=false;this.backedAway=false;this.retreatGait=null;
    const e=cat.curtisEncounter;e.story=this;
    if(!this.ready&&!this.loading){
      this.loading=true;
      this.prepare().then(()=>{this.ready=true;}).catch(error=>{
        console.error('Curtis scene preparation failed',error);
        if(this.gathering)this.release();
      }).finally(()=>{this.loading=false;});
    }
    // Leave a bed, a seat or a workstation through its normal exit.
    const seat=this.seat;
    const approach=()=>{
      if(!this.gathering||seat!==curtis.step||brain.deferDeparture(approach))return;
      // A queued station callback would send him back when the robot finishes.
      if(brain.droidRoutine)brain.droidRoutine.crewRequest=null;
      brain.health.cancelTreatment();brain.loungeCompanion=null;brain.gamePending=false;
      brain.want=null;brain.scene.obsUI?.hideWant();
      brain.cur=null;brain.actStation=null;brain.state='goingTo';brain.actKey='going';
      this.walking=true;
      actor.goTo({floor:CURTIS_CAT.floor,x:pixels(WATCH_X)});
    };
    approach();
  }
  gather(){
    const {curtis,cat,actor,brain}=this;
    if(this.active)return;
    const step=curtis.step,e=cat.curtisEncounter;
    if(!this.gathering){
      if(curtis.active&&step?.kind==='relax'&&step.gather&&curtis.age>=1.5){
        step.gather=false;
        this.invite();
      }
      return;
    }
    const elapsed=curtis.time-this.startedAt;
    if(!curtis.active||elapsed>CURTIS_CAT.wait-10||e.phase==='cancelled'&&e.visit===curtis.visits){
      this.release();return;
    }
    this.inviteLucy=elapsed>=1.8;
    const arrived=x=>this.walking&&!actor.busy&&actor.floor===CURTIS_CAT.floor&&Math.abs(actor.x-pixels(x))<.5;
    const watching=e.active&&e.phase==='notice'&&!cat.motion.turn&&cat.motion.floor===CURTIS_CAT.floor&&
      Math.abs(cat.motion.x-pixels(CURTIS_CAT.x))<.5;
    if(this.riseAt===null){
      if(step!==this.seat){this.release();return;}
      step.duration=Math.max(step.duration,curtis.age+1);
      if(!arrived(WATCH_X))return;
      actor.facing=1;
      if(!this.ready||!watching)return;
      this.togetherAt??=curtis.time;
      if(curtis.time-this.togetherAt<1.5)return;
      this.riseAt=curtis.time;
      curtis.riseForIncident();
      return;
    }
    const retreat=curtis.time-this.riseAt-1.55;
    if(retreat>=0&&!this.backedAway){
      // Play one planted step in reverse, keeping Milo turned towards Curtis.
      const duration=1.65,distance=WATCH_X-MEET_X;
      const pose=plannedPassage(distance,duration-retreat,duration);
      this.retreatGait=pose.gait;
      actor.x=pixels(MEET_X+distance*pose.fraction);
      this.backedAway=retreat>=duration;
      if(this.backedAway)cat.motion.face(Math.PI);
    }
    if(!this.backedAway||step?.kind!=='incident'||!arrived(MEET_X)||!watching||!miloNearCurtis(actor,brain,curtis))return;
    this.guard={...(this.droid?.position??GUARD)};
    this.active=true;this.gathering=false;this.walking=false;actor.facing=1;
  }
  release(){
    const {curtis,cat}=this,e=cat.curtisEncounter;
    if(this.seat)this.seat.gathering=false;
    if(e.active)e.finish(cat,{cancelled:true});
    e.story=null;
    if(curtis.step===this.seat||curtis.step?.kind==='incident')curtis.step.duration=curtis.age;
    if(this.walking){this.brain.state='idle';this.brain.actKey='idle';this.brain.idleT=0;}
    this.walking=false;this.gathering=false;this.backedAway=false;
  }
  tick(dt,input,sound){
    if(!this.active||!(dt>0))return;
    // Lucy keeps running after control passes to Milo, independently of retries.
    const before=this.time;
    if(!this.fight)this.time=Math.min(CONTROL_AT,filmTime(screenTime(before)+dt));
    if(this.cat.curtisEncounter.active)this.cat.update(this.fight?dt:this.time-before);
    if(this.fight){this.fight.update(dt,input,sound);return;}
    for(const [at,id] of [[5.21,'catStartled'],[6.24,'catFleeing'],[VOICE_CHANGE_AT,'change'],[GROWL_AT,'growl'],[12.95,'lunge'],[15.25,'pickup']]){
      if(before<at&&this.time>=at)sound(id);
    }
    if(before<CHANGED_AT&&this.time>=CHANGED_AT)this.onChanged();
    if(this.time>=CONTROL_AT)this.fight=new CabinFight(this.guard);
  }
}
