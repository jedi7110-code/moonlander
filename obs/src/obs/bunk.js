// Milo's berth in the rear wall of the crew deck: a lined recess behind a rounded opening, the bed in it, drawers below.
// Built in studies/bunk-recess/build; without the file a plain recess of the same measures stands there.
import * as THREE from 'three';
import {box} from './materials.js';
import {cabinPlate,cabinPlateReady,cabinShapes,loadCabinPlate,useCabinPlate} from './cabin-plate.js';
import {lettered} from './furniture.js';
import {createBlanket,loadBlanket} from './berth-blanket.js';

export const useBerth=(data,maps)=>useCabinPlate('berth',data,maps);
export const berthReady=()=>cabinPlateReady('berth');
// (without its blanket the berth is still the built one)
export const loadBerth=options=>Promise.all([loadCabinPlate('berth',options),loadBlanket(options).catch(error=>console.warn(error))]);
// Metres from the deck and across the cabin; `x` is the middle of the opening.
// toe: the room for the feet under the drawers, half its width, its height and how far back it goes.
export const BERTH=Object.freeze({x:-4.65,width:2.10,sill:.59,lintel:1.68,face:-1.606,rear:-2.68,front:-1.558,halfLength:1.16,ceiling:1.76,toe:Object.freeze({half:.95,height:.128,rear:-2.418})});
// How bright the lamp over the bed burns: with nobody in it, with him awake in it, and while he sleeps.
export const BERTH_GLOW=Object.freeze({empty:.62,awake:1,night:.09});
const STRIP=new THREE.Color(1,.885,.66),DARK=new THREE.Color(.045,.040,.034);

const card=(key,x,y,z,width)=>[key,new THREE.Matrix4().makeTranslation(x,y,z+.0014),width];
const face=BERTH.face;
const LETTERS=[card('jarvis',-.52,1.711,face+.0365,.068),card('bedding',-.845,.407,face+.0165,.084),card('woollens',.245,.407,face+.0165,.084),
  card('berth',-.736,1.222,BERTH.rear+.0140,.036),card('night',-.692,1.222,BERTH.rear+.0140,.036)];

// The plain one: what the cabin shows when the built one is not there, and what the tests stand him in.
function plainBerth(m){
  const root=new THREE.Group(),{halfLength:x,rear,ceiling}=BERTH,deep=face-rear,mid=(face+rear)/2;
  box(root,m.enamel,0,(.36+ceiling)/2,rear-.02,2*x,ceiling-.36,.04).name='Berth rear wall';
  for(const side of [-1,1])box(root,m.enamel,side*(x+.02),(.36+ceiling)/2,mid,.04,ceiling-.36,deep).name='Berth end wall';
  box(root,m.enamel,0,ceiling+.02,mid,2*x+.08,.04,deep).name='Berth ceiling';
  box(root,m.cushion,0,.49,-2.152,2.22,.15,.97,.05).name='Berth mattress';
  box(root,m.olive,.45,.565,-2.152,1.32,.04,.94,.02).name='Berth blanket';
  box(root,m.cloth,-.855,.62,-2.15,.42,.11,.66,.05).name='Berth pillow';
  box(root,m.olive,0,.337,face-.01,2.22,.41,.05,.012).name='Berth drawers';
  box(root,m.dark,0,.5635,face-.01,1.85,.053,.096,.02).name='Berth sill';
  const {toe}=BERTH,under=(face+toe.rear)/2,far=face-toe.rear;
  box(root,m.dark,0,-.009,under,2*toe.half+.024,.012,far).name='Room for the feet';
  box(root,m.dark,0,toe.height+.009,under,2*toe.half+.024,.018,far).name='Room for the feet';
  box(root,m.dark,0,toe.height/2,toe.rear-.006,2*toe.half+.024,toe.height+.03,.012).name='Room for the feet';
  for(const side of [-1,1])box(root,m.dark,side*(1.11+toe.half)/2,.070,face-.01,1.11-toe.half,toe.height+.020,.05).name='Berth foot';
  for(const side of [-1,1])box(root,m.metal,side*1.09,1.12,face+.01,.08,1.12,.06,.02).name='Berth frame';
  box(root,m.metal,0,1.715,face+.01,2.26,.07,.06,.02).name='Berth frame';
  return root;
}

// The shell's wall is cut to the berth's own frame. Where the plain wall stands in for it, its opening is a plain square one.
function wallPlate(m){
  const hole=new THREE.Path(),x=1.09,top=1.70,r=.20,foot=BERTH.toe.half+.005,sill=.150;
  hole.moveTo(-foot,.002);hole.lineTo(-foot,sill);hole.lineTo(-x,sill);hole.lineTo(-x,top-r);hole.absarc(-x+r,top-r,r,Math.PI,Math.PI/2,true);hole.absarc(x-r,top-r,r,Math.PI/2,0,true);hole.lineTo(x,sill);hole.lineTo(foot,sill);hole.lineTo(foot,.002);
  // (open at the deck only as wide as the room for the feet)
  const outline=[new THREE.Vector2(-1.26,.002),...hole.getPoints(8),new THREE.Vector2(1.26,.002),new THREE.Vector2(1.26,1.86),new THREE.Vector2(-1.26,1.86)];
  const plate=new THREE.Mesh(new THREE.ExtrudeGeometry(new THREE.Shape(outline),{depth:.012,bevelEnabled:false}),m.enamel);plate.position.z=face-.022;plate.name='Berth wall plate';return plate;
}
export function createBunk(m,{wall=false}={}){
  const root=new THREE.Group(),fixed=berthReady()?cabinPlate('berth',['berth'],'berth',{castShadow:false}):plainBerth(m);root.name='Berth lamps';
  fixed.name='Berth in the wall';if(wall)fixed.add(wallPlate(m));
  if(berthReady()){const letters=lettered('berth',LETTERS);letters.userData.castShadow=false;fixed.add(letters);}
  const glass=new THREE.MeshBasicMaterial({name:'Berth lamp glass',color:0xffffff,toneMapped:false});
  const reading=glass.clone();reading.name='Berth reading lamp glass';
  for(const material of [glass,reading]){material.userData.cabinAlwaysPowered=true;material.userData.castShadow=false;material.userData.cabinNoOutline=true;}
  const lamp=(node,material)=>{for(const geometry of cabinShapes('berth',node)){const mesh=new THREE.Mesh(geometry,material);mesh.name=material.name;mesh.userData.castShadow=false;root.add(mesh);}};
  lamp('berthStrip',glass);lamp('berthBulb',reading);
  const blanket=berthReady()?createBlanket():null;if(blanket)root.add(blanket);
  // startup-lighting.js reads these: the light reaches everything that is inside the recess (berth-lighting.js).
  const power={value:BERTH_GLOW.empty},bedside={value:0},origin={value:new THREE.Vector3()};
  root.userData.berthLighting={power,bedside,origin};
  const bunk={root,fixed,blanket,glass,reading,power,bedside,origin};animateBunk(bunk,null);return bunk;
}
export function placeBunk(bunk,x,y){for(const part of [bunk.root,bunk.fixed])part.position.set(x,y,0);bunk.origin.value.set(x,y,0);}

export function animateBunk(bunk,pose){
  const {empty,awake,night}=BERTH_GLOW,lit=pose?THREE.MathUtils.lerp(empty,THREE.MathUtils.lerp(night,awake,THREE.MathUtils.clamp(pose.light??1,0,1)),pose.near??1):empty;
  const inside=pose?.occupied?1:0;
  bunk.blanket?.userData.setState(pose?.blanket??0);
  bunk.power.value=lit;bunk.bedside.value=inside*THREE.MathUtils.smoothstep(lit,.2,.9);
  bunk.glass.color.copy(DARK).lerp(STRIP,Math.min(1,Math.sqrt(lit)*1.02));
  bunk.reading.color.copy(DARK).lerp(STRIP,bunk.bedside.value);
}
