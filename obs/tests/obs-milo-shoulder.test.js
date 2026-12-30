import test from 'node:test';
import assert from 'node:assert/strict';
import {Quaternion,Ray,Vector3} from 'three';
import {armTurn} from '../src/obs/milo-shoulder.js';
import {pullOnBoots} from './support/boots.js';
import {posedPoints,trianglesOf,wearClothes} from './support/clothes.js';
wearClothes();pullOnBoots();
const {character,MILO_MOTIONS}=await import('./support/arm-motions.js');

const lerp=(a,b,k)=>a+(b-a)*k,D=Math.PI/180,DOWN=new Vector3(0,-1,0),UP=new Vector3(0,1,0);
// an arm held `lift` degrees from hanging, towards `ahead` (0: at his side, 90: straight ahead), turned about its own length
function hold(root,lift,ahead,turned){
  const {arms,chest}=root.userData;for(const {arm,side}of arms){const way=new Vector3(side*Math.sin(lift*D)*Math.cos(ahead*D),-Math.cos(lift*D),Math.sin(lift*D)*Math.sin(ahead*D));arm.quaternion.copy(chest.quaternion).multiply(new Quaternion().setFromUnitVectors(DOWN,way)).multiply(new Quaternion().setFromAxisAngle(UP,side*turned*D));}
  root.updateMatrixWorld(true);root.userData.bodySkin.skeleton.update();
}
test('the shoulder is no lump behind a hollow, however the arm is held and turned',()=>{
  const root=character();for(const t of MILO_MOTIONS.idle(root,1/10))if(t>=.5)break;const {bodySkin:skin,body}=root.userData,rest=skin.geometry.attributes.position,own=[];
  for(let i=0;i<rest.count;i++)if(rest.getY(i)>1.12&&rest.getY(i)<1.62&&rest.getX(i)<-.06)own.push(i);
  const lump=()=>{const points=own.map(i=>body.worldToLocal(skin.getVertexPosition(i,new Vector3()).applyMatrix4(skin.matrixWorld)));let low=9,most=0;for(let x=.13;x<.315;x+=.02){let top=-9;for(const p of points)if(Math.abs(-p.x-x)<.008)top=Math.max(top,p.y);if(top<0)continue;low=Math.min(low,top);most=Math.max(most,top-low);}return most*1000;};
  // (millimetres; turned by 85 degrees the old shoulder stood up by 9 behind a hollow, and by 34 at the turn he washes with)
  for(const [lift,ahead,turned,most]of [[8,0,0,1],[35,10,0,4],[35,45,0,4],[60,10,0,11],[60,45,0,5],[60,80,0,4],[45,40,85,4],[45,40,-85,10],[62,40,106,6],[90,10,0,25],[90,45,0,14],[90,80,0,6]]){hold(root,lift,ahead,turned);const is=lump();assert.ok(is<=most,`lifted ${lift}, ahead ${ahead}, turned ${turned}: a lump of ${is.toFixed(0)} mm`);}
});
// Between neck and arm the skin sank by 38 mm under a straight line with the arm held out level, and the shirt by 44 (2026-12-30).
test('a raised arm leaves only a shallow hollow between neck and shoulder',()=>{
  const root=character();for(const t of MILO_MOTIONS.idle(root,1/10))if(t>=.5)break;const {bodySkin:skin,body,clothes:{tee}}=root.userData;
  const outline=(mesh,index)=>{const rest=mesh.geometry.attributes.position,sides=[];for(let t=0;t<index.length;t+=3){const f=[index[t],index[t+1],index[t+2]];if(f.every(i=>rest.getY(i)>1.15&&rest.getY(i)<1.6&&rest.getX(i)<.02))for(let k=0;k<3;k++)sides.push([f[k],f[(k+1)%3]]);}
    return()=>{const points=posedPoints(mesh).map(p=>body.worldToLocal(p)),top=new Map();for(const [i,j]of sides){const a=points[i],b=points[j],n=Math.max(1,Math.ceil(Math.abs(a.x-b.x)/.00125));for(let k=0;k<=n;k++){const x=Math.round(-lerp(a.x,b.x,k/n)/.0025),y=lerp(a.y,b.y,k/n);if(y>(top.get(x)??-9))top.set(x,y);}}
      const line=[...top].filter(([x,y])=>x>=40&&x<128&&y>1.36).sort((a,b)=>a[0]-b[0]);let deep=0;for(let i=0;i<line.length;i++)if(line[i][0]<96)for(let l=0;l<i;l++)for(let r=i+1;r<line.length;r++){const [a,p,b]=[line[l],line[i],line[r]];deep=Math.max(deep,a[1]+(b[1]-a[1])*(p[0]-a[0])/(b[0]-a[0])-p[1]);}return deep*1000;};};
  const bare=outline(skin,skin.userData.wholeBody.array),shirt=outline(tee,tee.geometry.index.array);
  for(const [lift,ahead,turned,most,cloth]of [[8,0,0,5,10],[35,10,0,12,21],[60,10,0,14,23],[90,10,0,17,27],[60,45,0,15,23],[90,45,0,19,27],[90,80,0,16,18],[62,40,106,13,22]]){
    hold(root,lift,ahead,turned);const is=bare(),over=shirt();assert.ok(is<=most,`lifted ${lift}, ahead ${ahead}, turned ${turned}: the shoulder sinks by ${is.toFixed(0)} mm`);assert.ok(over<=cloth,`lifted ${lift}, ahead ${ahead}, turned ${turned}: the shirt sinks by ${over.toFixed(0)} mm`);
  }
});
test('the turn of an arm is read without a jump wherever he takes it',()=>{
  let worst=0;for(let lift=0;lift<150;lift+=5)for(let a=-360;a<360;a+=.5)worst=Math.max(worst,Math.abs(armTurn((a+.5)*D,lift*D)-armTurn(a*D,lift*D)));
  assert.ok(worst<12*D,`it jumps by ${(worst/D).toFixed(1)} degrees within half a degree`);
  for(const a of [-110,-60,0,60,110])assert.ok(Math.abs(armTurn(a*D,40*D)-a*D)<1e-9,`hanging, ${a}`);for(const a of [-50,0,100,213])assert.ok(Math.abs(armTurn(a*D,125*D)-a*D)<1e-9,`raised, ${a}`);
});
test('elbow and hand stay where the poses put them',()=>{
  const root=character();for(const t of MILO_MOTIONS['smoking, seated'](root,1/10))if(t>=6.4)break;root.updateMatrixWorld(true);
  for(const {rig,steps}of root.userData.shoulders.rigs){const hinge=rig.elbow.getWorldPosition(new Vector3()),flesh=steps.at(-1).bone.getWorldPosition(new Vector3());assert.ok(hinge.distanceTo(flesh)<.012,`the flesh ends ${(hinge.distanceTo(flesh)*1000).toFixed(0)} mm from the elbow`);}
});
// With an arm down or held out by a little the skin stood out of the sleeve in every second moment (2026-12-29): nobody had looked there.
test('no skin comes through the sleeves in what he does with his arms half raised',()=>{
  for(const [motion,side,...seconds]of [['smoking, seated',-1,1,6.4],['smoking, standing',-1,7.2],['grooming',-1,10.6,18.8,35.2],['grooming',1,22.6,31.8],['hatch repair, outer',-1,5.8,12.8],['gym',1,3.2,18.8],['harvest',1,2.5,4.8],['harvest',-1,3],['galley',-1,2.4],['galley',1,1.2],['extinguisher, carrying',-1,18],['stairs, up',1,.8],['cat teaser',1,2]]){
    const root=character(),{clothes:{tee},bodySkin:skin}=root.userData,{armRegion,position:rest}=skin.geometry.attributes,{part,pattern}=tee.geometry.attributes,whole=skin.userData.wholeBody.array,n=new Vector3(),e=new Vector3(),at=new Vector3(),ray=new Ray(),had=globalThis.document;
    try{for(const t of MILO_MOTIONS[motion](root,1/10)){
      if(!seconds.length)break;if(t<seconds[0]-1e-6)continue;const now=seconds.shift();root.updateMatrixWorld(true);
      const cloth=posedPoints(tee),body=posedPoints(skin),out=body.map(()=>new Vector3());for(let i=0;i<whole.length;i+=3){n.subVectors(body[whole[i+1]],body[whole[i]]).cross(e.subVectors(body[whole[i+2]],body[whole[i]]));for(let k=0;k<3;k++)out[whole[i+k]].add(n);}
      const sleeve=trianglesOf(tee,i=>!part.getX(i)&&pattern.getY(i)>1.20&&pattern.getX(i)*side>.13),drawn=[...new Set(skin.geometry.index.array)].filter(i=>armRegion.getX(i)>.3&&rest.getY(i)>1.24&&rest.getY(i)<1.6&&rest.getX(i)*side>0);let through=0;
      for(const i of drawn){ray.origin.copy(body[i]);ray.direction.copy(out[i].normalize()).negate();if(sleeve.some(([a,b,c])=>{if(cloth[a].distanceToSquared(body[i])>.0025)return false;const hit=ray.intersectTriangle(cloth[a],cloth[b],cloth[c],false,at);return hit&&hit.distanceTo(body[i])>.003&&hit.distanceTo(body[i])<.02&&n.subVectors(cloth[b],cloth[a]).cross(e.subVectors(cloth[c],cloth[a])).dot(out[i])>0;}))through++;}
      assert.ok(through<=3,`${motion} at ${now} s, ${side<0?'right':'left'} arm: ${through} points of the arm stand out of the sleeve`);
    }}finally{if(had!==globalThis.document)globalThis.document=had;}
    assert.equal(seconds.length,0,motion);
  }
});
