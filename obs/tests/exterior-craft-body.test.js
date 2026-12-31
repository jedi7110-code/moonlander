import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,statSync} from 'node:fs';
import {Box3,DirectionalLight,DoubleSide,Matrix4,Mesh,MeshBasicMaterial,PerspectiveCamera,Raycaster,ShaderLib,Vector3} from 'three';
import {unpackCraft,useCraft,craft,craftReady,craftPart,createCraftMaterial} from '../src/obs/exterior-craft-body.js';
import {CRAFT_SCALE} from '../src/obs/exterior-craft-dress.js';
import {createProductionExterior} from '../src/obs/exterior-production.js';
import {createExteriorCameraLimit} from '../src/obs/exterior-camera-limit.js';
import {createExteriorSun} from '../src/obs/exterior-sun.js';
import {PROBE_JETS} from '../src/obs/exterior-probe-thrusters.js';
import {PROBE_DOCK} from '../src/obs/exterior-docking.js';

const file=name=>new URL(`../public/assets/obs/exterior/${name}`,import.meta.url);
const tarairon=await unpackCraft(readFileSync(file('tarairon.bin'))),barramundi=await unpackCraft(readFileSync(file('barramundi.bin')));
const triangles=data=>Object.fromEntries(Object.entries(data.nodes).map(([name,pieces])=>[name,pieces.reduce((n,p)=>n+p.triangles,0)]));
// The page never tests rays against these shapes, so give them an ordinary material and ray test here.
const solid=(data,name)=>{
  const group=craftPart(data,name,new MeshBasicMaterial({side:DoubleSide}));group.traverse(mesh=>{if(mesh.isMesh)mesh.raycast=Mesh.prototype.raycast;});
  group.updateMatrixWorld(true);return group;
};
const shot=(group,from,direction,far=60)=>new Raycaster(new Vector3(...from),new Vector3(...direction).normalize(),0,far).intersectObject(group,true);

test('both craft files hold sound shapes: every index in range, unit normals, bounds that enclose the points',()=>{
  for(const data of [tarairon,barramundi])for(const [name,pieces]of Object.entries(data.nodes)){
    assert.ok(pieces.length,name);
    for(const {geometry}of pieces){
      const {position,normal,uv}=geometry.attributes,index=geometry.index.array;let top=0;for(const i of index)top=Math.max(top,i);
      assert.equal(top,position.count-1,`${name}: every stored point is used`);assert.equal(uv.count,position.count);
      const box=geometry.boundingBox.clone().expandByScalar(1e-3),radius=geometry.boundingSphere.radius+1e-3;let distinct=new Set();
      for(let i=0;i<position.count;i++){
        const p=new Vector3().fromBufferAttribute(position,i),n=new Vector3().fromBufferAttribute(normal,i);
        assert.ok(box.containsPoint(p)&&p.length()<=radius,name);assert.ok(Math.abs(n.length()-1)<.03,`${name}: normal ${n.length()}`);
        if(i<4000)distinct.add(position.array.slice(i*4,i*4+3).join());
      }
      assert.ok(distinct.size>Math.min(4000,position.count)*.15,`${name}: points are spread out`);
    }
  }
});

test('the detailed craft stay inside the drawing and download budget',()=>{
  const ship=triangles(tarairon),boat=triangles(barramundi);
  const drawn=ship.hull+ship.machinery+ship.engineMain+6*ship.engineSmall+ship.hub+3*(ship.ring+ship.spoke+ship.pod);
  const lander=Object.values(boat).reduce((a,b)=>a+b)+5*(boat.claw+boat.clawBarrel+boat.clawRod);
  assert.ok(drawn<480000,`mothership ${drawn}`);assert.ok(lander<70000,`lander ${lander}`);
  const bytes=['tarairon.bin','barramundi.bin','craft-detail.webp','craft-normal.webp'].reduce((n,name)=>n+statSync(file(name)).size,0);
  assert.ok(bytes<5.2e6,`download ${bytes}`);
});

test('control jets open exactly where the flight code releases gas, clear of the hull in front',()=>{
  const lander=solid(barramundi,'lander');
  for(const jet of PROBE_JETS.filter(jet=>jet.nozzle)){
    const mouth=new Vector3(...jet.position),axis=new Vector3(...jet.direction).normalize();
    const side=new Vector3().crossVectors(axis,new Vector3(.3,.2,.9)).normalize();
    const rim=mouth.clone().addScaledVector(side,.085).addScaledVector(axis,.4),hit=shot(lander,rim.toArray(),axis.clone().negate().toArray(),1)[0];
    assert.ok(hit&&Math.abs(hit.distance-.4)<.03,`${jet.id}: rim ${hit?.distance}`);
    assert.equal(shot(lander,mouth.clone().addScaledVector(axis,.02).toArray(),axis.toArray(),1.2).length,0,`${jet.id}: nothing in the plume`);
  }
});

test('the crew can pass the docking port and the mating faces meet on the shared plane',()=>{
  const lander=solid(barramundi,'lander'),dock=solid(barramundi,'dock');
  for(let i=0;i<12;i++){
    const a=i*Math.PI/6,x=Math.cos(a)*.56,z=Math.sin(a)*.56;
    assert.equal(shot(dock,[x,5.4,z],[0,1,0],1.9).length,0,'the ship side of the tunnel is open');
    assert.equal(shot(lander,[x,6,z],[0,-1,0],.8).length,0,'the lander side is open');
  }
  const down=shot(lander,[.9,6.4,0],[0,-1,0],2)[0],up=shot(dock,[.9,5.2,0],[0,1,0],2)[0];
  assert.ok(Math.abs(down.point.y-PROBE_DOCK.matingY)<.02);assert.ok(Math.abs(up.point.y-PROBE_DOCK.matingY)<.02);
});

test('landing pads stand level on one plane and nothing else reaches the ground',()=>{
  const box=new Box3().setFromObject(solid(barramundi,'lander'),true);
  for(const x of [-2.95,2.95])for(const z of [-2.65,2.65])assert.ok(Math.abs(shot(solid(barramundi,'lander'),[x+.2,-1,z],[0,1,0],2)[0].point.y-.115)<.02);
  assert.ok(Math.abs(box.min.y-.11)<.03,`lowest point ${box.min.y}`);
});

test('every cabin window has its glass in the detailed gravity section, with no structure across it',()=>{
  const ship=createProductionExterior(),pod=solid(tarairon,'pod');
  try{
    for(const window of ship.pods[0].userData.windows){
      const side=window.face==='corridor'?-1:1;
      for(const [u,v]of [[0,0],[-.36,-.36],[.36,-.36],[.36,.36],[-.36,.36]]){
        const x=window.x+u*window.width,y=window.y+v*window.height,hit=shot(pod,[x,y,side*9],[0,0,-side],12)[0];
        assert.ok(hit&&Math.abs(hit.point.z-window.z)<.05,`${window.id}: first surface at ${hit?.point.z}, glass at ${window.z}`);
      }
    }
  }finally{ship.dispose();}
});

// Points of the glass with a lit room behind it, pane by pane.
const litPanes=(data,name)=>{
  const out=[];
  for(const {geometry,centre,scale}of data.nodes[name]){
    const {position,craftNormal,uv,normal}=geometry.attributes,index=geometry.index.array,lit=i=>craftNormal.array[i*4+3]<-20,home=new Map();
    const root=i=>{while(home.has(i)&&home.get(i)!==i)i=home.get(i);return i;};
    for(let t=0;t<index.length;t+=3){
      const corners=[index[t],index[t+1],index[t+2]];assert.ok(corners.every(lit)||!corners.some(lit),'a pane shares no point with its frame');if(!lit(corners[0]))continue;
      for(const i of corners)if(!home.has(i))home.set(i,i);home.set(root(corners[0]),root(corners[1]));home.set(root(corners[1]),root(corners[2]));
    }
    const panes=new Map();for(const i of home.keys())(panes.get(root(i))??panes.set(root(i),[]).get(root(i))).push(i);
    for(const points of panes.values())out.push({light:-craftNormal.array[points[0]*4+3]/127,facing:new Vector3().fromBufferAttribute(normal,points[0]).normalize(),
      points:points.map(i=>({at:new Vector3().fromBufferAttribute(position,i).multiplyScalar(scale).add(new Vector3(...centre)),across:uv.getX(i)*4,up:uv.getY(i)*4,light:-craftNormal.array[i*4+3]/127}))});
  }
  return out;
};
test('a lit room stands behind all 18 windows of the gravity section and all 12 of the bridge, and behind no other glass',()=>{
  const ship=createProductionExterior();
  try{
    const cabin=litPanes(tarairon,'pod'),bridge=litPanes(tarairon,'hull'),windows=ship.pods[0].userData.windows;
    assert.equal(cabin.length,windows.length);assert.equal(cabin.length,18);assert.equal(bridge.length,12);
    for(const window of windows)assert.equal(cabin.filter(({points})=>{const middle=points.reduce((sum,p)=>sum.add(p.at),new Vector3()).divideScalar(points.length);return Math.hypot(middle.x-window.x,middle.y-window.y,middle.z-window.z)<.05;}).length,1,window.id);
    // The browser takes .7 and above for the amber decks, the rest for the blue bridge.
    assert.ok(cabin.every(pane=>pane.light>.72));assert.ok(bridge.every(pane=>pane.light>.25&&pane.light<.68));
    assert.ok(bridge.every(pane=>pane.points.every(({at})=>at.x<42)),'the sensor in the bow stays dark');
    for(const [panes,up]of [[cabin,new Vector3(0,-1,0)],[bridge,new Vector3(0,1,0)]])for(const {points,facing,light}of panes){
      const middle=points.reduce((sum,p)=>sum.add(p.at),new Vector3()).divideScalar(points.length);
      const head=up.clone().addScaledVector(facing,-up.dot(facing)).normalize(),side=new Vector3().crossVectors(head,facing);
      for(const p of points){
        const from=p.at.clone().sub(middle);assert.equal(p.light,light);
        assert.ok(Math.abs(from.dot(side)-p.across)<.01&&Math.abs(from.dot(head)-p.up)<.01,'the pane carries its own measure in metres, heads up');
      }
    }
    for(const name of Object.keys(tarairon.nodes))if(!['pod','hull'].includes(name))assert.equal(litPanes(tarairon,name).length,0,name);
    for(const name of Object.keys(barramundi.nodes))assert.equal(litPanes(barramundi,name).length,0,name);
  }finally{ship.dispose();}
});

test('the rooms are drawn by the ships’ own material, and the cabin’s plate is left as it was',()=>{
  const compiled=material=>{const shader={uniforms:{},vertexShader:ShaderLib.standard.vertexShader,fragmentShader:ShaderLib.standard.fragmentShader};material.onBeforeCompile(shader);return shader.fragmentShader;};
  const ships=createCraftMaterial({rooms:true}),plate=createCraftMaterial(),drawn=compiled(ships),plain=compiled(plate);
  assert.match(drawn,/bool cabin=/);assert.match(drawn,/texture2D\(craftDetail,craftSpot\)/);assert.match(drawn,/texture2D\(craftRelief,craftSpot\)/);assert.match(drawn,/max\(vCraftUv\.z,0\.\)\*max/,'a lit pane is no hot metal');
  assert.doesNotMatch(plain,/cabin|craftSpot/);assert.notEqual(ships.customProgramCacheKey(),plate.customProgramCacheKey());
  ships.dispose();plate.dispose();
});

test('the white box beside the bridge stands clear inside its pocket, and no nozzle looks out of it',()=>{
  const armour=solid(tarairon,'hull'),kit=solid(tarairon,'machinery');
  for(const side of [1,-1]){
    // The seat of the box: along the bow, up the slope, and out of the plate.
    const x=new Vector3(.943,-.236,-.236*side),y=new Vector3(0,.707,-.707*side),out=new Vector3(.333,.667,.667*side).normalize();
    const at=(a,b,c)=>new Vector3(37.652,3.475,5.459*side).addScaledVector(x,a).addScaledVector(y,b).addScaledVector(out,c);
    const height=(group,a,b)=>{const hit=shot(group,at(a,b,3).toArray(),out.clone().negate().toArray(),4)[0];return hit?3-hit.distance:-9;};
    for(const a of [-.45,0,.45])for(const way of [1,-1]){
      let box=0,lip=0;for(let b=0;b<.9;b+=.01){if(height(kit,a,b*way)>.1)box=b;if(!lip&&height(armour,a,b*way)>.2)lip=b;}
      assert.ok(box>.35,`the box is there (${box})`);assert.ok(height(armour,a,.49*way)<-.1,'the gap is open to the bottom: no window plate hangs into it');assert.ok(lip-box>.07&&lip-box<.18,`side ${side}, ${a} along: ${(lip-box).toFixed(2)} m between box and pocket`);
    }
    // The bells reached half a metre up the slope and over the window frame.
    for(const b of [.62,.75,.9,-.62,-.75,-.9])for(const a of [-.3,0,.3])assert.ok(height(kit,a,b)<.35,`nothing stands beside the box at ${a}, ${b}`);
    assert.ok(height(kit,1.5,.125)>.55&&height(kit,-2,-.125)>.55,'the main runs over the plate, forward and aft');
  }
});

test('the box under the bow has pipes for its nozzles too, and stands clear of both plates of its groove',()=>{
  const armour=solid(tarairon,'hull'),kit=solid(tarairon,'machinery');
  for(const side of [1,-1]){
    const x=new Vector3(.9475,.2261,-.2261*side),y=new Vector3(0,.7071,.7071*side),out=new Vector3(.3198,-.67,.67*side).normalize();
    const at=(a,b,c)=>new Vector3(37.643,-3.922,5.413*side).addScaledVector(x,a).addScaledVector(y,b).addScaledVector(out,c);
    const height=(group,a,b)=>{const hit=shot(group,at(a,b,3).toArray(),out.clone().negate().toArray(),4)[0];return hit?3-hit.distance:-9;};
    for(const a of [-.3,0,.3])for(const way of [1,-1]){
      let box=0,lip=0;for(let b=0;b<1.1;b+=.01){if(height(kit,a,b*way)>.1)box=b;if(!lip&&height(armour,a,b*way)>.2)lip=b;}
      assert.ok(box>.5,`the box is there (${box})`);assert.ok(lip-box>.07&&lip-box<.24,`side ${side}, ${a} along: ${(lip-box).toFixed(2)} m between box and plate`);
    }
    // The bells opened over the plates on either side and stood out beyond the ends of the box.
    for(const b of [.85,1,1.15,-.85,-1,-1.15])for(const a of [-.3,0,.3])assert.ok(height(kit,a,b)<.35,`nothing stands over the plates at ${a}, ${b}`);
    // The ochre return runs level with the pipe it joins, forward and aft.
    for(const a of [1.7,2.2,-1.7,-2.5]){let pipe=-9;for(let b=-.25;b<=.25;b+=.02)pipe=Math.max(pipe,height(kit,a,b));assert.ok(pipe>-.02&&pipe<.2,`the return at ${a}: ${pipe}`);}
  }
});

const dressed=()=>{useCraft('tarairon',tarairon,createCraftMaterial());useCraft('barramundi',barramundi);return createProductionExterior();};
const seen=root=>{const out=[];root.traverseVisible(mesh=>{if(mesh.isMesh&&mesh.layers.mask&1)out.push(mesh);});return out;};
const parts=(root,name)=>{const out=[];root.traverse(object=>{if(object.name==='Craft body / '+name)out.push(object);});return out;};
const middle=object=>{const sum=new Vector3();object.updateWorldMatrix(true,true);for(const mesh of object.children)if(mesh.geometry.index)sum.add(mesh.getWorldPosition(new Vector3()));return sum.divideScalar(object.children.length);};

test('a ship without the detailed files keeps the simple finish',async()=>{
  assert.equal(craftReady('tarairon'),false);const plain=createProductionExterior();
  try{
    await plain.prepareProbe();assert.equal(plain.finish.mothership,'B');assert.equal(plain.finish.probe,'A / dark seams');
    assert.ok(plain.finish.panels.plates>0);assert.ok(seen(plain.root).every(mesh=>!mesh.userData.craftBody));
  }finally{plain.dispose();}
});

test('with the files the ship wears the armour at the adopted size only, and the two finishes never mix',async()=>{
  const ship=dressed();
  try{
    assert.equal(ship.coreScale,CRAFT_SCALE);assert.equal(ship.finish.mothership,'C / armour');assert.equal(ship.finish.panels,null,'the simple panels are not built');
    await ship.prepareProbe();assert.equal(ship.finish.probe,'C / armour');
    const inner=new Set();for(const hatch of ship.dockHatches)hatch.traverse(mesh=>inner.add(mesh));
    const names=new Set(seen(ship.root).filter(mesh=>!mesh.userData.craftBody&&!inner.has(mesh)).map(mesh=>mesh.name));
    assert.ok([...names].every(name=>/igniter|throat|vacuum/i.test(name)),`beside the inner hatches only engine light and gas remain: ${[...names]}`);
    assert.ok(seen(ship.root).length<100,`${seen(ship.root).length} draws`);
    ship.setCoreScale(2.0);assert.equal(ship.finish.mothership,'B');assert.ok(seen(ship.root).every(mesh=>!mesh.userData.craftBody));
    assert.ok(ship.cargoHatches===null&&ship.evaHatches.every(hatch=>seen(hatch).length));
    ship.setCoreScale(CRAFT_SCALE);assert.ok(ship.evaHatches.every(hatch=>!seen(hatch).length),'the simple doors are covered again');
    assert.ok(seen(ship.root).every(mesh=>mesh.userData.craftBody||inner.has(mesh)||/igniter|throat|vacuum/i.test(mesh.name)));
  }finally{ship.dispose();ship.dispose();}
  assert.equal(parts(ship.root,'hull').length,0,'the bodies leave with the ship');
});

test('covered paint is lent out, so no shader is prepared for it, and comes back with the simple model',()=>{
  const ship=dressed();
  try{
    const paint=()=>{const out=new Set();ship.root.traverse(mesh=>{if(mesh.isMesh&&!mesh.userData.craftBody)out.add(mesh.material.name);});return out;};
    assert.ok(!paint().has('Unpainted structure')&&!paint().has('Habitat service skin'));
    ship.setCoreScale(2.0);assert.ok(paint().has('Unpainted structure')&&paint().has('Habitat service skin'));assert.ok(!paint().has('Covered by the detailed craft'));
  }finally{ship.dispose();}
});

test('every part sits where its joint is: engines, turning thirds, gravity sections, moving claws and ladder',async()=>{
  const ship=dressed();
  try{
    await ship.prepareProbe();ship.root.updateMatrixWorld(true);
    assert.equal(parts(ship.root,'engineMain').length,1);assert.equal(parts(ship.root,'engineSmall').length,6);
    ship.engines.forEach((engine,i)=>{
      const bounds=new Box3();for(const mesh of parts(engine,i?'engineSmall':'engineMain')[0].children)bounds.expandByObject(mesh);
      const lip=engine.localToWorld(new Vector3(engine.userData.nozzleLipX,0,0)),width=(bounds.max.z-bounds.min.z)/2;
      assert.ok(Math.abs(bounds.min.x-lip.x)<.3,`engine ${i} lip`);assert.ok(Math.abs(width/(engine.userData.nozzleRadius*CRAFT_SCALE)-1)<.12,`engine ${i} width ${width}`);
    });
    // Thirds of the wheel: a spoke points at each section, and the sections are 120 degrees apart.
    const sections=ship.pods.map(pod=>middle(parts(pod,'pod')[0])),angle=v=>Math.atan2(v.z,v.y);
    for(let i=0;i<3;i++){const turn=(angle(sections[(i+1)%3])-angle(sections[i])+Math.PI*4)%(Math.PI*2);assert.ok(Math.abs(turn-Math.PI*2/3)<.02,'sections are a third apart');}
    const spokes=parts(ship.frame,'spoke').map(part=>angle(middle(part)));
    for(const section of sections)assert.ok(spokes.some(spoke=>Math.abs(Math.atan2(Math.sin(spoke-angle(section)),Math.cos(spoke-angle(section))))<.08),'a spoke under every section');
    // Claws follow the working model's matrices as they close.
    for(const progress of [0,.4,1]){
      ship.setDockCapture(progress);ship.root.updateMatrixWorld(true);
      const claws=parts(ship.probeDock,'claw');assert.equal(claws.length,6);
      claws.forEach((claw,i)=>{const want=new Matrix4();ship.dockCapture.claws.getMatrixAt(i,want);want.premultiply(ship.dockCapture.claws.parent.matrixWorld);assert.ok(want.elements.every((v,k)=>Math.abs(v-claw.matrixWorld.elements[k])<1e-9),`claw ${i} at ${progress}`);});
    }
    ship.probeLadder.setExtension(1);ship.root.updateMatrixWorld(true);
    const step=new Box3().setFromObject(parts(ship.dockedLander,'ladder3')[0],true),ground=ship.dockedLander.getWorldPosition(new Vector3()).y+.11;
    assert.ok(step.min.y-ground>.02&&step.min.y-ground<.12,`the last step ends ${step.min.y-ground} above the pads' plane`);
  }finally{ship.dispose();}
});

test('the light in every engine throat rests in the bell around it',()=>{
  for(const [name,r]of [['engineMain',2.22],['engineSmall',1.42]]){
    const bell=solid(tarairon,name),s=CRAFT_SCALE;
    for(let i=0;i<8;i++){
      const a=i*Math.PI/4+.1,out=[0,Math.cos(a),Math.sin(a)],wall=shot(bell,[-1.78*s,0,0],out,8)[0];
      assert.ok(wall.distance<(r*.27+.028)*s&&wall.distance>(r*.27-.06)*s,`${name}: ring ${r*.27*s}, wall ${wall.distance}`);
      const back=shot(bell,[-3*s,out[1]*r*.25*s,out[2]*r*.25*s],[1,0,0],12)[0];
      assert.ok(back.point.x<-1.5*s,`${name}: the throat is closed behind the hot disc (${back.point.x/s})`);
    }
  }
});

test('the inside of every bell is smooth: no bracket or pipe comes through the wall',()=>{
  for(const [name,r,length]of [['engineMain',2.22,5.7],['engineSmall',1.42,3.95]]){
    const bell=solid(tarairon,name),s=CRAFT_SCALE;
    for(let i=0;i<72;i++){
      const a=i*Math.PI/36,out=[0,Math.cos(a),Math.sin(a)];let last=0;
      for(let k=0;k<40;k++){const x=-1.2-.65-k/39*(length-.75),wall=shot(bell,[x*s,0,0],out,8)[0].distance;assert.ok(wall>=last-.012*s*r,`${name}: step in the wall at ${x.toFixed(2)}, ${i*5} degrees (${last.toFixed(2)} to ${wall.toFixed(2)})`);last=wall;}
    }
  }
});

test('wear, glow and services reach the detailed craft, and a new ship starts from its own settings',()=>{
  const first=dressed(),values=()=>{const {craftWear,craftHeat}=craft().material.userData;return[craftWear.value,craftHeat.value];};
  assert.deepEqual(values(),[1,1]);first.setWear(false);first.setNozzleBounce(false);assert.deepEqual(values(),[0,0]);
  const equipment=parts(first.core,'machinery')[0];assert.equal(equipment.visible,true);first.setServices(false);assert.equal(equipment.visible,false);
  first.setCoreScale(2);first.setCoreScale(CRAFT_SCALE);assert.equal(equipment.visible,false,'hidden equipment stays hidden through a change of size');
  first.dispose();const second=createProductionExterior();
  try{assert.deepEqual(values(),[1,1]);}finally{second.dispose();}
});

test('a missing lander file leaves the lander in its approved simple finish under a detailed ship',async()=>{
  useCraft('tarairon',tarairon,createCraftMaterial());useCraft('barramundi',undefined);const ship=createProductionExterior();
  try{await ship.prepareProbe();assert.equal(ship.finish.mothership,'C / armour');assert.equal(ship.finish.probe,'A / dark seams');assert.ok(seen(ship.dockedLander).some(mesh=>mesh.material.name==='Probe aged pressure panels'));}
  finally{ship.dispose();}
});

test('sunlight and the camera limit test the simple hull, never the detailed shapes',async()=>{
  const ship=dressed();await ship.prepareProbe();ship.root.updateMatrixWorld(true);
  const detailed=new Set([tarairon,barramundi].flatMap(data=>Object.values(data.nodes).flat().map(piece=>piece.geometry))),ray=Mesh.prototype.raycast;let touched=0,tested=0;
  Mesh.prototype.raycast=function(...args){tested++;if(detailed.has(this.geometry))touched++;return ray.apply(this,args);};
  const light=new DirectionalLight();light.position.set(0,0,-10);
  const camera=new PerspectiveCamera(38,16/9,.1,4000);camera.position.set(0,0,200);camera.lookAt(0,0,-1);camera.updateMatrixWorld();
  const sun=createExteriorSun(light,{ship}),limit=createExteriorCameraLimit({ship,camera:camera.clone(),controls:{target:new Vector3(),maxDistance:900}});
  try{
    sun.update(camera);assert.equal(sun.glare.material.uniforms.exposure.value,0,'the hull blocks the sun behind it');
    camera.position.set(0,400,200);camera.lookAt(0,400,-1);camera.updateMatrixWorld();sun.update(camera);assert.equal(sun.glare.material.uniforms.exposure.value,1);
    limit.update();assert.ok(tested>0);assert.equal(touched,0);
  }finally{Mesh.prototype.raycast=ray;limit.dispose();sun.dispose();ship.dispose();}
});
