import * as THREE from 'three';
import {finishPreparationSteps} from './background-preparation.js';

// The static shadow proxy holds every opaque triangle of the hull (1.6 million),
// yet the key light's shadow map only ever stores the one nearest the light in
// each texel. The hull and the light both stand still, so that set is fixed:
// draw every triangle once into a map of the same size with its own number as
// the colour, read the map back and keep only the triangles that won a texel
// (about 35 thousand). The shadow pass then writes the same depths as before,
// texel for texel, from a fraction of the triangles.
//
// The numbered pass must rasterise exactly as Three's shadow pass does: same
// camera, same map size, back faces only (the shadow side of a front-sided
// material), same depth test, same vertex arithmetic.
const CHUNK_TRIANGLES=1<<15,MAX_TRIANGLES=1<<24,MAX_BAKES=5,SLICE_MS=4;
const VERTEX=`in vec3 position;uniform mat4 projectionMatrix,modelViewMatrix;uniform int base;flat out vec4 id;
void main(){int n=base+gl_VertexID/3;id=vec4(float(n&255),float((n>>8)&255),float((n>>16)&255),255.)/255.;
vec4 mvPosition=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*mvPosition;}`;
const FRAGMENT=`precision highp float;flat in vec4 id;out vec4 colour;void main(){colour=id;}`;
const lookTarget=new THREE.Vector3();

// Pose a camera of our own as Three will pose the light's shadow camera for its
// next shadow pass. LightShadow.updateMatrices() would do the same, but it also
// moves the matrix the lit materials read the map with, and anything drawn
// between two slices may move the shadow camera itself.
function poseEye(eye,light){
  const {shadow}=light,{camera}=shadow;
  if(shadow.map===null)camera.updateProjectionMatrix(); // Three does so itself when it makes the map, and not again
  eye.projectionMatrix.copy(camera.projectionMatrix);eye.projectionMatrixInverse.copy(camera.projectionMatrixInverse);
  eye.up.copy(camera.up);eye.position.setFromMatrixPosition(light.matrixWorld);
  eye.lookAt(lookTarget.setFromMatrixPosition(light.target.matrixWorld));eye.updateMatrixWorld();
  return eye;
}
const mapSize=({shadow})=>shadow.map?[shadow.map.width,shadow.map.height]:[shadow.mapSize.x,shadow.mapSize.y];

// Everything the shadow map's picture of the proxy depends on: 50 numbers.
export function shadowViewKey(light,proxy,eye=new THREE.Camera(),key=new Float64Array(50)){
  poseEye(eye,light);
  key.set(eye.projectionMatrix.elements,0);key.set(eye.matrixWorldInverse.elements,16);key.set(mapSize(light),32);key.set(proxy.matrixWorld.elements,34);
  return key;
}
const sameKey=(a,b)=>a.every((value,i)=>value===b[i]);

// RGBA texels of the numbered pass: alpha says a triangle landed, RGB is its number.
export function trianglesInMap(pixels,triangleCount){
  const keep=new Uint8Array(triangleCount);let kept=0;
  for(let i=0;i<pixels.length;i+=4){
    if(!pixels[i+3])continue;
    const n=pixels[i]|pixels[i+1]<<8|pixels[i+2]<<16;
    if(n<triangleCount&&!keep[n]){keep[n]=1;kept++;}
  }
  return {keep,kept};
}

// The kept triangles in their old order, with only the vertices they use.
export function thinnedGeometry(full,keep,kept){
  const position=full.attributes.position.array,index=full.index.array,triangles=index.length/3;
  const remap=new Int32Array(position.length/3).fill(-1),thinIndex=new Uint32Array(kept*3);let vertices=0,o=0;
  for(let t=0;t<triangles;t++)if(keep[t])for(let k=0;k<3;k++){const v=index[t*3+k];if(remap[v]<0)remap[v]=vertices++;thinIndex[o++]=remap[v];}
  const thinPosition=new Float32Array(vertices*3);
  for(let v=0;v<remap.length;v++){const m=remap[v];if(m<0)continue;thinPosition[m*3]=position[v*3];thinPosition[m*3+1]=position[v*3+1];thinPosition[m*3+2]=position[v*3+2];}
  return new THREE.BufferGeometry().setAttribute('position',new THREE.BufferAttribute(thinPosition,3)).setIndex(new THREE.BufferAttribute(thinIndex,1));
}

export class StaticShadowThinning {
  constructor(renderer,light,proxy,{chunkTriangles=CHUNK_TRIANGLES,sliceMs=SLICE_MS}={}){
    this.renderer=renderer;this.light=light;this.proxy=proxy;this.full=proxy.geometry;this.chunkTriangles=chunkTriangles;this.sliceMs=sliceMs;
    this.eye=new THREE.Camera();this.key=null;this.probe=new Float64Array(50);this.bakes=0;this.retired=false;
  }
  get triangleCount(){return this.proxy.geometry.index.count/3;}
  // Other code may draw with the renderer between two slices, so every use
  // takes the renderer and hands it back as it found it.
  borrow(target,use){
    const {renderer}=this,colour=renderer.getClearColor(new THREE.Color());
    const was={target:renderer.getRenderTarget(),face:renderer.getActiveCubeFace(),level:renderer.getActiveMipmapLevel(),autoClear:renderer.autoClear,alpha:renderer.getClearAlpha(),xr:renderer.xr.enabled};
    try{renderer.xr.enabled=false;renderer.autoClear=false;renderer.setRenderTarget(target);use();}
    finally{renderer.setRenderTarget(was.target,was.face,was.level);renderer.autoClear=was.autoClear;renderer.setClearColor(colour,was.alpha);renderer.xr.enabled=was.xr;}
  }
  *drawNumberedSteps(target){
    const {renderer,proxy,full,eye,chunkTriangles}=this,position=full.attributes.position.array,index=full.index.array,triangles=index.length/3;
    const corners=new Float32Array(Math.min(chunkTriangles,triangles)*9),attribute=new THREE.BufferAttribute(corners,3);attribute.setUsage(THREE.DynamicDrawUsage);
    const geometry=new THREE.BufferGeometry().setAttribute('position',attribute);
    const material=new THREE.RawShaderMaterial({glslVersion:THREE.GLSL3,side:THREE.BackSide,uniforms:{base:{value:0}},vertexShader:VERTEX,fragmentShader:FRAGMENT});
    const mesh=new THREE.Mesh(geometry,material),scene=new THREE.Scene();
    mesh.frustumCulled=false;mesh.matrixAutoUpdate=false;mesh.matrix.copy(proxy.matrixWorld);scene.add(mesh);
    try{
      for(let start=0;start<triangles;){
        const first=start===0,slice=performance.now();
        this.borrow(target,()=>{
          if(first){renderer.setClearColor(0,0);renderer.clear();}
          do{
            const count=Math.min(chunkTriangles,triangles-start);
            for(let i=0,o=0;i<count*3;i++){const v=index[start*3+i]*3;corners[o++]=position[v];corners[o++]=position[v+1];corners[o++]=position[v+2];}
            attribute.needsUpdate=true;geometry.setDrawRange(0,count*3);material.uniforms.base.value=start;
            renderer.render(scene,eye);start+=count;
          }while(start<triangles&&performance.now()-slice<this.sliceMs);
        });
        if(start<triangles)yield;
      }
    }finally{geometry.dispose();material.dispose();}
  }
  *bakeSteps(){
    const {renderer,light,proxy,full,eye}=this,triangles=full.index.count/3,canvas=renderer.domElement;
    this.bakes++;this.key=null;
    if(!renderer.capabilities.isWebGL2||triangles>=MAX_TRIANGLES)return this.retire();
    light.updateWorldMatrix(true,false);light.target.updateWorldMatrix(true,false);proxy.updateWorldMatrix(true,false);
    const key=shadowViewKey(light,proxy,eye).slice(),[width,height]=mapSize(light);
    const target=new THREE.WebGLRenderTarget(width,height,{minFilter:THREE.NearestFilter,magFilter:THREE.NearestFilter});
    const pixels=new Uint8Array(width*height*4);
    // A lost context takes the half-drawn map with it.
    let lost=false;const onLoss=()=>{lost=true;};
    canvas.addEventListener('webglcontextlost',onLoss);canvas.addEventListener('webglcontextrestored',onLoss);
    try{
      yield* this.drawNumberedSteps(target);
      this.borrow(target,()=>renderer.readRenderTargetPixels(target,0,0,width,height,pixels));
    }finally{canvas.removeEventListener('webglcontextlost',onLoss);canvas.removeEventListener('webglcontextrestored',onLoss);target.dispose();}
    light.updateWorldMatrix(true,false);light.target.updateWorldMatrix(true,false);proxy.updateWorldMatrix(true,false);
    // The view moved or the map was lost while the slices were being drawn:
    // the complete copy stays in place and update() bakes again.
    if(lost||!sameKey(key,shadowViewKey(light,proxy,eye,this.probe)))return;
    const {keep,kept}=trianglesInMap(pixels,triangles);
    // Nothing read back means the pass failed, not that the hull casts no shadow.
    if(!kept)return this.retire();
    proxy.geometry=thinnedGeometry(full,keep,kept);this.key=key;
  }
  // Back to the complete copy, which casts the right shadow under any light.
  restore(){
    const {proxy,full}=this;
    if(proxy.geometry!==full){proxy.geometry.dispose();proxy.geometry=full;}
  }
  retire(){this.retired=true;this.restore();}
  // Call after matrix updates and before the shadow pass. A light that moves
  // sees other triangles, so bake again, and give up on one that keeps moving.
  update(){
    if(this.retired)return;
    const {light,proxy}=this;
    if(this.key&&sameKey(this.key,shadowViewKey(light,proxy,this.eye,this.probe)))return;
    this.restore();
    if(this.bakes>=MAX_BAKES)return this.retire();
    try{finishPreparationSteps(this.bakeSteps());}catch(error){console.warn('Static shadow thinning skipped',error);this.retire();}
  }
  // Nothing will move the hull or its light any more: the thinned copy stays for good, and the complete one goes (phone.js).
  settle(){
    const {light,proxy,full}=this;if(this.retired||!this.key||proxy.geometry===full)return;
    light.updateWorldMatrix(true,false);light.target.updateWorldMatrix(true,false);proxy.updateWorldMatrix(true,false);
    if(!sameKey(this.key,shadowViewKey(light,proxy,this.eye,this.probe)))return;
    this.retired=true;full.dispose();this.full=null;
  }
  dispose(){
    this.retired=true;
    if(this.proxy.geometry!==this.full)this.proxy.geometry.dispose();
    this.full?.dispose();
  }
}

// Thins the proxy for the light as it stands; on any failure the proxy keeps its complete copy.
export function* createStaticShadowThinningSteps(renderer,light,proxy,options){
  const thinning=new StaticShadowThinning(renderer,light,proxy,options);
  try{yield* thinning.bakeSteps();}catch(error){console.warn('Static shadow thinning skipped',error);thinning.retire();}
  return thinning;
}
