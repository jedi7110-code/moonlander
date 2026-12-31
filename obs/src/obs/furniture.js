// Furniture with its colour, wear and shade baked in, built in studies/rooms/build, and what is written on it.
// Each piece stands in for a plain one of the same measures; without the file the plain ones stay (see ship.js).
import * as THREE from 'three';
import {cabinPlate,cabinPlateReady} from './cabin-plate.js';
import {blockType,createSignInk,createSignMesh} from './painted-signs.js';
import {paintMashimoto} from './mashimoto-logo.js';

const INK='#30352f',CREAM='#d9d5c1',TEAL='#2c5a55',RED='#a43a28',GLOW='#9fd8bd';
const SHEET={width:2048,height:1280,cells:{}};
// key: [text, font size, colour, cell width, cell height, how much of the paint has gone]
const LINES={
  shower:['SHOWER',150,'#4a544f',660,170,500],wc:['WC',150,'#4a544f',300,170,300],
  supply:['SUPPLY HATCH',104,INK,860,120,420],sealed:['KEEP SHUT UNDER WAY',46,CREAM,560,60,160],
  aid:['FIRST AID',72,TEAL,420,90,160],scan:['AUTO SCAN',52,INK,330,66,90],diagnostic:['MED-02  /  DIAGNOSTIC',40,INK,520,52,90],
  skid:['LOOP 02     STAND CLEAR OF THE COUPLING',50,CREAM,1130,64,420],
  waste:['WASTE',60,CREAM,270,70,60],burns:['INCINERATOR   850 °C',30,CREAM,360,40,40],
  pilot1:['PILOT 1',62,INK,270,70,60],pilot2:['PILOT 2',62,INK,270,70,60],pilot3:['PILOT 3',62,INK,270,70,60],erg:['ERG 01',62,GLOW,240,70,0],
  capacity:['500 kg',88,INK,330,100,120],hoist:['CARGO HOIST  LEVEL 3',34,INK,420,44,60],
  bus:['AUX BUS',46,INK,300,58,40],door:['DOOR SERVICE',44,INK,340,58,40],dimmer:['SICK BAY LIGHTS',42,INK,370,58,40],cabinCall:['CABIN  CREW 01',42,INK,360,58,40],pumps:['LOOP PUMPS',44,INK,320,58,40],cargo:['CARGO HANDLING',42,INK,370,58,40],
  open:['OPEN',56,INK,200,64,0],shut:['SHUT',56,INK,200,64,0],run:['RUN',40,INK,130,48,0],stop:['STOP',40,INK,130,48,0],callCrew:['CALL',36,INK,120,44,0],quiet:['QUIET',36,INK,130,44,0],table:['TABLE',38,INK,150,46,0],hatch:['HATCH',38,INK,150,46,0],lights:['LIGHTS',38,INK,160,46,0],reel:['HOIST',38,INK,150,46,0],
  states:['LOCKED     POWER     FAULT',34,INK,520,44,20],bed:['BED',34,INK,90,40,10],ward:['WARD',34,INK,120,40,10],berth:['BERTH',34,INK,130,40,10],desk:['DESK',34,INK,110,40,10],night:['NIGHT',34,INK,130,40,10],volume:['VOLUME',40,INK,190,48,20],loopA:['LOOP A',34,INK,150,40,10],loopB:['LOOP B',34,INK,150,40,10],heat:['HEAT      BYPASS',34,INK,330,40,20],flood:['FLOOD LAMP',40,INK,270,48,20],
  ...Object.fromEntries([1,2,3,4,5,6,7,8].map(n=>[`b${n}`,[`B${n}`,34,INK,60,40,0]])),
  parts:['SERVICE PARTS',52,INK,460,64,70],lines:['SERVICE 03',46,INK,320,58,50],lineAir:['AIR',30,INK,100,40,10],lineWater:['WATER',30,INK,130,40,10],lineBack:['RETURN',30,INK,140,40,10],
  isolator:['ISOLATOR',34,INK,220,42,20],feed:['28 V  DISTRIBUTION',52,INK,520,64,80],
  water:['DRINKING WATER',42,GLOW,400,54,0],degrees:['21 °C',64,GLOW,200,76,0],cold:['COLD',34,INK,110,44,20],hot:['HOT',34,RED,110,44,20],
  oven:['OVEN     21°     OFF',38,GLOW,470,50,0],
  o2:['O₂',30,INK,80,40,10],air:['AIR',30,INK,80,40,10],n2o:['N₂O',30,INK,80,40,10],n2:['N₂',30,INK,80,40,10],vac:['VAC',30,INK,80,40,10],
};
// Cards in holders: typed, one line or two.
const CARDS={
  filters:['FILTERS'],seals:['SEALS'],fasteners:['FASTENERS'],stores:['DRY STORES','SP-031'],
  jarvis:['M. JARVIS','CREW 01'],curtis:['CURTIS','CREW 02'],games:['GAMES','+ FILMS'],glass:['CUPS','PLATES'],cups:['CUPS','TRAYS'],splints:['SPLINTS','BURNS'],
  flight:['01  FLIGHT'],cabin:['02  CABIN'],power:['03  POWER'],bedding:['BEDDING'],woollens:['WOOLLENS'],
  rice:['RICE  PASTA'],tins:['TINS'],milk:['MILK  EGGS'],spice:['SPICES  TEA'],chill:['COLD   4 °C'],cart1:['CART 1'],cart2:['CART 2'],knives:['KNIVES'],cloths:['CLOTHS'],drain:['DRAIN'],
};
const NOTES={loop:['LOOP 02','COOLANT','240 kPa max','4 °C  out','19 °C  back'],call:['ring','home','Sun!'],list:['□ trim','□ filters','☑ tea']};
let x=0,y=0,row=0;
const place=(key,w,h)=>{if(SHEET.cells[key])throw Error(`Two letterings are called ${key}`);if(x+w>SHEET.width){x=0;y+=row+4;row=0;}SHEET.cells[key]=[x,y,w,h];x+=w+4;row=Math.max(row,h);};
for(const [key,[,,,w,h]]of Object.entries(LINES))place(key,w,h);
for(const key of Object.keys(CARDS))place(key,200,90);
place('loop',330,215);place('call',120,120);place('list',110,150);place('maker',620,110);

function draw(cell,c,{wear}){
  for(const [key,[text,size,color,,,gone]]of Object.entries(LINES))cell(key,(w,h)=>{c.fillStyle=color;c.font=blockType(size,800);c.fillText(text,w/2,h/2+2,w-6);if(gone)wear(w,h,gone,3);});
  for(const [key,lines]of Object.entries(CARDS))cell(key,(w,h)=>{c.fillStyle='#23292b';lines.forEach((text,i)=>{c.font=`${lines.length>1?(i?600:700):700} ${lines.length>1?34:36}px "Courier New",Courier,monospace`;c.fillText(text,w/2,h/2+(i-(lines.length-1)/2)*38,w-10);});});
  cell('loop',(w,h)=>{c.textAlign='left';NOTES.loop.forEach((text,i)=>{c.fillStyle=i===0?RED:INK;c.font=blockType(i===0?62:i===1?40:26,i<2?900:700);c.fillText(text,12,[36,86,130,160,190][i],w-20);});wear(w,h,120,2);});
  for(const key of ['call','list'])cell(key,(w,h)=>{c.textAlign='left';c.fillStyle='#23406a';NOTES[key].forEach((text,i)=>{c.font='30px "Bradley Hand","Marker Felt","Comic Sans MS",cursive';c.fillText(text,8,26+i*36,w-12);});});
  cell('maker',(w,h)=>{paintMashimoto(c,w-8,h-4,'plate',{ink:'#1b201e'});wear(w,h,30,2);});
}
let ink=null;
export function furnitureInk(){return ink??=createSignInk({name:'Furniture / lettering',...SHEET,draw});}
const at=(px,py,pz,turn=0,tilt=0)=>new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(0,turn,tilt)).setPosition(px,py,pz);

const HAB=3.392,OPS=6.784,CARD=.074;
// Where each piece is lettered: [cell, frame, width in metres], in the piece's own frame.
const card=(key,px,py,pz,width=CARD)=>[key,at(px,py,pz+.0014),width];
const LETTERS={
  lockerHab:[card('curtis',1.729,HAB+2.045,-.702),card('jarvis',2.471,HAB+2.045,-.702)],
  lockerLounge:[card('games',11.227,HAB+2.085,-.672),card('glass',11.873,HAB+2.085,-.672)],
  waterStation:[['water',at(-3.875,1.905,-.6095),.200],['degrees',at(-3.665,1.905,-.6095),.115],['cold',at(-3.934,1.648,-.735),.060],['hot',at(-3.634,1.648,-.735),.060],card('cups',-4.069,.865,-.592),['maker',at(-3.324,.150,-.5860),.190]],
  medCabinet:[['aid',at(1.838,OPS+1.475,-.3195),.300],card('splints',2.462,OPS+.835,-.320)],
  medWall:[['scan',at(6.14,OPS+1.760,-1.278),.230],['diagnostic',at(4.542,OPS+2.225,-.718),.215],...['o2','air','n2o','n2','vac'].map((key,i)=>[key,at(3.80+i*.22,OPS+1.092,-1.412),.050])],
  coolant:[['loop',at(5.65,.198,-.42,20*Math.PI/180).multiply(new THREE.Matrix4().makeTranslation(0,.905,.5205)),.325],['skid',at(5.62,.130,.4705),1.50]],
  hoist:[['capacity',at(0,2.706,.1275),.105],['hoist',at(0,2.668,.1275),.140]],
  partsRack:['filters','seals','fasteners'].map((key,k)=>card(key,(k-1)*.390,-.080,.1180,.116)),
  partsDoor:[['parts',at(-.330,.160,.1087),.200],card('stores',.250,-.150,.1060,.104)],
  partsManifold:[['lines',at(-.400,-.205,.1387),.150],['lineAir',at(-.480,.164,.0427),.046],['lineWater',at(-.480,.044,.0427),.056],['lineBack',at(-.480,-.074,.0427),.060]],
  supplyHatch:[['supply',at(9.02,2.332,-1.393),1.02]],
  supplyDoor:[['sealed',at(.85,.735,.024),.56]],
  incineratorDoor:[['waste',at(-.115,.418,.017),.190],['burns',at(-.060,.366,.017),.260]],
  bikeFrame:[['erg',new THREE.Matrix4().makeBasis(new THREE.Vector3(-1,0,0),new THREE.Vector3(0,.95783,.28735),new THREE.Vector3(0,.28735,-.95783)).setPosition(.045,1.455+.030*.95783+.0145*.28735,.722+.030*.28735-.0145*.95783),.095]],
  galley:[...[['rice',-1.116],['tins',-.374],['milk',.374],['spice',1.116]].map(([key,px])=>card(key,px,2.672,-.231,.112)),card('chill',-.230,2.135,-.583,.112),['oven',at(-1.115,2.180,-.550),.440],
    card('cart1',-1.367,.736,.160),card('cart2',-.629,.736,.160),card('knives',.121,.649,.160),card('cloths',.121,.264,.160),card('drain',.849,.736,.160)],
};
export const lettered=(name,letters)=>{const mesh=createSignMesh(letters.map(([key,frame,width])=>({key,frame,width})),{name:`Furniture lettering / ${name}`,...SHEET,ink:furnitureInk()});mesh.castShadow=false;return mesh;};

export const furnitureReady=name=>cabinPlateReady('rooms',name);
// Null when the shape is not there. `letters`: more to write on this one.
export function furniture(name,{x=0,y=0,z=0,letters=[]}={}){
  if(!furnitureReady(name))return null;
  const root=cabinPlate('rooms',[name],name),written=[...LETTERS[name]??[],...letters];
  root.name=`Furniture / ${name}`;root.position.set(x,y,z);
  if(written.length)root.add(lettered(name,written));
  return root;
}
// Leads up the wall. `recessed`: in the recess beside the supply hatch, up to the ceiling.
export const cableDrop=(x,y,recessed)=>furniture(recessed?'cableDropChase':'cableDrop',{x,y,z:recessed?-1.869:-1.606});
const DESKS=['flight','cabin','power'];

// The lit parts of the switch boxes on the walls: caps [x, y, w, h, colour, word] and lamps [x, y, colour, radius], in
// metres from the middle of the box; the face stands FACE off the wall (studies/rooms/build/cargo.py). They keep
// their own feeble light when the ship is dark.
const FACE=.046,GLOWS={ivory:[0x8f8769,.16],green:[0x3f7d58,.30],amber:[0xa9691f,.30],off:[0x4d524a,0]};
const SWITCHES={
  'Console auxiliary':['switchBus',[],[[.130,-.092,'green'],[.182,-.092,'green'],[.234,-.092,'amber']],[['bus',-.130,.118,.150],...[1,2,3,4,5,6].map(n=>[`b${n}`,-.289+n*.054,-.016,.018])]],
  'Operations doorway':['switchDoor',[[0,.122,.150,.082,'green','open'],[0,-.004,.150,.082,'ivory','shut']],[[-.066,-.182,'green'],[0,-.182,'off'],[.066,-.182,'off']],[['door',0,.228,.165],['states',0,-.222,.196]]],
  'Medical lighting':['switchDimmer',[],[[.140,.140,'green']],[['dimmer',-.050,.140,.180],['bed',-.120,-.128,.034],['desk',0,-.128,.042],['ward',.120,-.128,.044]]],
  'Bunk entrance':['switchCabin',[[-.066,-.024,.076,.056,'ivory','callCrew'],[.066,-.024,.076,.056,'amber','quiet']],[],[['cabinCall',0,.232,.170],['berth',-.075,-.166,.037],['desk',0,-.166,.032],['night',.075,-.166,.037],['volume',.040,-.222,.076]]],
  'Engine services':['switchPump',[[-.085,.040,.092,.050,'green','run'],[-.085,-.040,.092,.050,'off','stop'],[.085,.040,.092,.050,'off','run'],[.085,-.040,.092,.050,'amber','stop']],[[.140,.250,'green']],[['pumps',-.040,.250,.165],['loopA',-.085,-.092,.060],['loopB',.085,-.092,.060],['heat',.085,-.230,.112]]],
  'Cargo lighting':['switchCargo',[[-.076,.120,.102,.084,'ivory','lights'],[.076,.120,.102,.084,'off','table'],[-.076,-.014,.102,.084,'off','hatch'],[.076,-.014,.102,.084,'green','reel']],[[-.108,-.142,'green'],[-.036,-.142,'off'],[.036,-.142,'off'],[.108,-.142,'amber']],[['cargo',0,.232,.190],['flood',.086,-.212,.096]]],
};
const GLANDS={switchBus:[.14,.209,.0184],switchDoor:[0,.324,.0184],switchDimmer:[.04,.234,.0184],switchCabin:[.07,.324,.0184],switchPump:[0,.344,.0184],switchCargo:[0,.324,.0184]};
const lenses={};
function lens(color){
  if(lenses[color])return lenses[color];
  const [hex,glow]=GLOWS[color],material=new THREE.MeshStandardMaterial({name:`Switch lens / ${color}`,color:hex,emissive:glow?hex:0x000000,emissiveIntensity:glow,roughness:.42,metalness:0});
  material.userData.cabinKeepSurface=material.userData.cabinNoOutline=true;return lenses[color]=material;
}
const capShape=new THREE.BoxGeometry(1,1,1),lampShape=new THREE.SphereGeometry(1,12,6,0,Math.PI*2,0,Math.PI/2).rotateX(Math.PI/2);
function lit(root,geometry,color,x,y,z,w,h,d,name){const mesh=new THREE.Mesh(geometry,lens(color));mesh.name=name;mesh.position.set(x,y,z);mesh.scale.set(w,h,d);mesh.receiveShadow=true;mesh.userData.castShadow=false;root.add(mesh);}
export function switchBox(name){
  const [shape,caps,lamps,words]=SWITCHES[name],root=furniture(shape,{letters:[...words.map(([key,px,py,width])=>[key,at(px,py,FACE+.0026),width]),...caps.map(([px,py,,,,word])=>[word,at(px,py,FACE+.0117),{open:.080,shut:.080}[word]??.056])]});
  if(!root)return null;
  for(const [px,py,w,h,color]of caps)lit(root,capShape,color,px,py,FACE+.0055,w,h,.0105,'Switch cap face');
  for(const [px,py,color]of lamps)lit(root,lampShape,color,px,py,FACE+.002,.0088,.0088,.0088,'Switch panel lamp');
  // (by the back of the case, not by the gland or anything else on it; `gland`: top of the cable's way in)
  root.userData.wallMountZ=-.004;root.userData.gland=GLANDS[shape];return root;
}
// Distribution cabinet in the width nearest to the one asked for.
export function controlCabinet(width){
  const wide=width>.55,w=wide?.68:.48,root=furniture(wide?'cabinetWide':'cabinetSlim',{letters:[['feed',at(0,.400,.1466),Math.min(.300,w-.18)],['isolator',at(w*.17,-.0935,.1496),.085],...Array.from({length:wide?8:5},(_,k)=>[`b${k+1}`,at((k-(wide?3.5:2))*.046,.150,.1318),.017])]});
  if(!root)return null;
  root.name='Wall auxiliary control cabinet';
  for(const y of [-.210,-.290])for(let k=0;k<3;k++)lit(root,lampShape,y<-.25?['off','off','amber'][k]:'green',-w*.24+k*.052,y,.1450,.0088,.0088,.0088,'Switch panel lamp');
  root.userData.wallMountZ=-.006;return root;
}
export const pilotDesk=(x,y,index)=>furniture('pilotDesk',{x,y,letters:[card(DESKS[index],-.50,.580,.064),['call',at(-.690,2.055,-.3895,0,-5*Math.PI/180),.074],['list',at(-.700,1.920,-.3895,0,3*Math.PI/180),.062]]});
// Seat `index` of the three at the desks, on its own swivel; whoever used it last has left something behind.
// moving: the foot and the seat apart, for the chair that turns.
export function pilotSeat(index,{moving=false}={}){
  const seat=furniture('pilotSeat',{letters:[[`pilot${index+1}`,at(0,1.085,-.2961,Math.PI),.112]]});if(!seat)return null;
  const root=new THREE.Group(),left=['jacket',null,'headset'][index];
  if(moving){const foot=new THREE.Group();foot.add(furniture('seatBase'));root.add(seat);if(left)root.add(furniture(left));return{foot,seat:root};}
  root.add(furniture('seatBase'),seat);if(left)root.add(furniture(left));return root;
}
export const washDoor=type=>furniture('washDoor',{letters:[[type==='shower'?'shower':'wc',at(.735,2.02,.082),type==='shower'?.62:.28]]});
// Parts cases on the rear walls, in place of the plain ones of service-parts.js; `y` is the middle of the case.
const CASES={cassette:'partsDoor',rack:'partsRack',manifold:'partsManifold'};
export const partsCase=(variant,x,y)=>furniture(CASES[variant],{x,y,z:-1.605});
