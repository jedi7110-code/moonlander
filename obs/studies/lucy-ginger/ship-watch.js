// For the check page (src/lucy-ginger-cabin.html?pump): steps the cabin by hand, notes where the trial cat is against
// today's Lucy who leads her, and takes pictures. Call watch() again and again; each call goes on from the last.
//   const {watch}=await import('/obs/@fs/ABSOLUTE/PATH/studies/lucy-ginger/ship-watch.js');watch(check,{seconds:20})
const log={time:0,rows:[],pictures:[],seen:{},now:'',held:0,far:0,low:{}};
export function watch({guest:G,window:W,pump},{seconds=20,fps=30,every=.5,from=[1.5,.75,1.9,28],most=8000}={}){
  const view=G.view,at=new G.THREE.Vector3(),paws=['paw3_L','paw3_R','feet_L','feet_R'],draw=view.renderScene,start=performance.now();
  view.renderScene=()=>{};                                    // the life goes on undrawn; only pictures are drawn
  let i=0;try{
    for(;i<seconds*fps&&performance.now()-start<most;i++){
      pump.step(1,1000/fps);log.time+=1/fps;const n=Math.round(log.time*fps);
      const c=W.cabinSim.cat,m=c.motion,does=c.mode+'/'+(m.onStairs?(m.onStairs.trip.direction>0?'stairs up':'stairs down'):m.hop?'hop':m.turn?'turn':m.busy?'move':'-');
      log.held=does===log.now?log.held+1/fps:0;log.now=does;
      const low=(Math.min(...paws.map(p=>G.cat.rig.bones[p].getWorldPosition(at).y))-view.cat.position.y)*1000,far=G.cat.root.position.distanceTo(view.cat.position)*1000;
      if(!Number.isFinite(low+far))throw new Error('not a number at '+log.time.toFixed(1)+' '+does);
      log.far=Math.max(log.far,far);const q=log.low[does]??=[low,low];q[0]=Math.min(q[0],low);q[1]=Math.max(q[1],low);
      if(n%Math.round(every*fps)===0)log.rows.push(log.time.toFixed(1)+' '+does);
      // One picture of each thing she does, once she is well into it.
      if(G.cat.root.visible&&!log.seen[does]&&log.held>=(m.busy||m.onStairs||m.hop||m.turn?.3:1.5)){
        log.seen[does]=log.time;
        const kept=G.close,s=view.renderer.domElement,o=document.createElement('canvas');G.close=from;view.catDress.setDetail(view.camera,view.height);draw(view.camera);G.close=kept;
        o.width=480;o.height=360;const k=Math.max(480/s.width,360/s.height),g=o.getContext('2d');g.drawImage(s,(480-s.width*k)/2,(360-s.height*k)/2,s.width*k,s.height*k);
        g.fillStyle='#000a';g.fillRect(0,0,250,24);g.fillStyle='#fff';g.font='15px sans-serif';g.fillText(does+'  '+log.time.toFixed(0)+'s',8,17);log.pictures.push(o);
      }
    }
  }finally{view.renderScene=draw;}
  return {...log,ran:i/fps,took:performance.now()-start,errors:[...new Set(pump.errors)]};
}

// Tools for stills: const T=tools(check); T.until(/eat\/-/,2) steps on until she has done that for 2 s; T.both(cam,w,h,look)
// takes the same moment with today's Lucy and with the trial; T.sheet(name,pictures,columns) posts them to the receiver.
export function tools({guest:G,window:W,pump}){
  const view=G.view,does=()=>{const c=W.cabinSim.cat,m=c.motion;return c.mode+'/'+(m.onStairs?(m.onStairs.trip.direction>0?'stairs up':'stairs down'):m.hop?'hop':m.turn?'turn':m.busy?'move':'-');};
  const until=(want,hold=1,most=9000)=>{
    const draw=view.renderScene,start=performance.now();view.renderScene=()=>{};let held=0;
    try{while(performance.now()-start<most){pump.step(1);held=want.test(does())?held+1/30:0;if(held>=hold)return true;}}finally{view.renderScene=draw;}
    return false;
  };
  const shot=(trial,cam,w=560,h=420,look=null)=>{
    const was=G.shown,close=G.close,looked=G.look,{width,height}=view,ratio=view.renderer.getPixelRatio();
    G.show(trial);G.close=cam;G.look=look;view.renderer.setPixelRatio(1);view.renderer.setSize(w,h,false);view.width=w;view.height=h;
    view.catDress.setDetail(view.camera,h);view.renderScene(view.camera);const c=document.createElement('canvas');c.width=w;c.height=h;c.getContext('2d').drawImage(view.renderer.domElement,0,0);
    view.width=width;view.height=height;view.renderer.setPixelRatio(ratio);view.renderer.setSize(width,height,false);G.show(was);G.close=close;G.look=looked;return c;
  };
  const both=(cam,w,h,look)=>[shot(false,cam,w,h,look),shot(true,cam,w,h,look)];
  // Set down somewhere by hand, and held a while.
  const settle=(spot,action,yaw=.5,seconds=1.5)=>{G.stage(spot,action,yaw);for(let i=0;i<seconds*30;i++)view.catDress.update({dt:1/30});};
  const sheet=async(name,pictures,columns=4)=>{
    const {width:w,height:h}=pictures[0],o=document.createElement('canvas');o.width=w*columns;o.height=h*Math.ceil(pictures.length/columns);
    pictures.forEach((p,i)=>o.getContext('2d').drawImage(p,i%columns*w,Math.floor(i/columns)*h));
    return (await fetch('http://127.0.0.1:8778/'+name+'.jpg',{method:'POST',body:o.toDataURL('image/jpeg',.9)})).text();
  };
  return {does,until,shot,both,settle,sheet,nap:()=>new Promise(r=>setTimeout(r,30))};
}

// Lets what the cabin loads later (the mouse, her run) arrive, then sets a mouse before her: pictures of both cats as they run.
export async function chase(check,{cam=[2.0,.35,.1,26],most=9000}={}){
  const {guest:G,window:W,pump}=check,view=G.view,C=W.cabinSim.cat,T=tools(check),start=performance.now(),notes=[],pictures=[];
  G.stage(null);pump.on=true;W.requestAnimationFrame(()=>{});while(!(view.mouse&&view.catRun)&&performance.now()-start<25000)await new Promise(r=>setTimeout(r,200));pump.on=false;
  if(!view.catRun)return {notes:['no mouse yet'],pictures};
  const draw=view.renderScene,quiet=()=>{view.renderScene=()=>{};},from=performance.now(),paw=new G.THREE.Vector3();quiet();
  try{
    while(C.mode!=='chase'&&performance.now()-from<most){pump.step(3);if(!C.mouseChase.sim.active&&C.mouseChase.canReact(C))C.mouseChase.appear(C,C.motion.floor);}
    for(let i=0;C.mode==='chase'&&i<600&&pictures.length<24;i++){
      pump.step(1);const c=C.mouseChase.sim.cat;if(!Number.isFinite(G.cat.rig.bones.paw3_L.getWorldPosition(paw).y))throw new Error('not a number');
      if(c.speed>.4&&i%3===0){notes.push((i/30).toFixed(2)+' '+c.phase+' '+c.speed.toFixed(1)+' m/s');view.renderScene=draw;pictures.push(...T.both(cam,480,320,.2));quiet();}
    }
  }finally{view.renderScene=draw;}
  return {notes,pictures,mode:C.mode,errors:pump.errors};
}

// Step by step through a scene, today's Lucy above and the trial below: when(cat) names the moment she is in ([name,age]), and a picture
// is taken as each [name,age] of `want` comes round. cam as for tools().shot, or a function that gives one.
export async function film(check,name,want,when,{cam,look=null,w=420,h=300,columns=6,fps=60,most=9000,pictures=null}={}){
  const {guest:G,window:W,pump}=check,view=G.view,C=W.cabinSim.cat,T=tools(check),draw=view.renderScene,a=[],b=[],start=performance.now();let i=0;view.renderScene=()=>{};
  try{while(i<want.length&&performance.now()-start<most){
    pump.step(1,1000/fps);const now=when(C);if(!now||now[0]!==want[i][0]||now[1]<want[i][1]-1e-6)continue;
    view.renderScene=draw;const pair=T.both(typeof cam==='function'?cam(C):cam,w,h,look);view.renderScene=()=>{};
    for(const c of pair){const g=c.getContext('2d');g.fillStyle='#000a';g.fillRect(0,0,150,22);g.fillStyle='#fff';g.font='14px sans-serif';g.fillText(now[0]+' '+now[1].toFixed(2),6,16);}
    a.push(pair[0]);b.push(pair[1]);i++;
  }}finally{view.renderScene=draw;}
  const out=[];for(let k=0;k<a.length;k+=columns){const rest=[...a.slice(k,k+columns)],below=[...b.slice(k,k+columns)];while(rest.length<columns){const e=document.createElement('canvas');e.width=w;e.height=h;rest.push(e);below.push(e);}out.push(...rest,...below);}
  return {sent:out.length?await T.sheet(name,out,columns):'nothing',got:i,mode:C.mode,errors:pump.errors};
}
// The moments of the two scenes: Curtis reaches for her, and she goes through the wall.
export const encounter=C=>C.curtisEncounter&&[C.motion.turn?C.curtisEncounter.phase+' turn':C.curtisEncounter.phase,C.motion.turn?C.motion.turn.age:C.curtisEncounter.age];
export const passage=C=>C.motion.portal&&[C.motion.portal.phase,C.motion.portal.age/C.motion.portal.duration];
// Sets her before the wall passage of a deck, bound for another (the page must have been opened with ?scene=猫用の通り道).
export async function send(check,{from=1,to=2}={}){
  const M=check.window.cabinSim.cat.motion;M.heading=-Math.PI/2;check.guest.through(from,to);return run(check,()=>M.portal,8000);
}
// Runs on, undrawn, until something holds.
export function run({guest:G,pump},until,most=20000,fps=60){const view=G.view,draw=view.renderScene,start=performance.now();let n=0;view.renderScene=()=>{};try{while(!until()&&performance.now()-start<most){pump.step(1,1000/fps);n++;}}finally{view.renderScene=draw;}return n/fps;}
// Waits until what a scene needs has been loaded, then lets go of the frames.
export async function begin(check,ready,most=20000){const {pump,window:W}=check,start=performance.now();pump.on=true;W.requestAnimationFrame(()=>{});while(!ready(W)&&performance.now()-start<most)await new Promise(r=>setTimeout(r,200));pump.on=false;return ready(W);}
// Measures her on her way through the passage, for phases of her walk `shift` metres apart: how deep a paw goes into floor or sill, how far a
// paw wanders that today's Lucy keeps still (mm), and how fast her legs turn (degrees a second).
export async function measurePassage(check,{from=1,to=2,shift=0,most=12000}={}){
  const {guest:G,window:W,pump}=check,C=W.cabinSim.cat,view=G.view,V=G.THREE.Vector3,names=['paw3_L','paw3_R','feet_L','feet_R'],SOLE={paw3_:[[0,-.005,.0193],[0,-.0055,-.010]],feet_:[[0,-.0045,.026],[0,-.0045,-.004]]},EDGE=-1.235,TOP=.053;
  const lead=names.map(n=>{let b=null;G.today.traverse(o=>{if(!b&&o.isBone&&o.name===n)b=o;});return b;}),r={sink:[0,''],slip:[0,''],spin:[0,''],knee:[0,''],frames:0};
  await send(check,{from,to});C.motion.depthWalkDistance+=shift;const draw=view.renderScene,start=performance.now();let last=null;view.renderScene=()=>{};
  const note=(k,v,at)=>{if(!Number.isFinite(v))throw new Error('not a number '+at);if(v>r[k][0])r[k]=[+v.toFixed(1),at+' '+C.motion.portal.phase+' z '+C.motion.z.toFixed(2)];};
  try{while(C.motion.portal&&performance.now()-start<most){
    pump.step(1,1000/60);const p=C.motion.portal;if(!p||!['enter','exit'].includes(p.phase)){last=null;continue;}
    const b=G.cat.rig.bones,low=G.today.position.y,now={q:{},p:names.map(n=>b[n].getWorldPosition(new V())),l:lead.map(o=>o.getWorldPosition(new V()))};
    for(const n of names){b[n].updateWorldMatrix(true,false);for(const s of SOLE[n.slice(0,5)]){const w=new V(...s).applyMatrix4(b[n].matrixWorld),h=w.y-low;note('sink',1000*(w.z<EDGE?Math.min(TOP-h,EDGE-w.z):-h),n);}}
    for(const s of ['L','R'])note('knee',1000*(b['leg2_'+s].position.y-b['leg1_'+s].position.y),'leg2_'+s);
    for(const k in b)if(/paw|leg|feet|palm/.test(k))now.q[k]=b[k].quaternion.clone();
    if(last){names.forEach((n,i)=>{if(now.l[i].distanceTo(last.l[i])<.00035)note('slip',1000*now.p[i].distanceTo(last.p[i]),n);});for(const k in now.q)note('spin',now.q[k].angleTo(last.q[k])*180/Math.PI*60,k);}
    last=now;r.frames++;
  }}finally{view.renderScene=draw;}
  return r;
}
