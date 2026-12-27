// Pictures of Lucy as the cabin shows her, laid over the page: open obs.html?debug&opening=0, then
//   const S=await import('/obs/@fs/ABSOLUTE/PATH/studies/lucy-ginger/sheet.js');S.show([['stand',1],['sleep',5]].map(a=>S.shot(...a)),4)
// Each picture stands her down afresh, plays one thing for so many seconds and is taken through a camera of its own.
import {animateCabinLucy} from '/obs/obs/lucy-cabin.js';
const rise=(a,b,t)=>{const u=Math.max(0,Math.min(1,(t-a)/(b-a)));return u*u*(3-2*u);};
export const ACTS={stand:()=>({}),walk:t=>({moving:true,walkDistance:.26*t}),run:t=>({moving:true,walkDistance:2.6*t,run:true}),...Object.fromEntries(['look','prone','sleep','groom','eat','stretch','play'].map(mode=>[mode,t=>({mode,actionTime:t})])),
  fright:t=>({fright:rise(1,1.22,t)}),hide:t=>({mode:'prone',actionTime:t,alarm:1})};
export const VIEWS={near:[1.35,.62,1.75,24],side:[2.4,.35,0,24],front:[0,.45,2.4,20],face:[.35,.42,1.35,13,.38],back:[-1.2,.6,-1.9,24]};
let clock=5000;
export function shot(act,seconds,{view='near',w=400,h=300,yaw=.6,spot=[7.4,3.392,2.1],layers=null,sharp=2,wait=1,name=act+' '+seconds}={}){
  const v=cabinView,c=v.cat,d=v.catDress,r=v.renderer,{width:W,height:H}=v,ratio=r.getPixelRatio(),cam=v.camera.clone(),[side,up,ahead,fov,look=.22]=VIEWS[view]??view;
  const step=(o,dt)=>{d.release();c.position.set(...spot);c.visible=true;const all={time:clock+=dt,dt,yaw,headingControlled:true,facing:1,walkDistance:0,mode:'idle',remaining:60,actionTime:0,...o};animateCabinLucy(c,d.leading(all));if(o.run)v.catRun?.update({distance:all.walkDistance,speed:2.6});d.update(all);};
  for(let i=0;i<60*wait;i++)step({},1/30);for(let t=0;t<seconds;t+=1/60)step(ACTS[act](t),1/60);
  const cs=Math.cos(yaw),sn=Math.sin(yaw);cam.fov=fov;cam.aspect=w/h;cam.near=.05;cam.position.set(spot[0]+side*cs+ahead*sn,spot[1]+up,spot[2]-side*sn+ahead*cs);cam.lookAt(spot[0],spot[1]+look,spot[2]);cam.updateProjectionMatrix();cam.updateMatrixWorld(true);
  r.setPixelRatio(1);r.setSize(w*sharp,h*sharp,false);d.setDetail(cam,h*sharp);if(layers)d.setLayers(layers);v.renderScene(cam);
  const o=document.createElement('canvas'),g=o.getContext('2d');o.width=w;o.height=h;g.drawImage(r.domElement,0,0,w,h);g.fillStyle='#fff';g.font='14px sans-serif';g.fillText(name,8,16);
  r.setPixelRatio(ratio);r.setSize(W,H,false);return o;
}
export function show(tiles,columns=4){
  document.getElementById('sheet')?.remove();const o=document.createElement('canvas'),{width:w,height:h}=tiles[0];o.id='sheet';o.width=w*columns;o.height=h*Math.ceil(tiles.length/columns);
  tiles.forEach((p,i)=>o.getContext('2d').drawImage(p,i%columns*w,Math.floor(i/columns)*h));o.style.cssText='position:fixed;left:0;top:0;width:100vw;z-index:99999';document.body.append(o);return o;
}
// Runs the ship's own life by hand, faster than the clock: await S.live(120) goes on for so many seconds of it and tells what she
// did, how far her paws were off the floor under her (mm), and the greatest step any joint made between two pictures of 1/60 s,
// less her own way (mm). S.film(/stairs up/,6) takes pictures of the next time she does that. The page's frames are taken over for good.
let queue=null,at=0;const seen={errors:[],does:{},total:0};
function take(){if(queue)return;queue=[];let id=0;window.requestAnimationFrame=f=>{queue.push(f);return ++id;};window.cancelAnimationFrame=()=>{};at=performance.now();addEventListener('error',e=>seen.errors.push(e.message));}
export const does=()=>{const c=cabinSim.cat,m=c.motion;return (c.curtisEncounter?.active?c.curtisEncounter.phase+' ':'')+c.mode+'/'+(m.onStairs?(m.onStairs.trip.direction>0?'stairs up':'stairs down')+(m.onStairs.trip.mirrorOf?' far':''):m.hop?'hop':m.turn?'turn':m.busy?'move':'-');};
function tick(dt){at+=dt*1000;const now=queue;queue=[];for(const f of now)try{f(at);}catch(e){seen.errors.push(e.stack.slice(0,300));}}
export async function live(seconds,{dt=1/60,most=25000,each=()=>{}}={}){
  take();await new Promise(r=>setTimeout(r,200));const v=cabinView,draw=v.renderScene,start=performance.now(),V=v.camera.position.constructor,p=new V();v.renderScene=()=>{};let last=null,i=0;
  try{for(;i<seconds/dt&&performance.now()-start<most;i++){
    tick(dt);if(!queue.length)await new Promise(r=>setTimeout(r,0));
    const {bones}=v.catDress.cat.rig,name=does(),o=seen.does[name]??={seconds:0,low:1e9,high:-1e9,step:0,bone:''},root=v.cat.position,now={};let low=1e9;
    for(const n in bones){const w=bones[n].getWorldPosition(p).clone().sub(root);if(!Number.isFinite(w.x+w.y+w.z))throw new Error('not a number: '+name);now[n]=w;if(/paw3|feet/.test(n))low=Math.min(low,w.y*1000);}
    if(last&&last.name===name&&last.root.distanceTo(root)<.12)for(const n in now){const s=now[n].distanceTo(last.now[n])*1000;if(s>o.step){o.step=s;o.bone=n+' @'+(seen.total).toFixed(2);}}
    o.seconds+=dt;o.low=Math.min(o.low,low);o.high=Math.max(o.high,low);seen.total+=dt;last={name,now,root:root.clone()};if(each(name)===false)break;
    if(i%120===119)await new Promise(r=>setTimeout(r,0));
  }}finally{v.renderScene=draw;}
  return {ran:+(i*dt).toFixed(1),errors:[...new Set(seen.errors)],does:Object.fromEntries(Object.entries(seen.does).map(([k,o])=>[k,`${o.seconds.toFixed(1)}s paws ${o.low.toFixed(0)}..${o.high.toFixed(0)} step ${o.step.toFixed(0)} ${o.bone}`]))};
}
// The cabin's picture of her as she is this moment.
export function now({view='near',w=400,h=300,sharp=2,name=does()}={}){
  const v=cabinView,c=v.cat,d=v.catDress,r=v.renderer,{width:W,height:H}=v,ratio=r.getPixelRatio(),cam=v.camera.clone(),[side,up,ahead,fov,look=.22]=VIEWS[view]??view,cs=Math.cos(c.rotation.y),sn=Math.sin(c.rotation.y),p=c.position;
  cam.fov=fov;cam.aspect=w/h;cam.near=.05;cam.position.set(p.x+side*cs+ahead*sn,p.y+up,p.z-side*sn+ahead*cs);cam.lookAt(p.x,p.y+look,p.z);cam.updateProjectionMatrix();cam.updateMatrixWorld(true);
  r.setPixelRatio(1);r.setSize(w*sharp,h*sharp,false);d.setDetail(cam,h*sharp);v.renderScene(cam);const o=document.createElement('canvas'),g=o.getContext('2d');o.width=w;o.height=h;g.drawImage(r.domElement,0,0,w,h);g.fillStyle='#fff';g.font='14px sans-serif';g.fillText(name,8,16);
  r.setPixelRatio(ratio);r.setSize(W,H,false);return o;
}
export async function film(what,pictures=8,{every=.25,wait=300,view='near',most=25000}={}){
  const out=[],start=performance.now();while(!what.test(does())&&performance.now()-start<most)await live(2,{each:n=>!what.test(n)});
  while(out.length<pictures&&what.test(does())){out.push(now({view}));await live(every);}return out;
}
