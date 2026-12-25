// Lets the trial cat live in the running cabin for a look: only in the check page (lucy-ginger-cabin.html), which loads
// this into the cabin's own window. The cabin's files know nothing of it. Today's Lucy goes on living there unseen and
// leads her; her skin is only hidden.
import * as THREE from 'three';
import {animateCabinLucy} from './lucy-cabin.js';
import {loadLucyFur,furLayers} from './lucy-fur.js';
import {LUCY} from './lucy.js';
import {sampleCatPath} from './cat-stair-gait.js';
import {loadGingerLucy,createGingerLucy} from './lucy-ginger-body.js';
import {createDriver,createGingerMotion,DIP,FEAR} from './lucy-ginger-motion.js';
import {smooth} from './lucy-ginger-shapes.js';
import {CABIN_FLOOR_Y,CAT_PORT,FLOORS} from './layout.js';
import mixedBody from '../../studies/lucy/local/mixed/lucy-mixed-body.bin?url';
import mixedBodyCoat from '../../studies/lucy/local/mixed/lucy-mixed-body-coat.webp?url';
import mixedHead from '../../studies/lucy/local/mixed/lucy-mixed-head.bin?url';
import mixedHeadCoat from '../../studies/lucy/local/mixed/lucy-mixed-head-coat.webp?url';

const SIZE=1.65;
// Where she can be set down: x, deck, z. The names are those the page shows.
export const SPOTS={
  操縦席の前:[-8.6,0,1.9],医療区画:[4.66,0,1.6],宇宙服の前:[9.04,0,1.2],
  ラウンジ:[7.4,1,2.1],寝台の前:[-4.2,1,1.9],シャワーの前:[-10.1,1,1.6],
  調理室:[-8.6,2,1.5],栽培棚:[-6.93,2,.85],はしごの下:[0,2,1.3],ジム:[3.1,2,2.0],
};
// The far tower is the near one in a mirror; her own gait reckons in the places she really goes to.
const mirrored=s=>({...s,center:{...s.center,x:-s.center.x,yaw:-s.center.yaw},body:{...s.body,flight:s.body.flight&&{...s.body.flight,sign:-s.body.flight.sign,a:[-s.body.flight.a[0],...s.body.flight.a.slice(1)],b:[-s.body.flight.b[0],...s.body.flight.b.slice(1)]}},
  feet:s.feet.map(f=>({...f,leg:f.leg.real,x:-f.x,...(f.next?{next:{...f.next,x:-f.next.x}}:{})}))});

// light and bounce are matched here against today's Lucy (studies/lucy-ginger/README.md).
export async function moveIn(view,sim,{light=.58,bounce=[.110,.086,.068]}={}){
  const [parts,fur]=await Promise.all([Promise.all([[mixedBody,mixedBodyCoat],[mixedHead,mixedHeadCoat]].map(([body,coat])=>loadGingerLucy({body,coat,anisotropy:view.renderer.capabilities.getMaxAnisotropy()}))),loadLucyFur()]);
  const today=view.cat,dress=view.catDress,wear=dress.update.bind(dress),planes=dress.skin.material.clippingPlanes;
  const cat=createGingerLucy(parts,{light,bounce,planes});cat.root.scale.setScalar(SIZE);cat.root.name='Trial Lucy';
  const motion=createGingerMotion(cat,createDriver(today,{skin:dress.skin,shapes:fur.shapes}),SIZE);
  let clock=1000,ticks=0,shown=true,staged=null;
  const pose=(o,dt=1/30)=>{dress.release();const all={time:clock+=dt,dt,yaw:0,headingControlled:true,facing:1,walkDistance:0,mode:'idle',remaining:60,actionTime:0,...o};animateCabinLucy(today,all);wear(all);return all;};
  // She learns her flesh from the driver's poses, before the next frame puts the driver back into her life.
  const driver=createDriver(today,{skin:dress.skin,shapes:fur.shapes}),hold=(mode,t)=>{pose({mode,actionTime:t});return driver();};
  const start=()=>{for(let i=0;i<30;i++)pose({});for(let t=0;t<FEAR.recoil.at;t+=1/60)pose({fright:smooth(0,.22,t)},1/60);return driver();};
  const stride=()=>{for(let i=0;i<60;i++)pose({moving:true,walkDistance:.26*i/30});return driver();};
  for(let i=0;i<90;i++)pose({});motion.update(0);motion.learn({sit:hold('look',6),sleep:hold('sleep',5),dip:hold('stretch',DIP.at),flinch:start(),walk:stride()});for(let i=0;i<90;i++){pose({});motion.update(1/30);}
  view.scene.add(cat.root);for(const lamps of [view.startupLighting,view.emergencyLighting])lamps?.addRoots([cat.root]);             // the ship's lamps and its alarm, as for whatever joins later
  const show=on=>{shown=on;for(const m of [dress.skin,dress.fur,dress.head])m.visible=!on;cat.root.visible=on;};
  // A stand-in for a while: set down somewhere, doing one thing.
  const act={立つ:t=>({}),歩く:t=>({moving:true,walkDistance:.26*t}),座る:t=>({mode:'look',actionTime:t}),伏せる:t=>({mode:'prone',actionTime:t}),眠る:t=>({mode:'sleep',actionTime:t}),毛づくろい:t=>({mode:'groom',actionTime:t}),食べる:t=>({mode:'eat',actionTime:t}),怯える:t=>({fright:smooth(1,1.22,t)}),隠れる:t=>({mode:'prone',actionTime:t,alarm:1})};
  dress.update=o=>{
    let options=o;
    if(staged){
      const dt=o.dt??1/60;staged.t+=dt;const [x,deck,z]=SPOTS[staged.spot];today.position.set(x,CABIN_FLOOR_Y[deck],z);today.visible=true;
      options=pose({...act[staged.action](staged.t),yaw:staged.yaw},Math.max(dt,1e-4));
    }else{
      // While Curtis rages the cabin's clock stands still, and with it the posture today's Lucy is given (lucy-fur-pose.js). Here it goes on.
      const awake=()=>{if(o.dt>0)today.userData.lastTime+=1e-7*(1+ticks++%1000);};
      // Before a passage today's Lucy crouches, and her paws slide over the floor. The trial walks on, and ducks in her own way.
      const p=o.passage;if(p?.crouch){options={...o,passage:{...p,crouch:0}};animateCabinLucy(today,{...options,dt:Math.max(1e-4,(o.dt??0)*.02)});}
      awake();wear(options);if(p&&!o.turn)options={...options,low:p.crouch,sill:{way:Math.cos(p.yaw)<0?-1:1,stride:LUCY.stride*LUCY.modelScale*today.scale.x}};
    }
    const on=!staged&&sim.cat.motion.onStairs;let stairs=null;
    if(on){
      const {trip,t}=on,rig=today.userData.stairRig?.mirror,at=u=>trip.mirrorOf?mirrored(sampleCatPath(today,trip.mirrorOf,u,{rig})):sampleCatPath(today,trip,u);
      if(!trip.mirrorOf||rig)stairs={plan:at(t),later:at(t+.02),up:(trip.mirrorOf??trip).direction>0};
    }
    // While she runs from Curtis and hides she is still afraid (the cabin's own number only says how she stands before him).
    const event=staged?null:sim.cat.curtisEncounter,alarm=event?.active?{startle:event.fear,flee:1,hide:1,watch:.6}[event.phase]??0:undefined;
    const out=motion.update(options.dt??1/60,{...options,stairs,alarm:alarm??options.alarm});cat.root.visible=shown&&today.visible;return out;
  };
  // A camera of our own, close to her: the cabin draws through it instead of its own.
  const near=new THREE.PerspectiveCamera(26,1,.05,150),draw=view.renderScene.bind(view),at=new THREE.Vector3();
  const place=()=>{
    const close=typeof api.close==='function'?api.close(today):api.close;
    if(close.from){near.fov=close.fov??30;near.aspect=view.width/view.height;near.position.set(...close.from);near.lookAt(...close.to);near.updateProjectionMatrix();near.updateMatrixWorld(true);return near;}      // standing still in the ship
    const [side,up,ahead,fov=26]=close,yaw=today.rotation.y,c=Math.cos(yaw),s=Math.sin(yaw);at.copy(today.position);
    near.fov=fov;near.aspect=view.width/view.height;near.position.set(at.x+side*c+ahead*s,at.y+up,at.z-side*s+ahead*c);near.lookAt(at.x,at.y+(api.look??.22),at.z);near.updateProjectionMatrix();near.updateMatrixWorld(true);return near;
  };
  view.renderScene=(camera,quality)=>draw(api.close?place():camera,quality);
  // Both cats wear as many layers as the camera in use calls for.
  const detail=dress.setDetail.bind(dress);let layers=null;
  dress.setDetail=(camera,height,most)=>{
    if(api.close)camera=place();
    detail(camera,height,most);cat.root.getWorldPosition(at);
    const pixels=.29*SIZE*height/(2*Math.tan(camera.fov*Math.PI/360)*Math.max(.05,at.distanceTo(camera.position)));
    cat.setLayers(layers??Math.min(most??24,furLayers(pixels)));
  };
  // Sends her through the wall passage of one deck to another; only where the page has opened them (CAT_PORT.open).
  const through=(from,to)=>{
    const c=sim.cat,m=c.motion;staged=null;c.finishBunkWake?.();Object.assign(c,{mode:'idle',modeTime:0,remaining:600,pendingMove:null,playHost:null,playRelease:null,restYaw:null,hunger:100});c.mouseChase.enabled=false;
    Object.assign(m,{floor:from,y:FLOORS[from].y,x:CAT_PORT.x+3,z:CAT_PORT.walkZ,queue:[],onArrive:null,destination:null,onDestination:null,turn:null,onSofa:false,elevation:0,hop:null,portal:null,heading:m.heading??-Math.PI/2,stairs:null});delete m.pendingHeading;
    m.goTo({floor:to,x:CAT_PORT.x+4});
  };
  const api={through,cat,motion,view,today,dress,THREE,SPOTS,actions:Object.keys(act),show,get shown(){return shown;},close:null,look:null,near,tune:{FEAR},
    stage(spot,action='立つ',yaw=.6){staged=spot?{spot,action,yaw,t:0}:null;},get staged(){return staged;},setLayers(n){layers=n;}};
  show(true);return api;
}
