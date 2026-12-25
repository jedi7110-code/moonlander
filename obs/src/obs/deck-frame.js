// What carries the three decks: riveted edge beams, ceilings with their services, the keel, the roof edge and the two
// great posts. Built in studies/deck-frame/build. Without its file the ship keeps the plain parts it had (industrial.js).
import * as THREE from 'three';
import {cabinPlate,cabinPlateReady,loadCabinPlate,useCabinPlate} from './cabin-plate.js';
import {blockType,createSignInk,createSignMesh} from './painted-signs.js';
import {addTankCaution} from './equipment-labels.js';
import wordmark from './tarairon-wordmark.js';

export const useDeckFrame=(data,maps)=>useCabinPlate('deck',data,maps);
export const deckFrameReady=()=>cabinPlateReady('deck');
export const loadDeckFrame=options=>loadCabinPlate('deck',options);
// The posts stand in front of the sloped window wall, so they are only there while that wall is taken away for the viewer.
export const CUTAWAY='cutaway';
const REGIONS=[['deck edges',['edge1','edge2','edge3','crown']],['ceiling 1',['ceil1']],['ceiling 2',['ceil2']],['ceiling 3',['ceil3']],['keel',['keel']],[CUTAWAY,['gables']]];
// (sides and girth of `vessel` in studies/deck-frame/build/frame.py; the stencil lies 4 mm off it, clear of the file's rounding)
export const SERVICE_TANKS=[[-10.6,2.6],[-6.7,2.8],[3.3,2.4],[7.45,2.5]],TANK_LINE={y:-.91,z:.74,sides:32,radius:.28};

const SHEET={width:2048,height:1024,cells:{
  wordmark:[0,0,1440,136],section:[0,150,1440,110],
  level1:[0,280,1000,190],level2:[1024,280,1000,190],level3:[0,480,1000,190],
  operations:[1024,480,1000,130],habitation:[0,690,1000,130],support:[1024,690,1000,130],
  medical:[0,840,640,130],eva:[660,840,760,130],step:[1440,840,600,130],
}};
function draw(cell,c,{wear}){
  const ink='#39382f',line=(key,text,size)=>cell(key,(w,h)=>{c.fillStyle=ink;c.font=blockType(size,900);c.fillText(text,w/2,h/2+5,w-16);wear(w,h,500,4);});
  if(typeof Path2D!=='undefined')cell('wordmark',(w,h)=>{
    c.fillStyle=ink;c.save();c.translate(12-5,8-625);
    for(const [,path]of wordmark.matchAll(/ d="([^"]+)"/g))c.fill(new Path2D(path));
    for(const [,points]of wordmark.matchAll(/ points="([^"]+)"/g))c.fill(new Path2D(`M${points.trim()}Z`));
    for(const [tag]of wordmark.matchAll(/<rect[^>]+>/g))c.fillRect(...['x','y','width','height'].map(name=>Number(tag.match(new RegExp(` ${name}="([^"]+)"`))?.[1]??0)));
    c.restore();wear(w,h,900,5);
  });
  line('section','HABITAT SECTION 02  /  CREW 2 + 1',78);
  for(const [key,digit]of [['level1','1'],['level2','2'],['level3','3']])cell(key,(w,h)=>{c.fillStyle=ink;c.font=blockType(150,900);c.fillText(`LEVEL ${digit}`,w/2,h/2+8);wear(w,h,900,5);});
  line('operations','OPERATIONS',118);line('habitation','HABITATION',118);line('support','LIFE SUPPORT',118);
  line('medical','MEDICAL',112);line('eva','EVA / AIRLOCK',104);line('step','NO STEP',104);
}
// [cell, x, y, z of the plate, width]
const DECK=3.392,FASCIA=2.826,MIDDLE=2.746,ROOF=2.616;
const SIGNS=[
  ['wordmark',-2.30,10.375,ROOF,2.55],['section',2.15,10.375,ROOF,2.35],
  ['level3',0,-.185,MIDDLE,1.02],['level2',0,DECK-.185,MIDDLE,1.02],['level1',0,2*DECK-.185,MIDDLE,1.02],
  ['support',-8.75,-.205,FASCIA,1.30],['step',2.05,-.205,FASCIA,.62],
  ['habitation',-6.80,DECK-.205,FASCIA,1.30],['step',7.75,DECK-.205,FASCIA,.62],
  ['operations',-7.05,2*DECK-.205,FASCIA,1.30],['medical',5.15,2*DECK-.205,FASCIA,.90],['eva',11.48,2*DECK-.205,FASCIA,1.00],
];
let ink=null;
export function createDeckFrame(m){
  if(!deckFrameReady())return null;
  const root=new THREE.Group();root.name='Deck frame';
  for(const [region,nodes]of REGIONS)root.add(cabinPlate('deck',nodes,region));
  ink??=createSignInk({name:'Deck frame / lettering',...SHEET,draw});
  root.add(createSignMesh(SIGNS.map(([key,x,y,z,width])=>({key,width,frame:new THREE.Matrix4().makeTranslation(x,y,z)})),{name:'Deck frame signs',...SHEET,ink}));
  // The tanks keep their caution stencil; its sheet follows the curve of the shell.
  for(const [x]of SERVICE_TANKS){const print=new THREE.Group();print.position.set(x,TANK_LINE.y,TANK_LINE.z);addTankCaution(print,m,{sides:TANK_LINE.sides,radius:TANK_LINE.radius+.004});root.add(print);}
  return root;
}
