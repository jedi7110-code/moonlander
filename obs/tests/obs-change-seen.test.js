// The observation mode's key for Curtis' change is not there until he has changed in the cabin.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {CHANGED_AT,CONTROL_AT,CurtisIncident,screenTime} from '../src/obs/curtis-incident.js';

const read=path=>readFile(new URL(path,import.meta.url),'utf8');
// Each page has the module to itself, and shares what the browser keeps.
let pages=0;const page=()=>import(`../src/obs/change-seen.js?page=${++pages}`);
async function keeping(storage,run){
  const before=Object.getOwnPropertyDescriptor(globalThis,'localStorage');
  Object.defineProperty(globalThis,'localStorage',{configurable:true,...storage});
  try{await run();}finally{if(before)Object.defineProperty(globalThis,'localStorage',before);else delete globalThis.localStorage;}
}

test('what was seen in the cabin is known to the observation mode, and on the next visit',async()=>{
  const kept=new Map(),storage={getItem:k=>kept.get(k)??null,setItem:(k,v)=>kept.set(k,String(v))};
  await keeping({value:storage},async()=>{
    const cabin=await page(),before=await page();assert.equal(cabin.changeSeen(),false);assert.equal(before.changeSeen(),false);
    cabin.rememberChange();assert.equal(kept.size,1);
    assert.equal(before.changeSeen(),true,'also on a page that was open already');assert.equal((await page()).changeSeen(),true);
  });
});
test('a browser that keeps nothing stops neither the scene nor the observation mode',async()=>{
  for(const storage of [{get(){throw new Error('denied');}},{value:undefined},{value:{getItem:()=>null,setItem(){throw new Error('full');}}}])
    await keeping(storage,async()=>{const {rememberChange,changeSeen}=await page();assert.equal(changeSeen(),false);rememberChange();assert.equal(changeSeen(),true);assert.equal((await page()).changeSeen(),false);});
});
test('it counts from the moment nothing of him is left, once, and not before',()=>{
  const at=[],event=new CurtisIncident({cat:{curtisEncounter:{active:false}},onChanged:()=>at.push(event.time)});
  event.tick(1/60,{},()=>{});assert.equal(event.time,0,'not while he is well');
  event.active=true;const dt=1/60;let screen=0;
  while(event.time<CONTROL_AT){event.tick(dt,{},()=>{});screen+=dt;if(event.time<CHANGED_AT)assert.equal(at.length,0);assert.ok(screen<60);}
  assert.equal(at.length,1);assert.ok(at[0]>=CHANGED_AT&&at[0]<CHANGED_AT+.1&&screen>=screenTime(CONTROL_AT)-.1);
  for(let i=0;i<120;i++)event.tick(dt,{},()=>{});assert.equal(at.length,1);
});
test('the cabin remembers it, its previews do not, and the key asks for it',async()=>{
  assert.match(await read('../src/obs/main.js'),/new CurtisIncident\(\{[^\n]*onChanged:study\?undefined:rememberChange/);
  assert.match(await read('../src/character-viewer.js'),/function formKey\(\)\{\n[^\n]*if\(!form\|\|!changeSeen\(\)\)return;\n/);
});
