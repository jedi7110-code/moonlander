// Milo backing away from what Curtis turns into: "Whoa, whoa! What the hell?! Wait, wait!"
import test from 'node:test';
import assert from 'node:assert/strict';
import {PANIC,panicAt} from '../src/obs/incident-panic.js';
import {lines,voiceOf} from '../src/obs/incident-lines.js';
import {incidentFrame,screenTime,filmTime} from '../src/obs/curtis-incident.js';

const line=lines.find(l=>l[5]==='wait'),stop=lines.find(l=>l[5]==='stop');
test('his hands are up while he says it, and down again before he has to dodge and take the extinguisher',()=>{
  assert.equal(line[0],PANIC.says);
  // (he has seen the arm: they come up half way before he finds a word, while the picture is still on it)
  assert.ok(panicAt(PANIC.from+1.2).hands>.45&&panicAt(PANIC.says).hands<.55&&incidentFrame(filmTime(PANIC.from+1.2)).shot==='arm');
  for(let s=line[0]+.6;s<line[0]+voiceOf(line).seconds;s+=.05)assert.ok(panicAt(s).hands>.99,`${s.toFixed(2)} s`);
  assert.equal(panicAt(PANIC.from-.01),null);assert.equal(panicAt(PANIC.gone+.01),null);
  assert.ok(panicAt(PANIC.from).hands<1e-6&&panicAt(PANIC.gone).hands<1e-6);assert.ok(filmTime(PANIC.gone)<14.5);
  // he goes backwards all the while
  const x=s=>incidentFrame(filmTime(s)).miloX;for(let s=line[0]+.3;s<line[1];s+=.1)assert.ok(x(s+.1)<x(s));
});
test('nothing of it jumps, and every push goes with a word',()=>{
  let last=null;for(let s=PANIC.from;s<PANIC.gone;s+=1/60){
    const now=panicAt(s);if(last){
      for(const side of [-1,1]){const d=Math.hypot(...now.wrist(side).map((v,k)=>v-last.wrist(side)[k]))*60;assert.ok(d<2.4,`a hand at ${d.toFixed(1)} m/s`);}
      for(const key of ['hands','lean','duck','fear'])assert.ok(Math.abs(now[key]-last[key])<.12,key);}
    last=now;
  }
  const {mouth}=voiceOf(line),open=mouth.split(' ').map(m=>[parseFloat(m),m.at(-1)]),speaks=t=>open.findLast(([at])=>at<=t)?.[1]!=='.';
  assert.ok(panicAt(PANIC.says+3.2).push<.05,'none between the two');
  for(let t=.4;t<2.7;t+=.02)if(panicAt(line[0]+t).push>.55)assert.ok(speaks(t)||speaks(t-.1)||speaks(t+.08),`a push at ${t.toFixed(2)} s without a word`);
});
test('"Stop!" as the blow comes, his hands still up',()=>{
  // (the fist is there at film 13.8: `swipe` in incident-cast.js. The vowel of the word lies between .27 and .53 s of it)
  const from=stop[0]+stop[6],blow=screenTime(13.8);
  assert.ok(stop[0]>=line[1]+.8&&from+.27<blow&&blow-from<.60,`he only stares for a moment, then ${from.toFixed(2)}, the blow at ${blow.toFixed(2)}`);
  assert.ok(panicAt(from+.30).push>.9&&panicAt(from+.45).hands>.99);assert.equal(incidentFrame(13.8).shot,'lunge');
});
