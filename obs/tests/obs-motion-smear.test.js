import test from 'node:test';
import assert from 'node:assert/strict';
import {PerspectiveCamera,Vector3} from 'three';
import {loadActor,SCALE} from './creature-rig.js';
import {MotionSmear} from '../src/obs/motion-smear.js';
import {CONTROL_AT,WAKING,incidentFrame} from '../src/obs/curtis-incident.js';
import {pursuitGait} from '../src/obs/incident-gait.js';

const actor=await loadActor(),{body,group}=actor.creature,frame=incidentFrame(CONTROL_AT);
// A renderer that only notes what is asked of it.
function screen(){
  const asked=[];return {asked,xr:{isPresenting:false},autoClear:true,getDrawingBufferSize:v=>v.set(1280,720),getRenderTarget:()=>null,setRenderTarget(){},getClearColor:c=>c.set(0x112233),getClearAlpha:()=>1,
    setClearColor(c,a){asked.clear=[c,a];},copyFramebufferToTexture(){asked.push('copy');},render(){asked.push('render');}};
}
const camera=new PerspectiveCamera(42,16/9,.05,40);camera.position.set(.3,1.5*SCALE,3);camera.lookAt(new Vector3(0,1.6*SCALE,.6));camera.updateMatrixWorld(true);
const play=(smear,renderer,age,time=age)=>{
  actor.pose(50+age,{gait:pursuitGait(frame,CONTROL_AT+age,{stride:1.33,stepWeight:0,time:9,side:-1,waking:age}),menace:.2,look:new Vector3(0,1.4,3),acts:{wake:{age,say:0,out:1,under:2.42}}});
  group.updateMatrixWorld(true);body.skeleton.update();if(!body.skeleton.boneTexture)body.skeleton.computeBoneTexture();smear.draw(renderer,camera,time);
};

test('in the convulsions he is drawn out along his way, and as he holds still nothing is done at all',()=>{
  const smear=new MotionSmear(body),renderer=screen();let longest=0,blurred=0,n=0;
  for(let age=WAKING.fits+.2;age<WAKING.sees;age+=1/60){play(smear,renderer,age);longest=Math.max(longest,smear.length);n++;}
  blurred=smear.stats.drawn/n;
  assert.ok(blurred>.5,`${(100*blurred).toFixed()} % of the pictures`);assert.ok(longest>.02&&longest<.4,`${longest.toFixed(3)} of the picture`);
  // The finished picture is copied once, and three small things drawn: never the cabin a second time.
  assert.equal(renderer.asked.length,4*smear.stats.drawn);assert.deepEqual(renderer.asked.slice(0,4),['copy','render','render','render']);
  assert.equal(renderer.autoClear,true);assert.equal(renderer.asked.clear[1],1);
  const still=new MotionSmear(body),idle=screen();for(let i=0;i<30;i++)play(still,idle,WAKING.fits+.6,i/60);
  assert.deepEqual([idle.asked.length,still.stats.drawn],[0,0]);
});
test('no trace is left across a gap or from the picture before the first, and a halted clock keeps the one there is',()=>{
  const smear=new MotionSmear(body),renderer=screen(),at=WAKING.fits+.5;
  play(smear,renderer,at);assert.equal(smear.stats.drawn,0);
  play(smear,renderer,at+1);assert.equal(smear.stats.drawn,0,'a second later he is somewhere else');
  let t=at+1;while(!smear.stats.drawn&&t<at+3)play(smear,renderer,t+=1/60);
  const {length,stats:{drawn}}=smear;assert.ok(drawn);
  play(smear,renderer,t);assert.equal(smear.length,length);assert.equal(smear.stats.drawn,drawn+1);
  smear.rest();play(smear,renderer,t+1/60);assert.equal(smear.stats.drawn,drawn+1);
  // The shutter is open as long on a slow screen as on a fast one.
  const seen=dt=>{const s=new MotionSmear(body);play(s,screen(),t-dt);play(s,screen(),t);return s.ratio*dt;};
  assert.ok(Math.abs(seen(1/60)-seen(1/120))<1e-9);
});
test('in a headset he is left as he is',()=>{
  const smear=new MotionSmear(body),renderer=screen();renderer.xr.isPresenting=true;
  for(let age=WAKING.fits+.4;age<WAKING.fits+1;age+=1/60)play(smear,renderer,age);
  assert.deepEqual([renderer.asked.length,smear.stats.drawn],[0,0]);
});
