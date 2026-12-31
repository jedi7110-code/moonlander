import {Vector3,Quaternion} from 'three';
import {placeMiloTurnLegs} from './milo-turn.js';
import {standingPoint} from './leg-ik.js';
import {SHOULDER} from './figure-size.js';
import {applyLoungeSpine} from './milo-spine.js';
import {ease} from './curtis-incident.js';

// Milo's feet while he fights. Each stands where it was set down until it is its turn: he runs, backs off, stops and turns
// about by stepping, whatever the player does in the middle of it. Nothing here is a recorded walk played faster.
const vec=(...v)=>new Vector3(...v),mix=(a,b,u)=>a+(b-a)*u,clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const SOLE=.107,BALL=standingPoint(1),LEG=.856,HIP=.970,UP=vec(0,1,0),ACROSS=vec(1,0,0),AHEAD=vec(0,0,1);
// Beside and before him [m]: as he merely stands, and on his guard, the left foot forward, the right turned out.
const HOME=[{side:1,stand:[.100,.013,0],guard:[.125,.130,.10]},{side:-1,stand:[-.100,.013,0],guard:[-.140,-.225,-.42]}];
// How he bends over the extinguisher from the moment it hangs on his arms.
export const CARRYING={lean:.17,curl:.11};
const GAIT={
  slowest:.20,                      // m/s: below this he does not walk, but shifts his feet
  // Two steps (m), and how much of the time a foot is down. Runners take 1.86 m at 2.5 m/s, 81 times a minute (Fukuchi
  // 2017); with a load it is shorter and quicker.
  run:v=>({stride:.80+.30*v,share:mix(.62,.42,ease(1,2.5,v))}),
  back:v=>({stride:.46+.44*v,share:.56}),
  settle:.23                        // s for a step that only puts a foot where it belongs
};
// To turn him from facing one way to facing the other: he swings round by the open side, in a third of a second.
export class Heading{
  constructor(){this.at=null;this.rate=0;}
  reset(){this.at=null;this.rate=0;}
  step(to,dt){
    if(this.at===null||!(dt>=0)){this.at=to;this.rate=0;}
    for(let left=Math.min(dt,.25);left>1e-6;left-=1/240){
      const h=Math.min(left,1/240);this.rate+=(15*15*(to-this.at)-2*15*this.rate)*h;this.at+=this.rate*h;
    }
    return this.at;
  }
}
// How far a foot has to be turned for his leg to have it: toes out by so much, in by less.
const beyond=({home:{side},yaw:foot},yaw)=>{const out=side*Math.atan2(Math.sin(foot-yaw),Math.cos(foot-yaw));return side*(clamp(out,-.28,.58)-out);};
// The same on the stairs, on top of how anyone holds himself there; where he looks stays.
export function bendOver(milo,share=.68){
  const {head,spineCurve}=milo.userData,look=head.rotation.clone();
  applyLoungeSpine(milo,(spineCurve?.lean??0)+share*CARRYING.lean,(spineCurve?.curl??0)+share*CARRYING.curl);head.rotation.copy(look);
}
export class Footwork{
  constructor(milo){this.milo=milo;this.hug=0;this.reset();}
  reset(){this.feet=null;this.facing=undefined;this.under=this.early=0;this.last=null;this.speed=0;this.push=0;this.beat=0;this.going=false;this.height=null;}
  home({side,stand,guard},{ready,step},yaw){
    const [x,z,turn]=stand.map((v,i)=>mix(v,guard[i],ready));
    return {at:vec(x,0,z+(side>0?.30*step:0)).applyAxisAngle(UP,yaw).add(this.root),yaw:yaw+turn};
  }
  // Running, he hugs what he carries: nobody runs with eleven kilos held out before him. By a point of his arms' own.
  hugging(dt,to){this.hug+=(to-this.hug)*(1-Math.exp(-9*Math.max(0,dt)));return vec(0,0,-.10*this.hug);}
  // ready: how far he is on his guard; step: his left foot belongs a step further on, for a blow; lunge: his weight on it; bend: how far he is down on bent knees, the
  // hips back over the feet, as deep as the deck is for a hand with something in it; wary: he feels his way back, in fewer
  // and longer steps. The body first: spine and arms go on it.
  body(dt,{ready=1,step=0,lunge=0,bend=0,wary=0}={}){
    const {milo}=this,yaw=milo.rotation.y,ahead=vec(Math.sin(yaw),0,Math.cos(yaw));
    this.root=vec(milo.position.x,0,milo.position.z);this.floor=milo.position.y;this.lunge=lunge;
    const pose={ready,step,wary};
    if(!this.feet||this.last.distanceTo(this.root)>.5){
      this.feet=HOME.map(home=>{const {at,yaw:turn}=this.home(home,{ready:0,step:0},yaw);return {home,at,yaw:turn,pitch:0,lift:0,swing:null,stood:9};});
      this.last=this.root.clone();this.vel=vec();this.speed=this.push=0;this.going=false;this.height=null;
    }
    if(dt>0){
      const now=this.root.clone().sub(this.last).divideScalar(dt);this.vel.lerp(now,1-Math.exp(-40*dt));this.last.copy(this.root);
      const speed=this.vel.dot(ahead);this.push+=((speed-this.speed)/dt-this.push)*(1-Math.exp(-14*dt));this.speed=speed;
      this.step(dt,pose,yaw,ahead);
    }
    const v=Math.abs(this.speed),running=this.speed>0?ease(1.1,2.3,v):0,backing=this.speed<0?ease(.3,1.2,v):0,under=this.vel.length()>GAIT.slowest?ease(.2,1,v):0;
    const {share}=(this.speed<0?GAIT.back:GAIT.run)(v),wave=x=>Math.cos(2*Math.PI*x);
    // Lowest as a leg takes his weight, highest between two steps; hips and shoulders turn against each other.
    // (running, the leg gives most a little before he is over it: at 45 degrees of the knee, as men with a load do)
    const bob=-(.012*under+.006*running)*wave(2*(this.beat-(1-share)-share*mix(.5,.25,running))),swing=wave(this.beat-.5-(1-share))*under;
    const {body}=milo.userData;let height=body.position.y+bob-.17*bend-mix(.048*ready,.053,running)-.022*backing-.055*lunge;
    const forward=.13*lunge-.035*ready*(1-running)-.09*bend;
    // (no lower than the legs reach, and no higher)
    for(const foot of this.feet){
      const ankle=this.ankle(foot),hip=vec(foot.home.side*.1,0,forward).applyAxisAngle(UP,yaw).add(this.root);
      const reach=Math.sqrt(Math.max(.2,LEG*LEG-(ankle.x-hip.x)**2-(ankle.z-hip.z)**2));
      if(!foot.swing||foot.swing.u>.82)height=Math.min(height,ankle.y-this.floor+reach-HIP);
    }
    this.height=this.height===null?height:this.height+(height-this.height)*(1-Math.exp(-(height<this.height?55:20)*Math.max(0,dt)));
    body.position.set(.018*wave(this.beat-(1-share)-share/2)*under,this.height,forward);
    // Bent over what he carries, at every pace, the hips back to balance it: upright, with that weight before him, he would
    // look as if he were about to go over backwards.
    const twist=-.13*swing*(1-.5*backing);
    return {lean:CARRYING.lean+.045*ready+.03*under+.05*running+.035*backing+clamp(.011*this.push,-.03,.08),curl:CARRYING.curl,twist,
      drift:this.hugging(dt,mix(.35*ready,1,running)).add(vec(.42*twist,-.55*bob,-.012*running*wave(2*this.beat)))}; // (what he carries stays before his chest)
  }
  step(dt,pose,yaw,ahead){
    const left=vec(1,0,0).applyAxisAngle(UP,yaw),pace=this.vel.length(),spin=this.facing===undefined?0:Math.abs(Math.atan2(Math.sin(yaw-this.facing),Math.cos(yaw-this.facing)))/dt;
    // Sideways he steps so that his feet do not cross; swinging round to the other side is no sideways walk.
    this.facing=yaw;const level=1-ease(3.5,6,spin),aside=pace>.05?level*Math.abs(this.vel.dot(left))/pace:0;
    const v=Math.abs(this.speed),back=this.speed<0||aside>.75,{stride:full,share}=(back?GAIT.back:GAIT.run)(back?pace:v);
    // Setting off, his first steps are short and quick; he never dawdles.
    const cycle=mix(mix(clamp(full/Math.max(pace,.1),.56,mix(.92,1.45,pose.wary)),.54,ease(1.5,6,Math.abs(this.push))),.48,ease(.45,.85,aside)),stride=Math.min(full,pace*cycle);
    const going=pace>(this.going?GAIT.slowest*.7:GAIT.slowest)&&!pose.step,way=this.vel.clone().normalize();
    if(going&&!this.going){
      // The foot that is behind goes first, or to the side the one on that side, unless one is under way already.
      const airborne=this.feet.findIndex(foot=>foot.swing),behind=aside>.6?(this.vel.dot(left)>0?0:1):this.feet[0].at.clone().sub(this.feet[1].at).dot(way)<0?0:1;
      this.beat=(airborne<0?behind:airborne)*.5+(airborne<0?0:this.feet[airborne].swing.u*(1-share));
    }
    this.going=going;if(!going)this.early=0;else{const more=this.early*(1-Math.exp(-12*dt));this.early-=more;this.beat+=dt/cycle+more;}
    // Until he has got into it his steps are short: no foot is left far behind.
    this.under=going&&level>.5?this.under+dt:0;const into=ease(.30,.75,this.under),reach=mix(.40,.54,into),spare=mix(.46,.66,into);
    this.feet.forEach((foot,k)=>{
      foot.stood+=dt;const phase=this.beat-k*.5-Math.floor(this.beat-k*.5),other=this.feet[1-k],home=this.home(foot.home,pose,yaw);
      if(!foot.swing){
        const off=foot.at.distanceTo(home.at)+.12*Math.abs(Math.atan2(Math.sin(home.yaw-foot.yaw),Math.cos(home.yaw-foot.yaw)));
        const trails=going&&!(other.swing?.u<.5)&&-foot.at.clone().sub(this.root).dot(way)>reach;
        // (turned about, he does not stay standing with his legs crossed)
        const crossed=foot.at.clone().sub(this.root).applyAxisAngle(UP,-yaw).x*foot.home.side<-.02&&!(other.swing?.u<.4);
        const due=crossed||going?crossed||trails||phase<(1-share)*.6&&foot.stood>.05&&!(other.swing?.u<.72):off>(pose.step?.10:.055)&&(!other.swing||off>.45)&&off>=(other.swing?0:other.at.distanceTo(this.home(other.home,pose,yaw).at)-.001);
        if(trails)this.beat=k*.5+Math.floor(this.beat)+(k*.5>this.beat%1+.5?-1:0);
        if(due)foot.swing={u:0,from:foot.at.clone(),yaw:foot.yaw,pitch:foot.pitch,to:null,run:0,age:0};
      }
      const {swing}=foot;
      if(swing){
        const time=going?Math.max(.17,cycle*(1-share)):pose.step||swing.from.distanceTo(home.at)>.34?.165:GAIT.settle;
        // Quicker down, if the one he stands on is about to be left behind, or has gone up already: he does not hang in the air.
        const last=!going?9:!other.swing?(spare+other.at.clone().sub(this.root).dot(way))/pace:other.swing.u<swing.u?.08-other.swing.age:9;swing.age+=dt;
        swing.u=Math.min(1,swing.u+dt*Math.max(1/time,Math.min(1/.13,(1-swing.u)/Math.max(.02,last))));
        let to=home.at,turn=home.yaw;
        if(going){
          // Set down as far before him as it will be left behind.
          const later=(1-swing.u)*time;turn=yaw+foot.home.side*.05;
          to=vec(foot.home.side*(back?.115:.085),0,.013).applyAxisAngle(UP,yaw).add(this.root).addScaledVector(this.vel,later).addScaledVector(way,share*stride*(back?.60:.32));
          // Beside where the other stands, never across it.
          const {side}=foot.home,gap=side*to.clone().sub(other.swing?.to?.at??other.at).dot(left);
          if(gap<.17)to.addScaledVector(left,side*Math.min(.24,.17-gap)*level);
        }
        if(!swing.to)swing.to={at:to.clone(),yaw:turn};
        const follow=1-Math.exp(-22*dt);swing.to.at.lerp(to,follow);swing.to.yaw+=(turn-swing.to.yaw)*follow;swing.run+=((going&&!back?ease(1.1,2.3,v):0)-swing.run)*follow;
        const {u,run}=swing,s=u*u*(3-2*u),bell=(a,b,c)=>ease(a,b,u)*(1-ease(b,c,u));
        foot.at.lerpVectors(swing.from,swing.to.at,s);foot.yaw=mix(swing.yaw,swing.to.yaw,s);foot.yaw+=beyond(foot,yaw);
        foot.lift=mix(.055*Math.sin(Math.PI*u)**1.2,.075*Math.sin(Math.PI*u)**.7,run)+.075*run*bell(0,.36,.80);
        foot.pitch=swing.pitch*(1-ease(0,.45,u))+run*(.95*bell(0,.28,.72)-.12*bell(.62,.88,1))+(back&&going?.16*bell(.2,.8,1):0);
        if(u>=1){
          // Down sooner than its time: the time goes on to there, or he would stand on it for too long.
          const at=k*.5+1-share-this.beat;this.early=Math.max(this.early,at-Math.round(at));
          foot.swing=null;foot.stood=0;foot.lift=0;
        }
      }else{
        // As he goes on over it the heel comes up, over the ball of the foot.
        const left=this.root.clone().addScaledVector(ahead,.013).sub(foot.at).dot(ahead)+.13*this.lunge;
        // Turned about faster than he can step, he turns on the balls of his feet.
        const more=beyond(foot,yaw);
        if(more){const ball=yaw=>vec(0,0,BALL).applyAxisAngle(UP,yaw);foot.at.add(ball(foot.yaw)).sub(ball(foot.yaw+more));foot.yaw+=more;}
        const aside=Math.abs(foot.at.clone().sub(this.root).applyAxisAngle(UP,-yaw).x-.1*foot.home.side);
        const quick=this.speed>0?ease(1.1,2.3,v):0,want=mix(.80,.90,quick)*ease(mix(.17,.12,quick),mix(.58,.52,quick),left)*(1-.75*ease(.04,.18,aside));foot.pitch+=(want-foot.pitch)*(1-Math.exp(-30*dt));foot.lift=0;
      }
    });
  }
  // The ankle, and the way the foot is turned: a raised heel turns about the ball of the foot, which stays.
  // (left standing far out to one side, as he swings round, it tips over on its edge with the shin)
  turned(foot){
    const aside=vec(foot.at.x-this.root.x,0,foot.at.z-this.root.z).applyAxisAngle(UP,-this.milo.rotation.y).x-.1*foot.home.side,edge=.9*(aside-clamp(aside,-.05,.05));
    return new Quaternion().setFromAxisAngle(UP,foot.yaw).multiply(new Quaternion().setFromAxisAngle(ACROSS,foot.pitch)).multiply(new Quaternion().setFromAxisAngle(AHEAD,clamp(edge,-.22,.22)));
  }
  ankle(foot){
    const ball=vec(0,0,BALL).applyAxisAngle(UP,foot.yaw).add(foot.at);
    return vec(0,SOLE,-BALL).applyQuaternion(this.turned(foot)).add(ball).setY(this.floor+foot.lift+SOLE*Math.cos(foot.pitch)+BALL*Math.sin(Math.max(0,foot.pitch)));
  }
  // Last of all, once the pelvis is where it stays.
  legs(){
    this.milo.updateMatrixWorld(true);
    placeMiloTurnLegs(this.milo,this.feet.map(foot=>({side:foot.home.side,position:this.ankle(foot),quaternion:this.turned(foot)})),{squat:true});
  }
}
// The chest turned about its own length, to his left if positive: both shoulders go with it, the hips do not.
export function twistChest(milo,angle){
  const {chest,arms}=milo.userData,middle=arms[0].arm.position.clone().setX(0);chest.rotation.y=angle;
  for(const {arm,side}of arms)arm.position.copy(vec(side*SHOULDER.x,0,0).applyQuaternion(chest.quaternion).add(middle));
}
