import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {Vector3,MeshStandardMaterial,Raycaster} from 'three';
import {createMilo,animateMilo} from '../src/obs/characters.js';
import {loadMiloBody} from '../src/obs/milo-body.js';
import {HAND_JOINTS} from '../src/obs/held-hand.js';
import {wearClothes,posedPoints,trianglesOf,solid} from './support/clothes.js';

wearClothes();

await loadMiloBody('data:application/json;base64,'+(await readFile(new URL('../public/assets/obs/milo/body.json',import.meta.url))).toString('base64'));

// Test the real skinned hands against the real skinned trouser surface, rather
// than checking the controller angles that previously put fingers inside it.
function handGaps(root){
  root.updateMatrixWorld(true);const skin=root.userData.bodySkin;skin.skeleton.update();
  const {position,armRegion}=skin.geometry.attributes,points=posedPoints(skin);
  const {trousers}=root.userData.clothes,{pattern}=trousers.geometry.attributes;
  const mesh=solid(posedPoints(trousers),trianglesOf(trousers,i=>pattern.getY(i)>.53&&pattern.getY(i)<1.02));
  const ray=new Raycaster(),direction=new Vector3(0,-1,0),gaps=[];
  try{
    for(const side of [-1,1]){
      let minimum=Infinity,count=0,sample=0;
      for(let i=0;i<position.count;i++){
        if(armRegion.getX(i)<=.95||position.getY(i)>=.93||Math.sign(position.getX(i))!==side||sample++%9)continue;
        const p=points[i];ray.set(new Vector3(p.x,p.y+.35,p.z),direction);
        const hit=ray.intersectObject(mesh)[0];if(hit){minimum=Math.min(minimum,p.y-hit.point.y);count++;}
      }
      gaps.push({side,minimum,count});
    }
  }finally{mesh.geometry.dispose();mesh.material.dispose();}
  return gaps;
}

test('both conversation roles rest their real hands above the fabric and keep fingers clear while gesturing',()=>{
  const root=createMilo(new Proxy({},{get:(o,k)=>o[k]??=new MeshStandardMaterial()}));
  for(const role of ['milo','curtis'])for(const age of [0,.5,2,4.85,5.5,7,9.85]){
    animateMilo(root,{action:'lounge',moving:false,climbing:false,time:age,leisure:'conversation',conversation:{age,weight:1,role}});
    for(const gap of handGaps(root)){
      assert.ok(gap.minimum>-.002,`${role} ${age}, hand ${gap.side}: finger penetrates fabric by ${-gap.minimum}`);
      if(age===4.85){
        assert.ok(gap.count>85,'the whole palm and fingers sit above the matching thigh');
        assert.ok(gap.minimum<.018,`${role}: hand should touch the thigh rather than float`);
      }
    }
  }
});

test('the hands also clear the trousers as Milo finishes sitting beside Curtis',()=>{
  const root=createMilo(new Proxy({},{get:(o,k)=>o[k]??=new MeshStandardMaterial()}));
  for(const age of [2.8,3.2,3.6,3.9,4]){
    animateMilo(root,{action:'lounge',moving:false,climbing:false,time:3,leisure:'conversation',loungeEntry:{age,companion:true}});
    for(const gap of handGaps(root))assert.ok(gap.minimum>-.003,`entry ${age}, hand ${gap.side}: finger penetrates fabric by ${-gap.minimum}`);
  }
});

test('the hands leave the thighs without cutting through the fabric during the rise',()=>{
  const root=createMilo(new Proxy({},{get:(o,k)=>o[k]??=new MeshStandardMaterial()}));
  for(const start of [2,4.85]){
    const exit={age:0,companion:true,seatedYaw:-.32,conversation:{age:start,weight:1}};
    for(const age of [0,.2,.4,.6,.8,1,1.5]){
      exit.age=age;animateMilo(root,{action:'lounge',moving:false,climbing:false,time:3+age,leisure:'conversation',loungeExit:exit});
      for(const gap of handGaps(root))assert.ok(gap.minimum>-.004,`rise ${age}, hand ${gap.side}: finger penetrates fabric by ${-gap.minimum}`);
    }
  }
});

// (one point of the hand on the cloth is not a hand that rests: its heel touched while the fingers stood 5 to 7 cm in the air. The user, 2027-01-01)
test('every finger lies along the cloth from the knuckle to its end, not only the heel of the hand',()=>{
  const root=createMilo(new Proxy({},{get:(o,k)=>o[k]??=new MeshStandardMaterial()}));
  for(const [role,age]of [['milo',4.85],['curtis',0]]){
    animateMilo(root,{action:'lounge',moving:false,climbing:false,time:age,leisure:'conversation',conversation:{age,weight:1,role}});
    root.updateMatrixWorld(true);const skin=root.userData.bodySkin,{position,armRegion}=skin.geometry.attributes,points=posedPoints(skin);
    const {trousers}=root.userData.clothes,{pattern}=trousers.geometry.attributes,mesh=solid(posedPoints(trousers),trianglesOf(trousers,i=>pattern.getY(i)>.53&&pattern.getY(i)<1.02)),ray=new Raycaster();
    for(const {side}of root.userData.arms){
      const thigh=root.userData.legs.find(l=>l.side===side).leg,up=new Vector3(0,0,1).transformDirection(thigh.matrixWorld),down=up.clone().negate();
      HAND_JOINTS.fingers.forEach((line,finger)=>[0,1,2].forEach(bone=>{
        // the underside of this bone, by where it is in the hand as it was made
        const [a,b]=[line[bone],line[bone+1]].map(([x,y,z])=>new Vector3(side*.207-side*x,.934+y,z)),middle=a.lerp(b,.5),p=new Vector3();let least=Infinity;
        for(let i=0;i<position.count;i++){
          if(armRegion.getX(i)<=.95||p.fromBufferAttribute(position,i).distanceTo(middle)>.014)continue;
          ray.set(points[i].clone().addScaledVector(up,.3),down);const hit=ray.intersectObject(mesh)[0];if(hit)least=Math.min(least,hit.distance-.3);
        }
        assert.ok(least<(bone===2?.005:.016),`${role}, hand ${side}, finger ${finger}, bone ${bone}: ${(least*1000).toFixed(0)} mm above the cloth`);
        assert.ok(least>-.003,`${role}, hand ${side}, finger ${finger}, bone ${bone}: ${(-least*1000).toFixed(0)} mm inside it`);
      }));
    }
    mesh.geometry.dispose();
  }
});
