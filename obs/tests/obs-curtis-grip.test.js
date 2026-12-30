// What Curtis's hands do as he groans over his arm and as it bursts: measured on the skin that is drawn.
import {HEIGHT} from '../src/obs/figure-size.js';
import {setFigureHeight} from '../src/obs/figure-scale.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';
import {readFile} from 'node:fs/promises';
import {Group,Mesh,MeshStandardMaterial,SphereGeometry,Triangle,Vector3} from 'three';
import {loadActor} from './creature-rig.js';
import {createMilo} from '../src/obs/characters.js';
import {loadMiloBody} from '../src/obs/milo-body.js';
import {pursuitGait} from '../src/obs/incident-gait.js';
import {incidentFrame,DECK_Y,filmTime,screenTime} from '../src/obs/curtis-incident.js';
import {CURTIS_VOICE} from '../src/obs/milo-voice.js';
import {shoutAt} from '../src/obs/crew-speech.js';
import {lines} from '../src/obs/incident-lines.js';

const hook=registerHooks({resolve(id,context,next){
  return next(id,id==='three'||id.startsWith('three/')?{...context,parentURL:import.meta.url}:context);
}});
const {createCurtisChange}=await import('../src/obs/creature-change.js').finally(()=>hook.deregister());
const bytes=await readFile(new URL('../public/assets/obs/milo/body.json',import.meta.url));
await loadMiloBody('data:application/json;base64,'+bytes.toString('base64'));

async function scene(){
  const root=createMilo(new Proxy({},{get:(o,k)=>o[k]??=new MeshStandardMaterial()}),undefined,{build:{lean:true}});
  const face=new Mesh(new SphereGeometry(),new MeshStandardMaterial());
  face.name='Milo scanned head';face.geometry.morphAttributes={position:[],normal:[]};
  root.userData.head.scale.setScalar(.055);root.userData.head.userData.faceForward=0;root.userData.head.add(face);
  const actor=await loadActor(),carrier=new Group();carrier.add(root,actor.group);setFigureHeight(root,HEIGHT.curtis);
  const change=createCurtisChange(root,actor);
  carrier.position.set(3.85,DECK_Y,1.4);carrier.rotation.y=-.32;carrier.updateMatrixWorld(true);
  const shout=s=>{const line=lines.find(l=>CURTIS_VOICE[l[5]]&&l[2]==='CURTIS'&&s>l[0]-.15&&s<l[1]+.25);return line?shoutAt(CURTIS_VOICE[line[5]].mouth,s-line[0]):0;};
  const at=s=>{const t=filmTime(s),frame={...incidentFrame(t),shout:shout(s)};change.render(frame,t,{gait:pursuitGait(frame,t),acts:{toward:1},look:new Vector3(0,1.5,3),menace:0});carrier.updateMatrixWorld(true);return frame;};
  const {arms,bodySkin:skin,legs}=root.userData;
  return {root,actor,change,at,skin,right:arms.find(a=>a.side<0),left:arms.find(a=>a.side>0),thigh:legs.find(l=>l.side>0)};
}
const DRESSING=.0018;
// How far the points of the good hand lie from the skin of the bad arm (m, less than nothing inside it).
function handOnArm({skin}){
  const {position,armRegion}=skin.geometry.attributes,index=skin.geometry.index.array,cache=new Map(),near=new Vector3();
  skin.skeleton.update();
  const point=i=>{if(!cache.has(i))cache.set(i,skin.getVertexPosition(i,new Vector3()).applyMatrix4(skin.matrixWorld));return cache.get(i);};
  const faces=[];
  for(let i=0;i<index.length;i+=3){
    const f=[index[i],index[i+1],index[i+2]];
    if(f.some(j=>armRegion.getX(j)<.95||position.getX(j)>0||position.getY(j)<.95||position.getY(j)>1.22))continue;
    const [a,b,c]=f.map(point),normal=b.clone().sub(a).cross(c.clone().sub(a)).normalize(),y=f.reduce((s,j)=>s+position.getY(j),0)/3;
    const face=new Triangle(...[a,b,c].map(p=>p.clone().addScaledVector(normal,y>.995&&y<1.10?DRESSING:0))),middle=face.getMidpoint(new Vector3());
    faces.push({face,normal,middle,size:Math.max(...[face.a,face.b,face.c].map(p=>p.distanceTo(middle)))});
  }
  const out=[];
  for(let i=0,n=0;i<position.count;i++){
    if(armRegion.getX(i)<.95||position.getX(i)<0||position.getY(i)>.915||n++%3)continue;
    const p=point(i);let best=Infinity,sign=1;
    for(const {face,normal,middle,size}of faces){if(middle.distanceTo(p)>best+size)continue;face.closestPointToPoint(p,near);const d=near.distanceTo(p);if(d<best){best=d;sign=p.clone().sub(near).dot(normal)<0?-1:1;}}
    out.push(best*sign);
  }
  return out;
}

test('groaning he has his good hand round the bad arm: on the skin, not over it, nor in it, however it swells and he throws himself about',async()=>{
  const s=await scene();
  for(const clock of [.4,1.6,2.4,2.9,3.4,4.6,5.8,6.9,7.5,8.6,9.3,10.2,11,12.6,13.6]){
    const {swell}=s.at(clock),d=handOnArm(s),deepest=-Math.min(...d)*1000,touching=d.filter(x=>x<.002).length/d.length;
    assert.ok(deepest<7,`${deepest.toFixed(1)} mm into the arm at ${clock} s (swollen ${swell.toFixed(2)})`);
    assert.ok(touching>.10,`only ${(touching*100).toFixed(0)}% of the hand lies on the arm at ${clock} s`);
  }
});

test('the hand of the bad arm is open when he screams, and a fist or a claw between, never at rest',async()=>{
  const s=await scene(),tip=(finger,at)=>finger[2].localToWorld(new Vector3(0,at,0)),palm=()=>s.right.hand.localToWorld(new Vector3(0,-.06,-.02));
  const open=()=>s.right.held.fingers.reduce((sum,f)=>sum+tip(f,-.02).distanceTo(palm()),0)/4;
  s.at(2.4);const screaming=open();s.at(2.9);const fist=open();s.at(4.6);const claw=open();
  assert.ok(screaming>claw+.02&&claw>fist+.01,`open ${screaming.toFixed(3)}, claw ${claw.toFixed(3)}, fist ${fist.toFixed(3)} m`);
  // not one finger of either hand jumps
  let last=null;
  for(let clock=.2;clock<screenTime(8.9);clock+=1/60){
    s.at(clock);const now=[s.right,s.left].flatMap(r=>[...r.held.fingers.flat(),...r.held.thumb]).map(j=>j.quaternion.clone());
    last?.forEach((q,i)=>{const speed=q.angleTo(now[i])*60;assert.ok(speed<18,`a finger turns at ${speed.toFixed(0)} rad/s at ${clock.toFixed(2)} s`);});last=now;
  }
});

test('as the arm bursts his own hand stays on the end of it until it is gone, and the good one is flung off and comes down on his thigh',async()=>{
  const s=await scene(),at=o=>o.getWorldPosition(new Vector3());let last=null;
  for(let t=7.4;t<9.6;t+=1/60){
    const {phase}=s.at(screenTime(t)),hand=s.change.carried('R_wrist',at(s.right.hand)),end=s.change.joint('hand');
    if(phase>.02&&phase<.75)assert.ok(hand.distanceTo(end)<.002,`his hand is ${(hand.distanceTo(end)*1000).toFixed(0)} mm off the arm at ${t.toFixed(2)}`);
    const now=[hand,at(s.left.hand)];last?.forEach((p,i)=>assert.ok(p.distanceTo(now[i])*60<(i?3:7),`hand ${i} moves at ${(p.distanceTo(now[i])*60).toFixed(1)} m/s at ${t.toFixed(2)}`));last=now;
  }
  s.at(screenTime(7.95));const off=Math.min(...handOnArm(s));assert.ok(off>.03,`the good hand is off the burst arm (${(off*1000).toFixed(0)} mm)`);
  s.at(screenTime(9.4));
  const palm=s.left.hand.localToWorld(new Vector3(0,-.075,-.022)),hip=at(s.thigh.leg),knee=at(s.thigh.knee),along=knee.clone().sub(hip),share=palm.clone().sub(hip).dot(along)/along.lengthSq();
  const away=palm.distanceTo(hip.clone().addScaledVector(along,share));
  assert.ok(share>.55&&share<.95,`above the knee (${share.toFixed(2)} of the way down)`);assert.ok(away>.07&&away<.11,`on the thigh (${(away*1000).toFixed(0)} mm from its middle)`);
});
