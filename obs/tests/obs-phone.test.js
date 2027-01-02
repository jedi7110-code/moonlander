import test from 'node:test';
import assert from 'node:assert/strict';
import {BufferAttribute,BufferGeometry,DataArrayTexture,Group,Mesh,Texture} from 'three';
import {letGoOfHair,letGoOfShapes,letGoOfTables,onPhone,phonePicture} from '../src/obs/phone.js';
import {ObservationView} from '../src/obs/view.js';
import {cabinPlateReady,cabinShapes,letGoOfPlates} from '../src/obs/cabin-plate.js';

const device=(userAgent,coarse,width,height)=>({navigator:{userAgent},matchMedia:()=>({matches:coarse}),screen:{width,height}});
test('a phone is a phone however it is held, and nothing else is one',()=>{
  const iPhone='Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 CriOS/143.0.0.0 Mobile/15E148 Safari/604.1';
  assert.equal(onPhone(device(iPhone,true,393,852)),true);
  assert.equal(onPhone(device('Mozilla/5.0 (Linux; Android 16; Pixel 10)',true,915,412)),true);
  for(const other of [device('Macintosh',false,1440,900),device('Macintosh',true,820,1180),device('X11; Linux x86_64; Quest 3 OculusBrowser',true,1280,720),device('Windows',false,500,500),device('X11; Linux x86_64; Quest 3 OculusBrowser/40.0',true,500,500),{}])assert.equal(onPhone(other),false);
});
test('pictures keep their shape and are as large as a phone can show them',()=>{
  assert.deepEqual(phonePicture(2048,1024),{resizeWidth:1024,resizeHeight:512,resizeQuality:'high'});
  assert.deepEqual(phonePicture(1024,1024),{});assert.deepEqual(phonePicture(300,200,{near:false}),{});
  assert.deepEqual(phonePicture(1024,1024,{near:false}),{resizeWidth:512,resizeHeight:512,resizeQuality:'high'});
  const {resizeWidth,resizeHeight}=phonePicture(2048,2560,{near:false});assert.deepEqual([resizeWidth,resizeHeight],[819,1024]);
  assert.equal(phonePicture(2892,1,{near:false}).resizeHeight,1);
});

const shape=(n=6)=>{const g=new BufferGeometry();g.setAttribute('position',new BufferAttribute(Float32Array.from({length:n*3},(_,i)=>i),3));g.setIndex([0,1,2,3,4,5]);return g;};
test('a shape is let go once it is handed over, but not one that something still reads',()=>{
  const root=new Group(),gone=new Mesh(shape()),ceiling=new Mesh(shape()),lined=new Mesh(ceiling.geometry);ceiling.userData.region='ceiling 2';root.add(gone,ceiling,lined);
  letGoOfShapes(root,mesh=>/^ceiling/.test(mesh.userData.region??''));
  const {position}=gone.geometry.attributes;assert.equal(position.array.length,18,'not before the card has it');
  for(const mesh of root.children)mesh.geometry.attributes.position.onUploadCallback();
  assert.equal(position.array.length,0);assert.ok(position.array instanceof Float32Array);assert.equal(position.count,6);
  assert.equal(gone.geometry.index.array.length,6,'the mirror picks its triangles from these');assert.ok(gone.geometry.boundingSphere.radius>0&&gone.geometry.boundingBox);
  assert.equal(ceiling.geometry.attributes.position.array.length,18);
});
test('hair is let go and no longer tapped; where the beam of the medical bay goes over it, its place is kept',()=>{
  const heads=[false,true].map(scanned=>{
    const head=new Group(),skin=new Mesh(shape()),hair=new Mesh(shape());hair.geometry.setAttribute('normal',new BufferAttribute(new Float32Array(18),3));
    hair.name='Crew hair';skin.name='Milo scanned head';head.add(skin,hair);letGoOfHair(head,{scanned});
    for(const mesh of head.children)for(const attribute of Object.values(mesh.geometry.attributes))attribute.onUploadCallback();
    return{skin:skin.geometry.attributes,hair:hair.geometry.attributes,tapped:!Object.hasOwn(hair,'raycast')};
  });
  for(const {skin,hair}of heads){assert.equal(skin.position.array.length,18);assert.equal(hair.normal.array.length,0);}
  assert.deepEqual(heads.map(h=>h.hair.position.array.length),[0,18]);assert.deepEqual(heads.map(h=>h.tapped),[false,true]);
});
test('the tables of changing shapes go as soon as they are handed over',()=>{
  const was=Object.getOwnPropertyDescriptor(DataArrayTexture.prototype,'onUpdate');
  try{
    letGoOfTables();const table=new DataArrayTexture(new Float32Array(16),2,1,2);assert.equal(table.image.data.length,16);
    table.onUpdate(table);assert.equal(table.image.data,null);assert.deepEqual([table.image.width,table.image.depth],[2,2]);
    assert.equal(new Texture().onUpdate,null,'other pictures are left alone');
  }finally{if(was)Object.defineProperty(DataArrayTexture.prototype,'onUpdate',was);else delete DataArrayTexture.prototype.onUpdate;}
});

// A page's pictures, as far as they matter here.
function page(){
  const was=Object.fromEntries(['createImageBitmap','document','fetch'].map(k=>[k,globalThis[k]])),made=[];
  globalThis.createImageBitmap=async(from,options)=>{await null;const bitmap={from,options,open:true,width:options.resizeWidth??from.width,close(){this.open=false;}};made.push(bitmap);return bitmap;};
  globalThis.document={createElement:()=>({tagName:'CANVAS',width:0,height:0})};globalThis.fetch=async()=>({ok:false});
  const image=(width,height,tagName='IMG')=>({tagName,src:'https://ship/a.webp',naturalWidth:tagName==='IMG'?width:undefined,width,height,naturalHeight:tagName==='IMG'?height:undefined});
  const sent=[],view={phone:true,renderer:{initTexture(texture){sent.push([texture,texture.image.width,texture.image.open]);}}};
  return{made,sent,image,view,upload:(textures,more={})=>ObservationView.prototype.uploadTextures.call(view,textures,{nextFrame:async()=>{},...more}),end(){Object.assign(globalThis,was);for(const k in was)if(was[k]===undefined)delete globalThis[k];}};
}
test('on a phone pictures go over small, and the page closes its own once all who show it have it',async()=>{
  const p=page();
  try{
    const wall=new Texture(p.image(1024,1024)),face=new Texture(p.image(2048,2048)),twin=wall.clone(),screen=new Texture(p.image(800,400,'CANVAS'));
    await p.upload([wall,face,twin,screen],{near:new Set([face])});
    assert.deepEqual(p.sent.map(([,width,open])=>[width,open]),[[512,true],[1024,true],[512,true],[512,true]],'each is still open as it goes over');
    assert.equal(p.made.length,3,'one for the two that share it');assert.deepEqual(p.made.map(b=>b.open),[false,false,true],'what was painted here may be painted anew');
    await p.upload(new Set([wall,face]));assert.equal(p.sent.length,4,'and none goes over twice');
  }finally{p.end();}
});
test('two at a time never send a picture that is closed already; a plain list will do',async()=>{
  const p=page();
  try{
    const boots=[1,2,3,4].map(()=>new Texture(p.image(1024,1024)));
    await Promise.all([p.upload(boots),p.upload([...boots].reverse()),p.upload(new Set(boots),{near:new Set()})]);
    assert.equal(p.sent.length,4,'each goes over once, however many ask for it');for(const [,width,open]of p.sent)assert.ok(open&&width>=512);
  }finally{p.end();}
});
test('away from a phone pictures go over as they are and stay open',async()=>{
  const p=page();p.view.phone=false;
  try{await p.upload([new Texture(p.image(2048,1024))]);assert.equal(p.sent[0][1],2048);assert.equal(p.made[0].open,true);assert.ok(!('resizeWidth' in p.made[0].options));}finally{p.end();}
});

test('once the ship is together only the plates for later remain',async()=>{
  const {useCabinPlate}=await import('../src/obs/cabin-plate.js'),piece=()=>{const g=shape();for(const k of ['normal','uv','craftTint','craftSurface','craftNormal'])g.setAttribute(k,new BufferAttribute(new Float32Array(18),3));return{geometry:g,centre:[0,0,0],scale:1};};
  useCabinPlate('deck',{nodes:{ceil2:[piece()],edge1:[piece()]}},{});useCabinPlate('stairs',{nodes:{base:[piece()]}},{});useCabinPlate('fixtures',{nodes:{extinguisher:[piece()]}},{});useCabinPlate('wall',{nodes:{bay:[piece()]}},{});
  letGoOfPlates();
  assert.equal(cabinShapes('deck','ceil2').length,1,'the cables that come down are looked up there');assert.ok(cabinPlateReady('fixtures','extinguisher')&&cabinPlateReady('wall','bay'));
  assert.ok(!cabinPlateReady('deck','edge1')&&!cabinPlateReady('stairs','base'));
});
