// The EVA ready room as it is seen: lining, window, plant, bench and the heavy outer door, built in studies/ready-room/build
// to the measures of eva-ready-room.js, and what is written on them. Without its file the plain room there stays.
import * as THREE from 'three';
import {cabinPlate,cabinPlateReady,createOwnPlateMaterial,loadCabinPlate,useCabinPlate} from './cabin-plate.js';
import {blockType,createSignInk,createSignMesh} from './painted-signs.js';

export const useReadyRoomBody=(data,maps)=>useCabinPlate('ready',data,maps);
export const readyRoomBodyReady=()=>cabinPlateReady('ready');
export const loadReadyRoomBody=options=>loadCabinPlate('ready',options);
// The two work lights, above the room's floor. The ship's own lamps hang ten metres away; these two reach only this
// room's plate, worked out in its shader, so no other surface pays for them. The floor throws a little back at the ceiling.
export const READY_LAMPS={x:[14.02,16.70],y:3.012,z:.37};
const lampLight=floor=>shader=>{
  const {x,y,z}=READY_LAMPS,lamp=at=>`readyLamp(vec3(${at.toFixed(3)},${(floor+y).toFixed(3)},${z.toFixed(3)}),plateUp)`;
  shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 vReadyAt;').replace('#include <project_vertex>','#include <project_vertex>\nvReadyAt=(modelMatrix*vec4(transformed,1.)).xyz;');
  shader.fragmentShader=shader.fragmentShader.replace('#include <common>',`#include <common>
    varying vec3 vReadyAt;
    float readyLamp(vec3 lamp,vec3 up){vec3 way=lamp-vReadyAt;float far=length(way);way/=max(far,.001);return 2.7*smoothstep(-.02,.45,way.y)*max(0.,dot(up,way)*.85+.15)/(far*far+.7);}`)
    .replace('// A dim room with',`reflectedLight.indirectDiffuse+=material.diffuseColor*vec3(1.,.985,.95)*(min(.36,${x.map(lamp).join('+')})+.105*max(0.,-plateUp.y)+.035);
  // A dim room with`);
};
let surface=null;
function plate(floor){
  if(surface?.userData.floor!==floor){surface=createOwnPlateMaterial({also:lampLight(floor),key:`-ready-${floor}`});surface.name='Cabin plate / ready room';surface.userData.floor=floor;}
  return surface;
}
export const readyRoomBody=floor=>cabinPlate('ready',['readyRoom'],'ready room',{surface:plate(floor)});
export const readyRoomDoor=floor=>cabinPlate('ready',['hatchLeaf'],undefined,{surface:plate(floor)});

const INK='#30352f',CREAM='#d9d5c1',RED='#a43a28',BLUE='#23406a',YELLOW='#c39a35';
const SHEET={width:2048,height:1024,cells:{
  door:[0,0,1200,110],vacuum:[0,120,840,190],equal:[860,120,560,60],tethers:[860,190,420,60],dust:[1300,190,420,60],crossover:[860,260,420,50],
  o2:[1220,0,200,100],n2:[1430,0,200,100],cabin:[1640,0,130,40],lock:[1780,0,130,40],space:[1920,0,120,40],bleed:[1640,50,130,40],in:[1780,50,90,40],out:[1880,50,90,40],seal:[1300,260,420,50],
  list:[0,330,430,590],cat:[450,330,480,370],tally:[950,330,760,330],clear:[450,720,900,90],
}};
function draw(cell,c,{wear,random}){
  const hand=size=>`${size}px "Bradley Hand","Marker Felt","Comic Sans MS",cursive`;
  const line=(key,text,size,color=INK,gone=80)=>cell(key,(w,h)=>{c.fillStyle=color;c.font=blockType(size,800);c.fillText(text,w/2,h/2+2,w-8);if(gone)wear(w,h,gone,3);});
  line('door','OUTER DOOR',104,'#4d5e50',620);line('equal','EQUALISE  /  LOCK 01',44);line('tethers','TETHERS',46,CREAM,120);line('dust','SUIT DUST',46,INK,90);line('crossover','CROSSOVER  01',38);line('seal','SEALED        OPEN',34);
  line('o2','O₂',88,INK,160);line('n2','N₂',88,CREAM,160);line('cabin','CABIN',30,INK,10);line('lock','LOCK',30,INK,10);line('space','SPACE',30,INK,10);line('bleed','BLEED',30,INK,10);line('in','IN',30,INK,10);line('out','OUT',30,INK,10);
  line('clear','STAND ON THE GRILLE  /  BRUSH DOWN',52,CREAM,420);
  cell('vacuum',(w,h)=>{
    c.fillStyle=YELLOW;c.beginPath();c.roundRect(3,3,w-6,h-6,14);c.fill();c.fillStyle=INK;c.beginPath();c.roundRect(16,16,150,h-32,8);c.fill();
    c.strokeStyle=YELLOW;c.lineWidth=11;c.beginPath();c.moveTo(91,46);c.lineTo(141,140);c.lineTo(41,140);c.closePath();c.stroke();c.fillStyle=YELLOW;c.font=blockType(62,900);c.fillText('!',91,113);
    c.textAlign='left';c.fillStyle=INK;c.font=blockType(60,900);c.fillText('VACUUM BEYOND',194,66,w-214);c.font=blockType(40,700);c.fillText('Gauge LOCK must read SPACE',194,130,w-214);wear(w,h,300,4);
  });
  cell('list',(w,h)=>{
    c.fillStyle='#22282a';c.font=blockType(38,900);c.fillText('BEFORE YOU GO OUT',w/2,42,w-30);c.fillRect(24,72,w-48,3);c.textAlign='left';
    ['Boots, both','Gloves, wrist ring','Helmet, hear the click','Air on, 2 bottles','Tether ON','Buddy check','Curtis knows'].forEach((text,i)=>{const y=112+i*62;
      c.strokeStyle='#4a4f4a';c.lineWidth=3;c.strokeRect(26,y-17,32,32);c.fillStyle='#22282a';c.font='600 30px "Courier New",Courier,monospace';c.fillText(text,74,y+1,w-90);
      if(i<6){c.strokeStyle=BLUE;c.lineWidth=6;c.beginPath();c.moveTo(29+random()*4,y-2);c.lineTo(42,y+12);c.lineTo(68,y-26+random()*8);c.stroke();}});
    c.fillStyle=BLUE;c.font=hand(31);c.fillText('Lucy is NOT a buddy.  M.',28,h-32,w-44);
  });
  cell('cat',(w,h)=>{
    c.fillStyle=RED;c.font=blockType(62,900);c.fillText('NO CAT',w/2,50);c.font=blockType(38,900);c.fillText('PAST THIS DOOR',w/2,104);
    c.strokeStyle=c.fillStyle='#2b2f2a';c.lineWidth=7;c.beginPath();c.ellipse(w/2,262,64,46,0,0,7);c.stroke();c.beginPath();c.arc(w/2,196,34,0,7);c.stroke();
    for(const s of [-1,1]){c.beginPath();c.moveTo(w/2+s*30,182);c.lineTo(w/2+s*26,146);c.lineTo(w/2+s*7,166);c.stroke();}
    c.strokeStyle=RED;c.lineWidth=11;c.beginPath();c.arc(w/2,232,104,0,7);c.stroke();c.beginPath();c.moveTo(w/2-74,158);c.lineTo(w/2+74,306);c.stroke();
    c.fillStyle=BLUE;c.font=hand(31);c.fillText('she has tried',w/2+142,338,170);
  });
  cell('tally',(w,h)=>{
    c.textAlign='left';const row=(name,count,y)=>{c.fillStyle=c.strokeStyle='#3c4038';c.font=blockType(46,900);c.fillText(name,14,y,190);c.lineWidth=8;for(let i=0;i<count;i++){const g=Math.floor(i/5),x=220+g*112+(i%5)*19;c.beginPath();if(i%5<4){c.moveTo(x+random()*4,y-32);c.lineTo(x+random()*6-3,y+30);}else{c.moveTo(x-90,y+22);c.lineTo(x+4,y-26);}c.stroke();}};
    c.fillStyle='#3c4038';c.font=blockType(38,900);c.fillText('OUTSIDE',14,34);row('MILO',19,120);row('CURTIS',23,214);row('3817',4,300);wear(w,h,260,3);
  });
}
const at=(x,y,z,turn=0,lean=0,tilt=0)=>new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(lean,turn,tilt,'YXZ')).setPosition(x,y,z);
let ink=null;
const sheet=()=>ink??=createSignInk({name:'Ready room / lettering',...SHEET,draw});
// `y`: the room's floor. Rear wall z=-1.62, end wall x=17.5 (its letters face left), the two slopes by their own angles.
export function readyRoomLettering(y){
  const wall=(key,x,h,off,width)=>({key,width,frame:at(x,y+h,-1.62+off)});
  const end=(key,z,h,off,width,tilt=0)=>({key,width,frame:at(17.5-off,y+h,z,-Math.PI/2,0,tilt)});
  const high=(key,x,s,off,width)=>{const n=[-.6321,.7749];return{key,width,frame:at(x,y+2.4+.7749*s+n[0]*off,-1.62+.6321*s+n[1]*off,0,Math.atan2(.6321,.7749))};};
  const mesh=createSignMesh([
    wall('equal',13.722,1.766,.1090,.270),wall('cabin',13.564,1.822,.1165,.058),wall('lock',13.722,1.822,.1165,.052),wall('space',13.880,1.822,.1165,.052),
    wall('bleed',13.532,1.355,.1100,.072),wall('out',13.912,1.355,.1100,.048),
    wall('tethers',17.0,2.205,.0005,.250),
    high('crossover',15.3425,.130,.0005,.250),
    end('door',-.500,2.310,.0005,.600),end('vacuum',-.555,1.945,.0005,.400),end('list',-.555,1.542,.0094,.205),end('cat',-.560,1.265,.0018,.143,3*Math.PI/180),
    end('tally',2.120,2.420,.0005,.520),end('dust',2.210,1.092,.1565,.140),
  ],{name:'Ready room lettering',...SHEET,ink:sheet()});
  mesh.castShadow=false;return mesh;
}
