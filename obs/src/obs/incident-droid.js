import * as THREE from 'three';
import {ease} from './curtis-incident.js';
import {fallPlace,shoved} from './incident-path.js';
import {sampleDroidServicePose} from './droid-service.js';

// Drive the actual service rig. Its job and inventory are frozen during the film.
export function createDroidGuard(view){
  const {actorRoot,props,cargo}=view.droidService,droid=view.droidBay.droid;
  const {head,neckPivot,arms}=droid,home=head.position.clone();
  const chips=new THREE.InstancedMesh(new THREE.BoxGeometry(1,1,1),
    new THREE.MeshBasicMaterial({color:0xffbd55,toneMapped:false}),34);
  chips.name='Droid / electrical sparks';chips.visible=false;chips.frustumCulled=false;
  view.scene.add(chips);
  const chip=new THREE.Object3D();
  let previous;
  return (t,fight)=>{
    if(!fight)return;
    const {x:stood,y:deck,z}=fight.guard,side=fight.wreckSide;
    // A docked or remote robot keeps its original pose and equipment.
    if(previous===undefined&&view.incident?.droid&&!fight.smash&&fight.brokenAt===Infinity)return;
    if(previous===undefined){
      for(const [id,g]of Object.entries(props))if(id!=='pot'&&id!=='board')g.visible=false;
      for(const g of cargo)g.visible=false;
    }
    const age=fight?.wreckAge??-Infinity;
    const ready=age>=0?1:ease(0,.36,fight?.smash??0);
    // Curtis comes down where it is: it goes skidding out from under him, the trunk of it and the head it has lost.
    const down=fight.curtisLife===0&&Math.abs(fight.y-deck)<.55?ease(.10,.62,fight.fall):0,place=down?fallPlace(fight.floor,fight.curtisX,fight.side,Math.min(2,fight.curtisZ),fight.gap):null;
    const x=stood+(place?down*shoved(place,stood,z,.62,fight.miloX):0);
    const stamp=(age>=0?Math.min(age,1.2):-6-ready)+10*down;
    if(previous===stamp)return;
    previous=stamp;
    const fall=ease(0,.38,age),bend=ease(0,.16,age),off=age>=0;
    const bounce=Math.sin(Math.PI*ease(.38,.56,age));
    const pose=sampleDroidServicePose({walking:false,walkDistance:0,age:0,duration:1,rest:0});
    pose.nod=-.1-.38*ready+.9*bend;
    pose.hipHeight-=.09*ready+.22*bend;
    pose.lean+=.22*ready-.31*bend;
    pose.hands=[-1,1].map(s=>[s*(.27+.09*ready-.12*bend),1.12+.39*ready-.55*bend,.41-.24*bend]);
    pose.handWeight=1;pose.rest=off?1:0;
    actorRoot.position.set(x-side*.29*fall,deck+.185*fall+.045*bounce,z-.22*fall);
    actorRoot.rotation.set(-1.53*fall+.11*bounce,side*(1.32+.25*fall),.09*fall,'YXZ');
    head.position.copy(home);head.rotation.set(0,0,0);
    droid.face.setExpression(ready?'surprised':'angry');
    droid.battery.setCharge(off?0:view.droidRoutine.battery);
    droid.update(t,'service',pose);
    if(off){
      // Shear the head off its mount. The severed unit bounces independently.
      const torn=ease(.025,.46,age);
      neckPivot.rotation.z=.53*bend;
      actorRoot.updateMatrixWorld(true);
      const rolled=stood-side*(1.84+.46*ease(.4,1.08,age)),loose=new THREE.Vector3(rolled+(place?down*shoved(place,rolled,z-.31,.24,fight.miloX):0),
        deck+.127+.19*Math.sin(Math.PI*ease(.46,.72,age))-.005*ease(.81,1.08,age),z-.31);
      head.position.lerp(neckPivot.worldToLocal(loose),torn);
      head.rotation.set(torn*3.2,-torn*1.6,5.5*ease(.02,1.08,age));
      arms[0].palm.root.rotation.z+=1.34*bend;
    }
    chips.visible=off&&age<.61;
    if(chips.visible){
      for(let i=0;i<chips.count;i++){
        const u=Math.max(0,age-.016*(i%6)),angle=i*2.39996,speed=1.8+(i%9)*.56;
        const vx=Math.cos(angle)*speed-.65,vy=Math.sin(angle)*speed-1;
        const y=1.49+vy*u-8*u*u;
        chip.position.set(x+side*vx*u,deck+y,z+u*(i%5-1.2));
        chip.rotation.z=Math.atan2(vy-16*u,vx);
        const size=y>0?1-ease(.12,.32+.03*(i%8),u):0;
        chip.scale.set(.095*size,.016*size,.016*size);chip.updateMatrix();
        chips.setMatrixAt(i,chip.matrix);
      }
      chips.instanceMatrix.needsUpdate=true;
    }
  };
}
