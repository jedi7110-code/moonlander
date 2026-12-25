import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createTypedMessage,lettersOut,LETTER_MS,LINE_MS} from '../src/obs/typed-message.js';

test('messages keep the landing briefing\'s pace',()=>{
  const briefing=readFileSync(new URL('../../js/preload.js',import.meta.url),'utf8');
  assert.match(briefing,new RegExp(`\\(ch === '\\\\n'\\) \\? ${LINE_MS} : ${LETTER_MS};`));
  assert.equal(lettersOut('ab\ncd',0),1);assert.equal(lettersOut('ab\ncd',LETTER_MS),2);
  assert.equal(lettersOut('ab\ncd',2*LETTER_MS),3);
  assert.equal(lettersOut('ab\ncd',2*LETTER_MS+LINE_MS-1),3,'it stops for a moment at the line end');
  assert.equal(lettersOut('ab\ncd',2*LETTER_MS+LINE_MS),4);assert.equal(lettersOut('ab\ncd',1e6),5);
});

function setup(t,options){
  t.mock.timers.enable({apis:['setTimeout']});
  const classes=new Set(),typed={},rest={};let clock=0;
  const root={classList:{toggle:(name,on)=>on?classes.add(name):classes.delete(name)}};
  const message=createTypedMessage({root,typed,rest,now:()=>clock,...options});
  return{message,typed,rest,typing:()=>classes.has('typing'),pass(ms){for(let i=0;i<ms;i+=10){clock+=10;t.mock.timers.tick(10);}}};
}

test('letters come one after another while the rest keeps its place, then the cursor goes',t=>{
  const s=setup(t),text='> HQ\n定時通信。';
  s.message.show(text);assert.equal(s.typed.textContent,'>');assert.ok(s.typing());
  s.pass(60);assert.equal(s.typed.textContent+s.rest.textContent,text);assert.equal(s.typed.textContent,'> HQ');
  s.pass(400);assert.equal(s.typed.textContent,text);assert.equal(s.rest.textContent,'');assert.ok(!s.typing());
});

test('a new message replaces one that is still typing',t=>{
  const s=setup(t);s.message.show('first message');s.pass(40);s.message.show('two');s.pass(200);
  assert.equal(s.typed.textContent,'two');assert.equal(s.rest.textContent,'');
});

test('with reduced motion the text is there at once',t=>{
  const s=setup(t,{instant:()=>true});s.message.show('all of it');
  assert.equal(s.typed.textContent,'all of it');assert.ok(!s.typing());
});
