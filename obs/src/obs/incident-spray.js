import * as THREE from 'three';
import {createPowder} from './incident-powder.js';

const v=(...p)=>new THREE.Vector3(...p);
// Keep the outlet attached to the left hand. The hose bends from the actual
// valve, and the jet and its powder cloud share the same origin and flight time.
export function createSpray(scene,bottle,milo){
  const stowed=bottle.getObjectByName('Fire extinguisher / continuous hose');
  const hand=milo.userData.arms.find(a=>a.side===1).hand;
  const group=new THREE.Group();group.name='Extinguisher discharge';group.visible=false;scene.add(group);
  const rubber=stowed.material??new THREE.MeshStandardMaterial({name:'Fire extinguisher / hose',color:0x202525,roughness:.78});
  const nozzle=new THREE.Group();group.add(nozzle);
  for(const [r1,r2,len,y,mat] of [
    [.025,.026,.18,0,rubber],[.053,.025,.106,.137,rubber],
    [.055,.055,.017,.19,new THREE.MeshStandardMaterial({color:0xc4c9c5,metalness:.42})]
  ]){
    const piece=new THREE.Mesh(new THREE.CylinderGeometry(r1,r2,len,14),mat);
    piece.position.y=y;nozzle.add(piece);
  }
  const curve=new THREE.CubicBezierCurve3();
  const hose=new THREE.InstancedMesh(new THREE.CylinderGeometry(.018,.018,1,8),rubber,22);
  hose.frustumCulled=false;group.add(hose);
  const link=new THREE.Object3D(),up=v(0,1,0);
  const powder=createPowder(scene);
  const tip=v(),direction=v(),a=v(),b=v();
  update.root=group;return update;
  function update(fight){
    const aim=fight?.aim??0;
    group.visible=aim>0;stowed.visible=!group.visible;
    if(!group.visible)return powder(fight,tip,direction);
    const side=fight.side;
    nozzle.position.copy(hand.localToWorld(v(0,-.061,-.018)));
    direction.set(side,.062-.027*Math.sin(fight.time*13),0).normalize();
    nozzle.quaternion.setFromUnitVectors(up,direction);
    tip.copy(nozzle.position).addScaledVector(direction,.20);
    curve.v0.copy(bottle.localToWorld(v(.028,.586,-.005)));
    curve.v1.copy(curve.v0).add(v(.13*side,.19,-.12));
    curve.v3.copy(nozzle.position).addScaledVector(direction,-.09);
    curve.v2.copy(curve.v3).add(v(-.19*side,-.38,-.04));
    curve.getPoint(0,a);
    for(let i=0;i<hose.count;i++){
      curve.getPoint((i+1)/hose.count,b);
      link.position.lerpVectors(a,b,.5);link.scale.y=a.distanceTo(b)+.006;
      link.quaternion.setFromUnitVectors(up,b.sub(a).normalize());link.updateMatrix();
      hose.setMatrixAt(i,link.matrix);curve.getPoint((i+1)/hose.count,a);
    }
    hose.instanceMatrix.needsUpdate=true;
    powder(fight,tip,direction);
  }
}
