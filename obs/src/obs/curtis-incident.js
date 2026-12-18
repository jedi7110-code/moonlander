import {worldActor} from './curtis-traffic.js';
import {loungeWorldPose} from './lounge-conversation.js';
import {CURTIS_CAT} from './curtis-cat-encounter.js';
import {stairTrip,rightStairTrip} from './stair-trip.js';
import {STAIRS} from './stair-route.js';
import {CABIN_FLOOR_Y} from './layout.js';

export const DECK_Y=CABIN_FLOOR_Y[CURTIS_CAT.floor];
export const MEET_X=2.83, CONTROL_AT=17.8;
// Distances are measured between the actors' feet. The enlarged head and
// planted fists occupy the first 1.55 m in front of Curtis.
export const CREATURE={width:1.93,height:2.10,depth:1.87,stop:2.46,contact:1.96,reach:2.66};
const pixels=x=>700+x/.022;
const clamp=(n,min,max)=>Math.min(max,Math.max(min,n));
export const ease=(a,b,t)=>{const u=clamp((t-a)/(b-a),0,1);return u*u*(3-2*u);};

// The camera and poses sample this same clock. The hand-off is a continuous
// pose, even if the tab is paused or the renderer misses a frame.
export function incidentFrame(t){
  const retreat=ease(9.5,12.7,t),dodge=ease(12.85,14.86,t),turn=ease(14,14.88,t),returning=ease(15.68,17.8,t);
  const leap=ease(12.95,13.8,t),land=ease(13.8,14.48,t);
  const advance=.81*leap-.21*land+.67*ease(16.3,17.8,t);
  return {
    shot:t<1.32?'gather':t<3.32?'pain':t<5.15?'concern':t<7.25?'cat':t<9.38?'arm':t<11.8?'spread':t<12.95?'face':t<14.58?'lunge':t<16.12?'pickup':'ready',
    phase:ease(7.2,9.72,t)+ease(9.66,12.42,t),
    grip:ease(1.18,1.93,t)*(1-ease(7.16,7.88,t)),
    miloX:MEET_X-1.42*retreat-.56*dodge-.55*returning,
    miloZ:.78+.63*retreat-2.28*dodge+2.39*returning,
    yaw:1.08+.49*retreat+1.57*turn-1.57*returning,
    walk:-1.55*retreat-2.36*dodge+2.45*returning,
    advance,curtisX:CURTIS_CAT.x-advance,
    curtisYaw:-.32*ease(1,3,t)-1.25*ease(9.65,11.92,t),
    lunge:leap-land,grab:ease(14.54,15.18,t),held:t>=15.25
  };
}

export const VOICE_CHANGE_AT=7.05;
export const MAX_HP={milo:3,curtis:6};
export const FALL_SECONDS=1.32;
export const SPRAY={start:.18,lower:.25,capacity:14,reach:4.85,speed:16};
// Keep a reproducible interception in the preview. Live visits use the
// service robot's world position at the start of the cutscene.
export const GUARD={x:-3.65,y:DECK_Y,z:1.13,reach:1.95,impact:.54,recovery:1.03};
// Descend on the inside lane. Slow the body through the hairpin and
// convert the shorter arc to the route's centreline coordinate.
function descentSpeed(trip,at,open,flight){
  if(trip.direction>0)return open;
  if(trip.betweenFlights(at)&&trip.flightGap(at)>0)
    return .68*flight*STAIRS.radius/(STAIRS.radius-trip.lane);
  return flight+(open-flight)*ease(0,1.45,trip.flightGap(at));
}

export class CabinFight {
  get wreckAge(){return this.time-this.brokenAt;}
  guardInLane(y,z){
    return this.brokenAt===Infinity&&Math.abs(this.guard.y-y)<=.55&&Math.abs(this.guard.z-z)<=1.25;
  }
  get guardLimit(){
    if(!this.guardInLane(this.y,1.35)||(this.curtisX-this.guard.x)*this.side<GUARD.reach)return -Infinity;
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
  get miloZ(){
    const offset=this.guard.z<=1.52?this.guard.z+.99-1.52:this.guard.z-.99-1.52;
    return 1.52+Math.sign(offset)*Math.max(Math.abs(offset)*this.dodge,.34*this.passWreck);
  }
  get dodgeYaw(){
    const dx=this.miloX-this.guard.x;
    const u=clamp((Math.abs(dx)-.65)/1.47,0,1);
    return .43*Math.sign(dx)*4*u*(1-u)*(this.miloZ-1.52)/.61;
  }
  get curtisLife(){return MAX_HP.curtis-this.hits;}
  get down(){return this.life===0||this.curtisLife===0;}
  get finished(){return this.down&&this.fall>=FALL_SECONDS;}
  get gap(){return (this.curtisX-this.miloX)*this.side;}
  get y(){return CABIN_FLOOR_Y[this.floor];}
  get jet(){return this.spray>=SPRAY.start&&Number.isFinite(this.spray);}
  get aim(){return ease(0,1,this.hose);}
  discharge(dt,held,sound){
    if(!held||!this.remaining||this.hurt>=.34||this.swing<.60){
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
    return this.floor===0?null:tower(this.floor,this.floor===1?2:1,{fromZ:1.52});
  }
  constructor(guard=GUARD){
    this.guard={x:guard.x,y:guard.y,z:guard.z};
    this.wreckSide=1;this.smashYaw=0;
    const frame=incidentFrame(CONTROL_AT);
    this.miloX=frame.miloX;this.curtisX=frame.curtisX;this.facing=1;
    this.floor=CURTIS_CAT.floor;this.side=1;this.stairs=null;
    this.travel=0;this.stride=0;this.stepWeight=0;this.velocity=0;this.time=0;this.life=MAX_HP.milo;this.hits=0;this.fall=0;
    this.swing=Infinity;this.spray=Infinity;this.pushed=0;this.sprayAlarm=false;this.remaining=SPRAY.capacity;this.hose=0;
    this.smash=0;this.brokenAt=Infinity;
    this.stun=0;this.hurt=0;this.pounce=0;this.cooldown=.9;this.result=null;
  }
  intercept(dt,sound){
    if(!this.smash){
      if(this.brokenAt!==Infinity)return false;
      const p=this.stairs?.trip.frame(this.stairs.chaser)??{x:this.curtisX,y:this.y,z:1.35};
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
  enterStairs(trip){
    const at=(trip.from.x-this.miloX)*this.side;
    this.stairs={trip,at,chaser:at-this.gap,entry:incidentFrame(CONTROL_AT).walk+this.travel};
    this.pounce=this.stun=this.hurt=this.pushed=0;
    this.swing=this.spray=Infinity;
    this.facing=-this.side;
  }
  followStairs(dt,sound){
    const s=this.stairs,{trip}=s;
    // Follow one continuous path around the switchback. Space the actors
    // by distance travelled, even when the two flights overlap on screen.
    const previous=s.at,behind=s.chaser;
    s.at=Math.min(trip.length+3.25,s.at+dt*descentSpeed(trip,previous,3.04,2.02));
    if(!this.intercept(dt,sound)){
      // On the switchback X reverses direction. Use the 3D proximity
      // check above instead of extending an aisle barrier up the stairs.
      s.chaser=Math.max(behind,Math.min(s.at-3.15,behind+dt*descentSpeed(trip,behind,3.42,1.78)));
    }
    this.travel+=s.at-previous;
    this.velocity=(s.at-previous)/dt;
    this.miloX=trip.frame(s.at).x;this.curtisX=trip.frame(s.chaser).x;
    if(!this.smash&&s.chaser>=trip.length&&s.at>=trip.length+3.25){
      this.floor=trip.toFloor;this.side=-this.side;
      this.facing=this.side;this.stairs=null;this.cooldown=.8;this.velocity=0;
    }
  }
  update(dt,input={},sound=()=>{}){
    if(dt<=0||this.finished)return;
    const stairs=this.stairs,behind=stairs?.chaser,x=this.curtisX,side=this.side;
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
      this.fall+=dt;this.time+=dt;
      this.velocity=0;this.swing+=dt;this.spray=Infinity;this.hose=0;
      this.hurt=Math.max(0,this.hurt-dt);this.stun=Math.max(0,this.stun-dt);
      this.pounce=Math.max(0,this.pounce-dt);
      return;
    }
    if(!this.time&&!left&&!right&&!attack&&!(spray&&this.remaining))return;
    this.time+=dt;
    if(this.stairs){this.followStairs(dt,sound);return;}
    this.hurt=Math.max(0,this.hurt-dt);this.stun=Math.max(0,this.stun-dt);
    this.cooldown=Math.max(0,this.cooldown-dt);
    this.pushed=Math.max(0,this.pushed-dt);
    const side=this.side;
    const axis=up&&this.floor===1&&this.miloX<=-8?-1:Number(!!right)-Number(!!left);
    this.discharge(dt,spray,sound);
    if(this.swing>=.60&&!this.hose&&this.hurt<.34){
      if(shift)this.facing=side;
      else if(axis)this.facing=axis;
      if(attack){this.swing=0;sound('swing');}
    }
    const last=this.miloX;
    const speed=this.hurt>.36?-2.1*side:this.hose?-side*1.08*this.aim:
      axis*(shift?1.12:2.58)*(this.swing<.48?.32:1);
    // Project along the aisle toward Curtis. After a stair turn the very
    // same distance and collision rules work with right and left exchanged.
    const trip=up&&this.floor===1&&side===1?stairTrip(1,0,{fromZ:1.52}):this.stairRoute;
    const limit=trip?trip.from.x*side:-10.8;
    this.miloX=side*clamp((last+speed*dt)*side,limit,this.curtisX*side-CREATURE.contact);
    this.velocity=(this.miloX-last)/dt;this.travel+=(this.miloX-last)*this.facing;
    if(trip&&this.miloX*side<=limit+.001&&axis===-side&&this.swing>=.6&&!this.hose&&!this.hurt){
      this.enterStairs(trip);return;
    }
    const previous=this.swing;this.swing+=dt;
    if(previous<.245&&this.swing>=.245&&this.facing===side&&this.gap<=CREATURE.reach){
      this.smash=0;this.hits++;this.stun=.92;this.pounce=0;this.cooldown=1.32;sound('impact');
      sound(this.curtisLife?'flinch':'fall');
      if(!this.curtisLife){this.sprayAlarm=false;this.result='defeated';this.velocity=0;return;}
    }
    // The first droplets must reach the creature before interrupting it.
    const push=this.jet&&this.gap<=SPRAY.reach&&this.gap-1.6<=(this.spray-SPRAY.start)*SPRAY.speed;
    if(push){
      this.smash=0;this.pushed=.28;this.pounce=0;this.cooldown=.86;
    }
    if(push||this.stun>0){
      const retreat=push?3.25:4.6*ease(.43,.88,this.stun);
      // A robot behind Curtis stops the knockback. He can turn and
      // smash it when the pressure or stun wears off.
      const behind=(this.guard.x-this.curtisX)*side;
      const room=behind>0&&this.guardInLane(this.y,1.35)?behind-1.45:Infinity;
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
      }else if(this.gap<CREATURE.stop+.16&&!this.cooldown){
        this.pounce=.88;this.cooldown=2.1;sound('snarl');
      }else if(this.gap>CREATURE.stop){
        const step=Math.min(this.gap-CREATURE.stop,dt*(this.gap>3.25?2.86:1.78));
        const travel=Math.min(step,Math.max(0,this.curtisX*side-this.guardLimit));
        this.curtisX-=side*travel;
      }
    }
  }
}

// Test once, as Lucy finishes turning to the visitor. A later passer-by
// cannot trigger this visit, and nobody is rerouted to satisfy the test.
export function miloNearCurtis(actor,brain,curtis){
  if(actor.floor!==CURTIS_CAT.floor||actor.climbing||actor.onStairs)return false;
  const seated=!actor.busy&&(brain.loungeEntry||brain.loungeExit||brain.loungeStow||brain.actStation==='lounge');
  const p=seated?loungeWorldPose(brain):worldActor(actor),q=curtis.trafficPosition;
  // Converting the aisle's pixel coordinate back to metres can make 3 m
  // read as 3.000000000000001 m.
  return Math.hypot(p.x-q.x,p.z-q.z)<=CURTIS_CAT.radius+1e-9;
}

export class CurtisIncident {
  constructor({actor,brain,curtis,cat,droid,prepare}){
    Object.assign(this,{actor,brain,curtis,cat,droid,prepare});
    this.time=0;this.active=false;this.ready=false;this.gathering=false;
  }
  gather(){
    const {curtis,cat,actor,brain}=this;
    if(this.active)return;
    const e=cat.curtisEncounter;
    if(!e.available(curtis)||!e.active||e.step!==curtis.step){
      if(this.gathering)this.release();
      return;
    }
    if(e.phase!=='notice'||cat.motion.turn||e.calm)return;
    if(!this.gathering){
      if(!miloNearCurtis(actor,brain,curtis)){e.calm=true;return;}
      this.gathering=true;e.story=this;
      if(!this.ready&&!this.loading){
        this.loading=true;
        this.prepare().then(()=>{this.ready=true;}).catch(error=>{
          console.error('Curtis scene preparation failed',error);
          if(this.gathering){e.calm=true;this.release();}
        }).finally(()=>{this.loading=false;});
      }
      // Only after the proximity test passes, walk the last few steps to
      // the start mark of the existing close-up.
      const step=e.step;
      const approach=()=>{
        if(!this.gathering||step!==curtis.step||brain.deferDeparture(approach))return;
        brain.health.cancelTreatment();brain.loungeCompanion=null;brain.gamePending=false;
        brain.want=null;brain.scene.obsUI?.hideWant();
        brain.cur=null;brain.actStation=null;brain.state='goingTo';brain.actKey='going';
        this.walking=true;
        actor.goTo({floor:CURTIS_CAT.floor,x:pixels(MEET_X)});
      };
      approach();
    }
    if(!this.ready||!this.walking||actor.busy||actor.floor!==CURTIS_CAT.floor||
       Math.abs(actor.x-pixels(MEET_X))>.5||
       cat.motion.floor!==actor.floor||Math.abs(cat.motion.x-pixels(CURTIS_CAT.x))>.5)return;
    this.guard={...(this.droid?.position??GUARD)};
    this.active=true;this.gathering=false;actor.facing=1;
  }
  release(){
    this.cat.curtisEncounter.story=null;
    if(this.walking){this.brain.state='idle';this.brain.actKey='idle';this.brain.idleT=0;}
    this.walking=false;this.gathering=false;
  }
  tick(dt,input,sound){
    if(!this.active||!(dt>0))return;
    // Lucy keeps running after control passes to Milo, independently of retries.
    if(this.cat.curtisEncounter.active)this.cat.update(dt);
    if(this.fight){this.fight.update(dt,input,sound);return;}
    const before=this.time;this.time=Math.min(CONTROL_AT,before+dt);
    for(const [at,id] of [[1.46,'pain'],[VOICE_CHANGE_AT,'change'],[12.95,'lunge'],[15.25,'pickup']]){
      if(before<at&&this.time>=at)sound(id);
    }
    if(this.time>=CONTROL_AT)this.fight=new CabinFight(this.guard);
  }
}
