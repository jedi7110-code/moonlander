import test from 'node:test';
import assert from 'node:assert/strict';
import {Group,MeshStandardMaterial,Vector3} from 'three';
import {pursuitGait} from '../src/obs/incident-gait.js';
import {STAIR_RAIL} from '../src/obs/stair-route.js';
import {CabinFight,DECK_Y,incidentFrame,CREATURE} from '../src/obs/curtis-incident.js';
import {HATCH_STOP,deckPath} from '../src/obs/incident-path.js';
import {createLoungeTable} from '../src/obs/ship.js';
import {createTableCollapse} from '../src/obs/incident-table.js';
import {LOUNGE_TABLE} from '../src/obs/layout.js';

test('Milo clears the furniture, even when dodging, and cannot run through the pressure hatch',()=>{
  for(const [floor,x,front] of [[0,-8.57,1.31],[1,8.25,1.43],[2,3,.78],[2,9,.74]]){
    const f=new CabinFight({x,y:DECK_Y*(2-floor),z:1.68});
    f.floor=floor;
    for(let dx=-.6;dx<=.6;dx+=.01){
      f.miloX=x+dx;
      assert.ok(f.miloZ>front+.36&&f.miloZ<2.55);
      assert.ok(deckPath(floor,f.miloX,true).z>front+.5);
    }
  }
  const f=new CabinFight();
  Object.assign(f,{floor:0,side:-1,curtisX:-10});
  for(let i=0;i<220;i++)f.update(1/60,{right:true});
  assert.equal(f.miloX,HATCH_STOP);
  f.update(1/60,{left:true});assert.ok(f.miloX<HATCH_STOP);
});

test('a return from the lower deck leads to one table strike, then pursuit continues',()=>{
  const f=new CabinFight(),events=[];
  let first=false,second=false,cleared=false;
  for(let i=0;i<60*70&&!cleared;i++){
    const previous=f.curtisX;
    f.update(1/60,{left:f.side===1,right:f.side===-1},id=>events.push(id));
    if(f.stairs){
      assert.equal(f.stairs.trip.lane,0);
      if(f.stairs.trip.side<0)first=true;
      else second=true;
    }
    if(f.tableStrike){
      assert.equal(f.curtisX,previous);
      assert.ok(f.curtisX>LOUNGE_TABLE.x+LOUNGE_TABLE.width/2);
      assert.ok(first&&second);
    }
    if(f.tableAge>.6&&f.curtisX<6)cleared=true;
  }
  assert.ok(cleared);
  assert.equal(events.filter(e=>e==='table').length,1);
  assert.equal(events.filter(e=>e==='smash').length,1);
});

test('the table folds after impact, carries its props down and is intact on retry',()=>{
  const table=createLoungeTable(new Proxy({},{get:(o,k)=>o[k]??=new MeshStandardMaterial()}));
  table.position.set(LOUNGE_TABLE.x,DECK_Y,LOUNGE_TABLE.z);
  const ship=new Group(),props=table.userData.loungeProps;
  ship.add(table);
  for(const prop of Object.values(props))ship.attach(prop);
  const render=createTableCollapse(table,props);
  const top=table.getObjectByName('Tabletop'),post=table.getObjectByName('Table pedestal');
  const points=[top,post,...Object.values(props),table.getObjectByName('Lounge coffee mug')];
  const origin=points.map(p=>p.getWorldPosition(new Vector3()));
  render({tableAge:-.01});
  assert.equal(post.rotation.z,0);
  for(const tableSide of [-1,1]){
    render({tableAge:1,tableSide});
    assert.equal(post.rotation.z,tableSide*Math.PI/2);
    for(const obj of points){
      const h=obj.getWorldPosition(new Vector3()).y-DECK_Y;
      assert.ok(h>0&&h<.4,obj.name);
    }
    render(new CabinFight());
    points.forEach((obj,i)=>assert.ok(obj.getWorldPosition(new Vector3()).distanceTo(origin[i])<1e-6));
  }
});

test('Curtis alternates fixed grips on the actual rail slope on both ascents',()=>{
  for(const side of [-1,1]){
    const f=new CabinFight({x:0,y:-10,z:0});
    const from=side===1?2:1;
    Object.assign(f,{floor:from,side:-side,miloX:side*11.85,curtisX:side*8,time:1});
    const planted=[0,0],moving=[0,0],last=[null,null];
    for(let i=0;i<1200;i++){
      f.update(1/60,{up:side<0,left:side<0,right:side>0});
      const route=f.curtisStairs;
      if(!route){if(f.floor!==from)break;continue;}
      const {trip,chaser,point}=route;
      const pose=pursuitGait(incidentFrame(17.8),f.time+17.8,f);
      if(pose.hands[0].rail!==1)continue;
      const {flight,t0}=trip.flights.find(a=>chaser>=a.t0-.45&&chaser<=a.t1);
      const base=trip.frame(t0);
      for(const [j,hand] of pose.hands.entries()){
        const x=(point.x-base.x)*base.dx+(hand.z+(j?.68:.72))*CREATURE.depth;
        const y=point.y+hand.lift*CREATURE.height+.059;
        const height=flight.a[1]+x*(flight.b[1]-flight.a[1])/flight.run+STAIR_RAIL.height+STAIR_RAIL.radius;
        assert.ok(Math.abs(hand.x*CREATURE.width)<STAIR_RAIL.offset);
        assert.ok(x>=0&&x<=flight.run&&y>=height-1e-6);
        if(y>height+.04)moving[j]++;
        if(Math.abs(y-height)<1e-6&&Math.abs(last[j]-x)<1e-6)planted[j]++;
        last[j]=x;
      }
    }
    for(const count of [...planted,...moving])assert.ok(count>15);
  }
});

test('heavy swinging forelimbs alternate without changing the chase speed',()=>{
  const f=new CabinFight({x:0,y:-10,z:0});
  let highest=0,lowest=1,lean=0;
  for(let i=0;i<140;i++){
    const old=f.curtisX;
    f.update(1/60,{left:true});
    const pose=pursuitGait(incidentFrame(17.8),f.time+17.8,f);
    highest=Math.max(highest,pose.hands[0].lift*CREATURE.height);
    lowest=Math.min(lowest,pose.hands[0].lift);
    lean=Math.max(lean,Math.abs(pose.lean));
    assert.ok(old-f.curtisX<2.58/60);
  }
  assert.ok(highest>.65&&lowest===0&&lean>.15);
});
