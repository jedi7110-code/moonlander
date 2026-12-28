import test from 'node:test';
import assert from 'node:assert/strict';
import {BoxGeometry,Color,DirectionalLight,Group,Mesh,MeshStandardMaterial,Scene} from 'three';
import {batchStatic,createStaticShadowProxy} from '../src/obs/materials.js';
import {StaticShadowThinning,createStaticShadowThinningSteps,shadowViewKey,thinnedGeometry,trianglesInMap} from '../src/obs/static-shadow-thinning.js';
import {finishPreparationSteps} from '../src/obs/background-preparation.js';

// Stands in for the GPU: the numbered pass "shows" whichever triangles the test names.
function fakeRenderer(seen){
  const state={target:null,face:3,level:2,clear:[new Color(0x123456),.5],draws:0,reads:0,listeners:new Map(),cameras:[]};
  return {state,capabilities:{isWebGL2:true},autoClear:true,xr:{enabled:true},
    domElement:{addEventListener(type,listener){state.listeners.set(type,listener);},removeEventListener(type){state.listeners.delete(type);}},
    getRenderTarget:()=>state.target,getActiveCubeFace:()=>state.face,getActiveMipmapLevel:()=>state.level,
    setRenderTarget(target,face=0,level=0){Object.assign(state,{target,face,level});},
    getClearColor:colour=>colour.copy(state.clear[0]),getClearAlpha:()=>state.clear[1],
    setClearColor(colour,alpha){state.clear=[new Color(colour),alpha];},clear(){},
    render(scene,camera){state.draws++;state.cameras.push(camera.matrixWorldInverse.elements.join());},
    readRenderTargetPixels(target,x,y,width,height,pixels){
      state.reads++;
      seen().forEach((n,i)=>pixels.set([n&255,n>>8&255,n>>16&255,255],i*4));
    }};
}
function fixture(seen){
  const root=new Group(),scene=new Scene(),light=new DirectionalLight();
  for(let i=0;i<3;i++){const mesh=new Mesh(new BoxGeometry(),new MeshStandardMaterial());mesh.position.set(i*2,1,-3);root.add(mesh);}
  light.position.set(-5,12,15);light.castShadow=true;light.shadow.mapSize.set(8,8);
  const batches=batchStatic(root),proxy=createStaticShadowProxy(batches);scene.add(light,light.target,proxy);scene.updateMatrixWorld();
  const renderer=fakeRenderer(seen);
  return {scene,light,proxy,renderer,full:proxy.geometry,dispose(){batches.children.forEach(mesh=>mesh.geometry.dispose());}};
}
const triangle=(geometry,n)=>{const {index,attributes:{position}}=geometry;return [0,1,2].map(k=>{const v=index.getX(n*3+k);return [position.getX(v),position.getY(v),position.getZ(v)];});};

test('only triangles that own a texel of the numbered map are kept',()=>{
  const pixels=new Uint8Array([5,0,0,255, 5,0,0,255, 0,0,0,0, 1,1,0,255, 9,9,9,0, 44,1,0,255]);
  const {keep,kept}=trianglesInMap(pixels,300);
  assert.equal(kept,2);assert.deepEqual([...keep.keys()].filter(n=>keep[n]),[5,257],'background and numbers past the end are ignored');
});

test('the thinned copy keeps the triangles in their order and only the vertices they use',()=>{
  const full=new BoxGeometry(),keep=new Uint8Array(12);keep[7]=keep[2]=1;
  const thin=thinnedGeometry(full,keep,2);
  assert.equal(thin.index.count,6);assert.ok(thin.attributes.position.count<=6);
  assert.deepEqual(triangle(thin,0),triangle(full,2));assert.deepEqual(triangle(thin,1),triangle(full,7));
  assert.deepEqual(Object.keys(thin.attributes),['position']);
  full.dispose();thin.dispose();
});

test('the static shadow proxy is thinned to what the light sees, and the renderer is handed back untouched',()=>{
  const f=fixture(()=>[3,3,20,8]),{renderer,proxy,full,light}=f;
  const thinning=finishPreparationSteps(createStaticShadowThinningSteps(renderer,light,proxy));
  assert.equal(full.index.count/3,36);assert.equal(thinning.triangleCount,3);
  assert.deepEqual([0,1,2].map(n=>triangle(proxy.geometry,n)),[3,8,20].map(n=>triangle(full,n)));
  assert.equal(renderer.state.target,null);assert.equal(renderer.state.face,3);assert.equal(renderer.state.level,2);
  assert.equal(renderer.autoClear,true);assert.equal(renderer.xr.enabled,true);assert.equal(renderer.state.listeners.size,0);
  assert.equal(renderer.state.clear[0].getHex(),0x123456);assert.equal(renderer.state.clear[1],.5);
  // The proxy's hooks follow the swapped geometry: nothing in visible passes, everything in the shadow pass.
  proxy.onBeforeRender();assert.equal(proxy.geometry.drawRange.count,0);
  proxy.onAfterRender();assert.equal(proxy.geometry.drawRange.count,Infinity);
  const baked=proxy.geometry,reads=renderer.state.reads;
  for(let frame=0;frame<3;frame++){f.scene.updateMatrixWorld();thinning.update();}
  assert.equal(proxy.geometry,baked,'a still light never bakes again');assert.equal(renderer.state.reads,reads);
  thinning.dispose();f.dispose();
});

test('a moved light bakes again; one that keeps moving gets the complete copy back',()=>{
  let seen=[1,2];
  const f=fixture(()=>seen),{renderer,proxy,full,light}=f;
  const thinning=finishPreparationSteps(createStaticShadowThinningSteps(renderer,light,proxy));
  assert.equal(thinning.triangleCount,2);
  const before=shadowViewKey(light,proxy);
  seen=[4,5,6];light.position.x+=1;f.scene.updateMatrixWorld();
  assert.notDeepEqual(shadowViewKey(light,proxy),before);
  thinning.update();
  assert.deepEqual([0,1,2].map(n=>triangle(proxy.geometry,n)),[4,5,6].map(n=>triangle(full,n)));
  light.shadow.camera.right+=1;thinning.update();light.shadow.mapSize.set(16,16);thinning.update();
  assert.notEqual(proxy.geometry,full);
  for(let move=0;move<4;move++){light.position.y+=.1;f.scene.updateMatrixWorld();thinning.update();}
  assert.equal(proxy.geometry,full,'too many moves: the complete copy casts again');
  const reads=renderer.state.reads;light.position.y+=.1;f.scene.updateMatrixWorld();thinning.update();
  assert.equal(renderer.state.reads,reads);assert.equal(proxy.geometry,full);
  thinning.dispose();f.dispose();
});

test('drawn in slices, the pass keeps one view, returns the renderer at every pause and is thrown away if the light moved meanwhile',()=>{
  let seen=[1,2];
  const f=fixture(()=>seen),{renderer,proxy,full,light}=f;
  const steps=createStaticShadowThinningSteps(renderer,light,proxy,{chunkTriangles:12,sliceMs:0});
  assert.equal(steps.next().done,false);assert.equal(renderer.state.draws,1);
  assert.equal(renderer.state.target,null);assert.equal(renderer.autoClear,true);assert.equal(renderer.xr.enabled,true);
  // Another draw moves the light and Three's own shadow camera between two slices.
  light.position.x+=3;f.scene.updateMatrixWorld();light.shadow.updateMatrices(light);
  const thinning=finishPreparationSteps(steps);
  assert.equal(renderer.state.draws,3);assert.equal(new Set(renderer.state.cameras).size,1,'every slice is drawn from the view the pass began with');
  assert.equal(proxy.geometry,full,'a map drawn for the old view is not used');assert.equal(thinning.retired,false);
  seen=[7];thinning.update();
  assert.equal(thinning.triangleCount,1);assert.deepEqual(triangle(proxy.geometry,0),triangle(full,7));
  assert.equal(new Set(renderer.state.cameras).size,2);
  thinning.dispose();f.dispose();
});

test('a context lost while the map is being drawn does not thin the proxy from half a map',()=>{
  const f=fixture(()=>[1,2]),{renderer,proxy,full,light}=f;
  const steps=createStaticShadowThinningSteps(renderer,light,proxy,{chunkTriangles:12,sliceMs:0});
  steps.next();renderer.state.listeners.get('webglcontextrestored')();
  const thinning=finishPreparationSteps(steps);
  assert.equal(proxy.geometry,full);assert.equal(renderer.state.listeners.size,0);
  thinning.update();assert.equal(thinning.triangleCount,2,'the next frame bakes the whole map again');
  thinning.dispose();f.dispose();
});

test('a camera turned on its axis or given a view offset is a moved view too',()=>{
  const f=fixture(()=>[1]),{proxy,light}=f,key=()=>Array.from(shadowViewKey(light,proxy));
  const still=key();assert.deepEqual(key(),still);
  light.shadow.camera.up.set(1,0,0);const turned=key();assert.notDeepEqual(turned,still);
  light.shadow.camera.setViewOffset(8,8,0,0,4,4);assert.notDeepEqual(key(),turned);
  proxy.geometry.dispose();f.dispose();
});

test('a pass that shows nothing, fails or cannot run leaves the complete copy casting',()=>{
  for(const spoil of [()=>{},r=>{r.capabilities.isWebGL2=false;},r=>{r.render=()=>{throw new Error('lost context');};}]){
    const f=fixture(()=>[]),{renderer,proxy,full,light}=f,warn=console.warn;spoil(renderer);
    console.warn=()=>{};
    let thinning;try{thinning=finishPreparationSteps(createStaticShadowThinningSteps(renderer,light,proxy));}finally{console.warn=warn;}
    assert.equal(proxy.geometry,full);assert.equal(renderer.state.target,null);
    thinning.update();assert.equal(proxy.geometry,full);
    thinning.dispose();f.dispose();
  }
});
