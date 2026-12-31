// Name, numbers and warnings painted on the detailed craft: one drawn sheet, flat quads seated by the build.
import * as THREE from 'three';
import {EXTERIOR_MARKINGS,drawExteriorMarking} from './exterior-decals.js';
import wordmark from './tarairon-wordmark.js';
import {paintMashimoto} from './mashimoto-logo.js';

const WIDTH=2048,HEIGHT=1024,LIFT=.004;
// x, y, width, height on the sheet.
const cells={wordmark:[0,0,1440,136],maker:[1450,6,592,58],barramundi:[0,144,1130,140],number:[1150,144,480,140],'hab-1':[0,292,660,132],'hab-2':[680,292,660,132],'hab-3':[1360,292,660,132]};
Object.keys(EXTERIOR_MARKINGS).forEach((key,i)=>{cells[key]=[i%4*512,436+Math.floor(i/4)*192,512,192];});

function sheet(){
  if(typeof document==='undefined')return null;
  const canvas=document.createElement('canvas');canvas.width=WIDTH;canvas.height=HEIGHT;const c=canvas.getContext('2d');
  c.fillStyle='#35372f';
  c.save();c.translate(12-5,8-625);for(const [,path]of wordmark.matchAll(/ d="([^"]+)"/g))c.fill(new Path2D(path));
  for(const [,points]of wordmark.matchAll(/ points="([^"]+)"/g))c.fill(new Path2D(`M${points.trim()}Z`));
  for(const [tag]of wordmark.matchAll(/<rect[^>]+>/g))c.fillRect(...['x','y','width','height'].map(name=>Number(tag.match(new RegExp(` ${name}="([^"]+)"`))?.[1]??0)));c.restore();
  c.textAlign='center';c.textBaseline='middle';
  for(const [key,text,size]of [['barramundi','BARRAMUNDI',128],['number','T / 03',128],['hab-1','HAB / 01',122],['hab-2','HAB / 02',122],['hab-3','HAB / 03',122]]){
    const [x,y,w,h]=cells[key];c.font=`700 ${size}px "Helvetica Neue",Arial,sans-serif`;c.fillText(text,x+w/2,y+h/2+6,w-24);
  }
  // Years of dust have taken some of the paint.
  let seed=4127;const random=()=>{seed=(Math.imul(1664525,seed)+1013904223)>>>0;return seed/4294967296;};
  c.globalCompositeOperation='destination-out';
  for(let i=0;i<2600;i++){const r=.6+random()**5*7;c.globalAlpha=.35+random()*.65;c.beginPath();c.ellipse(random()*WIDTH,random()*430,r*(1+random()*2.4),r,random()*.5-.25,0,Math.PI*2);c.fill();}
  c.globalAlpha=1;c.globalCompositeOperation='source-over';
  // The yard's name is finer: chips as large as those above would turn an O into a G.
  const [mx,my,mw,mh]=cells.maker;c.clearRect(mx,my,mw,mh);c.save();c.beginPath();c.rect(mx,my,mw,mh);c.clip();c.translate(mx,my);paintMashimoto(c,mw,mh,'word',{ink:'#35372f'});
  c.globalCompositeOperation='destination-out';for(let i=0;i<150;i++){const r=.5+random()**4*2.1;c.globalAlpha=.35+random()*.6;c.beginPath();c.ellipse(random()*mw,random()*mh,r*(1+random()*1.6),r,random()*.5-.25,0,Math.PI*2);c.fill();}c.restore();
  for(const key of Object.keys(EXTERIOR_MARKINGS))drawExteriorMarking(c,key,cells[key][0],cells[key][1]);
  const map=new THREE.CanvasTexture(canvas);map.colorSpace=THREE.SRGBColorSpace;map.anisotropy=8;map.name='Craft / painted name, numbers and warnings';return map;
}
export function createCraftInk(){
  const ink=new THREE.MeshStandardMaterial({name:'Craft / lettering',map:sheet(),transparent:true,roughness:.82,metalness:0,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2});
  return ink;
}
// The yard that built her signs under her number: the same place, so much lower.
export const MAKER={width:3.2,drop:.74};
export function craftMarks(marks,on,ink,{section=1}={}){
  const list=marks.filter(mark=>mark.on===on).flatMap(mark=>mark.key==='number'?[mark,{...mark,key:'maker',...MAKER}]:[mark]);if(!list.length)return null;
  const position=[],normal=[],uv=[],index=[];
  for(const {key,at,width,drop=0}of list){
    const [x,y,w,h]=cells[key==='hab'?`hab-${section}`:key],height=width*h/w,start=position.length/3;
    for(const [sx,sy]of [[-1,-1],[1,-1],[1,1],[-1,1]]){
      const px=sx*width/2,py=sy*height/2-drop;
      for(let row=0;row<3;row++)position.push(at[row*4]*px+at[row*4+1]*py+at[row*4+2]*LIFT+at[row*4+3]);
      normal.push(at[2],at[6],at[10]);uv.push((x+(sx+1)/2*w)/WIDTH,1-(y+(1-sy)/2*h)/HEIGHT);
    }
    index.push(start,start+1,start+2,start,start+2,start+3);
  }
  const geometry=new THREE.BufferGeometry(),set=(name,array,size)=>geometry.setAttribute(name,new THREE.Float32BufferAttribute(array,size));
  set('position',position,3);set('normal',normal,3);set('uv',uv,2);geometry.setIndex(index);
  const mesh=new THREE.Mesh(geometry,ink);mesh.name='Craft lettering / '+on;mesh.receiveShadow=true;mesh.raycast=()=>{};mesh.userData.craftBody=true;mesh.userData.craftOwned=true;return mesh;
}
