import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {panelMapPoint,createPanelClock,bindPanelKeys,PANEL_MAP} from '../src/obs/control-panel.js';
import {CABIN_FLOOR_Y,DECK} from '../src/obs/layout.js';

const read=file=>readFileSync(new URL('../src/'+file,import.meta.url),'utf8');

test('a lamp stands over the right deck and follows a climb between decks',()=>{
  const lamp=(x,y)=>panelMapPoint({x,y}),ops=lamp(0,CABIN_FLOOR_Y[DECK.OPERATIONS]),home=lamp(0,CABIN_FLOOR_Y[DECK.HABITATION]),life=lamp(0,CABIN_FLOOR_Y[DECK.LIFE_SUPPORT]);
  assert.equal(ops.x,PANEL_MAP.center);
  assert.ok(ops.y<home.y&&home.y<life.y);
  assert.ok(Math.abs(home.y-ops.y-PANEL_MAP.deck)<.5&&Math.abs(life.y-home.y-PANEL_MAP.deck)<.5);
  const climbing=lamp(0,(CABIN_FLOOR_Y[DECK.OPERATIONS]+CABIN_FLOOR_Y[DECK.HABITATION])/2);
  assert.ok(climbing.y>ops.y&&climbing.y<home.y);
});

test('lamps stay on the board in the stair bays and vanish without a position',()=>{
  for(const x of [-40,-17,17,40]){const point=panelMapPoint({x,y:CABIN_FLOOR_Y[0]});assert.ok(point.x>10&&point.x<PANEL_MAP.width-10);}
  assert.equal(panelMapPoint(null),null);assert.equal(panelMapPoint({x:NaN,y:0}),null);
});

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

test('the page has the panel but no stock counters or activity text',()=>{
  const html=read('obs.html');
  assert.match(html,/<section class="control-panel"/);
  assert.doesNotMatch(html,/stock-food|request-supply|cat-activity|milo-mood|SECTION A/);
  assert.match(html,/<span id="milo-activity" hidden>/,'only the headset status line still reads it');
});

test('during the incident only pause, sound and language remain of the panel',()=>{
  const css=read('obs/incident.css');
  assert.match(css,/\.control-panel>:not\(\.panel-system\)/);assert.match(css,/\.key:not\(#obs-pause,#obs-sound,#obs-lang\)/);
});
