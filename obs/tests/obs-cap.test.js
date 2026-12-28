// The cap is cut for Milo's head: it goes on as it is, neither through the skin nor like a bucket.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {Group,Raycaster,Vector3} from 'three';
import {CAP_WORN,createCap} from '../src/obs/cap.js';
import {HEAD_SCALE,parseCrewHead} from '../src/obs/crew-head.js';
import {useCapFile} from './support/cap.js';

useCapFile();
const file=readFileSync(new URL('../public/assets/obs/crew/milo.bin',import.meta.url));
const {position}=parseCrewHead(file.buffer.slice(file.byteOffset,file.byteOffset+file.byteLength)).meshes.head;
const cap=createCap('navy');cap.position.set(...CAP_WORN.position);cap.rotation.x=CAP_WORN.tip;new Group().add(cap);cap.updateMatrixWorld(true);
const cloth=cap.getObjectByName('Cap / sewn twill'),HEM=.010;
const skin=[];for(let i=0;i<position.length;i+=3)skin.push(new Vector3(position[i],position[i+1],position[i+2]).multiplyScalar(HEAD_SCALE));

const gaps=(low,high,step=1)=>{
  const middle=cap.localToWorld(new Vector3(0,HEM,0)),ray=new Raycaster(),out=[];
  skin.filter(p=>{const {y}=cap.worldToLocal(p.clone());return y>low&&y<high;}).forEach((p,i)=>{
    if(i%step)return;
    const way=p.clone().sub(middle),far=way.length();ray.set(middle,way.normalize());
    const hit=ray.intersectObject(cloth,false)[0];if(hit)out.push((hit.distance-far)*1000);     // (none in the opening behind)
  });
  return out.sort((a,b)=>a-b);
};

test('it goes over his skull with room for short hair, at its own size',()=>{
  assert.deepEqual(cap.scale.toArray(),[1,1,1]);
  const all=gaps(HEM+.002,1,7);assert.ok(all.length>150,`${all.length} places`);
  assert.ok(all[0]>1.5,`the skin comes within ${all[0].toFixed(1)} mm`);
  assert.ok(all[all.length>>1]<22,`it hangs ${all[all.length>>1].toFixed(1)} mm off his head`);
});

test('its hem lies close round his head',()=>{
  const hem=gaps(HEM+.004,HEM+.016);assert.ok(hem.length>60,`${hem.length} places`);
  assert.ok(hem[hem.length>>1]<11&&hem.at(-1)<22,`half within ${hem[hem.length>>1].toFixed(1)} mm, all within ${hem.at(-1).toFixed(1)} mm`);
});
