// The ladder's shaft behind the rear wall: a cast doorway on each deck, the well with its rungs, the trunk over the roof.
// Built in studies/ladder-bay/build; its measures are those of ACCESS_LADDER in layout.js.
import * as THREE from 'three';
import {cabinPlate,cabinPlateReady,createOwnPlateMaterial,loadCabinPlate,useCabinPlate} from './cabin-plate.js';
import {ACCESS_LADDER,CABIN_FLOOR_Y,FLOORS} from './layout.js';
import {LADDER_LIGHT_LAYOUT} from './lighting.js';
import {blockType} from './painted-signs.js';

export const useLadderBay=(data,maps)=>useCabinPlate('ladder',data,maps);
export const ladderBayReady=()=>cabinPlateReady('ladder');
export const loadLadderBay=options=>loadCabinPlate('ladder',options);

// Over every doorway hangs a lamp on the inside. Baked plate knows no lamps of its own: this one washes the rungs.
const {firstY,spacing,count,sourceYOffset,sourceZ}=LADDER_LIGHT_LAYOUT;
function lamps(shader){
  shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 vBayAt;')
    .replace('#include <project_vertex>','#include <project_vertex>\nvBayAt=(modelMatrix*vec4(transformed,1.)).xyz;');
  shader.fragmentShader=shader.fragmentShader.replace('#include <common>','#include <common>\nvarying vec3 vBayAt;').replace('// A dim room with',`{
    float inside=smoothstep(${(ACCESS_LADDER.wellEdge+.12).toFixed(3)},${ACCESS_LADDER.wellEdge.toFixed(3)},vBayAt.z)*step(abs(vBayAt.x),.66)*step(vBayAt.y,10.4),sum=0.;
    for(int k=0;k<${count};k++){vec3 way=vec3(0.,${(firstY+sourceYOffset).toFixed(3)}+float(k)*${spacing.toFixed(3)},${sourceZ.toFixed(3)})-vBayAt;float far=length(way);way/=max(far,.001);sum+=max(0.,dot(plateUp,way)*.75+.25)/(far*far*.38+.55);}
    reflectedLight.indirectDiffuse+=material.diffuseColor*vec3(1.,.93,.80)*inside*min(1.1,sum*.82);
  }
  // A dim room with`);
}
// Where one is and which decks the ladder leads to, on a lit pane in the head of the frame.
const NAMES=['LIFE SUPPORT','HABITATION','OPERATIONS'],PANE={width:1.10,height:.161,y:2.312,z:-1.5355},SHEET={width:1024,height:150};
function paintSigns(){
  if(typeof document==='undefined')return null;
  const canvas=document.createElement('canvas');canvas.width=SHEET.width;canvas.height=SHEET.height*3;const c=canvas.getContext('2d');
  for(const [k,name]of NAMES.entries()){
    const h=SHEET.height,arrow=(x,s)=>{c.beginPath();for(const [i,[dx,dy]]of [[0,-40],[36,2],[14,2],[14,40],[-14,40],[-14,2],[-36,2]].entries())c[i?'lineTo':'moveTo'](x+dx,h/2+dy*s);c.closePath();c.fill();};
    c.save();c.translate(0,k*h);c.fillStyle='#e9dfc2';c.fillRect(0,0,SHEET.width,h);
    c.fillStyle='#23261f';c.textBaseline='middle';c.font=blockType(92,900);c.fillText('LEVEL '+FLOORS[2-k].name.match(/\d/)[0],34,h/2+5);c.font=blockType(46);c.fillText(name,440,h/2+4,330);
    c.fillStyle='#a43a28';c.beginPath();c.roundRect(796,16,200,h-32,10);c.fill();c.fillStyle='#f3ead2';
    if(k===0)arrow(896,1);else if(k===2)arrow(896,-1);else{arrow(850,1);arrow(942,-1);}
    c.restore();
  }
  const map=new THREE.CanvasTexture(canvas);map.colorSpace=THREE.SRGBColorSpace;map.anisotropy=8;map.name='Ladder signs';return map;
}
let surface=null,glow=null;
export function createLadderBay(){
  if(!surface){surface=createOwnPlateMaterial({also:lamps,key:'-ladder-bay-v1'});surface.name='Cabin plate / ladder bay';}
  if(!glow){
    // The same plain surface as the console screens: one of its own kind cost a tenth of the whole frame.
    glow=new THREE.MeshBasicMaterial({name:'Ladder sign',map:paintSigns(),color:new THREE.Color(.79,.80,.83),toneMapped:false});
    glow.userData.cabinAlwaysPowered=glow.userData.cabinKeepSurface=glow.userData.cabinNoOutline=true;
  }
  const root=cabinPlate('ladder',['bay1','bay2','bay3','well','trunk'],'ladder bay',{surface,castShadow:false});
  for(let k=0;k<3;k++){
    const plane=new THREE.PlaneGeometry(PANE.width,PANE.height),{uv}=plane.attributes;
    for(let i=0;i<uv.count;i++)uv.setY(i,1-(k+1-uv.getY(i))/3);
    const pane=new THREE.Mesh(plane,glow);pane.name='Ladder sign '+(k+1);pane.position.set(0,CABIN_FLOOR_Y[2-k]+PANE.y,PANE.z);pane.userData.castShadow=pane.castShadow=false;root.add(pane);
  }
  return root;
}
