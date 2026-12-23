import test from 'node:test';
import assert from 'node:assert/strict';
import {growthAtDay,studyDate,attachGrowthStudy} from '../studies/milo/growth-model.js';

test('hair and beard grow three times as fast without exceeding the approved final length',()=>{
  assert.deepEqual(growthAtDay(1),{day:1,progress:0,beardMm:0});
  let previous=growthAtDay(1);
  for(let day=1.1;day<5.6;day+=.1){const current=growthAtDay(day);assert.ok(current.progress>previous.progress);assert.ok(current.beardMm>previous.beardMm);previous=current;}
  assert.equal(growthAtDay(2).progress,3/14);assert.equal(growthAtDay(1+14/3).progress,1);
  assert.equal(growthAtDay(8).progress,1);assert.equal(growthAtDay(15).progress,1);
  assert.deepEqual(growthAtDay(-1),growthAtDay(1));assert.deepEqual(growthAtDay(30),growthAtDay(15));
  assert.deepEqual(growthAtDay('invalid'),growthAtDay(1));
});

test('the date advances across month, year and leap-day boundaries without local timezone drift',()=>{
  assert.equal(studyDate('2026-09-24',1),'2026-09-24');assert.equal(studyDate('2026-09-24',15),'2026-10-08');
  assert.equal(studyDate('2026-12-31',2),'2027-01-01');assert.equal(studyDate('2028-02-28',2),'2028-02-29');
  assert.equal(studyDate('2026-02-28',2),'2026-03-01');assert.equal(studyDate('2026-02-30',1),null);
  assert.equal(studyDate('2026-09-24',4.9),'2026-09-27');
});

test('the day sets both hair and beard, and going back in time takes them back',()=>{
  const calls=[],growth=attachGrowthStudy({userData:{setGrowth:(hair,beard)=>calls.push([hair,beard])}});
  assert.equal(growth.setDay(1).progress,0);growth.setDay(3);growth.setDay(15);growth.setDay(3);growth.setGrowth(.5,.2);
  assert.deepEqual(calls,[[0,0],[3/7,3/7],[1,1],[3/7,3/7],[.5,.2]]);
});
