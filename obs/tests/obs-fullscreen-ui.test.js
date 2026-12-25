import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {updateFullscreenUI} from '../src/obs/fullscreen-ui.js';

const ja=(ja,en)=>ja,en=(ja,en)=>en;
function setup(){
  const button={attributes:{},setAttribute(key,value){this.attributes[key]=value;}};
  const document={fullscreenEnabled:true,fullscreenElement:null,getElementById:id=>{assert.equal(id,'obs-fullscreen');return button;}};
  return {button,document,update:(words=ja)=>updateFullscreenUI(document,words)};
}

test('wide view and fullscreen are lettered keys that follow the language and the fullscreen state',()=>{
  const html=readFileSync(new URL('../src/obs.html',import.meta.url),'utf8');
  assert.match(html,/<button id="view-all"[^>]*class="key"[^>]*><span data-ja="全景" data-en="Wide">/);
  assert.match(html,/<button id="obs-fullscreen"[^>]*class="key"[^>]*><span data-ja="全画面" data-en="Full">/);
  const main=readFileSync(new URL('../src/obs/main.js',import.meta.url),'utf8');
  assert.match(main,/document\.addEventListener\('fullscreenchange',\(\)=>updateFullscreenUI\(document,words\)\)/);
});

test('fullscreen entry and exit synchronize the lamp and the accessible label',()=>{
  const ui=setup();ui.update();
  assert.equal(ui.button.attributes['aria-label'],'全画面');assert.equal(ui.button.attributes['aria-pressed'],'false');
  assert.equal(ui.button.hidden,false);
  ui.document.fullscreenElement={};ui.update();
  assert.equal(ui.button.attributes['aria-label'],'全画面を解除');assert.equal(ui.button.attributes['aria-pressed'],'true');
  ui.update(en);assert.equal(ui.button.attributes['aria-label'],'Exit fullscreen');
  ui.document.fullscreenElement=null;ui.update(en);
  assert.equal(ui.button.attributes['aria-label'],'Fullscreen');assert.equal(ui.button.attributes['aria-pressed'],'false');
});

test('unsupported fullscreen stays hidden and a rejected request keeps the current state',()=>{
  const ui=setup();ui.document.fullscreenEnabled=false;ui.update();assert.equal(ui.button.hidden,true);
  ui.document.fullscreenEnabled=true;ui.update();assert.equal(ui.button.hidden,false);
  ui.update();assert.equal(ui.button.attributes['aria-pressed'],'false');
});
