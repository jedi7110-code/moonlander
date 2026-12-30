import {feedingRig} from './incident-feeding.js';
import * as THREE from 'three';
import {createCurtis} from './curtis-model.js?v=print12';
import {animateMilo} from './characters.js';
import {MiloPoseBlend,quickness} from './milo-pose-blend.js';
import {updateMiloNeck} from './milo-neck.js';
import {applyLoungeSpine,updateMiloSpine} from './milo-spine.js';
import {posePursuitStairs} from './incident-stairs.js';
import {createTableCollapse} from './incident-table.js';
import {createDroidGuard} from './incident-droid.js';
import {createSpray} from './incident-spray.js';
import {holdExtinguisher,pickupGait} from './incident-extinguisher.js';
import {updateMiloBandage} from './milo-bandage.js';
import {CONTROL_AT,DECK_Y,ease,CREATURE,GUARD} from './curtis-incident.js';
import {loadCreature} from './creature-model.js';
import {CreatureActor} from './creature-motion.js';
import {CHANGED_AT,createCurtisChangeSteps} from './creature-change.js';
import {createMiloToonSteps} from './milo-toon.js';
import {runPreparationSteps} from './background-preparation.js';
import {pursuitGait} from './incident-gait.js';
import {CONCERN,concernAt} from './incident-concern.js';
import {panicAt} from './incident-panic.js';
import {giveWorry} from './crew-expression.js';
import {armPose,contactArm,moveArm} from './arm-ik.js';
import {fallPlace} from './incident-path.js';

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
  const [root,creature]=await Promise.all([createCurtis(),loadCreature({anisotropy:Math.min(8,view.renderer.capabilities.getMaxAnisotropy())})]);
  const carrier=new THREE.Group(),actor=new CreatureActor(creature);
  carrier.name='Curtis / infection';carrier.add(root,actor.group);
  const change=await runPreparationSteps(createCurtisChangeSteps(root,actor));view.closePictures?.add(root.userData.head.userData.closeUp);
  // The same light and outline as the visitor he takes over from (curtis-view.js).
  const toon=await runPreparationSteps(createMiloToonSteps(root));
  // Keep the same floor anchors through growth and every combat pose.
  const castShadow=new THREE.Mesh(new THREE.PlaneGeometry(1,1),new THREE.ShaderMaterial({
    transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2,
    vertexShader:'varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:'varying vec2 vUv;void main(){float d=length(vUv-.5)*2.;gl_FragColor=vec4(.012,.009,.006,.69*(1.-smoothstep(.05,1.,d)));}'
  }));
  castShadow.rotation.x=-Math.PI/2;castShadow.visible=false;view.scene.add(castShadow);
  root.traverse(node=>{if(node.isSkinnedMesh)node.frustumCulled=false;});
  const milosHead=vec();
  const bottle=view.ship.rescueBottle,home=bottle.position.clone();
  const milo=view.milo;
  const left=milo.userData.arms.find(a=>a.side===1);
  const spray=createSpray(view.scene,bottle,milo);
  const guard=createDroidGuard(view);
  const collapse=createTableCollapse(view.ship.loungeTable,view.ship.loungeProps);
  let feed;
  function curtis(frame,t,fight){
    const stairs=fight?.curtisStairs,step=stairs?.point,down=fight?.curtisLife===0;
    const gait=pursuitGait(frame,t,fight);
    // Step over the casing with the far hand and foot as they cross it.
    const wreck=fight&&!stairs&&Math.abs(fight.y-fight.guard.y)<.55?ease(.44,.8,fight.wreckAge)*
      (1-ease(2.18,3.5,Math.abs(fight.curtisX-fight.guard.x+.88*fight.wreckSide))):0;
    if(wreck&&!down){
      const far=fight.side===1?0:1;
      for(const limb of [gait.hands[far],gait.feet[far]]){
        const offset=limb===gait.hands[far] ? .7 : 0;
        const x=fight.curtisX-fight.side*(offset+limb.z)*CREATURE.depth;
        const clearance=1-ease(1.32,1.92,Math.abs(x-fight.guard.x+1.32*fight.wreckSide));
        limb.lift+=.246*clearance*ease(.32,.54,fight.wreckAge);
      }
    }
    const lane=fight?Math.min(2,fight.curtisZ+.28*wreck):1.52-.17*ease(.73,1.92,frame.phase);
    carrier.rotation.y=fight?.turnYaw??step?.yaw??(fight?-fight.side*Math.PI/2:frame.curtisYaw);
    if(fight?.smash){
      const turn=fight.smashYaw-carrier.rotation.y;
      carrier.rotation.y+=Math.atan2(Math.sin(turn),Math.cos(turn))*ease(0,.35,fight.smash)*(1-ease(.69,GUARD.recovery,fight.smash));
    }
    carrier.position.set(fight?.curtisX??frame.curtisX,step?.y??fight?.y??DECK_Y,lane);
    carrier.updateMatrixWorld(true);
    // Every action reads the clock the fight already keeps.
    // The cabin is watched from the open side.
    const toward=Math.sin(carrier.rotation.y)<0?1:-1,{shift,recoil,narrow,lift}=down?fallPlace(fight.floor,fight.curtisX,fight.side,lane,fight.gap):{shift:0,recoil:0};
    if(recoil){carrier.position.x+=fight.side*recoil*ease(.04,.46,fight.fall);carrier.updateMatrixWorld(true);}
    const film=t<13.8?.57*ease(12.95,13.8,t):.57+.31*(t-13.8)/.68;
    const acts={
      swipe:fight?(fight.pounce>0?.88-fight.pounce:null):(t>12.95&&film<.88?film:null),
      smash:fight?.smash||null,
      table:fight?.tableStrike?{age:fight.tableStrike,side:fight.tableSide}:null,
      stun:fight?.stun>0&&!down?.92-fight.stun:null,
      spray:fight?.pushed>0&&!down,feed:fight?.feeding??null,fall:down?fight.fall:null,toward,aside:-toward*shift,narrow,lift
    };
    const patrol=fight&&fight.life!==0&&fight.age!==undefined;
    const near=fight?(patrol?0:1-ease(2.4,4.2,fight.gap)):ease(11.7,12.6,t);
    // He watches Milo; alone, he looks along the deck and lets his gaze wander.
    if(patrol||!milo.visible)milosHead.set(0,1.25+.35*Math.sin(t*.37),5).applyMatrix4(carrier.matrixWorld)
      .addScaledVector(vec(0,0,1),1.6*Math.sin(t*.23));
    else milo.userData.head.getWorldPosition(milosHead);
    const look=actor.toLocal(milosHead);
    if(t<CHANGED_AT){
      change.render(frame,t,{gait,acts,look,menace:near});
    }
    else{
      change.finish();
      if(fight?.feeding)feed??=feedingRig(milo);
      actor.pose(t,{gait,acts,look,menace:near,adjust:fight?.feeding?(who,p)=>feed(who,p,fight,lane):null});
    }
    carrier.updateMatrixWorld(true);
    const growth=ease(.73,1.92,frame.phase);
    castShadow.position.copy(carrier.position);
    castShadow.visible=!stairs;castShadow.position.x-=.6*growth*(fight?.side??1);castShadow.position.y+=.022;castShadow.position.z-=shift*ease(.10,.78,fight?.fall??0);
    castShadow.scale.set(.95+2.25*growth,.74+1.38*growth,1);
    view.curtis.root.visible=false;
  }
  const worry=giveWorry(milo.userData.head);
  // Milo's hand comes up behind Curtis's shoulder and waits there (concernAt): it follows its own way through the air,
  // not Curtis, who throws himself about in front of it.
  function handToHisBack(act){
    milo.updateMatrixWorld(true);
    const wrist=milo.userData.body.worldToLocal(vec(...act.hand).add(carrier.position));
    // Fingers forward and a little up, the palm slantwise to the deck: as one lays a hand on a back.
    const rise=.62,way=vec(.50*Math.cos(rise),Math.sin(rise),.866*Math.cos(rise)),palm=vec(0,-1,0).addScaledVector(way,Math.sin(rise)).normalize();
    const y=way.clone().negate(),z=palm.negate(),turned=new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(y.clone().cross(z),y,z));
    turned.premultiply(milo.userData.body.getWorldQuaternion(new THREE.Quaternion()).invert());
    moveArm(left,armPose(left),contactArm(left,wrist,turned,vec(.55,-1,-.5),milo.userData.chest),act.reach);
    // (an open hand)
    for(const finger of left.fingers)for(const link of finger.userData.links)link.rotation.x*=1-.5*act.reach;
  }
  // Both hands up before him, the palms to what he backs away from, the fingers spread.
  function handsUp({wrist,hands,push}){
    const facing=milo.userData.body.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(milo.quaternion);
    for(const rig of milo.userData.arms){
      const {side}=rig,at=milo.userData.body.worldToLocal(milo.localToWorld(vec(...wrist(side))));
      const way=vec(side*.16,1,.16-.30*push).normalize(),palm=vec(-side*.14,0,1).addScaledVector(way,-vec(-side*.14,0,1).dot(way)).normalize();
      const y=way.clone().negate(),z=palm.clone().negate(),turned=facing.clone().multiply(new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(y.clone().cross(z),y,z)));
      moveArm(rig,armPose(rig),contactArm(rig,at,turned,vec(side*.75,-1,-.35),milo.userData.chest),hands);
      for(const finger of rig.fingers)for(const link of finger.userData.links)link.rotation.x*=1-.75*hands;
    }
  }
  const blend=new MiloPoseBlend(milo);let shownAt=null,walked=0,stepped=false;
  function player(frame,t,fight){
    const clock=frame.clock+(fight?t-CONTROL_AT:0),act=fight?null:concernAt(clock),panic=fight?null:panicAt(clock);
    const stairs=fight?.stairs,level=fight?.y??DECK_Y;
    const speed=fight?.velocity??0;
    const stepping=fight?Math.abs(speed)>.01:(t>9.5&&t<12.7)||(t>12.85&&t<14.86)||(t>15.68&&t<17.8);
    const distance=frame.walk+(fight?.travel??0);
    const fallen=fight?.life===0;
    const dodge=fight?.dodge??0;
    const yaw=fight?fight.facing*Math.PI/2+fight.dodgeYaw*(1-fight.aim):frame.yaw+(act?.turn??0);
    milo.rotation.set(0,fallen?THREE.MathUtils.lerp(yaw,fight.side*Math.PI/2,ease(0,.34,fight.fall)):yaw,0);
    milo.position.set(fight?.miloX??frame.miloX+(act?.x??0),level,fight?.miloZ??frame.miloZ+(act?.z??0));
    if(stairs){
      posePursuitStairs(milo,stairs,t,stepping,view.incident.brain.health);
      const lane=stairs.trip.frame(stairs.at);
      const distance=(fight.guard.x-lane.x)*lane.dz-(fight.guard.z-lane.z)*lane.dx;
      const avoid=(distance>0?-1:1)*Math.min(.30,Math.max(0,.88-Math.abs(distance)))*dodge;
      milo.position.x+=lane.dz*avoid;milo.position.z-=lane.dx*avoid;
    }
    else animateMilo(milo,{moving:stepping||Boolean(act?.gait),gait:fight?undefined:act?.gait??pickupGait(t),climbing:false,walkYaw:milo.rotation.y,walkDistance:distance,
      facing:fight?.facing??1,time:clock,dt:0,health:view.incident.brain.health});
    // Setting off, stopping and turning about are taken up over a moment, as in the cabin (the film may be cut, or
    // shown again from an earlier moment). What his arms do besides comes on top of that.
    // (by the clock of the screen: the film may all but stand still meanwhile)
    const since=clock-(shownAt??clock),cut=since<0||since>.25;shownAt=clock;if(cut)blend.reset();
    // He runs at twice the pace of his walk: what counts as a jump goes by how fast he is under way.
    const net={detect:!stairs,quick:cut||!since?1:quickness((distance-walked)/since)};
    if(fight&&stepping!==stepped&&!stairs)blend.begin();
    walked=distance;stepped=stepping;
    blend.blend(cut?0:since,net);
    const alarm=ease(2.2,3.5,t)*(1-ease(12.5,14.6,t));
    // (thrown back within a few frames, not from one to the next)
    const hurt=ease(.16,.52,fight?.hurt??0)*(1-ease(.54,.61,fight?.hurt??0));
    const lift=ease(0,.145,fight?.swing??0),drop=ease(.145,.31,fight?.swing??0);
    const settle=ease(.34,.59,fight?.swing??0),hit=drop-settle;
    const cock=lift-drop;
    const brace=ease(15.2,16.54,t);
    if(!stairs)applyLoungeSpine(milo,.10*alarm+.20*hit-.20*hurt-.09*cock+(act?.17*act.lean-.10*act.start:0)+(panic?.lean??0),.04*brace+(act?.10*act.lean:0),.16*alarm+.13*dodge+(act?.06*act.lean:0));
    updateMiloSpine(milo);
    milo.userData.head.rotation.y=-.16*alarm;
    if(act){
      // He looks him in the face, his own a little to one side.
      // (at where his face is, not after every jerk of it)
      const {head}=milo.userData,eyes=root.userData.head.getWorldPosition(vec()).lerp(vec(-.04,1.60,.12).add(carrier.position),.75).lerp(change.joint('elbow'),act.arm).sub(head.getWorldPosition(vec())),aside=Math.atan2(eyes.x,eyes.z)-milo.rotation.y;
      head.rotation.y+=(THREE.MathUtils.clamp(Math.atan2(Math.sin(aside),Math.cos(aside)),-.75,.75)-head.rotation.y)*act.look;
      head.rotation.z+=.11*act.look*(1-act.start)*(1-act.arm);head.rotation.x+=.30*act.arm-.10*act.start;
    }
    if(panic)milo.userData.head.rotation.x+=panic.duck;
    // He calls to him over his shoulder, if need be: as far as a head turns, and by the open side.
    if(frame.call&&!stairs&&!fallen){
      const {head}=milo.userData,back=fight.side*Math.PI/2-yaw;let turn=Math.atan2(Math.sin(back),Math.cos(back));
      if(Math.abs(turn)>2)turn=-Math.sign(yaw)*Math.abs(turn);
      head.rotation.y+=(THREE.MathUtils.clamp(turn,-1.1,1.1)-head.rotation.y)*frame.call;
    }
    worry(Math.max(act?.worry??0,panic?.fear??0,.8*(frame.call??0)));
    // Eyes narrowed at him; wide for a moment as he starts.
    if(act)milo.userData.head.userData.setBlink?.(Math.max(milo.userData.head.userData.growth?.blink??0,.20*act.worry*(1-act.start)*(1-(panic?.fear??0))));
    // (his arm stays down until he has something to do with it)
    const guard=alarm*(act?.12+.88*ease(CONCERN.back+.5,CONCERN.back+1.7,clock):1);
    left.arm.rotation.x-=guard*.65+.38*brace;left.elbow.rotation.x-=.56*guard+.65*brace;
    if(act?.reach)handToHisBack(act);
    if(panic?.hands){milo.updateMatrixWorld(true);handsUp(panic);}
    if(frame.grab>0)holdExtinguisher(milo,bottle,{
      t,home,grab:frame.grab,held:frame.held,cock,hit,aim:fight?.aim??0,swing:fight?.swing??Infinity
    });
    if(!frame.held){bottle.position.copy(home);bottle.quaternion.identity();}
    if(fallen)fallMilo(milo,bottle,fight.fall,level,fight.side);
    milo.userData.updateWristTwists?.();
    blend.elbows.apply(cut?0:since,net);
    updateMiloNeck(milo,{attached:true});
    milo.updateMatrixWorld(true);updateMiloBandage(milo);
    bottle.updateMatrixWorld(true);spray(fight);
  }
  // The body and the painted shirt have separate materials from the visitor.
  // Compile both bodies while Milo walks to the meeting point.
  actor.pose(0);change.prepare();
  view.emergencyLighting?.addRoots([carrier,bottle,spray.root]);
  await view.renderer.compileAsync(carrier,view.camera,view.scene);
  // The hide's images are large. Left to the first frame that shows them,
  // they stop the film just as his arm gives way.
  await view.uploadTextures(creature.textures);
  carrier.visible=false;view.scene.add(carrier);
  const homeRotation=bottle.quaternion.clone();
  return {carrier,bottle,actor,curtis:root,
    // World position of a joint, on whichever body is showing there.
    joint:name=>change.joint(name),
    hideCurtis(){carrier.visible=castShadow.visible=view.curtis.root.visible=false;},
    restore(){
      this.hideCurtis();milo.visible=true;
      bottle.visible=true;bottle.position.copy(home);bottle.quaternion.copy(homeRotation);
    },
    patrol(frame,fallen,p){
      const t=CONTROL_AT+p.time;
      collapse(p);guard(t,p);carrier.visible=true;toon.update(view.width,view.height);
      if(p.feeding){milo.visible=true;player(frame,CONTROL_AT+fallen.time,fallen);}
      else milo.visible=false;
      curtis(frame,t,p);
    },
    render(frame,t,fight){
    collapse(fight);guard(t,fight);carrier.visible=true;curtis(frame,t,fight);player(frame,t,fight);toon.update(view.width,view.height);
  }};
}
