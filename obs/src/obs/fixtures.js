// The airlock's sliding doors, the coffee machine, the fire extinguishers, the vegetables with their beds, the racks for
// suits and rifles, Lucy's meals, the caps, the lounge table with what lies on it, the smokers' place.
// Built in studies/fixtures/build to the measures of the plain ones, which stay where the file is missing.
import * as THREE from 'three';
import {cabinPlate,cabinPlateReady,cabinShapes,createOwnPlateMaterial,loadCabinPlate,useCabinPlate} from './cabin-plate.js';
import {blockType,createSignInk,createSignMesh} from './painted-signs.js';

export const useFixtures=(data,maps)=>useCabinPlate('fixtures',data,maps);
// All of the named pieces are there; while pictures or shapes are still missing, none is.
export const fixtureReady=(...names)=>!waiting&&names.every(name=>cabinPlateReady('fixtures',name));
let waiting=false,leaf=null,relief=null,foliage=null,weave=null;
export async function loadFixtures({base=`${import.meta.env?.BASE_URL??'/obs/'}assets/obs/`,...options}={}){
  const loader=new THREE.TextureLoader();waiting=true;
  const [sheets]=await Promise.all([Promise.all(['fixtures/leaf','fixtures/leaf-relief','fittings/weave'].map(name=>loader.loadAsync(`${base}${name}.webp`))),loadCabinPlate('fixtures',{base,...options})]);
  for(const sheet of sheets){sheet.flipY=false;sheet.anisotropy=4;}
  [leaf,relief,weave]=sheets;weave.wrapS=weave.wrapT=THREE.RepeatWrapping;weave.name='Cap / twill';leaf.colorSpace=THREE.SRGBColorSpace;leaf.name='Leaves / veins and colour';relief.name='Leaves / blisters and veins';waiting=false;
}
export function fixture(name,region,options){
  if(!fixtureReady(name))return null;
  const root=cabinPlate('fixtures',[name],region,options);root.name=`Fixture / ${name}`;return root;
}

// ---- lettering
const INK='#30352f',CREAM='#d9d5c1',YELLOW='#d8b558';
const SHEET={width:1024,height:2048,cells:{}};
// key: [text, font size, colour, cell width, cell height, how much of the paint has gone]
const LINES={
  inner:['INNER HATCH',104,CREAM,740,120,260],eva:['EVA HATCH',104,CREAM,740,120,260],
  interlock:['ONE DOOR AT A TIME',46,CREAM,740,60,80],
  one:['1',250,CREAM,170,230,420],two:['2',250,CREAM,170,230,420],
  clear:['KEEP CLEAR',74,CREAM,500,84,160],closing:['OF THE CLOSING EDGE',38,CREAM,500,48,60],
  release:['MANUAL RELEASE',44,YELLOW,400,54,10],drive:['DOOR DRIVE   28 V',44,CREAM,460,56,10],
  belt:['BELT + ROLLERS',52,INK,460,64,90],air:['SEAL AIR',60,CREAM,320,72,60],motor:['MOTOR',60,CREAM,240,72,60],
  suit1:['EVA 1',104,CREAM,330,120,200],suit2:['EVA 2',104,CREAM,330,120,200],suit3:['EVA 3',104,CREAM,330,120,200],
  suits:['PRESSURE SUIT',46,CREAM,400,60,70],strapped:['STOW WITH ALL CLAMPS SHUT',34,YELLOW,560,48,20],
  r1:['1',150,INK,110,150,160],r2:['2',150,INK,110,150,160],r3:['3',150,INK,110,150,160],rifles:['LASER RIFLES',104,CREAM,740,120,240],
  muzzle:['MUZZLES TOWARDS THE HULL',34,YELLOW,560,48,20],ready:['READY',36,CREAM,140,44,0],cells:['CHARGE CELLS',42,CREAM,330,54,40],kit:['CLEANING KIT',42,CREAM,330,54,40],spares:['SPARE LENSES',42,CREAM,330,54,40],slings:['SLINGS',42,CREAM,200,54,40],
  smoking:['SMOKING POINT',104,INK,860,120,200],sand:['STUB OUT IN THE SAND',46,INK,600,60,70],filter:['SMOKE FILTER',74,INK,600,84,60],change:['CHANGE EVERY 30 DAYS',40,INK,520,52,30],
  mare:['MARE',104,INK,330,120,0],twenty:['20 FILTER',46,CREAM,300,60,0],...Object.fromEntries([...'BUTSONLY'].map(letter=>['can'+letter,[letter,150,INK,112,150,110]])),
  locked:['LOCKED',36,CREAM,180,44,0],charge:['CHARGE',36,CREAM,180,44,0],free:['PULL TO FREE',34,YELLOW,290,42,0],
};
const CARDS={lettuce:['LETTUCE','BED 1'],pakchoi:['PAK CHOI','BED 2'],redleaf:['RED LEAF','BED 3']};
let x=0,y=0,row=0;
const place=(key,w,h)=>{if(x+w>SHEET.width){x=0;y+=row+4;row=0;}SHEET.cells[key]=[x,y,w,h];x+=w+4;row=Math.max(row,h);};
for(const [key,[,,,w,h]]of Object.entries(LINES).sort((a,b)=>b[1][4]-a[1][4]))place(key,w,h);
for(const key of Object.keys(CARDS))place(key,240,92);
function draw(cell,c,{wear}){
  for(const [key,[text,size,color,,,gone]]of Object.entries(LINES))cell(key,(w,h)=>{c.fillStyle=color;c.font=blockType(size,800);c.fillText(text,w/2,h/2+2,w-6);if(gone)wear(w,h,gone,3);});
  for(const [key,lines]of Object.entries(CARDS))cell(key,(w,h)=>{c.fillStyle='#23292b';lines.forEach((text,i)=>{c.font=`${i?600:700} ${i?32:40}px "Courier New",Courier,monospace`;c.fillText(text,w/2,h/2+(i?22:-20),w-10);});});
}
let ink=null;
const lettering=(name,letters)=>{const mesh=createSignMesh(letters,{name:`Fixture lettering / ${name}`,...SHEET,ink:ink??=createSignInk({name:'Fixtures / lettering',...SHEET,draw})});mesh.castShadow=false;mesh.userData.castShadow=false;return mesh;};
// On both sides of the door: [cell, x, y, z off the middle, width]; x as seen from the front.
const onBothSides=letters=>[1,-1].flatMap(side=>letters.map(([key,px,py,pz,width])=>({key,width,frame:new THREE.Matrix4().makeRotationY(side>0?0:Math.PI).setPosition(px,py,side*pz)})));
export const hatchLetters=inner=>lettering('hatch case',onBothSides([
  [inner?'inner':'eva',0,1.445,.172,.70],['interlock',0,1.325,.172,.56],
  ...[-1,1].flatMap(s=>[['drive',s*1.133,.575,.170,.315],['belt',s*1.133,-.640,.172,.300]]),['motor',-1.133,1.435,.171,.210],['air',1.133,1.435,.171,.260],
]));
export const leafLetters=(left,inner)=>lettering(left?'left leaf':'right leaf',onBothSides(left?[[inner?'one':'two',-.270,.855,.080,.150]]:[['clear',.270,.885,.080,.320],['closing',.270,.822,.080,.320],['release',.350,-.070,.087,.190]]));
// On the hood over each suit and on the panel beside it; the measures are suitrack.py's, x from the middle suit.
export const RACK_PANELS=[-.6,.6,1.788];
export const rackLetters=()=>{
  const hood=new THREE.Matrix4().makeBasis(new THREE.Vector3(1,0,0),new THREE.Vector3(0,.9475,.3197),new THREE.Vector3(0,-.3197,.9475)).setPosition(0,2.3965,-.3155);
  const over=(key,px,py,width)=>({key,width,frame:hood.clone().multiply(new THREE.Matrix4().makeTranslation(px,py,.0068))}),beside=(key,px,py,width)=>({key,width,frame:new THREE.Matrix4().makeTranslation(px,py,-.3402)});
  return lettering('suit rack',[-1.2,0,1.2].flatMap((cx,i)=>[over(`suit${i+1}`,cx-.33,0,.290),over('suits',cx+.10,.020,.270),over('strapped',cx+.10,-.026,.300),
    beside('locked',RACK_PANELS[i]+.0145,1.655,.046),beside('charge',RACK_PANELS[i]+.0145,1.610,.046),beside('free',RACK_PANELS[i],1.400,.078)]));
};
// The rifles' cabinet; the measures are gunrack.py's, x from its middle, the rows from the top down.
export const RIFLE_ROWS=[2.005,1.495,.985],RIFLE_DEPTH=-1.080;
export const rifleLetters=()=>{
  const flat=(key,px,py,pz,width)=>({key,width,frame:new THREE.Matrix4().makeTranslation(px,py,pz)}),hood=new THREE.Matrix4().makeBasis(new THREE.Vector3(1,0,0),new THREE.Vector3(0,.9475,.3197),new THREE.Vector3(0,-.3197,.9475)).setPosition(0,2.3965,-.8055);
  const over=(key,px,width)=>({key,width,frame:hood.clone().multiply(new THREE.Matrix4().makeTranslation(px,0,.0068))});
  return lettering('rifle rack',[over('rifles',-.40,.62),over('muzzle',.42,.36),...RIFLE_ROWS.flatMap((y,i)=>[flat(`r${i+1}`,-.7745,y-.0055,-.8494,.062),flat('ready',.7755,y+.036,-.8324,.046)]),
    ...[['cells',-.402,.547],['kit',.402,.547],['spares',-.402,.289],['slings',.402,.289]].map(([key,px,py])=>flat(key,px-.0,py+.050,-.8254,key==='slings'?.114:.188))]);
};
// The smokers' place; the measures are smoking.py's, x from the middle of the can, y from the deck, z the ship's own.
export const smokingLetters=()=>{
  const flat=(key,px,py,pz,width)=>({key,width,frame:new THREE.Matrix4().makeTranslation(px,py,pz)}),turned=(x,y,z,angle)=>new THREE.Matrix4().makeRotationY(angle).setPosition(x,y,z);
  const packet=turned(-.222,.8327,-.862,24*Math.PI/180),onPacket=(key,py,width)=>({key,width,frame:packet.clone().multiply(new THREE.Matrix4().makeTranslation(0,py,.0086))});
  return lettering('smoking point',[flat('smoking',.064,1.587,-1.6026,.262),flat('sand',.064,1.543,-1.6026,.215),flat('filter',0,.7065,-1.4493,.112),flat('change',0,.6885,-1.4493,.094),onPacket('mare',.0560,.034),onPacket('twenty',.0255,.034),
    ...[...'BUTTS ONLY'].flatMap((letter,i)=>{if(letter===' ')return[];const a=(i-4.5)*.134;return[{key:'can'+letter,width:.0170,frame:turned(.1090*Math.sin(a),.980,-.990+.1090*Math.cos(a),a)}];})]);
};
export const CROPS=['lettuce','pakchoi','redleaf'];
export const bedLetters=()=>lettering('bed cards',CROPS.map((key,i)=>({key,width:.132,frame:new THREE.Matrix4().makeRotationX(-4.5*Math.PI/180).setPosition(-1.130,1.80-i*.62-.004,-.3905)})));

// ---- leaves
// Lit by the lamps over them, unlike plate. A leaf lets part of that light through, so its underside is green, not black;
// and right under a lamp it gets no brighter than a leaf can be.
function leafMaterial(){
  if(foliage)return foliage;
  foliage=new THREE.MeshStandardMaterial({name:'Vegetables / living leaf',map:leaf,normalMap:relief,normalScale:new THREE.Vector2(.9,-.9),color:0xffffff,roughness:.52,metalness:0,envMapIntensity:.18,side:THREE.DoubleSide,vertexColors:true});
  foliage.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
      vec3 leafGrey=vec3(.2126,.7152,.0722),leafThrough=vec3(0.);
      #if NUM_RECT_AREA_LIGHTS>0
      for(int i=0;i<NUM_RECT_AREA_LIGHTS;i++){
        vec3 leafAway=-vViewPosition-rectAreaLights[i].position,leafSpan=rectAreaLights[i].halfWidth;
        leafAway-=leafSpan*clamp(dot(leafAway,leafSpan)/max(dot(leafSpan,leafSpan),1e-4),-1.,1.);
        float leafNear=dot(leafAway,leafAway);leafThrough+=rectAreaLights[i].color/(1.+120.*leafNear*leafNear);
      }
      #endif
      outgoingLight+=diffuseColor.rgb*vec3(1.02,1.12,.62)*leafThrough*.055;
      float leafLit=dot(outgoingLight,leafGrey)/max(dot(diffuseColor.rgb,leafGrey),.002);
      if(leafLit>.55)outgoingLight*=(.55+.62*(1.-exp((.55-leafLit)/.62)))/leafLit;
      #include <opaque_fragment>`);
  };
  foliage.customProgramCacheKey=()=>'living-leaf-v1';
  foliage.userData.cabinKeepSurface=foliage.userData.cabinNoOutline=foliage.userData.livingLeaf=true;
  return foliage;
}
const plants={},LEAF=[0x4f/255,0x7a/255,0x3a/255];
function plantGeometry(name){
  return plants[name]??=cabinShapes('fixtures',name).map(shape=>{
    const {position,normal,uv,craftTint}=shape.attributes,out=new THREE.BufferGeometry(),sheet=new Float32Array(uv.count*2),color=new Float32Array(uv.count*3);
    for(let i=0;i<uv.count;i++){
      sheet[i*2]=uv.getX(i)*4;sheet[i*2+1]=uv.getY(i)*4;
      const shade=craftTint.getW(i)**1.25;for(let k=0;k<3;k++)color[i*3+k]=craftTint.getComponent(i,k)/LEAF[k]*shade;
    }
    out.setAttribute('position',position);out.setAttribute('normal',normal);out.setAttribute('uv',new THREE.BufferAttribute(sheet,2));out.setAttribute('color',new THREE.BufferAttribute(color,3));
    out.setIndex(shape.index);return out;
  });
}
export const VARIETIES=3;
// One plant of a crop (0 lettuce, 1 pak choi, 2 red leaf), standing where it leaves its pot.
export function vegetable(crop,variety){
  const name=CROPS[crop]+variety%VARIETIES;if(!fixtureReady(name))return null;
  const root=new THREE.Group();root.name='Baby leaf rosette';
  for(const geometry of plantGeometry(name)){const mesh=new THREE.Mesh(geometry,leafMaterial());mesh.name='Baby leaf canopy';mesh.castShadow=mesh.receiveShadow=true;root.add(mesh);}
  return root;
}

// ---- pieces that carry a printed picture of their own: it runs from 0 to 1 over them, whatever folds it follows
export function printedFixture(name,material){
  if(!fixtureReady(name))return null;
  const [shape]=cabinShapes('fixtures',name),{position,normal,uv}=shape.attributes,geometry=new THREE.BufferGeometry(),spread=new Float32Array(uv.count*2);
  for(let i=0;i<uv.count;i++){spread[i*2]=uv.getX(i)*4*32767/32768;spread[i*2+1]=uv.getY(i)*4*32767/32768;}
  geometry.setAttribute('position',position);geometry.setAttribute('normal',normal);geometry.setAttribute('uv',new THREE.BufferAttribute(spread,2));geometry.setIndex(shape.index);
  const mesh=new THREE.Mesh(geometry,material);mesh.castShadow=mesh.receiveShadow=true;return mesh;
}

// The shape alone, for what brings a glaze or a glow of its own.
export function bareFixture(name,material){
  if(!fixtureReady(name))return null;
  const [shape]=cabinShapes('fixtures',name),geometry=new THREE.BufferGeometry();
  for(const key of ['position','normal','uv'])geometry.setAttribute(key,shape.attributes[key]);
  geometry.setIndex(shape.index);
  const mesh=new THREE.Mesh(geometry,material);mesh.castShadow=mesh.receiveShadow=true;return mesh;
}

// ---- caps: one pattern in pale twill, dyed here
let twill=null;
function twillMaterial(){
  if(twill)return twill;
  const SHEET='vec3 craftMarks=texture2D(craftDetail,vCraftUv.xy).rgb,craftShape=texture2D(craftRelief,vCraftUv.xy).rgb;';
  twill=createOwnPlateMaterial({key:'-twill',also(shader){
    shader.uniforms.clothWeave={value:weave};
    if(!shader.fragmentShader.includes(SHEET))throw new Error('The plate material has changed: cloth no longer finds its sheet');
    shader.fragmentShader=shader.fragmentShader.replace('#include <common>','#include <common>\nuniform sampler2D clothWeave;')
      .replace(SHEET,`
        vec2 threadAt=vCraftUv.xy*vec2(5.3333,3.3333);
        vec3 threads=texture2D(clothWeave,threadAt*26.).rgb,slub=texture2D(clothWeave,threadAt.yx*1.3+.3).rgb;
        vec3 craftMarks=vec3(.60+.16*threads.b+.09*slub.b,2.,2.);
        vec3 craftShape=vec3(.5+(threads.xy-.5)*.60,.62);`)
      // Sun and wash take the dye along seams, stitching and edges first.
      .replace('diffuseColor.rgb=craftBase;','diffuseColor.rgb=mix(craftBase,vec3(dot(craftBase,vec3(.33)))*.55+craftBase*.9+vec3(.020,.021,.022),vCraftSurface.w*.62)*mix(.50,1.,craftShade);');
  }});
  twill.name='Cap / washed twill';return twill;
}
const PALE=0xc6/255,dyes={};
export const CAP_DYES={navy:0x48536a,khaki:0x8a7c58,mustard:0xa8803a};
function dyed(name){
  return dyes[name]??=cabinShapes('fixtures','capCloth').map(shape=>{
    // (the plate keeps the root of a colour's strength in its points)
    const colour=new THREE.Color(CAP_DYES[name]).convertLinearToSRGB(),tint=shape.attributes.craftTint,out=new THREE.BufferGeometry(),values=new Float32Array(tint.count*4);
    const ratio=[colour.r,colour.g,colour.b].map(v=>v/PALE);
    for(let i=0;i<tint.count;i++){for(let k=0;k<3;k++)values[i*4+k]=Math.min(1,tint.getComponent(i,k)*ratio[k]);values[i*4+3]=tint.getW(i);}
    for(const [key,attribute]of Object.entries(shape.attributes))out.setAttribute(key,key==='craftTint'?new THREE.BufferAttribute(values,4):attribute);
    out.setIndex(shape.index);return out;
  });
}
export const capReady=()=>fixtureReady('capCloth','capMetal','capLogo');
export function dyedCap(dye,region){
  if(!capReady())return null;
  const root=new THREE.Group();root.name=`Cap / ${dye}`;
  for(const geometry of dyed(dye)){const mesh=new THREE.Mesh(geometry,twillMaterial());mesh.name='Cap / sewn twill';mesh.userData.region=region;mesh.castShadow=mesh.receiveShadow=true;root.add(mesh);}
  const buckle=fixture('capMetal',region);buckle.name='Cap / buckle';root.add(buckle);return root;
}
// Two more lie on the boxes under the stairs, the bill's wings and the back of the hem touching the lid.
export const STAIR_CAPS=[{dye:'khaki',at:[-17.20,.7171,-.36],yaw:80},{dye:'mustard',at:[17.22,.9490,-.28],yaw:-100}];
export function stairCaps(){
  if(!capReady())return null;
  const root=new THREE.Group();root.name='Caps on the stairs';
  for(const {dye,at,yaw}of STAIR_CAPS){
    const cap=dyedCap(dye,'stair caps '+dye);cap.rotation.set(-CAP_REST.lean,yaw*Math.PI/180,0,'YXZ');cap.position.set(at[0],at[1]+CAP_REST.lift,at[2]);root.add(cap);
  }
  return root;
}
export const CAP_REST={lean:.229,lift:.0158};
