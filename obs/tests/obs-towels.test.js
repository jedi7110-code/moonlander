// The towels are hung by a cloth simulation (studies/stair-tower/build/towels.py) and sewn into the rooms' files. Here the
// files themselves are asked: does the cloth pass through the bar, the ring, the hook or the door behind it?
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {unpackCraft} from '../src/obs/exterior-craft-body.js';
import {box,crossing,meet,parts} from './helpers/triangle-crossing.js';

// [file, the towel's body, how many points it has once its colours are joined up again, bodies it could touch]
const HUNG=[['rooms/rooms.bin','galley',2394,['galley']],['rooms/rooms.bin','galley',1178,['galley']],['rooms/rooms.bin','waterStation',2268,['waterStation']],
  ['rear/rear.bin','vanity',984,['vanity']],['rear/rear.bin','rearRoom2Cloth',2744,['rearRoom2','rearRoom2Fit','rearRoom2Cloth']],['rear/rear.bin','rearRoom2Cloth',2968,['rearRoom2','rearRoom2Fit','rearRoom2Cloth']],
  ['stairs/tower.bin','dressLeft',2576,['dressLeft','left','treadsLeft']]];
const files={},joined={};
for(const [file]of HUNG)files[file]??=(await unpackCraft(await readFile(new URL(`../public/assets/obs/${file}`,import.meta.url)))).nodes;
const partsOf=(file,name)=>files[file][name]?joined[file+name]??=parts(files[file][name]):[];

test('no towel passes through its bar, ring, hook or anything beside it',()=>{
  for(const [file,body,count,near]of HUNG){
    const cloth=partsOf(file,body).filter(part=>part.count===count);assert.equal(cloth.length,1,`${file}, ${body}: a towel of ${count} points`);
    const own=cloth[0].tris.map(t=>({t,room:box(t)})),room=box(cloth[0].tris.flat());let beside=0;
    const wide=room.map(([lo,hi])=>[lo-.03,hi+.03]);
    for(const name of near)for(const part of partsOf(file,name)){
      if(part===cloth[0])continue;
      const close=part.tris.map(t=>({t,room:box(t)})).filter(q=>meet(q.room,wide));if(!close.length)continue;
      const size=box(part.tris.flat());if(part.count>60&&part.count<75&&size.every(([lo,hi])=>hi-lo<.03)&&size[1][1]>room[1][1])continue;     // (the tape it hangs by is sewn into it)
      beside++;
      for(const o of own)for(const q of close)if(meet(o.room,q.room)&&crossing(o.t,q.t))assert.fail(`${body}: the towel of ${count} points is cut at ${o.t[0].map(v=>v.toFixed(3))} by a part of ${part.count} points, ${size.map(b=>b.map(v=>v.toFixed(3)).join('..'))}`);
    }
    assert.ok(beside,`${body}: nothing to hang on near the towel of ${count} points`);
  }
});

test('a crossing would be seen',()=>{
  const flat=[[0,0,0],[1,0,0],[0,1,0]];assert.ok(crossing(flat,[[.2,.2,-1],[.2,.2,1],[.3,.3,1]]));assert.ok(!crossing(flat,[[.2,.2,.1],[.2,.2,1],[.3,.3,1]]));
});
