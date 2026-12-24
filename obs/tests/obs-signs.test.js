import {CAT_PORT} from '../src/obs/layout.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {Group,MeshStandardMaterial,Plane,Raycaster,Vector3} from 'three';
import {label,batchStatic} from '../src/obs/materials.js';
import {buildShip} from '../src/obs/ship.js';

test('sign textures preserve plate proportions and fit text without stretching or clipping',()=>{
  const cases=[['LEVEL 1',4.8,.30],['LEVEL 2',4.8,.30],['LEVEL 3',4.8,.30],['MEDICAL',2.6,.26],['GALLEY',2.8,.26],['DRINKING WATER',1.8,.26],['SHIP SYSTEMS',3.2,.26],['LOUNGE',2.8,.30],['COOLANT SYSTEM',2.8,.26],['HYDROPONICS',2.6,.19],['SUPPLY HATCH',1.74,.26],['BUNK / M. JARVIS',2.2,.28],['TARAIRON\nCREW 01',1.13,.37],['COOLANT\nLOOP 02',.60,.38],['EVA / SUIT SERVICE',3.31,.26],['WC',.94,.26]];
  cases.push(...['LEVEL 1','LEVEL 2','LEVEL 3'].map(text=>[text,1.30,.16]));
  for(const [text,w,h]of cases){
    const draws=[],ctx={fillRect(){},measureText(text){return{width:text.length*parseFloat(this.font.slice(4))*.6};},fillText(...args){draws.push({args,size:parseFloat(this.font.slice(4))});}};
    const canvas={getContext:()=>ctx},parent=new Group();let sign;
    globalThis.document={createElement:()=>canvas};
    try{sign=label(parent,text,0,0,0,w,h);}finally{delete globalThis.document;}
    assert.ok(Math.abs(canvas.width/canvas.height-w/h)/(w/h)<.003);
    assert.ok(canvas.height>=128);assert.equal(draws.length,text.split('\n').length);
    for(const {args,size}of draws){
      assert.equal(args.length,3,'fillText must not horizontally compress letters');
      const [line,x,y]=args,halfWidth=line.length*size*.3;
      assert.ok(x-halfWidth>=canvas.width*.035);assert.ok(x+halfWidth<=canvas.width*.965);
      assert.ok(y-size*.5>0);assert.ok(y+size*.5<canvas.height);
    }
    assert.equal(sign.material.toneMapped,false);assert.equal(sign.material.depthTest,true);
    assert.doesNotMatch(sign.material.name,/[\r\n]/,'multiline signs must not break the shader name directive');
    const batched=batchStatic(parent),merged=batched.getObjectByName('Sign: '+text.replace(/\s+/g,' '));
    assert.ok(merged);assert.equal(merged.castShadow,false);assert.equal(merged.receiveShadow,false);
    merged.geometry.dispose();sign.geometry.dispose();sign.material.map.dispose();sign.material.dispose();
  }
});

test('front-facing signs stay clear of fixtures, ceiling beams and one another',()=>{
  const ctx={scale(){},save(){},restore(){},translate(){},rotate(){},fillRect(){},fillText(){},strokeRect(){},beginPath(){},closePath(){},moveTo(){},lineTo(){},arc(){},fill(){},stroke(){},drawImage(){},createLinearGradient(){return{addColorStop(){}};},measureText(text){return{width:text.length*parseFloat(this.font.slice(4))*.6};}};
  const material=new MeshStandardMaterial();let ship;
  globalThis.document={createElement:()=>({getContext:()=>ctx})};
  // Separate fixtures retain their small bounds, keeping the full ray grid affordable.
  try{ship=buildShip(new Proxy({},{get:()=>material}),{mergeStatic:false});}finally{delete globalThis.document;}
  const objects=[];
  for(const root of [ship.staticMesh,ship.animated]){
    root.updateMatrixWorld(true);
    root.traverse(mesh=>{
      if(!mesh.isMesh||mesh.material.visible===false)return;
      for(let node=mesh;node;node=node.parent)if(!node.visible)return;
      mesh.geometry.computeBoundingBox();
      objects.push(mesh);
    });
  }
  const signs=objects.filter(mesh=>mesh.material.name.startsWith('Sign:')||mesh.userData.plantLabel==='rack'),ray=new Raycaster();let checked=0;
  const names=signs.map(sign=>sign.name);
  assert.ok(!objects.some(mesh=>mesh.name==='TARAIRON panel logo'),'the lounge wall carries a console, not a logo');
  assert.ok(!names.includes('Sign: TARAIRON CREW 01'));
  assert.ok(names.includes('Sign: SUPPLY HATCH'));
  for(const text of ['LEVEL 1','LEVEL 2','LEVEL 3'])assert.ok(!names.includes('Sign: '+text),text+' belongs on the floor');
  assert.ok(names.includes('Plant label / rack'),'hydroponics uses the shared service print');
  for(const text of ['GALLEY','DRINKING WATER','SHIP SYSTEMS','LOUNGE','COOLANT SYSTEM','MEDICAL','EVA / SUIT SERVICE','GYM / ERGOMETER','BUNK / M. JARVIS'])assert.ok(!names.includes('Sign: '+text),text);
  assert.ok(names.every(name=>!name.includes('ENGINEERING')));
  for(const sign of signs){
    const normal=new Vector3().fromBufferAttribute(sign.geometry.attributes.normal,0).transformDirection(sign.matrixWorld);
    // Door-leaf and bicycle-console labels intentionally face sideways in this cutaway.
    if(normal.z<.8)continue;
    checked++;sign.geometry.computeBoundingBox();const {min,max}=sign.geometry.boundingBox;
    const plane=new Plane().setFromNormalAndCoplanarPoint(normal,new Vector3().fromBufferAttribute(sign.geometry.attributes.position,0).applyMatrix4(sign.matrixWorld));
    for(let column=0;column<=32;column++)for(const v of [.05,.5,.95]){
      const u=.02+column*.03;
      const point=new Vector3(min.x+(max.x-min.x)*u,min.y+(max.y-min.y)*v,(min.z+max.z)/2).applyMatrix4(sign.matrixWorld);
      // Turned suit labels are planar, but their world-space bounds have nonzero depth.
      plane.projectPoint(point,point);
      const origin=point.clone().add(new Vector3(0,1.6,40));ray.set(origin,point.clone().sub(origin).normalize());
      const hit=ray.intersectObjects(objects,false)[0];
      assert.ok(!hit||hit.distance>=origin.distanceTo(point)-.0001,`${sign.name} is obstructed at ${u}, ${v}`);
    }
  }
  // (the three DUCT labels of the cat's wall passages are not built while those are closed)
  // (the three suit numbers are plates painted into the suits themselves, not signs)
  assert.ok(checked>=(CAT_PORT.open?12:9));
  for(const root of [ship.staticMesh,ship.animated])root.traverse(mesh=>{mesh.geometry?.dispose();mesh.material?.map?.dispose();});
  material.dispose();
});
