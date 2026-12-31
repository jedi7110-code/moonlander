// The three rooms behind the gates as they are seen: lining, racks, washing machines, clothes, washbasin. Built in
// studies/rear-rooms/build where the plain ones stand (bulkhead-gate.js, rear-room-furnishings.js, grooming.js), which
// remain where the file is missing. Everything that opens, turns or is reached for keeps its place.
import * as THREE from 'three';
import {cabinPlate,cabinPlateReady,createOwnPlateMaterial,loadCabinPlate,useCabinPlate} from './cabin-plate.js';
import {blockType,createSignInk,createSignMesh} from './painted-signs.js';
import {paintMashimoto} from './mashimoto-logo.js';

export const useRearRooms=(data,maps)=>useCabinPlate('rear',data,maps);
export const rearRoomsReady=()=>cabinPlateReady('rear');
export const rearPieceReady=name=>cabinPlateReady('rear',name);
let weave=null;
export const clothWeave=()=>weave;
export async function loadRearRooms({base=`${import.meta.env?.BASE_URL??'/obs/'}assets/obs/`,...options}={}){
  const sheet=new THREE.TextureLoader().loadAsync(`${base}fittings/weave.webp`);sheet.catch(()=>{});
  await loadCabinPlate('rear',{base,...options});
  weave=await sheet;weave.wrapS=weave.wrapT=THREE.RepeatWrapping;weave.anisotropy=8;weave.name='Cloth / weave';
}
// Each room has two work lights; the ship counts only the one behind the gate among its lamps. The further one is worked
// out here, for these rooms' own surfaces alone. All three rooms are alike, so the storey follows from the height.
export const REAR_LAMP={x:-1.88,y:2.36,z:-4.70,storey:3.392};
const LAMP=`
  float rearLamp(vec3 at,vec3 up){
    float deck=floor(at.y/${REAR_LAMP.storey})*${REAR_LAMP.storey};vec3 way=vec3(${REAR_LAMP.x.toFixed(3)},deck+${REAR_LAMP.y},${REAR_LAMP.z.toFixed(3)})-at;
    float far=length(way);way/=max(far,.001);
    return 1.75*smoothstep(-.03,.40,way.y)*max(0.,dot(up,way)*.80+.20)/(far*far+.75);
  }`;
function lamplight(shader){
  shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 vRearAt;').replace('#include <project_vertex>','#include <project_vertex>\nvRearAt=(modelMatrix*vec4(transformed,1.)).xyz;');
  shader.fragmentShader=shader.fragmentShader.replace('#include <common>','#include <common>\nvarying vec3 vRearAt;'+LAMP)
    .replace('// A dim room with',`reflectedLight.indirectDiffuse+=material.diffuseColor*vec3(1.,.985,.95)*(min(.42,rearLamp(vRearAt,plateUp))+.085*max(0.,-plateUp.y)+.045);
  // A dim room with`);
}
const SHEET='vec3 craftMarks=texture2D(craftDetail,vCraftUv.xy).rgb,craftShape=texture2D(craftRelief,vCraftUv.xy).rgb;';
function clothLook(shader){
  lamplight(shader);shader.uniforms.clothWeave={value:weave};
  if(!shader.fragmentShader.includes(SHEET))throw new Error('The plate material has changed: cloth no longer finds its sheet');
  shader.fragmentShader=shader.fragmentShader.replace('#include <common>','#include <common>\nuniform sampler2D clothWeave;')
    .replace(SHEET,`
        vec2 threadAt=vCraftUv.xy*vec2(5.3333,3.3333);
        vec3 threads=texture2D(clothWeave,threadAt*16.67).rgb,slub=texture2D(clothWeave,threadAt.yx*.71+.3).rgb;
        // (no rust, no chips: nothing reaches a threshold of two)
        vec3 craftMarks=vec3(.64+.13*threads.b+.05*slub.b,2.,2.);
        vec3 craftShape=vec3(.5+(threads.xy-.5)*.55,.62);`)
    .replace('diffuseColor.rgb=craftBase;','diffuseColor.rgb=craftBase*mix(.58,1.,craftShade);');
}
let hard=null,soft=null;
const plate=()=>{if(!hard){hard=createOwnPlateMaterial({also:lamplight,key:'-rear'});hard.name='Cabin plate / rear rooms';}return hard;};
const cloth=()=>{if(!soft){soft=createOwnPlateMaterial({also:clothLook,key:'-rear-cloth'});soft.name='Cabin plate / rear rooms, cloth';soft.side=THREE.DoubleSide;}return soft;};
export const rearPiece=(name,{woven=false,region,castShadow=false}={})=>cabinPlate('rear',[name],region,{surface:woven?cloth():plate(),castShadow});
// The eight-sided frame round the way in, in the cabin's own light. y from its deck.
export function gateFramePiece(level){const root=cabinPlate('rear',['gateFrame'],`gate ${level}`);root.name='Eight-sided gate frame / cast';return root;}
const LEVEL={operations:1,laundry:2,stores:3};
// Lining and everything fixed in one room, drawn round its own middle: x from the gate's, y from its deck.
export function rearRoomLining(room){const root=rearPiece(`rearRoom${LEVEL[room]}`,{region:`rear room ${LEVEL[room]}`});root.name='Rear room lining';return root;}
export function rearRoomFittings(room,m){
  const level=LEVEL[room],region=`rear room ${level}`,root=new THREE.Group();root.name='Rear room fittings';
  root.add(rearPiece(`rearRoom${level}Fit`,{region}));
  if(cabinPlateReady('rear',`rearRoom${level}Cloth`))root.add(rearPiece(`rearRoom${level}Cloth`,{region:`${region} cloth`,woven:true}));
  if(room==='laundry')for(const [name,material]of [['printSweat',m.sweatshirtPrint],['patchLeft',m.workShirtPatchLeft],['patchRight',m.workShirtPatchRight]])root.add(printed(name,material));
  if(room==='operations')root.add(terminalScreen());
  root.add(lettering(room));return root;
}
// Prints lie on the cloth fold for fold; their picture runs from 0 to 1 over the piece.
function printed(name,material){
  const [source]=cabinPlate('rear',[name]).children,geometry=new THREE.BufferGeometry(),{position,normal,uv}=source.geometry.attributes,spread=new Float32Array(uv.count*2);
  for(let i=0;i<uv.count;i++){spread[i*2]=uv.getX(i)*4*32767/32768;spread[i*2+1]=uv.getY(i)*4*32767/32768;}
  geometry.setAttribute('position',position);geometry.setAttribute('normal',normal);geometry.setAttribute('uv',new THREE.BufferAttribute(spread,2));geometry.setIndex(source.geometry.index);
  const mesh=new THREE.Mesh(geometry,material);mesh.name=`Print / ${name}`;mesh.receiveShadow=true;mesh.castShadow=false;mesh.userData.castShadow=false;return mesh;
}
const INK='#30352f',CREAM='#d9d5c1',BLUE='#23406a',RED='#a43a28';
const PAPER={width:2048,height:1024,cells:{
  laundry:[0,0,760,90],wash:[770,0,300,60],dry:[1080,0,300,60],crew:[0,100,620,90],drawer:[640,100,320,60],timer:[980,100,300,70],timer2:[1290,100,300,70],
  rations:[0,200,300,64],linen:[310,200,300,64],cleaning:[620,200,300,64],tins:[930,200,300,64],paperware:[1240,200,300,64],hygiene:[1550,200,300,64],
  recA:[0,270,300,50],recB:[310,270,300,50],recC:[620,270,300,50],charts:[930,270,300,56],spares:[1240,270,300,56],tools:[1550,270,300,56],box1:[0,340,220,56],box2:[230,340,220,56],box3:[460,340,220,56],box4:[690,340,220,56],
  sky:[0,410,900,590],chart:[910,410,620,430],maker:[910,850,620,110],list:[1540,410,300,400],
}};
function draw(cell,c,{wear,random}){
  const hand=size=>`${size}px "Bradley Hand","Marker Felt","Comic Sans MS",cursive`,typed=(size,weight=700)=>`${weight} ${size}px "Courier New",Courier,monospace`;
  const line=(key,text,size,color=INK,font=blockType(size,800),gone=40)=>cell(key,(w,h)=>{c.fillStyle=color;c.font=font;c.fillText(text,w/2,h/2+2,w-10);if(gone)wear(w,h,gone,3);});
  line('laundry','LAUNDRY  02',64);line('wash','WASHER',46);line('dry','DRYER',46);line('crew','CREW CLOTHING',62,CREAM);
  for(const [key,text]of [['drawer','MENDING'],['rations','RATIONS'],['linen','LINEN'],['cleaning','CLEANER'],['tins','TINS'],['paperware','PAPER'],['hygiene','HYGIENE'],['charts','CHARTS'],['spares','SPARES'],['tools','TOOLS'],['box1','FUSES'],['box2','VALVES'],['box3','LAMPS'],['box4','CABLE']])line(key,text,40,INK,typed(40),0);
  line('timer','0:42',62,'#8fd4b4',typed(62),0);line('timer2','- -',62,'#5f8f7b',typed(62),0);line('recA','CABIN  PRESSURE',32);line('recB','HULL  STRAIN',32);line('recC','RADIO  LOG',32);
  // The sky as the last watch saw it: circles of height, stars joined to figures, the ship's own path in red.
  cell('sky',(w,h)=>{c.fillStyle='#d8d3bf';c.fillRect(0,0,w,h);c.fillStyle='#1d3044';c.fillRect(22,22,w-44,h-44);c.strokeStyle='#5d7890';c.lineWidth=1.4;
    for(const x of [w*.29,w*.71]){for(let r=40;r<=240;r+=40){c.beginPath();c.arc(x,h*.5,r,0,7);c.stroke();}for(let a=0;a<12;a++){c.beginPath();c.moveTo(x,h*.5);c.lineTo(x+240*Math.cos(a*Math.PI/6),h*.5+240*Math.sin(a*Math.PI/6));c.stroke();}
      const at=()=>{const a=random()*6.28,r=Math.sqrt(random())*230;return[x+r*Math.cos(a),h*.5+r*Math.sin(a)];};
      for(let i=0;i<150;i++){const [u,v]=at();c.fillStyle='#e8e4d2';c.beginPath();c.arc(u,v,.8+random()**3*3.4,0,7);c.fill();}
      c.strokeStyle='#b9c4c4';for(let k=0;k<7;k++){let [u,v]=at();c.beginPath();c.moveTo(u,v);for(let j=0;j<4;j++){u+=(random()-.5)*74;v+=(random()-.5)*74;c.lineTo(u,v);}c.stroke();}c.strokeStyle='#5d7890';}
    c.strokeStyle='#d8583e';c.lineWidth=4;c.setLineDash([14,9]);c.beginPath();c.moveTo(90,h*.72);c.bezierCurveTo(w*.3,h*.2,w*.6,h*.9,w-90,h*.32);c.stroke();c.setLineDash([]);
    c.fillStyle=CREAM;c.font=blockType(30,800);c.textAlign='left';c.fillText('STAR FIELD  /  OUTBOUND  88',44,54);c.font=hand(30);c.fillStyle='#f0c9a0';c.fillText('we are about here',w*.60,h*.80);wear(w,h,120,2);});
  cell('chart',(w,h)=>{c.fillStyle='#d9d3bd';c.fillRect(0,0,w,h);c.strokeStyle='#9fa79a';c.lineWidth=1;for(let i=1;i<16;i++){c.beginPath();c.moveTo(i*w/16,14);c.lineTo(i*w/16,h-14);c.stroke();}for(let i=1;i<11;i++){c.beginPath();c.moveTo(14,i*h/11);c.lineTo(w-14,i*h/11);c.stroke();}
    c.strokeStyle='#46605c';c.lineWidth=2;for(let k=0;k<8;k++){c.beginPath();c.ellipse(w*.62,h*.46,24+k*22,14+k*15,.4,0,7);c.stroke();}c.strokeStyle=RED;c.lineWidth=3.4;c.beginPath();c.moveTo(30,h-46);c.quadraticCurveTo(w*.35,h*.18,w*.86,h*.62);c.stroke();
    for(const [u,v]of [[.12,.72],[.30,.44],[.52,.38],[.74,.51]]){c.beginPath();c.arc(w*u,h*v,8,0,7);c.stroke();}c.fillStyle=BLUE;c.font=hand(26);c.textAlign='left';c.fillText('burn 14 s here',w*.31,h*.36);c.fillText('ask Curtis!',w*.05,h*.90);});
  cell('list',(w,h)=>{c.fillStyle='#22282a';c.font=blockType(30,900);c.fillText('STORES / WEEK 41',w/2,34,w-20);c.fillRect(18,56,w-36,2);c.textAlign='left';
    ['Rations     3','Tins       11','Cleaner     3','Paper       5','Cat food   ??','Linen      ok'].forEach((text,i)=>{c.fillStyle='#22282a';c.font=typed(25,600);c.fillText(text,22,92+i*40);});
    c.fillStyle=BLUE;c.font=hand(26);c.fillText('who ate the peaches',20,h-46,w-36);c.fillText('(not me.  C.)',20,h-18,w-36);});
  // (last: its chips take from the same row of chances as the stars of the chart)
  cell('maker',(w,h)=>{paintMashimoto(c,w-8,h-4,'plate',{ink:'#1b201e'});wear(w,h,30,2);});
}
let ink=null;
const at=(x,y,z,turn=0,lean=0,tilt=0)=>new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(lean,turn,tilt,'YXZ')).setPosition(x,y,z);
const Q=Math.PI/2;
// [cell, frame, width in metres], in the room's own frame
const card=(key,frame)=>[key,frame,.078],FLOOR=.1125;
const left=(z,y,x)=>at(x,y,z,Q),right=(z,y,x)=>at(x,y,z,-Q);
const WORDS={
  operations:[['sky',right(-3.87,1.640,1.0970),1.140],['chart',at(-.215,.9095,-5.140,0,-Q,-.03),.700],
    ...[['recA',-3.490,.440],['recB',-4.100,.440],['recC',-4.120,1.120]].map(([key,z,y])=>[key,left(z-.09,y+FLOOR+.235,-.7315),.150]),
    ...['box1','box2','box3','box4'].map((key,k)=>card(key,left(-3.79+.468-k*.312,1.440+FLOOR+.110,-.7375))),
    card('charts',left(-3.4825,.225+FLOOR,-.7285)),card('spares',left(-4.0925,.225+FLOOR,-.7285)),
    ...['tools','spares','charts'].map((key,k)=>card(key,right(-3.87-.87+.015+(k+.5)*.57,FLOOR+.627,.6297)))],
  laundry:[['laundry',at(-.46,2.140,-4.2720),.560],['wash',at(-.715,.915,-4.3330),.090],['dry',at(-.715,1.877,-4.3330),.090],['timer',at(-.380,.904,-4.3300),.085],['timer2',at(-.380,1.844,-4.3300),.085],
    // (their maker's plate, low on the right, clear of the door and of the red catches)
    ['maker',at(-.150,.215,-4.3280),.190],['maker',at(-.150,1.155,-4.3280),.190],
    ['crew',at(.51,2.104,-4.3870),.440],card('drawer',at(.51,.303,-4.3985))],
  stores:[...[['rations',0],['rations',1],['rations',2],['tins',3]].map(([key,k])=>card(key,at(-.48,[.1935,.7035,1.2135,1.7235][k]-.008,-4.2940))),
    ...[['cleaning',0],['linen',1],['paperware',2],['hygiene',3]].map(([key,k])=>card(key,at(.53,[.1935,.7035,1.2135,1.7235][k]-.008,-4.2940))),
    ['list',left(-2.640,1.544,-1.0895),.276]],
};
function lettering(room){
  ink??=createSignInk({name:'Rear rooms / lettering',...PAPER,draw});
  const mesh=createSignMesh(WORDS[room].map(([key,frame,width])=>({key,frame,width})),{name:'Rear room lettering',...PAPER,ink});mesh.castShadow=false;return mesh;
}

// ---- the watch's portable terminal on the desk (terminal() in studies/rear-rooms/build/ops.py): what it shows
export const LAPTOP={at:[.150,.908,-5.125],turn:-7*Math.PI/180,hinge:[0,.0335,-.1235],lean:-17*Math.PI/180,screen:[0,.1460,.0080],size:[.300,.200]};
export function terminalFrame(){
  const base=new THREE.Matrix4().makeRotationY(LAPTOP.turn).setPosition(...LAPTOP.at),lid=new THREE.Matrix4().makeRotationX(LAPTOP.lean).setPosition(...LAPTOP.hinge);
  return base.multiply(lid).multiply(new THREE.Matrix4().makeTranslation(...LAPTOP.screen));
}
function drawTerminal(c,W,H){
  const C={ground:'#07110e',line:'#294c39',dim:'#688c70',text:'#accda6',bright:'#d1e6b7',green:'#90cc9e',amber:'#dbbf79'};
  const say=(text,x,y,size=20,color=C.text,align='left')=>{c.font=`600 ${size}px "Courier New",monospace`;c.fillStyle=color;c.textAlign=align;c.textBaseline='alphabetic';c.fillText(text,x,y);};
  const line=(points,color=C.line,width=2)=>{c.strokeStyle=color;c.lineWidth=width;c.beginPath();points.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));c.stroke();};
  c.fillStyle=C.ground;c.fillRect(0,0,W,H);
  say('WATCH LOG  /  LEVEL 1',24,40,24,C.bright);say('3817',W-24,40,20,C.dim,'right');line([[24,54],[W-24,54]]);
  // Left: the ship's way through the stars the telescope has measured.
  c.strokeStyle=C.line;c.lineWidth=2;c.strokeRect(24,74,352,286);
  for(let i=1;i<6;i++){line([[24+i*352/6,74],[24+i*352/6,360]],'#14271e',1);if(i<5)line([[24,74+i*286/5],[376,74+i*286/5]],'#14271e',1);}
  let seed=77;const random=()=>{seed=(Math.imul(1664525,seed)+1013904223)>>>0;return seed/4294967296;};
  for(let i=0;i<54;i++){const r=.8+random()**4*2.6;c.fillStyle=i%7?C.dim:C.bright;c.beginPath();c.arc(32+random()*336,82+random()*270,r,0,7);c.fill();}
  line([[40,330],[110,292],[176,262],[236,214],[284,190]],C.green,3);c.setLineDash([8,8]);line([[284,190],[330,150],[366,96]],C.amber,2);c.setLineDash([]);
  c.strokeStyle=C.bright;c.lineWidth=3;c.beginPath();c.arc(284,190,9,0,7);c.stroke();say('US',300,204,18,C.bright);say('BURN 14 S',250,140,16,C.amber);
  [['HEADING','214.6'],['PITCH','-03.2'],['DRIFT','0.004'],['NEXT FIX','02:40']].forEach(([key,value],i)=>{say(key,400,100+i*40,18,C.dim);say(value,W-24,100+i*40,24,i===3?C.amber:C.bright,'right');});
  line([[400,236],[W-24,236]]);
  ['23:10  STAR FIX TAKEN, 5 OF 5','23:55  ANTENNA B QUIET','00:30  LUCY ON THE CHARTS AGAIN','01:15  STAR FIX TAKEN, 4 OF 5'].forEach((text,i)=>say(text,400,264+i*28,16,i===2?C.amber:C.text));
  line([[24,384],[W-24,384]]);
  c.strokeStyle=C.line;c.strokeRect(24,402,W-48,52);line(Array.from({length:91},(_,i)=>[30+i*(W-60)/90,428-13*Math.sin(i*.9)*Math.exp(-(((i-52)/13)**2))-(random()-.5)*7]),C.green,2);
  say('LISTENING  /  BAND 3',24,490,18,C.dim);say('> _',W-90,490,22,C.bright);
}
let display=null;
function terminalScreen(){
  if(!display){
    display=new THREE.MeshBasicMaterial({name:'Watch terminal / screen',color:0xffffff,toneMapped:false});display.userData.cabinKeepSurface=display.userData.cabinNoOutline=true;
    if(typeof document==='undefined')display.color.setHex(0x0c1a14);
    else{const canvas=document.createElement('canvas');canvas.width=768;canvas.height=512;drawTerminal(canvas.getContext('2d'),768,512);display.map=new THREE.CanvasTexture(canvas);display.map.colorSpace=THREE.SRGBColorSpace;display.map.anisotropy=8;}
  }
  const mesh=new THREE.Mesh(new THREE.PlaneGeometry(...LAPTOP.size),display);mesh.name='Watch terminal screen';mesh.applyMatrix4(terminalFrame());mesh.userData.castShadow=mesh.castShadow=mesh.receiveShadow=false;return mesh;
}
