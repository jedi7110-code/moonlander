// Milo and Curtis standing about, for the character viewer, the way people were seen to stand who did not know
// they were watched (studies/standing/README.md): four times in five the weight is on one leg, the other foot a
// little ahead and out; about half a minute like that, then a change; and once a minute or so something small
// moves and comes back, which makes one change of either kind every twenty seconds. The hands stay down: no touching of the face, no scratching (the user's wish).
//
// The feet stay where they stand until one is lifted, and the legs are solved to them.
import {MathUtils,Quaternion,Vector3} from 'three';
import {animateMilo} from './characters.js';
import {placeMiloTurnLegs} from './milo-turn.js';
import {updateMiloSpine} from './milo-spine.js';
import {updateMiloNeck} from './milo-neck.js';
import {blinkAt,gazeAt} from './crew-face.js';
import {SHOULDER,NECK_Y} from './figure-size.js';

const V=(x=0,y=0,z=0)=>new Vector3(x,y,z),{lerp,clamp}=MathUtils,X=V(1,0,0),UP=V(0,1,0);
const eased=u=>u*u*u*(u*(u*6-15)+10);                         // sets off and arrives without a jerk
const bump=(t,from,to,rise=.45)=>eased(clamp((t-from)/rise,0,1))*(1-eased(clamp((t-to)/rise,0,1)));

// ---- which way he stands, and for how long: nothing but numbers, so that it can be held against what was counted
export const STANDING=Object.freeze({both:.21,mean:30,spread:.586,shortest:6,longest:90});  // spread: 93% are over within a minute
const PLACE={apart:.118,ahead:0,turn:.13};                    // a foot that carries him, in metres and radians
const LIFT=.62,PUT_ASIDE=.8;                                  // seconds of a step; how often the idle foot is put aside

// load: -1 all on his right foot, 0 on both, 1 all on his left. feet: where they are; swing: 0 on the deck, 1 half-way through a step.
export function createStance({random=Math.random}={}){
  const between=(a,b)=>lerp(a,b,random()),{both,mean,spread}=STANDING;
  const home=()=>({apart:PLACE.apart+between(-.008,.008),ahead:between(-.010,.010),turn:PLACE.turn+between(-.03,.03)});
  const aside=()=>({apart:between(.120,.142),ahead:between(.045,.090),turn:between(.18,.30)});
  const length=()=>{
    const bell=Math.sqrt(-2*Math.log(1-Math.min(.999,random())))*Math.cos(2*Math.PI*random());
    return clamp(mean*Math.exp(spread*bell-spread*spread/2),STANDING.shortest,STANDING.longest);
  };
  const feet=[-1,1].map(side=>({side,...home(),away:false,swing:0,u:0}));
  const state={on:random()<both?0:random()<.5?-1:1,load:0,feet,moving:false};
  const footOf=side=>feet.find(f=>f.side===side);
  let left=0,todo=[],now=null;
  const step=(side,away)=>({step:footOf(side),away,to:away?aside():home(),length:LIFT*between(.9,1.15)});
  const lean=on=>({to:on*between(.9,1),length:between(1.3,2.0)});
  // From one leg to the other, or on to both or from both; so that a fifth of the time is spent on both.
  function change(){
    const was=state.on,on=was===0||random()<both/(1-both)?(was===0?(random()<.5?-1:1):0):-was;
    todo=[];
    for(const foot of feet)if(foot.away)todo.push(step(foot.side,false));        // it comes back before it has to carry him
    todo.push(lean(on));
    if(on&&random()<PUT_ASIDE)todo.push({pause:between(.1,.9)},step(-on,true));
    state.on=on;left=length();
  }
  function update(dt){
    left-=dt;if(!now&&!todo.length&&left<=0)change();
    if(!now&&todo.length){
      now=todo.shift();now.age=0;now.from=now.step?{...now.step}:state.load;now.length??=now.pause;
    }
    if(now){
      now.age+=dt;const u=Math.min(1,now.age/now.length),s=eased(u);
      if(now.step){
        const {step:foot,from,to}=now;for(const k of ['apart','ahead','turn'])foot[k]=lerp(from[k],to[k],s);
        foot.u=u;foot.swing=u<1?Math.sin(Math.PI*u)**2:0;if(u===1)foot.away=now.away;
      }else if(now.to!==undefined)state.load=lerp(now.from,now.to,s);
      if(u===1)now=null;
    }
    state.moving=Boolean(now||todo.length);return state;
  }
  // He has been standing like this for a while already.
  if(state.on){state.load=state.on*between(.9,1);if(random()<PUT_ASIDE)Object.assign(footOf(-state.on),aside(),{away:true});}
  left=length()*random();
  return {update,state};
}

// ---- the small things that come and go: seconds to set in, to last and to leave
const SMALL={
  look:{in:.5,hold:5.4,out:.8},                               // a look round
  head:{in:.7,hold:.8,out:.9},                                // the head to one side
  shoulders:{in:.6,hold:.5,out:.9},                           // up, back and down again
  arm:{in:.8,hold:1.1,out:1.0},                               // one arm bent a little, the hand opened
  back:{in:.9,hold:.9,out:1.2},                               // drawn up straight, the trunk turned a little
};
export const CREW_GESTURES=Object.freeze(Object.keys(SMALL));
const REST_BETWEEN=[32,81];                                   // seconds between two of them
// He leans a little from the ankles, so that his weight comes down in front of them, over the middle of the foot
// and not over the heels: seen from the side he would look about to fall over backwards.
const AHEAD=.031;                                             // the hips before the place he stands at; HEEL: the ankles behind it
const ANKLE=.110,HEEL=-.022,TOE=.175,SHIFT=.066,TILT=.082,WAIST=1.05,HIPS=.97,SOFT=.0009;

// rest: how long he merely stands between two gestures.
export function createCrewIdle(root,{random=Math.random,rest=REST_BETWEEN}={}){
  const {body,chest,head,arms,legs}=root.userData,feet=[],between=(a,b)=>lerp(a,b,random()),stance=createStance({random});
  let time=between(0,400),asked=null,now=null,last=null,wait=between(.4*rest[0],.4*rest[1]);
  function start(name){last=name;now={name,age:0,u:0,leaving:false,way:random()<.5?-1:1,...SMALL[name]};}
  function pick(){const left=CREW_GESTURES.filter(name=>name!==last);start(left[Math.floor(random()*left.length)%left.length]);}

  // The clock of the gestures: u runs up as one sets in and down again as it leaves, so that one that is
  // broken off goes back from where it is.
  function advance(dt){
    if(asked&&!now){start(asked);asked=null;}
    if(asked&&now)now.leaving=true;
    if(!now){if((wait-=dt)<=0)pick();return;}
    now.age+=dt;
    if(now.age>=now.in+now.hold)now.leaving=true;
    now.u=clamp(now.u+(now.leaving?-dt/now.out:dt/now.in),0,1);
    if(now.leaving&&now.u===0){now=null;wait=asked?.18:between(...rest);}
  }

  // The hips over the foot that carries him; more so while the other is in the air.
  function stand(dt){
    const {load,feet:[right,left]}=stance.update(dt),leans=lerp(lerp(load,1,right.swing),-1,left.swing);
    // never quite still, and in the course of a minute or two a little further one way, then the other
    body.position.x+=SHIFT*leans+.004*Math.sin(time*.83)+.003*Math.sin(time*1.37+1)+.008*Math.sin(time*.061);
    body.position.z+=AHEAD+.004*Math.sin(time*.61+2)+.006*Math.sin(time*.083+1);
    // Over the loaded leg the hip stands higher; the shoulders tip the other way.
    body.rotation.z=TILT*leans;body.position.x+=HIPS*Math.sin(body.rotation.z);body.rotation.y=.035*leans;
    chest.rotation.set(.045+.010*Math.sin(time*1.5),-.020*leans,-1.4*TILT*leans);
    head.rotation.z-=1.2*TILT*leans;
  }
  // Shoulders and head sit on the chest, wherever that has turned.
  function carry(shrug){
    // (the trunk bends at the waist, not at the deck)
    chest.position.set(0,WAIST,0).sub(V(0,WAIST,0).applyQuaternion(chest.quaternion));chest.updateMatrix();
    for(const {arm,side}of arms)arm.position.set(side*SHOULDER.x,SHOULDER.y+.020*shrug[0],-.014*shrug[1]).applyMatrix4(chest.matrix);
    head.position.set(0,NECK_Y,0).applyMatrix4(chest.matrix).sub(V(0,-.030,.009).applyQuaternion(head.quaternion));
  }
  function plant(){
    // the feet, in the ship's own metres: once, from where the root stands
    root.updateWorldMatrix(true,true);
    const q=root.getWorldQuaternion(new Quaternion());
    for(const at of stance.state.feet){
      const foot=feet.find(f=>f.side===at.side)??feet[feet.push({side:at.side,position:V(),quaternion:new Quaternion()})-1];
      // The heel leaves the deck first; the toe is carried just clear of it.
      const roll=.16*at.swing*(1-at.u);foot.lifted=at.swing>0;
      root.localToWorld(foot.position.set(at.side*at.apart,ANKLE+.014*at.swing+TOE*Math.sin(roll),HEEL+at.ahead));
      foot.quaternion.copy(q).multiply(new Quaternion().setFromAxisAngle(UP,at.side*at.turn)).multiply(new Quaternion().setFromAxisAngle(X,roll));
    }
    // Legs do not stretch: the hips come down until both reach. The free leg bends a little,
    // and the other is not braced straight either.
    let drop=0;
    for(const rig of legs){
      const target=body.worldToLocal(feet.find(f=>f.side===rig.side).position.clone());
      const length=rig.knee.position.length()+rig.boot.position.length()-.0006,dx=target.x-rig.leg.position.x,dz=target.z-rig.leg.position.z;
      drop=Math.max(drop,rig.leg.position.y-target.y-Math.sqrt(Math.max(.01,length*length-dx*dx-dz*dz)));
    }
    body.position.y-=drop+SOFT;root.updateWorldMatrix(true,true);placeMiloTurnLegs(root,feet);
  }

  // Moves him on by dt seconds. Returns what he is doing.
  function update(dt){
    time+=dt;advance(dt);
    animateMilo(root,{moving:false,climbing:false,facing:1,action:null,time,dt});
    const w=now?eased(now.u):0;
    stand(dt);
    let turn=0,lift=0,eyes=[0,0],shrug=[0,0];const name=now?.name,way=now?.way??0;
    if(name==='look'){
      // The eyes are there first, the head follows, the shoulders come last and least.
      const t=now.age,aside=lag=>now.way*(.62*bump(t-lag,.1,2.2)-.70*bump(t-lag,2.75,4.9)),up=lag=>.14*bump(t-lag,.9,1.9)-.10*bump(t-lag,3.4,4.6);
      turn=aside(.10)*w;lift=up(.10)*w;eyes=[clamp((aside(0)-aside(.22))*1.1,-.36,.36)+.10*turn,clamp((up(0)-up(.22))*1.1,-.2,.2)];
      chest.rotation.y+=.22*aside(.32)*w;
    }else if(name==='head'){head.rotation.z+=.13*way*w;lift=-.05*w;turn=.06*way*w;}
    else if(name==='shoulders'){shrug=[w,Math.sin(Math.PI*clamp(now.age/(now.in+now.hold+now.out),0,1))**2*w];chest.rotation.x-=.025*w;}
    else if(name==='back'){chest.rotation.x-=.050*w;chest.rotation.y+=.10*way*w;turn=.05*way*w;lift=.03*w;}
    head.rotation.y+=turn;head.rotation.x-=lift;
    carry(shrug);
    for(const rig of arms){
      // Hanging arms are never quite straight, nor quite still.
      const loose=Math.sin(time*.9+rig.side)*.012;
      rig.arm.rotation.x+=.03+loose;rig.elbow.rotation.x-=.11+loose;
      rig.arm.rotation.z-=body.rotation.z;                    // they hang straight down, whichever way he leans
      if(name==='arm'&&rig.side===way){
        rig.arm.rotation.x-=.05*w;rig.elbow.rotation.x-=.34*w;
        for(const finger of rig.fingers)for(const joint of [finger,...finger.userData.links])joint.rotation.x*=1-.75*w;
      }
    }
    plant();
    root.userData.updateWristTwists?.();updateMiloSpine(root);updateMiloNeck(root);
    const face=head.userData;
    if(face?.setBlink){
      const [left,above]=gazeAt(time);
      face.setBlink(blinkAt(time));face.setGaze(clamp(left+eyes[0],-.42,.42),clamp(above+eyes[1],-.25,.25));
    }
    root.updateMatrixWorld(true);
    return {gesture:name??null,weight:w,stance:stance.state};
  }
  // Now, instead of whenever the next one is due.
  const ask=name=>{if(!CREW_GESTURES.includes(name))throw new Error(`Unknown gesture: ${name}`);asked=name;};
  update(0);
  return {update,ask,feet};
}
