// Fittings of the single rooms, built in studies/rooms/build where they stand.
import * as THREE from 'three';
import {cabinPlate,cabinPlateReady,loadCabinPlate,useCabinPlate} from './cabin-plate.js';
import {blockType,createSignInk,createSignMesh} from './painted-signs.js';
import {box} from './materials.js';

export const useRoomPlates=(data,maps)=>useCabinPlate('rooms',data,maps);
export const roomPlatesReady=()=>cabinPlateReady('rooms');
export const loadRoomPlates=options=>loadCabinPlate('rooms',options);

// Centre of the lounge console's front, and its screens: x, y from there, width, height, depth of the glass, channel, pixels.
export const LOUNGE_CONSOLE={x:4.06,y:1.52,z:-1.335,screens:[[-.215,.225,.640,.392,.1265,3,768],[.445,.345,.250,.153,.0615,4,384],[.445,.110,.250,.153,.0615,5,384]]};
const SHEET={width:1024,height:512,cells:{title:[0,0,620,70],film:[640,0,180,180],mugs:[830,0,190,132],intercom:[0,80,380,46],breakers:[0,136,380,46],link:[0,192,300,46],camera:[310,192,300,46]}};
function draw(cell,c,{wear}){
  const line=(key,text,size,color='#d9d5c1')=>cell(key,(w,h)=>{c.fillStyle=color;c.font=blockType(size,800);c.fillText(text,w/2,h/2+2,w-6);wear(w,h,60,2);});
  const note=(key,lines,size,color)=>cell(key,(w,h)=>{c.fillStyle=color;c.font=`${size}px "Bradley Hand","Marker Felt","Comic Sans MS",cursive`;lines.forEach((text,i)=>c.fillText(text,w/2,h/2+(i-(lines.length-1)/2)*size*1.15,w-10));});
  line('title','HAB 2  /  COMMON ROOM TERMINAL',36,'#39382f');line('intercom','INTERCOM   1 OPS   3 GALLEY',24,'#39382f');line('breakers','A     B     C     D',24,'#39382f');line('link','HOME LINK',30,'#39382f');line('camera','OUTSIDE',30,'#39382f');
  note('film',['Fri: film!','Curtis','picks.','(sorry)'],38,'#2b2f2a');note('mugs',['volume = C','ask first','— M.'],36,'#23406a');
}
const SIGNS=[['title',-.215,.552,.0165,.46],['film',-.500,.469,.1665,.066],['mugs',.435,-.085,.0185,.100],['intercom',.505,-.292,.0165,.165],['breakers',-.480,-.372,.0165,.17],['link',.445,.466,.0165,.105],['camera',.445,-.004,.0165,.105]];
let ink=null;
// `screens`: the ship's ConsoleScreens, which redraw every picture once a second from the live state.
export function createLoungeConsole(m,screens,floor){
  if(!roomPlatesReady())return null;
  const {x,y,z,screens:tubes}=LOUNGE_CONSOLE,root=new THREE.Group(),front=new THREE.Group();root.name='Lounge wall console';
  root.add(cabinPlate('rooms',['loungeConsole'],'lounge'));front.position.set(x,floor+y,z);root.add(front);
  for(const [dx,dy,w,h,depth,channel,pixels]of tubes)screens.add(front,dx,dy,depth,w,h,channel,pixels);
  ink??=createSignInk({name:'Room fittings / lettering',...SHEET,draw});
  front.add(createSignMesh(SIGNS.map(([key,dx,dy,depth,width])=>({key,width,frame:new THREE.Matrix4().makeTranslation(dx,dy,depth)})),{name:'Lounge console lettering',...SHEET,ink}));
  for(const [dx,lamp]of [[-.485,m.green],[-.455,m.green],[-.425,m.amber]])box(front,lamp,dx,-.022,.0205,.012,.012,.010).name='Lounge console lamp';
  return root;
}
