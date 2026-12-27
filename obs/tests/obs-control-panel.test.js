import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createPanelClock,bindPanelKeys} from '../src/obs/control-panel.js';

const read=file=>readFileSync(new URL('../src/'+file,import.meta.url),'utf8');

test('the drums and the readable time change together',()=>{
  const time={textContent:''},drums=[{},{},{},{}],set=createPanelClock(time,drums);
  set('09:23');assert.equal(time.textContent,'09:23');assert.deepEqual(drums.map(drum=>drum.textContent),['0','9','2','3']);
});

test('a quick tap keeps the lamp on long enough to be seen, and disabled keys do not go down',t=>{
  t.mock.timers.enable({apis:['setTimeout']});
  const handlers={},windowHandlers={},classes=new Set();let clock=0;
  const key={disabled:false,classList:{add:name=>classes.add(name),remove:name=>classes.delete(name)}};
  const view={addEventListener:(type,fn)=>{windowHandlers[type]=fn;},removeEventListener:type=>{delete windowHandlers[type];}};
  bindPanelKeys({ownerDocument:{defaultView:view},addEventListener:(type,fn)=>{handlers[type]=fn;}},{now:()=>clock});
  const press=()=>handlers.pointerdown({button:0,target:{closest:()=>key}});
  press();assert.ok(classes.has('down'));clock=20;windowHandlers.pointerup();
  t.mock.timers.tick(100);assert.ok(classes.has('down'));t.mock.timers.tick(30);assert.ok(!classes.has('down'));
  assert.deepEqual(windowHandlers,{});
  press();clock=30;windowHandlers.pointerup();t.mock.timers.tick(60);press();t.mock.timers.tick(200);
  assert.ok(classes.has('down'),'the first tap does not put out the lamp of the second');clock=500;windowHandlers.pointerup();t.mock.timers.tick(1);
  key.disabled=true;press();assert.ok(!classes.has('down'));
});

test('the page has the panel but no stock counters, activity text or position board',()=>{
  const html=read('obs.html');
  assert.match(html,/<section class="control-panel"/);
  assert.doesNotMatch(html,/stock-food|request-supply|cat-activity|milo-mood|SECTION A|panel-map/);
  assert.match(html,/<span id="milo-activity" hidden>/,'only the headset status line still reads it');
});

test('during the incident only pause, sound and language remain of the panel',()=>{
  const css=read('obs/incident.css');
  assert.match(css,/\.control-panel>:not\(\.panel-system\)/);assert.match(css,/\.key:not\(#obs-pause,#obs-sound,#obs-lang\)/);
});
