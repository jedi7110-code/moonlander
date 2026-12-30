import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {HEIGHT} from '../src/obs/figure-size.js';
import {crewHead,crewHeadData} from './support/head.js';

// What Curtis's head measures on the living man of 1.88 m, written down by its build (studies/crew-figures/build.py)
// beside what the U.S. survey of 2003 found in 255 Black men of 30 to 44 (NORMS in studies/crew-figures/curtis_head.py).
const rows=JSON.parse(await readFile(new URL('../studies/crew-figures/curtis-measures.json',import.meta.url),'utf8'));
const value=name=>{assert.ok(rows[name],`${name} is measured`);return rows[name].value;};

test('Curtis\'s head is as large as such a man\'s, not a size larger',()=>{
  const held=Object.entries(rows).filter(([,row])=>row.sd);assert.ok(held.length>=10,'the norms are written down with the measures');
  for(const [name,{value:is,mean,sd}] of held)assert.ok(Math.abs((is-mean)/sd)<=1.5,`${name}: ${is} is ${((is-mean)/sd).toFixed(1)} standard deviations from ${mean}`);
  // and on the head that is drawn: beside Milo it is larger by no more than he is taller, and a little for his long face
  const size=who=>{const p=crewHead(who).userData.face.geometry.attributes.position,grow=who==='curtis'?HEIGHT.curtis/HEIGHT.milo:1;let top=-9,front=-9,back=9,wide=0;
    for(let i=0;i<p.count;i++){const x=p.getX(i),y=p.getY(i),z=p.getZ(i);top=Math.max(top,y);if(y>2&&y<2.4){front=Math.max(front,z);wide=Math.max(wide,Math.abs(x));}if(y>1.2)back=Math.min(back,z);}
    return {long:(front-back)*55*grow,wide:wide*110*grow,top:top*55*grow};};
  const milo=size('milo'),curtis=size('curtis');
  assert.ok(curtis.long/milo.long<1.08,`brow to nape ${curtis.long.toFixed()} mm beside Milo's ${milo.long.toFixed()}`);assert.ok(curtis.wide/milo.wide<1.08,`${curtis.wide.toFixed()} mm wide beside ${milo.wide.toFixed()}`);
});

test('he looks out of quiet eyes: the lids cover the top of the iris and touch its foot, and lie on the ball',()=>{
  const upper=value('upper lid over the pupil (MRD1)'),lower=value('lower lid under the pupil (MRD2)'),iris=value('iris diameter')/2;
  assert.ok(upper<iris-1.2&&upper>2.5,`the upper lid stands ${upper} mm over the pupil, the iris reaches ${iris.toFixed(1)}`);
  assert.ok(lower<iris-.3,`no white shows under the iris: the lower lid ${lower} mm under the pupil`);
  assert.ok(value('eyeball diameter')>23.5&&value('eyeball diameter')<26.2);assert.ok(value('lids off the ball at most, between the corners')<.6);
  const {eyes}=crewHead('curtis').userData,{radius}=crewHeadData('curtis').eyes[0],grow=HEIGHT.curtis/HEIGHT.milo;
  for(const eye of eyes)assert.ok(Math.abs(2*radius*55*grow*eye.userData.iris-2*iris)<.4,`the drawn iris is ${(2*radius*55*grow*eye.userData.iris).toFixed(1)} mm across`);
});

test('the creature\'s scan lies on his face: eyes, nose and mouth meet when the skin gives way',()=>{
  const {scan,mouth,eyes}=crewHeadData('curtis'),{fromScan}=crewHead('curtis').userData,head=crewHead('curtis');
  assert.ok(scan.size>.9&&scan.size<1,'the scan is a larger man');
  const at=(x,y,z)=>fromScan(head.position.clone().set(x,y,z)),far=(p,[x,y,z])=>Math.hypot(p.x-x,p.y-y,p.z-z)*55;
  assert.ok(far(at(-.11,.447,2.21),mouth)<9,`the mouth is ${far(at(-.11,.447,2.21),mouth).toFixed(1)} mm off`);
  for(const {side,centre,radius}of eyes){const p=at(side==='R'?-.72:.50,1.69,1.90),d=far(p,[centre[0],centre[1],centre[2]+radius]);assert.ok(d<6,`his ${side} eye is ${d.toFixed(1)} mm off`);}
});
