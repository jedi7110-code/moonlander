import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {crewHead,crewHeadData} from './support/head.js';

// What Milo's head measures, written down by its build (studies/crew-figures/build.py) beside what is published for
// grown White men of North America (studies/crew-figures/measures.py names every source).
const rows=JSON.parse(await readFile(new URL('../studies/crew-figures/milo-measures.json',import.meta.url),'utf8'));
const value=name=>{assert.ok(rows[name],`${name} is measured`);return rows[name].value;};

test('Milo\'s head keeps to the published measures of grown White American men',()=>{
  const held=Object.entries(rows).filter(([,row])=>row.sd);
  assert.ok(held.length>=30,'the norms are written down with the measures');
  for(const [name,{value:is,mean,sd}] of held){
    const off=(is-mean)/sd;
    assert.ok(Math.abs(off)<=1.5,`${name}: ${is} is ${off.toFixed(1)} standard deviations from ${mean}`);
  }
});

test('his eyeballs fill the opening of the lids, and the lids lie on them',()=>{
  const ball=value('eyeball diameter');
  assert.ok(ball>23.5&&ball<26,`an eyeball of a grown man, not ${ball} mm`);
  assert.ok(value('iris diameter')>11&&value('iris diameter')<12.5,'an iris of some 11.7 mm');
  assert.ok(value('lids off the ball at most, between the corners')<.6,'between the corners the lids lie on the ball');
  assert.ok(value('pupil to outer corner, from the front')<ball/2+2.5,'the opening does not run on where no eyeball is');
  assert.ok(value('eye fissure height ps-pi')>7.5&&value('eye fissure height ps-pi')<11,'the opening is as high as a relaxed eye');
  const upper=value('upper lid over the pupil (MRD1)'),lower=value('lower lid under the pupil (MRD2)');
  assert.ok(upper>3&&upper<5&&lower>4&&lower<6,`the upper lid covers the top of the iris and the lower lid touches its foot: ${upper}, ${lower}`);
  const before=value('front of the eye before the outer rim of the socket');
  assert.ok(before>12&&before<21,`the eye stands ${before} mm before the rim of the socket, where men measure 12 to 21`);
});

test('the eye that is drawn has the iris that was measured',()=>{
  const {eyes}=crewHead('milo').userData,{radius}=crewHeadData('milo').eyes[0];
  for(const eye of eyes)assert.ok(Math.abs(2*radius*55*eye.userData.iris-value('iris diameter'))<.4,`the drawn iris is ${(2*radius*55*eye.userData.iris).toFixed(1)} mm across`);
});

test('his nose has a root, and brow, root and tip do not lie in one line',()=>{
  const angle=value('angle brow-root-tip of the nose, degrees');
  assert.ok(angle>118&&angle<143,`brow, root and tip make ${angle} degrees`);
  assert.ok(value('front of the eye behind the root of the nose')>5,'the root of the nose stands before the eyes');
  assert.ok(value('front of the eye behind the brow, glabella')>value('front of the eye behind the root of the nose')+2.5,'the brow stands before the root of the nose');
});
