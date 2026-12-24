import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {useEVAGearFile} from './support/eva-gear.js';
import {createStudyModel,studyFraming,visibleBounds,STUDY_FOCUS,STUDY_MODES,STUDY_VIEWS} from '../studies/eva/study-model.js';

test('EVA study shows the shipped suits and rifle, one at a time or side by side',()=>{
  useEVAGearFile();const model=createStudyModel();
  assert.equal(model.suits.length,3);
  model.select('all');assert.deepEqual(model.suits.map(s=>s.visible),[true,true,true]);assert.equal(model.rifle.visible,false);
  assert.deepEqual(model.suits.map(s=>s.position.x),[-1.06,0,1.06]);
  for(const [mode,index]of [['red',1],['white',0]]){
    model.select(mode);assert.equal(model.suits.filter(s=>s.visible).length,1);assert.ok(model.suits[index].visible);assert.equal(model.suits[index].position.x,0);
  }
  model.select('rifle');assert.ok(model.rifle.visible&&model.suits.every(s=>!s.visible));
  const bounds=visibleBounds(model.root);assert.ok(bounds.max.y-bounds.min.y<studyFraming({mode:'rifle'}).height,'the rifle fits its frame');
  const plates=model.suits[0].getObjectByName('Pressure suit and fittings').material;
  model.setWireframe(true);assert.ok(plates.wireframe);model.setWireframe(false);assert.ok(!plates.wireframe);
});

test('EVA camera presets include the neck and fit single/three suits at desktop and narrow widths',()=>{
  for(const aspect of [.55,1,1.8])for(const mode of STUDY_MODES)for(const focus of Object.keys(STUDY_FOCUS))for(const view of Object.keys(STUDY_VIEWS)){
    const frame=studyFraming({aspect,mode,focus,view});
    assert.ok(frame.target.toArray().every(Number.isFinite));assert.ok(Math.abs(frame.position.distanceTo(frame.target)-6)<1e-6);
    if(mode==='rifle')continue;
    assert.ok(frame.height>=STUDY_FOCUS[focus].height);
    if(mode==='all')assert.ok(frame.height*aspect>=3.12-1e-8);
    if(focus==='helmet'){assert.ok(frame.target.y-frame.height/2<1.60);assert.ok(frame.target.y+frame.height/2>1.96);}
  }
  assert.ok(studyFraming({view:'back',focus:'backpack'}).position.z<0);
});

test('EVA study loads the production module and offers every control it uses',async()=>{
  const source=await readFile(new URL('../studies/eva/study.js',import.meta.url),'utf8'),html=await readFile(new URL('../studies/eva/index.html',import.meta.url),'utf8');
  assert.match(source,/loadEVAGear\(\{base:'\/obs\/assets\/obs\/eva\/'\}\)/);
  assert.doesNotMatch(source,/reference-suit-study|build-reference/);
  for(const [,id]of source.matchAll(/\$\('([a-z-]+)'\)/g))assert.ok(html.includes(`id="${id}"`),id);
  for(const mode of STUDY_MODES)assert.ok(html.includes(`data-suit="${mode}"`),mode);
  for(const focus of Object.keys(STUDY_FOCUS))assert.ok(html.includes(`data-focus="${focus}"`),focus);
});
