// The two rooms behind the sliding doors of the crew deck, shower and toilet: lining, floor and everything fixed in them.
// Built in studies/washrooms/build to the places the plain ones have; without the file those stay (see createBathroom).
import * as THREE from 'three';
import {cabinPlate,cabinPlateReady,loadCabinPlate,useCabinPlate} from './cabin-plate.js';
import {blockType,createSignInk,createSignMesh} from './painted-signs.js';

export const useWashrooms=(data,maps)=>useCabinPlate('wash',data,maps);
export const washroomsReady=()=>cabinPlateReady('wash');
export const loadWashrooms=options=>loadCabinPlate('wash',options);

const INK='#30352f',CREAM='#d9d5c1',SHEET={width:1024,height:256,cells:{}};
// key: [text, font size, colour, cell width, cell height, how much of the paint has gone]
const LINES={
  minutes:['4 MINUTES OF WATER EACH',46,INK,720,60,60],heat:['38 °C',30,CREAM,130,40,0],
  flush:['VACUUM FLUSH',46,INK,400,60,40],lid:['CLOSE THE LID FIRST',30,INK,400,40,20],soap:['SOAP',40,INK,150,50,20],air:['AIR',40,INK,110,50,0],
  hands:['WATER IS RECLAIMED: PAPER ONLY',34,INK,660,46,40],
};
let x=0,y=0,row=0;
for(const [key,[,,,w,h]]of Object.entries(LINES)){if(x+w>SHEET.width){x=0;y+=row+4;row=0;}SHEET.cells[key]=[x,y,w,h];x+=w+4;row=Math.max(row,h);}
function draw(cell,c,{wear}){
  for(const [key,[text,size,color,,,gone]]of Object.entries(LINES))cell(key,(w,h)=>{c.fillStyle=color;c.font=blockType(size,800);c.fillText(text,w/2,h/2+2,w-6);if(gone)wear(w,h,gone,3);});
}
let ink=null;
// On a side wall (1 right, -1 left) as in wash.py: `along` the wall is z, `out` from the lining's face.
const onWall=(side,height,z,out)=>new THREE.Matrix4().makeRotationY(-side*Math.PI/2).setPosition(side*(.755-out),height,z);
const onRear=(px,py,pz)=>new THREE.Matrix4().makeTranslation(px,py,pz);
const LETTERS={
  shower:[['minutes',onRear(0,.915,-3.7238),.420],['heat',onWall(1,1.185,-2.56,.0018),.066]],
  toilet:[['flush',onRear(.400,.854,-3.5538),.190],['lid',onRear(.400,.6785,-3.5538),.150],['soap',onWall(1,1.196,-2.76,.0894),.044],['hands',onRear(0,.931,-3.5438),.300]],
};
export function washroom(type){
  const root=cabinPlate('wash',[type==='shower'?'showerRoom':'toiletRoom','washWindow'],type+' room',{castShadow:false});if(!root)return null;
  root.name=`Washroom / ${type}`;
  const letters=createSignMesh(LETTERS[type].map(([key,frame,width])=>({key,frame,width})),{name:`Washroom lettering / ${type}`,...SHEET,ink:ink??=createSignInk({name:'Washrooms / lettering',...SHEET,draw})});
  letters.castShadow=false;letters.userData.castShadow=false;root.add(letters);return root;
}
