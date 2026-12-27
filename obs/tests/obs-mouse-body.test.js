import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {Quaternion,Vector3} from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {createMouseBody} from '../src/obs/mouse-body.js';
import {mouseSteps,mouseGather} from '../src/obs/mouse-gait.js';
import {MouseChase} from '../src/obs/lucy-run-motion.js';
import {CabinMouseChase} from '../src/obs/mouse-chase.js';
import {MOUSE_ROUTES,OPENING_MOUSE_ROUTE} from '../src/obs/mouse-route.js';
import {createCabinMouse} from '../src/obs/mouse.js';

const directory=new URL('../public/assets/obs/mouse/',import.meta.url),size=name=>fs.statSync(new URL(name,directory)).size;
async function create(){
  const b=fs.readFileSync(new URL('mouse.glb',directory));
  return createMouseBody({gltf:await new GLTFLoader().parseAsync(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength),''),map:null,normalMap:null});
}
const point=new Vector3(),turn=new Quaternion();
const RUN=.58/3,WALK=.58/9;
const bolt=k=>({phase:'run',phaseTime:3,speed:2.83,distance:RUN*(20+k),runFrom:-1,age:k}),stroll=k=>({phase:'walk',phaseTime:3,speed:.22,distance:WALK*(20+k),age:k});
const survey=t=>({phase:'survey',phaseTime:t,speed:0,distance:.58,age:t}),settle=t=>({phase:'settle',phaseTime:t,speed:0,distance:.58,age:t});
function weigh(root){let draws=0,triangles=0;const materials=new Set();root.traverse(m=>{if(!m.isMesh&&!m.isLine)return;draws++;materials.add(m.material);if(m.isMesh)triangles+=(m.geometry.index?.count??m.geometry.attributes.position.count)/3;});return {draws,triangles,materials:materials.size};}

test('she is lighter than the mouse she replaces: one draw, fewer triangles, a small download',async()=>{
  const now=weigh((await create()).root),before=weigh(createCabinMouse({clipAtStudyWalls:false}).root);
  assert.equal(now.draws,1);assert.equal(now.materials,1);assert.ok(now.triangles<=6000&&now.triangles<before.triangles,`${now.triangles} triangles`);
  assert.ok(['mouse.glb','mouse-coat.webp','mouse-normal.webp'].reduce((sum,n)=>sum+size(n),0)<330e3);
});
test('a paw on the ground stays where it landed, from a creep to a bolt, and none steps backwards',()=>{
  const last={};let longest=0;
  for(let i=0;i<=16000;i++){
    const d=i*2e-4,g=mouseSteps(d,1.1);
    for(const key in g.feet){
      const f=g.feet[key],w=d+f.z,o=last[key];assert.ok(f.lift>=0&&(!f.planted||f.lift===0));
      if(o){if(f.planted&&o.planted)assert.ok(Math.abs(w-o.w)<1e-9,`${key} slides at ${d}`);assert.ok(w>=o.w-1e-9,`${key} steps back at ${d}`);longest=Math.max(longest,w-o.w);}
      last[key]={w,planted:f.planted};
    }
  }
  assert.ok(longest<.003,'no paw jumps');
  assert.ok(Object.values(mouseSteps(.58).feet).every(f=>f.planted),'all paws are down when she stops to look round');
});
test('walking, one paw at most is in the air; bounding, the hind paws strike together and she flies in between',()=>{
  for(let i=0;i<100;i++)assert.ok(Object.values(mouseSteps(WALK*(9+i/100)).feet).filter(f=>!f.planted).length<=1);
  let flying=0,hind=0;for(let i=0;i<200;i++){const f=mouseSteps(RUN*(20+i/200),-1).feet;if(Object.values(f).every(x=>!x.planted))flying++;if(f.rearL.planted&&f.rearR.planted)hind++;}
  assert.ok(flying/200>.15&&flying/200<.45,`${flying/2}% of the bound in flight`);assert.ok(hind/200>.2,'hind paws push off as a pair');
});
test('her toes meet their marks and nothing of her sinks into the deck',async()=>{
  const m=await create(),position=m.skin.geometry.attributes.position;
  for(const [name,make,steps] of [['bolt',bolt,32],['stroll',stroll,32],['survey',k=>survey(k*2.6),40],['settle',k=>settle(k*.5),20]])for(let i=0;i<steps;i++){
    const pose=m.update(make(i/steps));m.skin.skeleton.update();
    for(const leg of m.legs){
      if(!pose.feet[leg.key].planted)continue;const paw=leg.bones[2],mark=leg.paw.getWorldPosition(new Vector3());
      const toe=leg.sole.clone().applyQuaternion(paw.getWorldQuaternion(turn)).add(paw.getWorldPosition(point));
      assert.ok(Math.hypot(toe.x-mark.x,toe.z-mark.z,toe.y-leg.ground)<.0015,`${name} ${leg.key} misses its mark at ${(i/steps).toFixed(2)}`);
    }
    for(let v=0;v<position.count;v+=3)assert.ok(m.skin.getVertexPosition(v,point).applyMatrix4(m.skin.matrixWorld).y>-.0025,`${name} ${(i/steps).toFixed(2)}`);
  }
});
test('she gathers her paws one by one, sits up with her forepaws off the floor, and looks round level',async()=>{
  const m=await create(),nose=m.root.getObjectByName('Mouse nose'),head=m.root.getObjectByName('head');let left=0,right=0;
  for(let t=0;t<.6;t+=1/120)assert.ok(['frontL','frontR','rearL','rearR'].filter(k=>k.startsWith('rear')&&mouseGather(survey(t),k).moving).length<=1,'never both hind paws at once');
  for(let t=.6;t<2.6;t+=1/30){
    m.update(survey(t));assert.ok(nose.getWorldPosition(point).y>.095,`nose ${point.y} at ${t}`);
    for(const leg of m.legs){const y=leg.paw.getWorldPosition(point).y;if(leg.rear)assert.ok(Math.abs(y-.006)<1e-9);else assert.ok(y>.05,`forepaw ${y} at ${t}`);}
    const side=new Vector3(1,0,0).applyQuaternion(head.getWorldQuaternion(turn)),ahead=new Vector3(0,0,1).applyQuaternion(turn);
    assert.ok(Math.abs(side.y)<.12,'the head stays level');left=Math.min(left,ahead.x);right=Math.max(right,ahead.x);
  }
  assert.ok(left<-.4&&right>.35,'two deliberate glances');
});
test('sitting up she carries her weight over her hind feet, not ahead of her toes',async()=>{
  const m=await create(),{geometry:g,skeleton}=m.skin,index=g.index.array,n=g.attributes.position.count,a=new Vector3(),b=new Vector3(),c=new Vector3(),x=new Vector3();
  const foot=Array.from({length:n},(_,i)=>{let bone=0,most=-1;for(let k=0;k<4;k++){const w=g.attributes.skinWeight.getComponent(i,k);if(w>most){most=w;bone=g.attributes.skinIndex.getComponent(i,k);}}return /^foot/.test(skeleton.bones[bone].name);});
  for(let t=.6;t<2.6;t+=.25){
    m.update(survey(t));skeleton.update();let volume=0,moment=0,heel=9,toes=-9;
    for(let i=0;i<index.length;i+=3){
      m.skin.getVertexPosition(index[i],a);m.skin.getVertexPosition(index[i+1],b);m.skin.getVertexPosition(index[i+2],c);
      const v=a.dot(x.crossVectors(b,c));volume+=v;moment+=v*(a.z+b.z+c.z)/4;
    }
    for(let i=0;i<n;i++)if(foot[i]&&m.skin.getVertexPosition(i,a).y<.006){heel=Math.min(heel,a.z);toes=Math.max(toes,a.z);}
    const share=(moment/volume-heel)/(toes-heel);assert.ok(share>.35&&share<.65,`her weight stands at ${share.toFixed(2)} of the foot (0 heel, 1 toes) at ${t}`);
  }
});
test('no joint snaps anywhere in an appearance: in a thirty-second of a frame nothing moves far',async()=>{
  // At sixty frames a second a quick paw and a snapping knee look alike; in steps this fine only a snap is left.
  const m=await create(),sim=new MouseChase({random:()=>.5}),rate=1920;sim.appear(0);const before={},names=['head','chest','paw_L','paw_R','foot_L','foot_R','fore_L','fore_R','shin_L','shin_R','tail6'];let frames=0,ran=0;
  for(let i=0;i<rate*9;i++){
    sim.update(1/rate);const s={...sim.mouse};if(!s.visible)break;if(s.phase==='run')ran++;frames++;m.update(s);m.root.updateMatrixWorld(true);
    for(const name of names){
      const p=m.root.getObjectByName(name).getWorldPosition(new Vector3());p.z+=s.distance;
      if(before[name]){const d=p.distanceTo(before[name])*1000;assert.ok(d<(s.phase==='run'?8.4:1.6),`${name} snaps ${d.toFixed(1)} mm: ${s.phase} ${s.phaseTime.toFixed(3)}`);}
      before[name]=p;
    }
  }
  assert.ok(frames>rate*8&&ran>rate*.4);
});
test('on every route her legs never turn faster than a real mouse bounds, and she never hangs in the air',()=>{
  for(const [route,overtake] of [...MOUSE_ROUTES.map(r=>[r,false]),[OPENING_MOUSE_ROUTE,true]]){
    const sim=new MouseChase({random:()=>.5}),rate=240;sim.route=route;sim.appear(0,{overtake});let before=null,ran=0;
    assert.equal(sim.mouse.runFrom,overtake?0:null);
    for(let i=0;i<rate*40;i++){
      sim.update(1/rate);const m=sim.mouse;if(!m.visible)break;const g=mouseSteps(m.distance,m.runFrom??undefined);
      if(m.phase==='run')ran++;
      if(before!==null){const turn=((g.phase-before)%1+1)%1;assert.ok(turn*rate<10.5,`${(turn*rate).toFixed(1)} strides a second at ${m.phaseTime.toFixed(2)}`);}
      if(g.run>.99)assert.ok(m.speed>.8,`bounding at ${m.speed.toFixed(2)} m/s`);
      before=g.phase;
    }
    assert.ok(overtake||ran>rate*2);
  }
});
test('no mouse is about while there is none to show',()=>{
  const chase=new CabinMouseChase({random:()=>.5}),cat={motion:{floor:1,facing:1},mode:'walk'};chase.enabled=false;chase.wait=.01;
  for(let i=0;i<600;i++)assert.equal(chase.update(1/60,cat),false);
  assert.equal(chase.appearOpening(cat),false);assert.equal(chase.mouse.visible,false);
});
