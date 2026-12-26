import {separateCurtis,CUTS} from './incident-cut.js';
import * as T from 'three';
import {box,cylinder,rod,label} from './materials.js';
import {EVA_BAY,animateAirlock} from './eva.js';
import {CABIN_FLOOR_Y} from './layout.js';
import {animateMilo} from './characters.js';
import {applyLoungeSpine,updateMiloSpine} from './milo-spine.js';
import {updateMiloNeck} from './milo-neck.js';
import {updateMiloBandage} from './milo-bandage.js';
import {poseArm} from './incident-extinguisher.js';
import {disposalFrame,transportFrame} from './incident-ending.js';
import {CONTROL_AT,ease} from './curtis-incident.js';
import {fallShift} from './incident-path.js';
import {fitting,fittingReady} from './fittings.js';

const v=(...args)=>new T.Vector3(...args);
const deck=CABIN_FLOOR_Y[0],lane=EVA_BAY.depth;
const subtitles=[
  [0,1.26,'MILO','……カーティス。','…Curtis.'],
  [1.36,2.8,'MILO','このままじゃ、ハッチを通らない。','He won’t fit through the hatch.'],
  [6.45,8.56,'MILO','三つに分けた。全部、密封した。','Three pieces. All sealed.'],
  [19.81,21.79,'SYSTEM','船外待機室、減圧。','Depressurizing the outer chamber.'],
  [22.04,24.3,'MILO','……すまない。','…I’m sorry.']
];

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
  const group=new T.Group(),cart=new T.Group(),tool=new T.Group();
  group.name='Quarantine transfer';group.add(cart,tool);scene.add(group);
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
      label(pack,'BIO  /  0'+(i+1),0,.010,.3432,.505,.118,{fg:'#d9b98a',bg:'#1c211f'});return pack;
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
  const indicators=packs.map(pack=>box(pack,light,baked?.226:.24,baked?.010:.014,baked?.3465:.346,.022,.060,.006));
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
  box(tool,strap,0,0,0,.42,.153,.158,.026);
  box(tool,iron,.19,-.015,0,.17,.18,.174,.013);
  for(let i=0;i<6;i++)box(tool,rubber,-.144+i*.031,.02,.081,.014,.068,.008);
  for(const x of [-.14,.14]){
    rod(tool,steel,[x,0,0],[x,.143,0],.019);
    rod(tool,rubber,[x,.143,-.11],[x,.143,.11],.025);
  }
  const disc=cylinder(tool,steel,.224,-.124,0,.209,.023,.209,38);
  disc.rotation.x=Math.PI/2;
  cylinder(tool,iron,.224,-.124,.015,.045,.026).rotation.x=Math.PI/2;
  const stars=new T.BufferGeometry(),positions=[];
  for(let i=1;i<=1350;i++){
    const rnd=k=>T.MathUtils.euclideanModulo(Math.sin(i*k)*1729,1);
    positions.push(11+38*rnd(13),deck-8+20*rnd(42),-8-13*rnd(5));
  }
  stars.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  const sky=new T.Points(stars,new T.PointsMaterial({color:0xd8e4f1,size:.032,sizeAttenuation:true}));
  group.add(sky);
  return {group,cart,platform,jack,packs,indicators,tool,sky};
}

const palm=new T.Quaternion().setFromEuler(new T.Euler(-Math.PI/2,0,0));
export function handle(milo,t,x,y,z,gait,tool,lean,grip=1){
  milo.visible=true;milo.position.set(x,y,z);milo.rotation.set(0,tool?0:Math.PI/2,0);
  animateMilo(milo,{moving:Boolean(gait),gait,walkYaw:milo.rotation.y,facing:1,time:t,dt:0});
  const {body,chest,arms,head}=milo.userData;
  applyLoungeSpine(milo,lean,0,0);updateMiloSpine(milo);head.rotation.x=lean+.08;
  for(const arm of arms){
    const s=arm.side;
    const point=tool?tool.localToWorld(v(.14*s,.143,-.095*s)):v(x+.43,y+1.103,z-s*.211);
    const q=body.getWorldQuaternion(new T.Quaternion()).invert().multiply(milo.quaternion).multiply(palm);
    const target=body.worldToLocal(point).sub(v(0,-.075,-.016).applyQuaternion(q));
    poseArm(arm,target,v(s*.85,-.95,-.22),q,grip,.92,chest);
  }
  milo.userData.updateWristTwists?.();updateMiloNeck(milo,{attached:true});
  milo.updateMatrixWorld(true);updateMiloBandage(milo);
}

export function disposalScene(view,cast){
  const {ship,milo}=view;
  const {group,cart,platform,jack,packs,indicators,tool,sky}=disposalProps(view.scene);
  const {hinge,plug:leaf}=ship.spaceDoor;
  let sections;
  const closed=hinge.rotation.y;
  function doors(inner,transfer,plug){
    animateAirlock(ship.innerDoor,ship.innerSignal,inner);
    animateAirlock(ship.transferDoor,ship.outerSignal,transfer);
    leaf.position.z=-.15+.97*ease(0,.42,plug);
    hinge.rotation.y=closed-1.61*ease(.42,1,plug);
  }
  return {finish(){
    group.visible=false;doors(0,0,0);cast.restore();
    // The bent table stays on the floor. Rebind its props before the
    // normal routine starts moving the tablet and cat toy again.
    for(const prop of Object.values(ship.loungeProps))delete prop.userData.loungeHome;
  },render(frame,f,t){
    const {shot,launch,inner,transfer,plug,black}=disposalFrame(t);
    const camera=(target,offset,h,w)=>endingCamera(view,target,offset,h,w);
    doors(inner,transfer,plug);
    group.visible=shot!=='farewell';
    sky.visible=shot==='release'||shot==='space';
    tool.visible=shot==='divide';
    cart.visible=!tool.visible;
    for(const pack of packs)pack.visible=!tool.visible;
    if(shot==='divide'){
      if(!sections){
        cast.render(frame,CONTROL_AT+f.time,f);
        sections=separateCurtis(group,cast.carrier,f.side,cast.actor.creature.body);
      }
      cast.hideCurtis();cast.bottle.visible=false;
      sections.update(t);
      const second=t>=4.94;
      const cut=CUTS[second?1:0];
      const u=T.MathUtils.clamp((t-cut.at)/1.16,0,1);
      const press=ease(0,.55,u)-ease(.7,1,u);
      const cx=f.curtisX-f.side*cut.d,aisle=Math.min(2,f.curtisZ),z=aisle-fallShift(aisle);
      tool.rotation.set(0,-Math.PI/2,-.27-.18*press,'YXZ');
      tool.position.set(cx,f.y+(second?1.24:1.31)-.28*press,z-.55+.27*u);
      handle(milo,t,cx,f.y,z-.97,null,tool,.24+.27*press);
      camera(v(cx,f.y+.91,z-.1),v(f.side*(second?1.25:-1.62),1.49,2.92),
        second?2.64:2.94,3.76);
      return {black};
    }
    if(sections){sections.dispose();sections=null;}
    if(!group.visible){
      cast.render(frame,CONTROL_AT+f.time,f);
      camera(v(f.miloX+f.side*.87,f.y+.93,1.35),v(-f.side*.67,.8,4.35),3.15,4.9);
    }else{
      cast.hideCurtis();cast.bottle.visible=false;milo.visible=false;
      const packing=shot==='seal';
      const {cartX,miloX,miloZ,gait,grip}=transportFrame(t);
      const cx=packing?f.miloX+f.side*.6:cartX;
      const rise=.38*ease(21,22.81,t);
      platform.position.y=.323+rise;
      jack.scale.y=.01+rise;jack.position.y=.31+rise*.5;
      const y=packing?f.y:deck,z=packing?1.49:lane;
      cart.position.set(cx,y,z);
      for(const [i,pack] of packs.entries()){
        const drift=Math.max(0,launch-i*.15);
        const distance=drift<.45?2*drift*drift:1.8*(drift-.225);
        const spin=Math.max(0,drift-2);
        pack.position.set(cx+distance,y+.54+.414*i+rise+(i-1)*.18*spin,z+.12*spin*(i-1));
        pack.rotation.set(.17*spin*(i-1),(.22-.17*i)*spin,(i-1)*.35*spin);
        indicators[i].visible=t>=6.55+i*.65;
      }
      if(shot==='seal')camera(v(cx,y+.95,z),v(.91,.53,2.54),1.96,2.34);
      else if(shot==='carry'||shot==='release'){
        handle(milo,t,miloX,y,miloZ,gait,null,.135*grip,grip);
        // Keep the same screen direction through the airlock. Widen to
        // show Milo clearing the door, then follow the pressure plug.
        const wide=ease(14.5,17.9,t),exit=ease(18.82,21.8,t);
        const focus=T.MathUtils.lerp(cx-.33-1.19*wide,16.82,exit);
        camera(v(focus,y+1.13+.18*exit,z),v(-.44,.49+.09*wide,4.6+1.8*wide-.97*exit),
          3.12+.73*wide-.43*exit,4.28+2.7*wide-1.14*exit);
      }else{
        const mid=packs[1].position;
        camera(v(mid.x,mid.y,mid.z),v(1.01,.64,5.9+launch),3.04+1.58*(t-25.12),4.93+1.4*(t-25.12));
      }
    }
    return {black,line:subtitles.find(([a,b])=>t>=a&&t<b)};
  }};
}
