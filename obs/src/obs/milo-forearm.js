import * as THREE from 'three';

// How the hand's rotation passes up the arm. The two forearm bones roll over each
// other along their whole length, so turning the palm turns the skin gradually from
// below the elbow; folding happens at the wrist only. `y` is the height on the bind
// pose at which a joint has the skin to itself, `turn` and `fold` its share of the two
// (studies/crew-figures/body.py lays the skin on them). `middle` is where the middle of the
// forearm lies there, seen from the joint (outward, forward): the roll goes round it. Rolled
// about a line beside it, the forearm would swing round that line and look bent below the elbow.
// The hand turns about its own joint, a little inside the middle of the wrist: what that moves the
// wrist by, the forearm leans over by along its whole length.
export const FOREARM_JOINTS=Object.freeze([
  {name:'fore1',y:1.050,turn:.25,fold:0,middle:[.0107,-.0287]},{name:'fore2',y:1.000,turn:.50,fold:0,middle:[.0118,-.0160]},
  {name:'wrist1',y:.950,turn:.75,fold:0,middle:[.0107,-.0047]},{name:'wrist2',y:.915,turn:.90,fold:.5,middle:[.0115,-.0012]},
]);
const ELBOW=1.178,WRIST=.904,WRIST_MIDDLE=[.012,0];
export const HAND_FIT=Object.freeze({z:-.025,scale:Object.freeze([1.16,1.05,1.08])});
const along=y=>Math.min(1,(ELBOW-y)/(ELBOW-WRIST)),joints=new Map(FOREARM_JOINTS.map(j=>[j.name,{...j,along:along(j.y)}]));

// The joints themselves, under the elbow they belong to.
export function createForearm(rig){
  return rig.forearm=FOREARM_JOINTS.map(({name})=>{
    const driver=new THREE.Group(),{turn,fold,along,middle:[out,ahead]}=joints.get(name);rig.elbow.add(driver);return{name,driver,turn,fold,along,middle:new THREE.Vector3(rig.side*out,0,ahead)};
  });
}
const twist=new THREE.Quaternion(),swing=new THREE.Quaternion(),spin=new THREE.Quaternion(),length=new THREE.Vector3(0,1,0),swung=new THREE.Vector3(),wrist=new THREE.Vector3(),moved=new THREE.Vector3();
export function updateForearm({forearm,hand,side}){
  // Interpolate roll on the anatomical palms-in branch. A shortest-path slerp from
  // identity flips the forearm skin when the hand crosses 180 degrees.
  const q=hand.quaternion;twist.set(0,q.y,0,q.w).normalize();
  const neutral=side*Math.PI/2,angle=neutral+THREE.MathUtils.euclideanModulo(2*Math.atan2(twist.y,twist.w)-neutral+Math.PI,Math.PI*2)-Math.PI;
  swing.copy(q).multiply(twist.invert());
  wrist.set(side*WRIST_MIDDLE[0],0,WRIST_MIDDLE[1]);moved.copy(wrist).applyAxisAngle(length,angle).sub(wrist);
  for(const {driver,turn,fold,along,middle}of forearm){
    driver.position.copy(hand.position);driver.position.z*=along;
    driver.scale.set(1,1,1).lerp(hand.scale,fold);
    driver.quaternion.identity().slerp(swing,fold).multiply(spin.setFromAxisAngle(length,angle*turn));
    driver.position.add(middle).sub(swung.copy(middle).applyQuaternion(driver.quaternion)).addScaledVector(moved,along);
  }
}
