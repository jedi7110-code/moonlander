// The property helper itself: passing properties pass, failing ones are found, reported with a
// replayable seed, and shrunk to a small counterexample.
import test from 'node:test';
import assert from 'node:assert/strict';
import {forAll,gen,mulberry32} from './support/property.js';

test('a true property passes and a false one is shrunk to a small counterexample',()=>{
  forAll(gen.array(gen.int(0,9),0,20),xs=>xs.every(x=>x>=0&&x<=9),{runs:200});
  let message='';
  try{forAll(gen.array(gen.int(0,100),0,30),xs=>xs.reduce((a,b)=>a+b,0)<150,{runs:200});}
  catch(error){message=error.message;}
  assert.match(message,/PBT_SEED=\d+/);
  const shrunk=JSON.parse(message.match(/shrunk input: (.*)/)[1]);
  assert.ok(shrunk.reduce((a,b)=>a+b,0)>=150,'still a counterexample');
  assert.ok(shrunk.length<=5,`shrunk to ${shrunk.length} items`);
});

test('runs are deterministic for a seed',()=>{
  const draw=()=>{const seen=[];forAll(gen.float(0,1),x=>{seen.push(x);},{runs:5,seed:42});return seen;};
  assert.deepEqual(draw(),draw());
  const a=mulberry32(7),b=mulberry32(7);for(let i=0;i<10;i++)assert.equal(a(),b());
});
