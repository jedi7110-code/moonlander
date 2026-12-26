// Pictures of the stair towers in the running cabin, always from the same places.
// From any plain page of the development server (a text file under /obs/assets/ will do):
//   const m=await import('/obs/@fs/…/obs/studies/stair-tower/look.js'); const w=await m.stage(); await m.look({port,view:w.cabinView});
// The cabin then runs in a frame that ignores other people's saves; stage({plain:true}) shows the towers without their baked shape.
// The pictures go to a receiver on this computer that writes what it is sent.
const VIEWS={
  wide:{at:[0,5,34],to:[0,5,0],fov:22,w:2000,h:700},
  left:{at:[-9,5.1,20],to:[-15.2,5.1,0],fov:30,w:1100,h:1700},
  right:{at:[9,3.6,18],to:[15.2,3.3,0],fov:24,w:1300,h:1300},
  leftEntry:{at:[-10.6,1.62,1.3],to:[-15.5,1.5,.2],fov:62},
  leftLanding:{at:[-17.0,3.35,.9],to:[-13.5,3.1,.0],fov:70},
  leftMiddle:{at:[-11.4,5.0,1.7],to:[-16.4,4.9,-.4],fov:62},
  leftTop:{at:[-11.6,8.4,1.6],to:[-16.6,7.8,-.4],fov:65},
  leftUnder:{at:[-13.6,1.5,2.3],to:[-17.2,.75,-.6],fov:62},
  rightEntry:{at:[10.6,1.62,1.3],to:[15.5,1.5,.2],fov:62},
  rightTop:{at:[11.4,5.0,1.7],to:[16.4,4.6,-.4],fov:62},
  rightUnder:{at:[13.6,1.5,2.3],to:[17.2,.75,-.6],fov:62},
  tread:{at:[-14.3,1.75,2.15],to:[-15.1,1.0,1.4],fov:45},
  povLeft:{at:[-10.9,1.62,.9],to:[-16.4,1.75,1.3],fov:72,wall:true},
  povLanding:{at:[-16.7,3.30,.1],to:[-14.6,3.0,2.6],fov:72,wall:true},
  povTop:{at:[-12.0,8.40,.4],to:[-16.2,7.9,1.9],fov:72,wall:true},
  // deck fronts and ceilings
  bandLeft:{at:[-5.5,4.4,11],to:[-6.5,3.5,2],fov:30,w:2000,h:1000},
  bandRight:{at:[5.5,7.8,11],to:[6.5,6.9,2],fov:30,w:2000,h:1000},
  bandMiddle:{at:[0,3.9,9],to:[0,3.5,2],fov:34,w:2000,h:1000},
  keel:{at:[-5,.6,11],to:[-5.5,-.4,2],fov:30,w:2000,h:1000},
  roofline:{at:[-6,9.6,10],to:[-6.5,9.4,1],fov:34,w:2000,h:1000},
  aisleUp:{at:[-9.5,1.45,1.35],to:[-3,2.7,.5],fov:74},
  aisleUp2:{at:[3.2,4.95,1.35],to:[9.5,6.2,.5],fov:74},
  aisleUp1:{at:[-3.5,8.3,1.35],to:[-9.5,9.7,.4],fov:74},
  lounge:{at:[4.9,5.0,1.5],to:[4.1,4.9,-1.4],fov:46},
  ops:{at:[-8.4,8.6,8],to:[-8.0,8.1,0],fov:36,w:2000,h:1000},
  cargo:{at:[8.6,1.9,8],to:[8.4,1.4,0],fov:38,w:2000,h:1000},
  bunk:{at:[-9.6,4.95,1.5],to:[-4.6,4.6,-1.0],fov:66,wall:true},
  floorNear:{at:[3.6,1.5,2.1],to:[7.2,0,.6],fov:58,wall:true},
  loungeWide:{at:[6.2,5.0,8],to:[6.2,4.7,0],fov:36,w:2000,h:1000},
  aislePov:{at:[-9.5,1.62,.8],to:[-2,1.7,1.7],fov:72,wall:true},
  trunk:{at:[-13.1,1.6,.6],to:[-14.1,1.7,-1.7],fov:55},
  // the furniture, room by room
  wetrooms:{at:[-8.6,5.0,6.5],to:[-8.6,4.75,-1],fov:36,w:2000,h:1000},
  berth:{at:[-4.0,4.9,5.5],to:[-4.0,4.65,-1],fov:36},
  lockers2:{at:[2.3,4.95,5],to:[2.3,4.7,-1],fov:38},
  sofa:{at:[7.4,4.9,5.5],to:[7.4,4.45,-1],fov:40},
  lockersEnd:{at:[11.2,4.95,5],to:[11.2,4.7,-1],fov:38},
  galley:{at:[-9.9,1.7,6],to:[-9.9,1.35,-1],fov:38,w:2000,h:1000},
  growing:{at:[-5.8,1.7,6],to:[-5.8,1.4,-1],fov:40,w:2000,h:1000},
  gymnasium:{at:[2.3,1.6,5.5],to:[2.3,1.3,-1],fov:42},
  coolant:{at:[5.6,1.6,5],to:[5.6,1.3,-1],fov:42},
  supply:{at:[9.4,1.7,6],to:[9.4,1.3,-1],fov:42},
  povGalley:{at:[-8.6,1.62,1.35],to:[-10.6,1.35,-.5],fov:66,wall:true},
  povHatch:{at:[7.2,1.62,1.3],to:[9.2,1.0,-1.2],fov:66,wall:true},
  povDesk:{at:[-7.7,8.35,1.5],to:[-9.2,8.0,-.4],fov:62,wall:true},
  povMed:{at:[5.6,8.4,1.5],to:[3.0,8.1,-1.0],fov:66,wall:true},
  povBath:{at:[-8.2,4.95,1.3],to:[-10.3,4.65,-1.7],fov:62,wall:true},
  seatSide:{at:[-10.9,7.95,2.1],to:[-8.6,7.55,.75],fov:34,h:1200},
  seatFront:{at:[-7.3,8.3,-.35],to:[-8.6,7.55,.8],fov:62,h:1200},
  seatBack:{at:[-8.1,7.9,3.0],to:[-8.55,7.55,.8],fov:42,h:1200},
  machine:{at:[3.3,1.35,3.6],to:[3.3,.85,.3],fov:34,h:1200},
  machineFront:{at:[4.9,1.55,1.9],to:[3.2,.85,.3],fov:46,h:1200},
  povMachine:{at:[3.02,1.72,.30],to:[3.85,1.15,.30],fov:70,wall:true},
  hatchless:{at:[11.2,1.9,6],to:[11.2,1.5,-1],fov:40},
  hoist:{at:[11.36,1.75,6.4],to:[11.36,1.70,2.86],fov:34,h:1500},
  hoistHook:{at:[11.75,1.05,4.1],to:[11.36,.72,2.86],fov:34,h:1200},
  hoistTop:{at:[12.05,2.35,4.2],to:[11.42,2.62,2.86],fov:32,h:1100},
  boxBus:{at:[-5.5,8.75,.55],to:[-5.70,8.62,-1.6],fov:40},
  boxDoor:{at:[-3.4,8.75,-.35],to:[-3.63,8.68,-1.6],fov:40,h:1200},
  boxMed:{at:[1.15,9.05,-.2],to:[1.06,9.0,-1.6],fov:36,h:1200},
  boxBunk:{at:[-5.8,4.95,-.35],to:[-6.0,4.84,-1.87],fov:32,h:1200},
  boxPump:{at:[7.7,1.70,-.35],to:[7.47,1.56,-1.87],fov:32,h:1200},
  caseHab:{at:[-11.7,5.35,.6],to:[-12.1,5.15,-1.7],fov:36,h:1100},
  caseLounge:{at:[6.7,5.05,.4],to:[6.4,4.85,-1.7],fov:36,h:1100},
  caseService:{at:[2.2,2.15,.4],to:[1.9,1.95,-1.7],fov:36,h:1100},
  boxCargo:{at:[10.95,2.05,-.25],to:[10.75,2.05,-1.6],fov:34,h:1200},
  desks:{at:[-8.6,8.4,6],to:[-8.6,8.0,-1],fov:38,w:2000,h:1000},
  rack:{at:[-4.4,8.4,5],to:[-4.4,8.05,-1],fov:40},
  medbay:{at:[4.2,8.4,6],to:[4.2,8.0,-1],fov:42,w:2000,h:1000},
  evabay:{at:[10.0,8.4,6],to:[10.0,8.0,-1],fov:42,w:2000,h:1000},
  medArms:{at:[4.7,8.75,3.4],to:[4.7,8.95,-.2],fov:46},
  medArmClose:{at:[3.3,8.75,1.7],to:[4.1,9.0,-.3],fov:44},
  sofaSide:{at:[4.7,4.75,1.9],to:[6.6,4.0,-.3],fov:52},
  sofaClose:{at:[7.0,4.35,1.5],to:[6.7,4.05,-.4],fov:50},
  povSofa:{at:[8.4,4.95,1.7],to:[6.6,4.0,-.5],fov:66,wall:true},
  caseLounge2:{at:[11.7,4.25,1.0],to:[11.55,3.62,-.45],fov:44,h:1200},
  caseBath:{at:[-8.4,4.35,.3],to:[-8.56,4.05,-1.7],fov:36,h:1200},
  caseCargo:{at:[12.0,1.95,.7],to:[12.0,1.62,-1.0],fov:34,h:1200},
  caseGym:{at:[2.2,1.15,.9],to:[1.8,.14,-.89],fov:44,h:1200},
  bootsLeft:{at:[-15.1,.75,.1],to:[-15.55,.12,-1.38],fov:36,h:1200},
  bootsRight:{at:[15.4,4.1,.1],to:[15.79,3.5,-1.36],fov:36,h:1200},
  // capsules and trolley on their way to the outer door (put them there with disposalProps)
  transit:{at:[13.75,8.35,3.6],to:[15.45,7.65,.70],fov:36},
  transitNear:{at:[14.0,8.25,2.35],to:[15.35,7.55,.70],fov:46},
  // the rooms behind the gates
  rear1:{at:[-1.88,8.30,-.55],to:[-1.88,8.02,-5.6],fov:62},
  rear1in:{at:[-1.55,8.40,-2.2],to:[-2.2,7.85,-5.5],fov:70},
  rear1front:{at:[-1.88,8.1,3.4],to:[-1.88,8.0,-3],fov:44,h:1300},
  rear2:{at:[-1.88,4.95,-.55],to:[-1.88,4.62,-5.6],fov:62},
  rear2in:{at:[-2.35,4.98,-2.3],to:[-1.45,4.55,-5.0],fov:62},
  rear2left:{at:[-1.30,4.95,-4.0],to:[-2.9,4.55,-3.1],fov:66},
  rear2front:{at:[-1.88,4.7,3.4],to:[-1.88,4.6,-3],fov:44,h:1300},
  closetTop:{at:[-1.45,5.30,-3.55],to:[-1.36,5.05,-4.75],fov:52,h:1200},
  dryer:{at:[-1.75,5.05,-3.1],to:[-.9,4.75,-4.2],fov:52,h:1200},
  closet:{at:[-1.55,4.75,-3.35],to:[-1.36,4.45,-4.75],fov:52,h:1500},
  rear3:{at:[-1.88,1.55,-.55],to:[-1.88,1.25,-5.6],fov:62},
  rear3in:{at:[-2.3,1.60,-2.3],to:[-1.6,1.10,-5.0],fov:66},
  rear3front:{at:[-1.88,1.3,3.4],to:[-1.88,1.2,-3],fov:44,h:1300},
  // the EVA ready room
  ready:{at:[15.35,8.55,7.2],to:[15.35,8.38,-1],fov:36,w:2000,h:1100},
  readyIn:{at:[13.6,8.45,1.6],to:[17.2,8.0,-.6],fov:68},
  readyBack:{at:[17.0,8.45,1.7],to:[13.6,8.0,-1.0],fov:68},
  readyHatch:{at:[14.9,8.35,.9],to:[17.5,8.05,.9],fov:62,h:1300},
  povReady:{at:[14.3,8.40,1.2],to:[16.2,8.1,-1.6],fov:72,wall:true},
  povReadyOut:{at:[13.9,8.40,.9],to:[17.5,8.1,.9],fov:72,wall:true},
  // the airlock's sliding doors, the coffee machine, an extinguisher, the vegetables
  slideIn:{at:[4.75,8.45,1.3],to:[8.4,8.15,.75],fov:56,h:1400},
  slideOut:{at:[10.6,8.35,1.9],to:[13.1,8.1,.8],fov:62,h:1400},
  slideBack:{at:[15.9,8.35,1.7],to:[13.2,8.1,.8],fov:62,h:1400},
  slideLock:{at:[12.2,8.35,1.35],to:[13.1,8.05,.95],fov:50,h:1200},
  suits:{at:[9.05,8.55,3.6],to:[9.05,8.12,-.8],fov:46,h:1200},
  suitsNear:{at:[9.45,8.5,.75],to:[9.05,8.35,-.8],fov:50,h:1200},
  coffee:{at:[9.55,5.35,1.05],to:[10.2,4.98,-1.12],fov:50,h:1500},
  coffeeNear:{at:[9.90,4.95,.15],to:[10.2,4.62,-1.0],fov:56,h:1300},
  povCoffee:{at:[10.0,5.0,.7],to:[10.2,4.35,-1.1],fov:60,wall:true},
  extinguisher:{at:[1.35,4.92,-.35],to:[1.01,4.72,-1.405],fov:44,h:1700},
  greens:{at:[-6.0,1.80,1.1],to:[-6.0,1.42,-.6],fov:56},
  greensNear:{at:[-6.55,2.16,.10],to:[-6.85,1.98,-.60],fov:46},
  greensWall:{at:[-5.4,1.62,.8],to:[-6.2,1.45,-.6],fov:66,wall:true},
};
export async function look({port,only=Object.keys(VIEWS),tag='',view=globalThis.cabinView,wall=false}){
  const Camera=view.camera.constructor,renderer=view.renderer,size=renderer.getSize(new view.pointer.constructor()),ratio=renderer.getPixelRatio(),out=[];
  view.startupLighting.activate();view.startupLighting.update(60);
  const front=view.characterCamera?.wall,was=front?.visible;
  for(const name of only){
    const {at,to,fov,w=1600,h=1000,wall:front_=wall}=VIEWS[name],camera=new Camera(fov,w/h,.05,150);
    camera.position.set(...at);camera.lookAt(...to);camera.updateMatrixWorld();
    renderer.setPixelRatio(1);renderer.setSize(w,h,false);if(front)front.visible=front_;for(const part of view.ship.staticMesh.userData.cutaway??[])part.visible=!front_;
    view.cabinToon.update(w,h,fov>40?5:15,15);
    renderer.render(view.scene,camera);
    const picture=renderer.domElement.toDataURL('image/jpeg',.92);
    out.push(`${name} ${renderer.info.render.calls} draws ${renderer.info.render.triangles} triangles`);
    await fetch(`http://127.0.0.1:${port}/${tag}${name}.jpg`,{method:'POST',body:picture});
  }
  if(front)front.visible=was;renderer.setPixelRatio(ratio);renderer.setSize(size.x,size.y,false);
  return out;
}

// Milliseconds to draw one picture, the graphics card made to finish each time.
export function cost({view=globalThis.cabinView,only=['wide','left','leftEntry','rightUnder'],rounds=40}={}){
  const Camera=view.camera.constructor,renderer=view.renderer,gl=renderer.getContext(),pixel=new Uint8Array(4),size=renderer.getSize(new view.pointer.constructor()),ratio=renderer.getPixelRatio(),out={};
  view.startupLighting.activate();view.startupLighting.update(60);renderer.setPixelRatio(1);
  for(const name of only){
    const {at,to,fov}=VIEWS[name],w=1920,h=1080,camera=new Camera(fov,w/h,.05,150),times=[];
    camera.position.set(...at);camera.lookAt(...to);camera.updateMatrixWorld();renderer.setSize(w,h,false);view.cabinToon.update(w,h,fov>40?5:15,15);
    for(let i=0;i<rounds+8;i++){const start=performance.now();renderer.render(view.scene,camera);gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixel);if(i>=8)times.push(performance.now()-start);}
    times.sort((a,b)=>a-b);out[name]={ms:+times[rounds>>1].toFixed(2),draws:renderer.info.render.calls,triangles:renderer.info.render.triangles};
  }
  renderer.setPixelRatio(ratio);renderer.setSize(size.x,size.y,false);return out;
}

// `files`: {'rooms/rooms.bin': address} puts another version of a shape file into the cabin, to compare with.
export async function stage({plain=false,files={}}={}){
  const frame=document.createElement('iframe');frame.style.cssText='position:fixed;inset:0;width:100vw;height:100vh;border:0';frame.src=`/obs/obs.html?debug&opening=0&stage=${plain?'plain':'baked'}`;document.body.append(frame);
  const tick=()=>new Promise(done=>{const c=new MessageChannel();c.port1.onmessage=done;c.port2.postMessage(0);});
  while(!frame.contentWindow.location.search.includes('stage'))await tick();
  const w=frame.contentWindow,real=w.fetch.bind(w);
  w.WebSocket=class{addEventListener(){}send(){}close(){}};
  const other=Object.entries(files);
  if(other.length)w.fetch=(what,...more)=>{const swap=other.find(([name])=>String(what?.url??what).includes(name));return swap?real(swap[1]):real(what,...more);};
  if(plain)w.fetch=(what,...more)=>String(what?.url??what).match(/stairs\/tower\.bin|deck\/frame\.bin|rooms\/rooms\.bin|shell\/shell\.bin|ready\/ready\.bin|fittings\/fittings\.bin|fixtures\/fixtures\.bin|rear\/rear\.bin|wall\/wall\.bin/)?Promise.resolve(new w.Response('',{status:404})):real(what,...more);
  for(let i=0;i<170&&!(w.cabinView?.startupLighting&&w.document.getElementById('lighting-hint')?.hidden===false);i++)await new Promise(done=>setTimeout(done,200));
  return w;
}

// The same view of two cabins in one picture, before on the left.
export async function pair({port,name,before,after,file=`pair-${name}`}){
  const {at,to,fov,w=1600,h=1000}=VIEWS[name],sheet=document.createElement('canvas');sheet.width=w*2+16;sheet.height=h;const c=sheet.getContext('2d');c.fillStyle='#fff';c.fillRect(0,0,sheet.width,h);
  for(const [i,view]of [before,after].entries()){
    const camera=new view.camera.constructor(fov,w/h,.05,150),{renderer}=view;camera.position.set(...at);camera.lookAt(...to);camera.updateMatrixWorld();
    view.startupLighting.activate();view.startupLighting.update(60);renderer.setPixelRatio(1);renderer.setSize(w,h,false);view.cabinToon.update(w,h,fov>40?5:15,15);renderer.render(view.scene,camera);c.drawImage(renderer.domElement,i*(w+16),0);
  }
  await fetch(`http://127.0.0.1:${port}/${file}.jpg`,{method:'POST',body:sheet.toDataURL('image/jpeg',.88)});return file;
}
