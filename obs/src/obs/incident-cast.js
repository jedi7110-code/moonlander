import {feedingRig,liftPose} from './incident-feeding.js';
import * as THREE from 'three';
import {createCurtis} from './curtis-model.js?v=print12';
import {animateMilo} from './characters.js';
import {updateMiloNeck} from './milo-neck.js';
import {applyLoungeSpine,updateMiloSpine} from './milo-spine.js';
import {posePursuitStairs} from './incident-stairs.js';
import {createTableCollapse} from './incident-table.js';
import {createDroidGuard,hammerBlow} from './incident-droid.js';
import {createSpray} from './incident-spray.js';
import {holdExtinguisher,pickupGait} from './incident-extinguisher.js';
import {clutchInjury} from './curtis-pain.js';
import {updateMiloBandage} from './milo-bandage.js';
import {CONTROL_AT,DECK_Y,ease,CREATURE,GUARD} from './curtis-incident.js';
import {createMutationRig} from '../../../3D/studies/curtis-infection/mutation-rig.js';
import {pursuitGait,fallCurtis} from './incident-gait.js';

const vec=(...v)=>new THREE.Vector3(...v);
// The feet stay planted as the knees buckle, then the pelvis and shoulders
// meet the deck in succession. All poses are sampled from the impact clock.
function fallMilo(milo,bottle,age,level,side){
  const {body,arms,legs,head}=milo.userData;
  const buckle=ease(.04,.37,age),land=ease(.18,.81,age);
  const release=ease(.03,.41,age),settle=ease(.56,.96,age);
  const bounce=ease(.81,.87,age)*(1-ease(.87,1.02,age));
  const pitch=-.17*buckle-1.40*land+.06*bounce;
  const tilt=.39*buckle+1.10*land;
  body.rotation.set(pitch,0,0);
  const pelvis=vec(0,0,0);
  for(const {leg,knee,boot,side} of legs){
    const bend=(.70*buckle-.64*land)+(side<0?.26:.025)*land;
    const spread=.14*buckle*side;
    leg.rotation.set(-tilt-bend-pitch,0,spread);
    knee.rotation.set(2*bend,0,0);
    boot.rotation.set((tilt-bend)*(1-land),side*.48*settle,0);
    const thigh=knee.position.clone().applyQuaternion(leg.quaternion);
    const shin=boot.position.clone().applyQuaternion(knee.quaternion).applyQuaternion(leg.quaternion);
    pelvis.addScaledVector(thigh.add(shin).applyQuaternion(body.quaternion),-.5);
  }
  pelvis.y+=.11-.038*land+.018*bounce;
  body.position.copy(pelvis).sub(vec(0,.97,0).applyQuaternion(body.quaternion));
  applyLoungeSpine(milo,.17*buckle*(1-land),.25*buckle*(1-land),.22*(buckle-settle));
  head.rotation.y=-.44*settle;
  updateMiloSpine(milo);
  for(const {arm,elbow,hand,side,fingers,thumb} of arms){
    const throwArm=Math.sin(Math.PI*land);
    const relax=(joint,x,y,z)=>joint.quaternion.slerp(new THREE.Quaternion().setFromEuler(new THREE.Euler(x,y,z)),release);
    relax(arm,.08-.6*throwArm,side*.12,side*((side<0?.58:.35)+throwArm*.47));
    relax(elbow,-.12-.3*throwArm,0,0);
    relax(hand,0,side*1.25,0);
    for(const finger of fingers)for(const joint of [finger,...finger.userData.links])relax(joint,.16,0,0);
    relax(thumb,.1,0,0);
  }
  // The tank falls outside the near arm, bounces once and rolls to a stop.
  const drop=ease(.07,.61,age),roll=ease(.09,1.07,age);
  const hop=ease(.61,.7,age)*(1-ease(.7,.84,age));
  bottle.position.x=THREE.MathUtils.lerp(bottle.position.x,milo.position.x+.32*side,roll);
  bottle.position.z=THREE.MathUtils.lerp(bottle.position.z,milo.position.z+.85,roll);
  bottle.position.y=THREE.MathUtils.lerp(bottle.position.y,level+.137,drop)+.08*hop;
  const flat=new THREE.Quaternion().setFromEuler(new THREE.Euler(0,.26,Math.PI/2,'YXZ'));
  bottle.quaternion.slerp(flat,drop).multiply(new THREE.Quaternion().setFromAxisAngle(vec(0,1,0),1.3*(roll-drop)));
}

export async function createIncidentCast(view){
  const root=await createCurtis(),carrier=new THREE.Group();
  carrier.name='Curtis / infection';carrier.add(root);
  root.userData.bandage.visible=false;
  const rig=createMutationRig(root);
  const eyes=[];root.traverse(o=>{if(o.name==='Narrow creature eye')eyes.push(o);});
  for(const eye of eyes)eye.material.emissive.setHex(0xd36a18);
  // Keep the same floor anchors through growth and every combat pose.
  const castShadow=new THREE.Mesh(new THREE.PlaneGeometry(1,1),new THREE.ShaderMaterial({
    transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2,
    vertexShader:'varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:'varying vec2 vUv;void main(){float d=length(vUv-.5)*2.;gl_FragColor=vec4(.012,.009,.006,.69*(1.-smoothstep(.05,1.,d)));}'
  }));
  castShadow.rotation.x=-Math.PI/2;castShadow.visible=false;view.scene.add(castShadow);
  root.traverse(node=>{if(node.isSkinnedMesh)node.frustumCulled=false;});
  const bottle=view.ship.rescueBottle,home=bottle.position.clone();
  const milo=view.milo;
  const left=milo.userData.arms.find(a=>a.side===1);
  const spray=createSpray(view.scene,bottle,milo);
  const guard=createDroidGuard(view);
  const collapse=createTableCollapse(view.ship.loungeTable,view.ship.loungeProps);
  let feed;
  function curtis(frame,t,fight){
    // Floor IK measures deformed knuckles in metres around the origin.
    carrier.position.set(0,0,0);carrier.rotation.set(0,0,0);carrier.scale.setScalar(1);carrier.updateMatrixWorld(true);
    const strike=fight?ease(.86,.46,fight.pounce)*ease(.04,.31,fight.pounce):frame.lunge;
    const recoil=fight?ease(.22,.87,fight.stun):0;
    const stairs=fight?.curtisStairs,step=stairs?.point;
    const gait=pursuitGait(frame,t,fight);
    gait.headYaw=(gait.headYaw??0)+.08*Math.sin(t*2.3);gait.headPitch+=.045*Math.sin(4*t)-.23*recoil;
    gait.forward+=.14*strike-.12*recoil;
    gait.bob+=.013*Math.sin(4*t)-.032*strike;
    gait.hands[0].lift+=strike*.7;gait.hands[0].z+=strike*.49;
    gait.hands[1].lift+=recoil*.21;
    if(fight?.smash)hammerBlow(gait,fight.smash);
    if(fight?.tableStrike){
      // The arm closest to the tabletop takes the blow on either approach.
      const age=fight.tableStrike,arm=gait.hands[fight.tableSide===1?0:1];
      const wind=ease(0,.32,age),hit=ease(.36,GUARD.impact,age),release=ease(.72,GUARD.recovery,age);
      const weight=wind-release;
      arm.lift=arm.lift*(1-weight)+(.90-.52*hit-.38*ease(GUARD.impact,.87,age))*weight;
      arm.z+=(.21-arm.z)*weight;
      arm.x=-fight.tableSide*(.214+.25*weight);
      gait.forward+=.13*(hit-release);gait.bob+=.08*(wind-hit);
    }
    const repel=ease(0,.22,fight?.pushed??0);
    gait.headPitch-=.36*repel;gait.forward-=.17*repel;
    gait.lean+=.095*repel*Math.cos(t*14);
    // Step over the casing with the far hand and foot as they cross it.
    const wreck=fight&&!stairs&&Math.abs(fight.y-fight.guard.y)<.55?ease(.44,.8,fight.wreckAge)*
      (1-ease(2.18,3.5,Math.abs(fight.curtisX-fight.guard.x+.88*fight.wreckSide))):0;
    if(wreck&&!fight.down){
      const far=fight.side===1?0:1;
      for(const limb of [gait.hands[far],gait.feet[far]]){
        const offset=limb===gait.hands[far] ? .7 : 0;
        const x=fight.curtisX-fight.side*(offset+limb.z)*CREATURE.depth;
        const clearance=1-ease(1.32,1.92,Math.abs(x-fight.guard.x+1.32*fight.wreckSide));
        limb.lift+=.246*clearance*ease(.32,.54,fight.wreckAge);
      }
    }
    if(fight?.feeding)liftPose(gait,fight.feeding);
    const lane=fight?Math.min(2,fight.curtisZ+.28*wreck):1.52-.17*ease(.73,1.92,frame.phase);
    if(fight?.curtisLife===0)fallCurtis(gait,fight.fall);
    rig.pose(frame.phase,{gait:frame.phase>1.8?gait:null,adjust:actor=>{
      if(t<7.88)clutchInjury(actor,t,frame.grip,{onset:true});
      if(fight?.feeding){
        feed??=feedingRig(view.scene,milo);
        feed(actor,fight,fight.feeding,lane);
      }
    }});
    const growth=ease(.73,1.92,frame.phase);
    // Only transformation changes body dimensions. Stairs use joint targets.
    carrier.scale.set(1+(CREATURE.width-1)*growth,1+(CREATURE.height-1)*growth,1+(CREATURE.depth-1)*growth);
    if(root.userData.bioSensor)root.userData.bioSensor.group.visible=frame.phase<1.36;
    carrier.rotation.y=fight?.turnYaw??step?.yaw??(fight?-fight.side*Math.PI/2:frame.curtisYaw);
    if(fight?.smash){
      const turn=fight.smashYaw-carrier.rotation.y;
      carrier.rotation.y+=Math.atan2(Math.sin(turn),Math.cos(turn))*ease(0,.35,fight.smash)*(1-ease(.69,GUARD.recovery,fight.smash));
    }
    carrier.position.set(fight?.curtisX??frame.curtisX,step?.y??fight?.y??DECK_Y,lane);
    carrier.updateMatrixWorld(true);
    castShadow.position.copy(carrier.position);
    castShadow.visible=!stairs;castShadow.position.x-=.6*growth*(fight?.side??1);castShadow.position.y+=.022;
    castShadow.scale.set(.95+2.25*growth,.74+1.38*growth,1);
    view.curtis.root.visible=false;
  }
  function player(frame,t,fight){
    const stairs=fight?.stairs,level=fight?.y??DECK_Y;
    const speed=fight?.velocity??0;
    const stepping=fight?Math.abs(speed)>.01:(t>9.5&&t<12.7)||(t>12.85&&t<14.86)||(t>15.68&&t<17.8);
    const distance=frame.walk+(fight?.travel??0);
    const fallen=fight?.life===0;
    const dodge=fight?.dodge??0;
    const yaw=fight?fight.facing*Math.PI/2+fight.dodgeYaw*(1-fight.aim):frame.yaw;
    milo.rotation.set(0,fallen?THREE.MathUtils.lerp(yaw,fight.side*Math.PI/2,ease(0,.34,fight.fall)):yaw,0);
    milo.position.set(fight?.miloX??frame.miloX,level,fight?.miloZ??frame.miloZ);
    if(stairs){
      posePursuitStairs(milo,stairs,t,stepping,view.incident.brain.health);
      const lane=stairs.trip.frame(stairs.at);
      const distance=(fight.guard.x-lane.x)*lane.dz-(fight.guard.z-lane.z)*lane.dx;
      const avoid=(distance>0?-1:1)*Math.min(.30,Math.max(0,.88-Math.abs(distance)))*dodge;
      milo.position.x+=lane.dz*avoid;milo.position.z-=lane.dx*avoid;
    }
    else animateMilo(milo,{moving:stepping,gait:fight?undefined:pickupGait(t),climbing:false,walkYaw:milo.rotation.y,walkDistance:distance,
      facing:fight?.facing??1,time:t,dt:0,health:view.incident.brain.health});
    const alarm=ease(2.2,3.5,t)*(1-ease(12.5,14.6,t));
    const hurt=ease(.16,.56,fight?.hurt??0);
    const lift=ease(0,.145,fight?.swing??0),drop=ease(.145,.31,fight?.swing??0);
    const settle=ease(.34,.59,fight?.swing??0),hit=drop-settle;
    const cock=lift-drop;
    const brace=ease(15.2,16.54,t);
    if(!stairs)applyLoungeSpine(milo,.10*alarm+.20*hit-.20*hurt-.09*cock,.04*brace,.16*alarm+.13*dodge);
    updateMiloSpine(milo);
    milo.userData.head.rotation.y=-.16*alarm;
    left.arm.rotation.x-=alarm*.65+.38*brace;left.elbow.rotation.x-=.56*alarm+.65*brace;
    if(frame.grab>0)holdExtinguisher(milo,bottle,{
      t,home,grab:frame.grab,held:frame.held,cock,hit,aim:fight?.aim??0,swing:fight?.swing??Infinity
    });
    if(!frame.held){bottle.position.copy(home);bottle.quaternion.identity();}
    if(fallen)fallMilo(milo,bottle,fight.fall,level,fight.side);
    milo.userData.updateWristTwists?.();updateMiloNeck(milo,{attached:true});
    milo.updateMatrixWorld(true);updateMiloBandage(milo);
    bottle.updateMatrixWorld(true);spray(fight);
  }
  // The body and the painted shirt have separate materials from the visitor.
  // Compile the grown meshes while Milo walks to the meeting point.
  rig.pose(2);
  view.emergencyLighting?.addRoots([carrier,bottle]);
  await view.renderer.compileAsync(carrier,view.camera,view.scene);
  carrier.visible=false;view.scene.add(carrier);
  const homeRotation=bottle.quaternion.clone();
  return {root,carrier,bottle,
    hideCurtis(){carrier.visible=castShadow.visible=view.curtis.root.visible=false;},
    restore(){
      this.hideCurtis();milo.visible=true;
      bottle.visible=true;bottle.position.copy(home);bottle.quaternion.copy(homeRotation);
    },
    patrol(frame,fallen,p){
      const t=CONTROL_AT+p.time;
      collapse(p);guard(t,p);carrier.visible=true;
      if(p.feeding){milo.visible=true;player(frame,CONTROL_AT+fallen.time,fallen);}
      else milo.visible=false;
      curtis(frame,t,p);
    },
    render(frame,t,fight){
    collapse(fight);guard(t,fight);carrier.visible=true;curtis(frame,t,fight);player(frame,t,fight);
  }};
}
