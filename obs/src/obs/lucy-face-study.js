// Workbench: Lucy's face before and after studies/lucy-ginger/face.py, side by side. Both models lie outside git.
// ?sheet draws the views named in VIEWS once, for a still: ?sheet=正面,斜め&who=new
import * as THREE from 'three';
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js';
import {loadGingerLucy,createGingerLucy} from './lucy-ginger-body.js';
import {shutEyes,layEars} from './lucy-ginger-shapes.js';
import {TONE} from './lucy-ginger.js';

const files=import.meta.glob('../../studies/lucy/local/{third,mixed}/*',{query:'?url',import:'default',eager:true}),at=(set,name)=>files[`../../studies/lucy/local/${set}/lucy-mixed-${name}`];
const $=s=>document.querySelector(s),query=new URLSearchParams(location.search),canvas=$('#scene');
const renderer=new THREE.WebGLRenderer({canvas,antialias:true,preserveDrawingBuffer:true});renderer.setPixelRatio(query.has('sheet')?1:Math.min(devicePixelRatio,2));
renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.autoClear=false;
const scene=new THREE.Scene();scene.background=new THREE.Color('#111315');scene.environment=new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(renderer),.04).texture;
const lamp=(colour,power,x,y,z)=>{const l=new THREE.SpotLight(colour,power,0,.5,.8,2);l.position.set(x,y,z);l.target.position.set(0,.25,.1);l.castShadow=true;l.shadow.mapSize.set(2048,2048);l.shadow.bias=-.0002;l.shadow.normalBias=.003;l.shadow.radius=4;l.shadow.camera.near=.5;l.shadow.camera.far=7;scene.add(l,l.target);};
lamp('#fff0dd',22,-1.0,1.7,2.4);lamp('#dfe8ff',7,1.6,1.0,2.0);
// Degrees round her and up, and how high the picture is in metres.
const VIEWS={正面:[0,4,.20],斜め:[38,6,.20],横顔:[90,2,.20],見上げ:[25,-22,.20],見下ろし:[30,38,.22],閉じた目:[20,6,.20,'Blink'],伏せた耳:[20,6,.20,'Ears'],近く:[12,4,.11],体:[50,12,.52],前足:[40,14,.12,'Paws'],手:[10,22,.07,'Paw']};
let PAW={x:.03,z:.05};
const camera=new THREE.PerspectiveCamera(12,1,.05,20),middle=new THREE.Vector3(),way=new THREE.Vector3();
try{
  const cats=await Promise.all(['third','mixed'].map(async set=>{
    const parts=await Promise.all(['body','head'].map(n=>loadGingerLucy({body:at(set,n+'.bin'),coat:at(set,n+'-coat.webp'),anisotropy:8}))),cat=createGingerLucy(parts,{tone:TONE});
    const ears=layEars(cat,cat.face);cat.addShapes({Blink:[null,shutEyes(cat,cat.face)],Ears:Object.assign([null,ears.skin],{tufts:ears.tufts})});scene.add(cat.root);return cat;
  }));
  const draw=(cat,view,x,y,w,h)=>{
    const [round,up,high,shape]=typeof view==='string'?VIEWS[view]:view;cats.forEach(c=>{c.root.visible=c===cat;});cat.setLids(shape==='Blink'?1:0);cat.setShape('Ears',shape==='Ears'?1:0);
    middle.set(0,.252-cat.floor,.115);if(high>.4)middle.set(0,.20,0);if(shape==='Paws')middle.set(0,.030,.045);if(shape==='Paw')middle.set(PAW.x,.022,PAW.z+.006);const a=round*Math.PI/180,b=up*Math.PI/180,far=high/2/Math.tan(6*Math.PI/180);
    camera.position.copy(middle).add(way.set(Math.sin(a)*Math.cos(b),Math.sin(b),Math.cos(a)*Math.cos(b)).multiplyScalar(far));camera.lookAt(middle);camera.aspect=w/h;camera.updateProjectionMatrix();
    renderer.setViewport(x,y,w,h);renderer.setScissor(x,y,w,h);renderer.setScissorTest(true);renderer.clear();renderer.render(scene,camera);
  };
  cats[1].root.updateMatrixWorld(true);PAW=(cats[1].rig?.bones??cats[1].bones).paw3_L.getWorldPosition(new THREE.Vector3());
  const size=()=>{renderer.setSize(innerWidth,innerHeight,false);};size();
  if(query.has('sheet')){
    const views=(query.get('sheet')||Object.keys(VIEWS).join()).split(','),who={new:[1],old:[0]}[query.get('who')]??[0,1],w=innerWidth/views.length,h=innerHeight/who.length;
    who.forEach((c,row)=>views.forEach((v,i)=>draw(cats[c],/^-?\d/.test(v)?v.split('/').map(n=>isNaN(n)?n:+n):v,i*w,innerHeight-(row+1)*h,w,h)));$('header').remove();$('nav').remove();
  }else{
    let view=[...VIEWS.斜め],due=true;
    for(const name in VIEWS){const b=document.createElement('button');b.textContent=name;b.onclick=()=>{view=[...VIEWS[name]];due=true;};$('nav').append(b);}
    canvas.onpointerdown=e=>canvas.setPointerCapture(e.pointerId);canvas.onpointermove=e=>{if(e.buttons){view[0]-=e.movementX*.4;view[1]=Math.max(-60,Math.min(80,view[1]+e.movementY*.4));due=true;}};
    canvas.onwheel=e=>{view[2]=Math.max(.06,Math.min(.8,view[2]*Math.exp(e.deltaY*.001)));due=true;};addEventListener('resize',()=>{size();due=true;});
    const frame=()=>{requestAnimationFrame(frame);if(!due)return;due=false;cats.forEach((c,i)=>draw(c,view,i*innerWidth/2,0,innerWidth/2,innerHeight));};frame();
    $('#status').textContent='ドラッグで回す、ホイールで寄る。下のボタンで向きと表情を選ぶ。';
  }
  window.faces={cats,draw,renderer};document.documentElement.dataset.ready='1';
}catch(error){$('#status')&&($('#status').textContent='読み込めませんでした: '+error.message);document.documentElement.dataset.ready='error';console.error(error);}
