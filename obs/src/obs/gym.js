import * as THREE from 'three';
import {box,cylinder,rod,label} from './materials.js';
import {BIKE,pedalPosition} from './gym-pose.js';
import {furniture} from './furniture.js';
export {BIKE,GYM_LEFT_SIDE,pedalPosition,cyclingFootPosition,hingeAngles,armHingeAngles,applyCyclingPose,applyGymVisitPose} from './gym-pose.js';

export function createGym(m,x){
  const root=new THREE.Group();root.name='Ship gym';root.position.set(x,0,BIKE.depth);root.rotation.y=Math.PI/2;
  const frame=furniture('bikeFrame');if(frame)return bakedGym(root,frame);
  box(root,m.rubber,0,.019,.28,1.12,.035,1.86,.02);
  for(const z of [-.26,.91]){
    rod(root,m.metal,[-.42,.095,z],[.42,.095,z],.04);
    for(const side of [-1,1])box(root,m.black,side*.40,.05,z,.13,.085,.16,.018);
  }
  rod(root,m.enamel,[0,.13,-.25],[0,.13,.91],.067);
  rod(root,m.enamel,[0,.14,-.24],[0,.79,-.03],.062);
  rod(root,m.enamel,[0,.16,.74],[0,.68,.02],.054);
  rod(root,m.metal,[0,.57,-.065],[0,BIKE.seat-.04,-.025],.032);
  box(root,m.black,0,BIKE.seat-.047,-.025,.32,.095,.30,.04);
  const housing=cylinder(root,m.dark,0,.38,.66,.30,.18,.30,48);housing.rotation.z=Math.PI/2;
  for(const side of [-1,1]){
    const cover=cylinder(root,m.metal,side*.10,.38,.66,.275,.025,.275,40);cover.rotation.z=Math.PI/2;
    const disc=cylinder(root,m.black,side*.115,.38,.66,.24,.012,.24,40);disc.rotation.z=Math.PI/2;
  }
  const flywheel=new THREE.Group();flywheel.position.set(-.128,.38,.66);root.add(flywheel);
  for(let i=0;i<8;i++){const a=i*Math.PI/4;rod(flywheel,m.metal,[0,Math.cos(a)*.035,Math.sin(a)*.035],[0,Math.cos(a)*.23,Math.sin(a)*.23],.013);}
  const hub=cylinder(flywheel,m.metal,0,0,0,.042,.034,.042,24);hub.rotation.z=Math.PI/2;
  for(const side of [-1,1]){
    rod(root,m.enamel,[side*.22,.18,.76],[side*.22,1.19,.71],.031);
    rod(root,m.metal,[side*.22,1.19,.71],[side*.22,BIKE.gripY,BIKE.gripZ],.028);
  }
  rod(root,m.rubber,[-.29,BIKE.gripY,BIKE.gripZ],[.29,BIKE.gripY,BIKE.gripZ],.029);
  rod(root,m.metal,[-.22,1.19,.71],[.22,1.19,.71],.023);
  rod(root,m.dark,[0,1.19,.71],[0,1.44,.71],.022);
  box(root,m.dark,0,1.44,.71,.25,.16,.055,.018);
  label(root,'ERG / 01',0,1.448,.745,.22,.065,{fg:'#b9dbc7',size:45});
  const cranks=[];
  for(const side of [-1,1]){
    const arm=new THREE.Group();arm.position.set(0,BIKE.crankY,BIKE.crankZ);root.add(arm);
    rod(arm,m.metal,[side*.10,0,0],[side*.14,0,BIKE.radius],.017);
    const pedal=new THREE.Group();pedal.position.set(side*.14,0,BIKE.radius);arm.add(pedal);
    box(pedal,m.black,0,0,0,.16,.035,.19,.009);
    for(const x of [-.055,.055])rod(pedal,m.metal,[x,.025,-.08],[x,.025,.08],.006);
    cranks.push({arm,pedal,side});
  }
  const gym={root,cranks,flywheel};animateGym(gym,0);return gym;
}

// The same machine with its shapes baked in: frame, flywheel, and one crank and pedal that serve both sides.
function bakedGym(root,frame){
  const flywheel=new THREE.Group(),cranks=[];flywheel.position.set(0,.38,.66);flywheel.add(furniture('bikeWheel'));root.add(frame,flywheel);
  for(const side of [-1,1]){
    const arm=new THREE.Group(),pedal=new THREE.Group(),lever=furniture('bikeCrank'),plate=furniture('bikePedal');
    lever.scale.x=plate.scale.x=side;arm.position.set(0,BIKE.crankY,BIKE.crankZ);pedal.position.set(side*.14,0,BIKE.radius);
    pedal.add(plate);arm.add(lever,pedal);root.add(arm);cranks.push({arm,pedal,side});
  }
  const gym={root,cranks,flywheel};animateGym(gym,0);return gym;
}

export function animateGym(gym,time){
  for(const {arm,pedal,side}of gym.cranks){const {phase,tilt}=pedalPosition(time,side);arm.rotation.x=-phase;pedal.rotation.x=phase+tilt;}
  gym.flywheel.rotation.x=-pedalPosition(time,1).phase*3;
}
