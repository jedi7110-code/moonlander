import {subtitles} from './incident-lines.js';
import * as T from 'three';
import {box,cylinder,rod,label} from './materials.js';
import {EVA_BAY,animateAirlock} from './eva.js';
import {CABIN_FLOOR_Y} from './layout.js';
import {animateMilo} from './characters.js';
import {applyLoungeSpine,updateMiloSpine} from './milo-spine.js';
import {updateMiloNeck} from './milo-neck.js';
import {updateMiloBandage} from './milo-bandage.js';
import {placeMiloTurnLegs} from './milo-turn.js';
import {poseArm} from './incident-extinguisher.js';
import {disposalFrame,transportFrame,LOADED,LOCKED} from './incident-ending.js';
import {CONTROL_AT,ease} from './curtis-incident.js';
import {mournAt} from './incident-mourning.js';
import {fitting,fittingReady} from './fittings.js';

const v=(...args)=>new T.Vector3(...args);
const deck=CABIN_FLOOR_Y[0],lane=EVA_BAY.depth;

export function endingCamera(view,target,offset,height,width){
  const camera=view.camera,aspect=view.width/view.height;
  camera.position.copy(target).add(offset);
  camera.up.set(0,1,0);camera.near=.045;camera.aspect=aspect;
  camera.fov=T.MathUtils.radToDeg(2*Math.atan(Math.max(height,width/aspect)/(2*offset.length())));
  camera.lookAt(target);camera.updateProjectionMatrix();camera.updateMatrixWorld(true);
}

export function followPatrol(view,cast,f,p){
  const t=p.age,side=p.side,point=p.curtisStairs?.point;
  const shot=(target,offset,h,w)=>endingCamera(view,target,offset,h,w);
  if(p.feeding){
    const {lift}=p.feeding;
    const contact=cast.joint('head');
    const cx=(p.curtisX+f.miloX)*.5-.47*side;
    const focus=v(cx,f.y+1.14,1.4);
    const close=ease(3.98,6.03,t)*(1-ease(9.7,11.78,t));
    focus.lerp(contact.add(v(-.55*side,-.29,0)),close);
    shot(focus,v(-side*(1.1+1.2*close),.56-.42*lift,5.3),
      4.02+.65*lift-1.95*close,4.88-1.93*close);
  }else{
    const y=point?.y??p.y;
    const wide=ease(11.88,15,t);
    const stairs=p.curtisStairs;
    const stair=stairs?ease(-2,1,stairs.chaser)*(1-ease(stairs.trip.exitStart-.9,stairs.end,stairs.chaser)):0;
    const lead=point?Math.sin(point.yaw):Math.sin(p.turnYaw??-side*Math.PI/2);
    shot(v(p.curtisX+.67*lead,y+1.27,1.12),v(.16,.23+1.07*stair,7.1),
      3.6+1.12*wide+1.51*stair,4.45+2*wide);
  }
}

// Three independently strapped sections on a low powered cargo trolley.
// Their dimensions fit the clear aperture of the outer pressure plug.
export function disposalProps(scene){
  const group=new T.Group(),cart=new T.Group();
  group.name='Quarantine transfer';group.add(cart);scene.add(group);
  const mat=(color,metalness=.12,roughness=.57)=>new T.MeshStandardMaterial({color,roughness,metalness});
  const iron=mat(0x263135,.64),steel=mat(0xaab8b5,.68),strap=mat(0xe68028),rubber=mat(0x11181d);
  const cover=mat(0x536469,.08,.72);
  const light=new T.MeshBasicMaterial({color:0x85eacf,toneMapped:false});
  // Capsules and trolley of studies/fittings/build/quarantine.py, to the same measures; the plain ones stay without the file.
  const baked=fittingReady('transitCapsule');
  const packs=Array.from({length:3},(_,i)=>{
    const pack=new T.Group();group.add(pack);
    if(baked){
      pack.add(fitting('transitCapsule'));
      // (the number to the left on its plate, the lamp beside it: they must not meet)
      label(pack,'BIO / 0'+(i+1),0,.010,.3432,.505,.118,{fg:'#d9b98a',bg:'#1c211f',middle:.425,share:.72});return pack;
    }
    box(pack,cover,0,0,0,1.05,.394,.67,.13);
    for(const x of [-.35,.35]){
      box(pack,iron,x,0,0,.093,.402,.68,.02);
      box(pack,strap,x,0,0,.068,.41,.686,.014);
      box(pack,steel,x,.024,.349,.078,.069,.022,.006);
      box(pack,rubber,x,.025,.362,.052,.025,.008);
    }
    for(const z of [-1,1])for(const y of [-1,1])
      rod(pack,iron,[-.42,.103*y,z*.301],[.42,.103*y,z*.301],.012);
    box(pack,iron,0,.01,.33,.54,.147,.023,.01);
    label(pack,'BIO  /  0'+(i+1),0,.016,.344,.43,.109,{fg:'#ffce85',bg:'#131b1e'});
    return pack;
  });
  const indicators=packs.map(pack=>box(pack,light,baked?.196:.24,baked?.010:.014,baked?.3465:.346,.022,.060,.006));
  const platform=baked?fitting('transitDeck'):box(cart,steel,0,.323,0,1.35,.023,.81,.009);
  const jack=baked?fitting('transitBellows'):box(cart,iron,0,.31,0,.74,1,.45);
  if(baked)cart.add(fitting('transitTrolley'),platform,jack);else{
  box(cart,iron,0,.25,0,1.32,.138,.79,.04);
  for(const side of [-1,1]){
    for(const x of [-.46,.46]){
      cylinder(cart,rubber,x,.119,side*.32,.119,.088,.119,24).rotation.x=Math.PI/2;
      cylinder(cart,steel,x,.119,side*.37,.053,.012).rotation.x=Math.PI/2;
    }
    rod(cart,steel,[-.57,.28,.274*side],[-.71,1.103,.274*side],.025);
    box(cart,strap,0,.251,.395*side,1.13,.043,.014);
  }
  rod(cart,rubber,[-.71,1.103,-.32],[-.71,1.103,.32],.029);
  }
  // Stars all round, a few of them bright: he goes out into the open.
  const stars=(count,size,seed)=>{
    const positions=[],rnd=(i,k)=>T.MathUtils.euclideanModulo(Math.sin((i+seed)*k)*1729,1);
    for(let i=1;i<=count;i++){
      const up=2*rnd(i,42)-1,turn=2*Math.PI*rnd(i,13),flat=Math.sqrt(1-up*up),far=60+18*rnd(i,5);
      positions.push(17+far*flat*Math.cos(turn),deck+far*up,lane+far*flat*Math.sin(turn));
    }
    const geometry=new T.BufferGeometry();geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));
    return new T.Points(geometry,new T.PointsMaterial({color:0xf2f7ff,size,sizeAttenuation:true,toneMapped:false}));
  };
  const sky=new T.Group();sky.add(stars(4200,.24,0),stars(320,.50,9000));
  group.add(sky);
  return {group,cart,platform,jack,packs,indicators,sky};
}

const palm=new T.Quaternion().setFromEuler(new T.Euler(-Math.PI/2,0,0)),PALM=v(0,-.075,-.016);
// A hand by where its fingers point and which way its palm faces, both in the room.
function turned(fingers,facing){
  const y=v(...fingers).normalize().negate(),z=v(...facing).negate();z.addScaledVector(y,-z.dot(y)).normalize();
  return new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(y.clone().cross(z),y,z));
}
// Milo at work here. hands: for each side where the palm goes, how the hand is turned there, and how far it closes.
export function atWork(milo,t,{x,y,z,yaw,gait=null,lean=0,head=.08,turn=0,sink=0,grip=1,hands}){
  milo.visible=true;milo.position.set(x,y,z);milo.rotation.set(0,yaw,0);
  animateMilo(milo,{moving:Boolean(gait),gait,walkYaw:yaw,facing:1,time:t,dt:0});
  const {body,chest,arms,legs}=milo.userData;
  if(sink){
    milo.updateMatrixWorld(true);
    const feet=legs.map(rig=>({side:rig.side,position:rig.boot.getWorldPosition(v()),quaternion:rig.boot.getWorldQuaternion(new T.Quaternion())}));
    body.position.y-=sink;milo.updateMatrixWorld(true);placeMiloTurnLegs(milo,feet,{squat:true});
  }
  applyLoungeSpine(milo,lean,0,0);updateMiloSpine(milo);milo.userData.head.rotation.x=lean+head;milo.userData.head.rotation.y=turn;
  milo.updateMatrixWorld(true);
  if(grip>0)for(const arm of arms){
    const {at,rotation,curl}=hands(arm.side);
    const q=body.getWorldQuaternion(new T.Quaternion()).invert().multiply(rotation);
    poseArm(arm,body.worldToLocal(at).sub(PALM.clone().applyQuaternion(q)),v(arm.side*.85,-.95,-.22),q,grip,curl,chest);
  }
  milo.userData.updateWristTwists?.();updateMiloNeck(milo,{attached:true});
  milo.updateMatrixWorld(true);updateMiloBandage(milo);
}
// Behind the trolley, his hands on its bar.
export const pushing=(milo,t,x,y,z,gait,lean,grip)=>atWork(milo,t,{x,y,z,yaw:Math.PI/2,gait,lean,grip,
  hands:side=>({at:v(x+.43,y+1.103,z-side*.211),rotation:milo.quaternion.clone().multiply(palm),curl:.92})});

// A lens by its place, what it looks at and its angle upright (degrees). On a narrow screen it opens until as much is in it sideways.
// near: how far before it things begin to be seen (m).
export function lens(view,eye,at,angle,near=.045){
  const camera=view.camera,aspect=view.width/view.height,half=Math.tan(T.MathUtils.degToRad(angle/2));
  camera.position.copy(eye);camera.up.set(0,1,0);camera.near=near;camera.aspect=aspect;
  camera.fov=Math.min(86,T.MathUtils.radToDeg(2*Math.atan(half*Math.max(1,1.15/aspect))));
  camera.lookAt(at);camera.updateProjectionMatrix();camera.updateMatrixWorld(true);
}
// To Curtis's face from the deck [eye, what it looks at], from his head: he lies with one arm before it or with the other.
const CLAW={right:[v(1.05,-.35,.74),v(.02,.05,-.20)],left:[v(.45,-.25,1.10),v(-.25,-.03,.25)]};
// Whether there is room along the deck for a shot over Curtis [from, to], from Milo toward Curtis (m): no bulkhead between.
const bulkheads=[EVA_BAY.innerX,EVA_BAY.hatchX],END=-13.1;
export function roomFor(f,from,to){
  const [a,b]=[f.miloX+from*f.side,f.miloX+to*f.side].sort((x,y)=>x-y);
  return a>END&&!(f.y===deck&&bulkheads.some(x=>x>a-.35&&x<b+.35));
}
const STACK=5.8;                          // where the trolley is loaded: before the inner door
const seat=i=>.54+.414*i;                 // the middle of a capsule on it, above the deck

// Milo as he loads the trolley, from behind it.
export function loading(milo,t){
  const {shot,above}=disposalFrame(t),place=(x,y,z)=>v(x,deck+y,z);
  // The last one is shut: he leaves his hands on it, and bows his head.
  if(shot==='lamps')return atWork(milo,t,{x:STACK,y:deck,z:lane-.66,yaw:0,lean:.15+.03*ease(7,8.6,t),head:.16+.16*ease(7.2,8.5,t),
    hands:side=>({at:place(STACK+side*.25,seat(2)+.215,lane-.12),rotation:turned([-side*.25,-.05,1],[0,-1,0]),curl:.12})});
  // His hands round the ends of the capsule he lets down; the lower it goes, the deeper he bends. Above his shoulders the
  // fingers point up.
  const i=shot==='stack'?1:2,height=seat(i)+above[i],done=ease(0,.5,t-LOADED[i][1]),low=T.MathUtils.clamp((1.42-height)/.5,0,1),up=T.MathUtils.clamp(1.9*(height-1.42),-.42,.75);
  atWork(milo,t,{x:STACK,y:deck,z:lane-.68,yaw:0,lean:.13+.36*low,head:.16+.10*done,sink:.02+.10*low,
    hands:side=>({at:place(STACK+side*.527,height-.03,lane-.20),rotation:turned([-side*.12,up,.9],[-side,0,0]),curl:.30})});
}

export function disposalScene(view,cast){
  const {ship,milo}=view;
  const {group,cart,platform,jack,packs,indicators,sky}=disposalProps(view.scene);
  const {hinge,plug:leaf}=ship.spaceDoor;
  const closed=hinge.rotation.y;
  function doors(inner,transfer,plug){
    animateAirlock(ship.innerDoor,ship.innerSignal,inner);
    animateAirlock(ship.transferDoor,ship.outerSignal,transfer);
    leaf.position.z=-.15+.97*ease(0,.42,plug);
    hinge.rotation.y=closed-1.61*ease(.42,1,plug);
  }
  // Over Curtis. Everything goes by where the two are, whichever way he fell; with a wall in the way, it is seen from the side.
  const farewell={
    // Slowly up to Milo's face, until all that goes on in it can be seen.
    over(f,{near}){
      const him=v(f.miloX+f.side*(.87-.66*near),f.y+.93+.66*near,1.35),offset=v(f.side*(-.67+1.95*near),.8-.92*near,4.35-1.55*near);
      endingCamera(view,him,offset,3.15-2.41*near,4.9-4.0*near);
    },
    face(f){this.over(f,{near:1});},
    // From the deck, close: what is left of Curtis's face, past the arm he fell on.
    claw(f,_,since){
      if(!roomFor(f,.4,2.1))return this.over(f,{near:0});
      const head=cast.joint('head'),push=.10*ease(0,3.6,since),[from,to]=f.side>0?CLAW.right:CLAW.left;
      const at=head.clone().add(to),eye=head.clone().add(from).lerp(at,push);eye.y=Math.max(f.y+.055,eye.y);
      lens(view,eye,at,34);
    },
    // As Curtis would see him: his face, close, from before him and below. From further round to his left he would seem to
    // turn about at the cut. Curtis himself would be in the way, and is left out; and so is whatever else stands before Milo
    // there, a post or a locker: nothing is seen that is nearer than he. (The crown of his head is cut off: the light there
    // makes the parting white.)
    below(f,_,since){
      if(!roomFor(f,0,1.75))return this.face(f);
      const s=f.side,push=.07*ease(0,4.8,since),at=v(f.miloX+.08*s,f.y+1.62,f.miloZ),eye=v(f.miloX+1.75*s,f.y+1.12,f.miloZ+.22).lerp(at,push);
      cast.hideCurtis();lens(view,eye,at,17,eye.distanceTo(at)-.5);
    },
    // And back, over his shoulder: all of what will not go through the hatch.
    above(f,_,since){
      if(!roomFor(f,-1.64,1.45))return this.over(f,{near:0});
      const s=f.side,rise=ease(0,5.4,since);
      lens(view,v(f.miloX-(1.42+.22*rise)*s,f.y+2.36+.24*rise,f.miloZ+.70),v(f.miloX+1.45*s,f.y+.42,f.miloZ-.72),40);
    }
  };
  // The rest is on the first deck, along the lane through both doors. c: the middle of the trolley, m: Milo.
  const place=(x,y,z)=>v(x,deck+y,z);
  const shots={
    stack:({since})=>lens(view,place(5.02+.10*since/2.2,.20,2.36),place(5.86,.98,.62),50),
    lowered:({since})=>lens(view,place(6.22-.05*since,1.74,2.30),place(5.80,1.52,.34),34),
    lamps:({since})=>{const u=ease(0,1.75,since);lens(view,place(6.42-.10*u,.44+1.34*u,2.38),place(5.92-.10*u,.62+.90*u,.72-.18*u),36);},
    reveal:({since})=>lens(view,place(9.9+.56*since,.50,1.06),place(7.2+.42*since,1.10,.70),42),
    beside:({c})=>lens(view,place(c+.52,1.22,2.46),place(c-.72,1.36,.66),37),
    behind:({m})=>lens(view,place(m-1.72,1.96,1.30),place(m+2.2,1.12,.70),46),
    chamber:({since})=>lens(view,place(16.76,1.05-.05*since/4,1.32),place(13.0,1.20,.80),44),
    vented:({since})=>lens(view,place(14.0+.13*since,.30+.06*since,1.90-.07*since),place(15.95,1.0,.70),47),
    open:({since})=>lens(view,place(13.42+.10*since,1.42,1.16),place(17.4,1.16,.36),43),
    outside:({since})=>lens(view,place(21.4,.36,1.62),place(17.3+.35*since,1.18+.08*since,.52),42),
    window:({since})=>lens(view,place(12.86-.03*since,1.50,1.02),place(12.20,1.60,.42),40),
    adrift:({since})=>{const {x,y,z}=packs[1].position;lens(view,v(x-4.1-.42*since,y+.70+.10*since,z+3.9+.30*since),v(x+.3,y+.02,z),43);}
  };
  // Milo in them.
  function work(shot,t){
    const {miloX,miloZ,gait,grip}=transportFrame(t);
    if(['stack','lowered','lamps'].includes(shot))return loading(milo,t);
    // At the door he has shut behind him.
    if(shot==='window')return atWork(milo,t,{x:12.18,y:deck,z:lane-.28,yaw:Math.PI/2,lean:.05,head:.06+.12*ease(27.6,28.4,t),grip:0});
    pushing(milo,t,miloX,deck,miloZ,gait,.135*grip,grip);
  }
  return {finish(){
    group.visible=false;doors(0,0,0);cast.restore();
    // The bent table stays on the floor. Rebind its props before the
    // normal routine starts moving the tablet and cat toy again.
    for(const prop of Object.values(ship.loungeProps))delete prop.userData.loungeHome;
  },render(frame,f,t){
    const {shot,part,since,above,launch,inner,transfer,plug,black}=disposalFrame(t);
    doors(inner,transfer,plug);
    group.visible=part!=='farewell';
    if(!group.visible){
      frame.mourn=mournAt(t);
      cast.render(frame,CONTROL_AT+f.time,f);
      farewell[shot](f,frame.mourn,since);
    }else{
      cast.hideCurtis();cast.bottle.visible=false;
      sky.visible=['open','outside','adrift'].includes(shot);
      const {cartX,miloX}=transportFrame(t),rise=.38*ease(21,22.81,t);
      platform.position.y=.323+rise;
      jack.scale.y=.01+rise;jack.position.y=.31+rise*.5;
      cart.position.set(cartX,deck,lane);
      for(const [i,pack] of packs.entries()){
        const drift=Math.max(0,launch-i*.15);
        const distance=drift<.45?2*drift*drift:1.8*(drift-.225);
        const spin=Math.max(0,drift-2);
        // (each comes into the picture in his hands)
        pack.visible=i<2||shot!=='stack';
        pack.position.set(cartX+distance,deck+seat(i)+above[i]+rise+(i-1)*.18*spin,lane+.12*spin*(i-1));
        pack.rotation.set(.17*spin*(i-1),(.22-.17*i)*spin,(i-1)*.35*spin);
        indicators[i].visible=t>=LOCKED[i];
      }
      work(shot,t);
      shots[shot]({since,c:cartX,m:miloX});
    }
    return {black,at:t,line:subtitles.find(([a,b])=>t>=a&&t<b)};
  }};
}
