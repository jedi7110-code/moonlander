import test from 'node:test';
import assert from 'node:assert/strict';
import {CatRoutine,CatMotion,CrewMotion,Supplies,CAT_WALK_SPEED} from '../src/obs/state.js';

test('a food command lets a resting cat stand before it starts travelling',()=>{
  const cat=new CatRoutine(new Supplies(),{random:()=>.5});cat.rest('sleep',10);cat.modeTime=4;
  const x=cat.motion.x;cat.fetch();cat.update(.6);assert.equal(cat.motion.x,x);assert.equal(cat.mode,'sleep');
  cat.update(.61);assert.equal(cat.mode,'fetch');assert.equal(cat.motion.busy,true);
});
function followers(){
  const actor=new CrewMotion({floor:1,x:620}),cat=new CatRoutine(new Supplies(),{random:()=>.5});
  cat.motion=new CatMotion({floor:1,x:500});cat.mode='look';cat.remaining=0;cat.companion=actor;actor.goTo({floor:1,x:1000});cat.follow();
  return{actor,cat};
}
test('following trails a walking Milo on the same deck and ends when he stops',()=>{
  const {actor,cat}=followers();assert.equal(cat.mode,'follow');
  for(let i=0;i<240;i++){actor.update(1/60);cat.update(1/60,actor);assert.ok(actor.x-cat.motion.x>25);assert.equal(cat.motion.portal,null);}
  assert.ok(cat.motion.x>500+CAT_WALK_SPEED*1.6*3.8);assert.equal(cat.mode,'follow');
  actor.queue=[];cat.update(.1,actor);assert.equal(cat.mode,'look');assert.equal(cat.motion.walkSpeed,CAT_WALK_SPEED);
});
test('following never chases Milo onto a ladder, and manual feeding cancels it',()=>{
  const {actor,cat}=followers();actor.queue=[{type:'climb',floor:2,y:870}];cat.update(.1,actor);assert.equal(cat.mode,'look');assert.equal(cat.motion.climbing,false);
  const other=followers();other.cat.fetch();assert.equal(other.cat.mode,'fetch');assert.equal(other.cat.motion.destination.floor,2);
});
test('following is one of the occasional autonomous choices, not a mandatory route',()=>{
  const choices=new Set();
  for(let sample=0;sample<100;sample++){
    const {actor,cat}=followers();cat.mode='look';cat.remaining=0;cat.companion=actor;cat.random=()=>sample/100;
    cat.choose();choices.add(cat.mode);
  }
  assert.ok(choices.has('follow'));assert.ok(choices.has('walk'));assert.ok(choices.has('look'));
});
