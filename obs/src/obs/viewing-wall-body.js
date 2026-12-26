// The window wall of the characters' view as it is seen: hull ribs, plating, pressure windows, lamps, pipes, the duct
// over it. Built in studies/near-wall/build to the profile in viewing-wall-profile.js; without its file viewing-wall.js
// draws the plain wall.
import * as THREE from 'three';
import {cabinPlate,cabinPlateReady,loadCabinPlate,useCabinPlate} from './cabin-plate.js';
import {blockType,createSignInk,createSignMesh} from './painted-signs.js';
import {VIEWING_WALL as PROFILE,viewingWallPanelX} from './viewing-wall-profile.js';

export const useViewingWall=(data,maps)=>useCabinPlate('wall',data,maps);
export const loadViewingWall=options=>loadCabinPlate('wall',options);
export const viewingWallReady=()=>cabinPlateReady('wall');
const TURN=Math.PI;
// A piece of the wall, facing the room; the pressure hull behind it casts the shadow. Every copy lies elsewhere on the painted sheet, so no two bays carry the same marks.
export function wallPiece(name,x,floor,y=0,{region,shift=0,z=PROFILE.faceZ,castShadow=false}={}){
  const root=cabinPlate('wall',[name],region,{castShadow});root.name=`Window wall / ${name}`;
  if(shift)for(const mesh of root.children){
    const source=mesh.geometry,geometry=new THREE.BufferGeometry(),sheet=source.attributes.uv.clone();
    for(let i=0;i<sheet.count;i++)sheet.setX(i,sheet.getX(i)+shift);
    for(const [key,attribute]of Object.entries(source.attributes))geometry.setAttribute(key,key==='uv'?sheet:attribute);
    geometry.setIndex(source.index);mesh.geometry=geometry;
  }
  root.position.set(x,floor+y,z);root.rotation.y=TURN;return root;
}
// Three bays share a mesh: what lies outside the picture is skipped.
export const wallRegion=(floor,index)=>`window wall ${Math.round(floor*1000)} ${Math.floor((index+3)/3)}`;
// Where the lamp's glass lies in the upper slope, seen from the room.
const lean=Math.atan2(PROFILE.faceZ-PROFILE.edgeZ,PROFILE.top-PROFILE.shoulder);
export function lampFrame(x,floor){
  const back=new THREE.Matrix4().makeRotationY(TURN).setPosition(x,floor,PROFILE.faceZ);
  return back.multiply(new THREE.Matrix4().makeRotationX(lean).setPosition(0,(PROFILE.top+PROFILE.shoulder)/2,(PROFILE.faceZ-PROFILE.edgeZ)/2));
}

// ---- lettering: frame numbers on every bay, what the fittings are
const SHEET={width:1024,height:1024,cells:{}},FRAMES=22;
for(let i=0;i<FRAMES;i++)SHEET.cells[`frame${i}`]=[(i%4)*256,Math.floor(i/4)*84,250,80];
Object.assign(SHEET.cells,{wiring:[0,520,500,64],nav:[0,590,500,64],feed:[510,590,500,64],lines:[510,520,500,64]});
function draw(cell,c,{wear}){
  const line=(key,text,size,color,gone)=>cell(key,(w,h)=>{c.fillStyle=color;c.font=blockType(size,800);c.fillText(text,w/2,h/2+2,w-8);if(gone)wear(w,h,gone,3);});
  for(let i=0;i<FRAMES;i++)line(`frame${i}`,`FR ${String(i+1).padStart(2,'0')}`,72,'#30352f',60);
  line('wiring','WIRING  28 V',48,'#30352f',40);line('nav','AUX NAVIGATION',46,'#d9d5c1',20);line('feed','LOCAL   /   REMOTE',42,'#d9d5c1',20);line('lines','COOLANT  /  AIR',46,'#30352f',40);
}
let ink=null;
// signs: [cell, x, height over the deck, stand-off from the plate, width in metres], the deck's floor
export function wallLettering(signs){
  ink??=createSignInk({name:'Window wall / lettering',...SHEET,draw});
  const mesh=createSignMesh(signs.map(([key,x,y,off,width,floor])=>({key,width,frame:new THREE.Matrix4().makeRotationY(TURN).setPosition(x,floor+y,PROFILE.faceZ-off)})),{name:'Window wall lettering',...SHEET,ink});
  mesh.castShadow=false;return mesh;
}
// The lamps' slots in the service panel [x, y, height], and the monitor's picture: wall.py's SLOTS and monitor().
export const SERVICE_LAMPS=[-.042,.042].flatMap(x=>[[-.46,.13],[-.195,.30],[.195,.30],[.46,.13]].map(([y,h])=>[x-.375,y,h]));
export const SCREEN_PLACE={width:.611,height:.4175,at:[-.1305,.0262,.1335]};
export const KINDS=['wallPipework','wallHatch','wallWindow'];
// All of one deck between its two tower walls: bays firstIndex..lastIndex, `windowAt(index)` tells which are glazed.
export function wallDeck({floor,firstIndex,lastIndex,windowAt,lock=false}){
  const root=new THREE.Group(),signs=[];root.name='Window wall / deck';
  for(let i=firstIndex;i<=lastIndex;i++){
    const x=viewingWallPanelX(i),region=wallRegion(floor,i),kind=((i%3)+3)%3,shift=((i-firstIndex)*.137+floor*.071)%1;
    root.add(wallPiece(windowAt(i)?'wallWindow':kind===2?'wallHatch':KINDS[kind],x,floor,0,{region,shift}),wallPiece('wallRib',x-PROFILE.spacing/2,floor,0,{region,shift:shift*.61+.05}));
    signs.push([`frame${i-firstIndex}`,x+.52,2.255,.0012,.150,floor]);
  }
  const last=viewingWallPanelX(lastIndex)+PROFILE.spacing/2;
  root.add(wallPiece('wallRib',last,floor,0,{region:wallRegion(floor,lastIndex),shift:.31}));
  // (towards the reader's right lies the ship's left)
  root.add(wallPiece('wallEndLeft',viewingWallPanelX(firstIndex)-PROFILE.spacing/2,floor,0,{region:wallRegion(floor,firstIndex)}),wallPiece('wallEndRight',last,floor,0,{region:wallRegion(floor,lastIndex)}));
  root.add(wallPiece('wallPostLeft',viewingWallPanelX(firstIndex)-PROFILE.spacing/2,floor,0,{region:wallRegion(floor,firstIndex)}),wallPiece(lock?'wallPostLock':'wallPostRight',last,floor,0,{region:wallRegion(floor,lastIndex)}));
  root.add(wallLettering(signs));return root;
}
