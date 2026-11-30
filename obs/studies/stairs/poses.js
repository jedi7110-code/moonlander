import * as THREE from 'three';
import {stairPoint,stairFoot,STAIR_LANE} from './route.js';
const V=(...p)=>new THREE.Vector3(...p),up=V(0,1,0);

// The study robot's feet on the route; after the route it walks off sideways with both feet planted.
function robotFeet(agent){
  const raw=stairPoint(agent.s),dx=raw.dx*agent.direction,dz=raw.dz*agent.direction;
  const center={...raw,x:raw.x+dz*STAIR_LANE,z:raw.z-dx*STAIR_LANE,dx,dz,yaw:Math.atan2(dx,dz)};
  if(agent.wait===Infinity)center.x+=.35*(agent.exit??0);
  const feet=[-1,1].map(side=>{
    const p=stairFoot(agent.s,agent.direction,side,{cycle:.65,spread:.137,lift:.20});
    if(agent.wait===Infinity){p.x=center.x+center.dz*side*.12;p.y=center.y;p.z=center.z-center.dx*side*.12;p.planted=true;}
    return {...p,side,rear:false};
  });
  return {center,feet};
}

export function poseRobot(robot,parent,load,agent,time){
  const {center,feet}=robotFeet(agent),yaw=center.yaw;
  parent.position.set(center.x,Math.min(...feet.map(p=>p.y)),center.z);parent.rotation.set(0,yaw,0);
  const local=feet.map(p=>V(p.x,p.y+.099,p.z).sub(parent.position).applyAxisAngle(up,-yaw).toArray());
  const hands=load.visible?[[-.265,1.15,.31],[.265,1.15,.31]]:null;
  robot.face.setExpression('happy');
  const pose=robot.update(time,'service',{rest:0,feet:local,hipHeight:.86,walkAmount:agent.waiting||agent.wait===Infinity?0:1,walkPhase:agent.s/.65,lean:.11,hands,handWeight:1,gripKind:'carry'});
  parent.updateMatrixWorld(true);return{center,feet,pose};
}

export {poseCatStairs as poseCat} from './cat-gait.js';
export {poseHumanStairs as poseHuman} from './human-gait.js';
