// Everything written on the stair towers: stencilled deck numbers, plates, pipe tags, and what the crew pinned up.
// One drawn sheet, one mesh per tower. Places are given on the left tower; the right one is its mirror,
// so its letters are turned round once more to read the right way.
import * as THREE from 'three';
import {blockType,createSignInk,createSignMesh} from './painted-signs.js';

const SIZE=2048,TALL=2560,REAR=-1.62,OUTER=-17.695,DECK=3.392,MID=1.696;
const INK='#2b2f2a',CREAM='#d9d5c1',RED='#a43a28';
// x, y, width, height on the sheet; pixels per metre follow from the width a sign is given.
const CELLS={
  one:[0,0,400,500],two:[400,0,400,500],three:[800,0,400,500],
  plate1:[1200,0,840,240],plate2:[1200,250,840,240],plate3:[1200,500,840,240],
  wall1:[0,2010,440,540],wall2:[450,2010,440,540],
  climb:[0,510,560,230],head:[570,510,600,120],rail:[570,640,600,100],
  coolant:[0,750,360,64],water:[370,750,360,64],oxygen:[740,750,360,64],bus:[1110,750,360,64],
  roster:[0,830,420,580],note:[430,830,380,480],recipe:[820,830,320,260],photo:[1150,830,300,360],drawing:[1460,830,260,320],swap:[1730,830,310,220],lost:[430,1320,380,250],
  laps:[820,1200,1220,770],tag:[0,1420,200,330],lucy:[210,1420,210,130],aid:[210,1560,210,190],fragile:[430,1580,380,180],load:[0,1770,420,140],
};

function draw(cell,c,{wear,random}){
  const block=blockType,hand=size=>`${size}px "Bradley Hand","Marker Felt","Comic Sans MS",cursive`;
  // Stencilled numbers, with the bridges a stencil needs.
  for(const [key,digit]of [['one','1'],['two','2'],['three','3']])cell(key,(w,h)=>{
    c.fillStyle=CREAM;c.font=block(560,900);c.fillText(digit,w/2,h*.55);
    c.globalCompositeOperation='destination-out';c.fillRect(w/2-9,0,18,h);c.globalCompositeOperation='source-over';wear(w,h,700,6);
  });
  // The same figure painted big, straight onto the wall of the top deck.
  for(const [key,digit,name]of [['wall1','1','OPERATIONS'],['wall2','2','HABITATION']])cell(key,(w,h)=>{
    c.fillStyle='#4d5e50';c.font=block(470,900);c.fillText(digit,w/2,h*.44);c.font=block(58,900);c.fillText(name,w/2,h-42,w-10);c.fillRect(6,h-84,w-12,7);wear(w,h,900,5);
  });
  // Enamel plates beside the stairs.
  const plate=(key,level,name,lines)=>cell(key,(w,h)=>{
    c.fillStyle='#26302c';c.beginPath();c.roundRect(3,3,w-6,h-6,16);c.fill();c.strokeStyle=CREAM;c.lineWidth=4;c.beginPath();c.roundRect(14,14,w-28,h-28,10);c.stroke();
    c.fillStyle='#c39a35';c.fillRect(30,30,150,h-60);c.fillStyle='#26302c';c.font=block(150,900);c.fillText(level,105,h/2+8);
    c.textAlign='left';c.fillStyle=CREAM;c.font=block(58);c.fillText(name,206,66);c.font=block(34,600);lines.forEach((line,i)=>c.fillText(line,206,126+i*46));
    for(const [x,y]of [[22,22],[w-22,22],[22,h-22],[w-22,h-22]]){c.fillStyle='#8a8a80';c.beginPath();c.arc(x,y,7,0,7);c.fill();}
    wear(w,h,240,4);
  });
  plate('plate1','1','OPERATIONS',['Bridge   Medical   EVA','↓ 2  Habitation   ↓ 3  Life support']);
  plate('plate2','2','HABITATION',['Bunks   Showers   Lounge','↑ 1  Operations   ↓ 3  Life support']);
  plate('plate3','3','LIFE SUPPORT',['Galley   Garden   Cargo','↑ 2  Habitation   ↑ 1  Operations']);
  cell('climb',(w,h)=>{c.fillStyle='#c39a35';c.beginPath();c.roundRect(3,3,w-6,h-6,12);c.fill();c.strokeStyle=c.fillStyle=INK;c.lineWidth=16;c.beginPath();c.moveTo(30,190);for(let i=0;i<4;i++){c.lineTo(30+i*40,190-i*36);c.lineTo(70+i*40,190-i*36);}c.stroke();
    c.textAlign='left';c.font=block(44,900);c.fillText('ONE HAND',250,64);c.fillText('FOR THE SHIP,',250,114);c.fillText('ONE FOR YOU',250,164);wear(w,h,240,4);});
  cell('head',(w,h)=>{c.fillStyle='#c39a35';c.font=block(74,900);c.fillText('MIND YOUR HEAD',w/2,h/2+4,w-20);wear(w,h,420,5);});
  cell('rail',(w,h)=>{c.fillStyle=CREAM;c.font=block(58,800);c.fillText('KEEP CLEAR  /  20 STEPS',w/2,h/2+4,w-20);wear(w,h,340,5);});
  for(const [key,text,bg,fg]of [['coolant','COOLANT B  ▲','#e2decb',RED],['water','WATER  ▲','#e2decb','#235c57'],['oxygen','O₂ RETURN  ▼',INK,CREAM],['bus','28 V BUS','#c39a35',INK]])cell(key,(w,h)=>{c.fillStyle=bg;c.fillRect(0,0,w,h);c.fillStyle=fg;c.font=block(42,900);c.fillText(text,w/2,h/2+3,w-24);wear(w,h,90,3);});
  // Notice board.
  const ruled=(w,h,gap,top)=>{c.strokeStyle='#8fa3b066';c.lineWidth=1.5;for(let y=top;y<h-14;y+=gap){c.beginPath();c.moveTo(16,y);c.lineTo(w-16,y);c.stroke();}};
  cell('roster',(w,h)=>{c.fillStyle='#22282a';c.font=block(34,900);c.fillText('GALLEY ROSTER',w/2,40);c.lineWidth=2;c.strokeStyle='#4a4f4a';
    const days=['MON','TUE','WED','THU','FRI','SAT','SUN'],who=['Milo','Curtis','Milo','3817','Curtis','Milo','LUCY ?!'];
    days.forEach((day,i)=>{const y=96+i*66;c.strokeRect(22,y-30,w-44,62);c.textAlign='left';c.fillStyle='#22282a';c.font=block(28,700);c.fillText(day,40,y+3);c.fillStyle=i===6?RED:'#23406a';c.font=hand(40);c.fillText(who[i],170,y+3);});});
  cell('note',(w,h)=>{ruled(w,h,42,62);c.textAlign='left';c.fillStyle='#23406a';c.font=hand(36);['Curtis —','the filter on 3 is','whistling again.','It is not a ghost.','It is NEVER a ghost.','             M.'].forEach((line,i)=>c.fillText(line,26,54+i*62,w-44));});
  cell('recipe',(w,h)=>{c.textAlign='left';c.fillStyle='#5a3522';c.font=hand(32);['Tomato soup x 2','8 toms (ours!)','1 onion, salt','NO more chili'].forEach((line,i)=>c.fillText(line,20,40+i*56,w-36));});
  const snap=(w,h,paint)=>{c.fillStyle='#efeadb';c.fillRect(0,0,w,h);c.save();c.beginPath();c.rect(18,18,w-36,h-86);c.clip();c.translate(18,18);paint(w-36,h-86);c.restore();};
  cell('photo',(w,h)=>{snap(w,h,(a,b)=>{const sky=c.createLinearGradient(0,0,0,b);sky.addColorStop(0,'#e3a562');sky.addColorStop(.55,'#d98d6a');sky.addColorStop(.56,'#3d6a78');sky.addColorStop(1,'#1f3e49');c.fillStyle=sky;c.fillRect(0,0,a,b);c.fillStyle='#ffe3a6';c.beginPath();c.arc(a*.62,b*.47,26,0,7);c.fill();c.fillStyle='#1d2a2e';c.beginPath();c.moveTo(0,b);c.lineTo(0,b*.62);c.quadraticCurveTo(a*.3,b*.58,a*.46,b*.80);c.lineTo(a*.5,b);c.fill();});c.fillStyle='#23406a';c.font=hand(34);c.fillText('home, spring',w/2,h-34);});
  cell('drawing',(w,h)=>{c.fillStyle='#efeadb';c.fillRect(0,0,w,h);c.lineWidth=7;c.strokeStyle='#d8772c';c.beginPath();c.ellipse(130,190,70,44,0,0,7);c.stroke();c.beginPath();c.arc(130,112,40,0,7);c.stroke();for(const s of [-1,1]){c.beginPath();c.moveTo(130+s*34,92);c.lineTo(130+s*30,52);c.lineTo(130+s*8,76);c.stroke();}
    c.strokeStyle='#2c2c2c';c.lineWidth=4;for(const s of [-1,1]){for(const d of [-6,6]){c.beginPath();c.moveTo(130+s*20,122);c.lineTo(130+s*74,118+d*1.6);c.stroke();}c.beginPath();c.arc(130+s*14,106,3,0,7);c.stroke();}c.fillStyle='#a43a28';c.font=hand(40);c.fillText('LUCY',130,276);});
  cell('swap',(w,h)=>{c.textAlign='left';c.fillStyle=INK;c.font=block(30,900);c.fillText('TO SWAP',20,34);c.font=hand(32);c.fillStyle='#23406a';['2 tapes (blues)','for ANY novel','with an ending'].forEach((line,i)=>c.fillText(line,20,84+i*46,w-30));});
  cell('lost',(w,h)=>{c.fillStyle=INK;c.font=block(42,900);c.fillText('MOUSE',w/2,50);c.font=hand(38);c.fillStyle=RED;c.fillText('seen on 2, near bunks',w/2,122,w-30);c.fillText('Lucy informed.',w/2,180,w-30);});
  // The other board: stairs as exercise, counted by hand.
  cell('laps',(w,h)=>{c.fillStyle='#d6d0bc';c.beginPath();c.roundRect(4,4,w-8,h-8,10);c.fill();c.fillStyle='#23406a';c.textAlign='left';c.font=hand(82);c.fillText('STAIR LAPS  (3 → 1 → 3)',40,74,w-80);c.lineWidth=5;c.strokeStyle='#23406a';c.beginPath();c.moveTo(40,126);c.lineTo(w-60,132);c.stroke();
    const row=(name,count,y,color)=>{c.fillStyle=c.strokeStyle=color;c.font=hand(70);c.fillText(name,40,y,220);c.lineWidth=7;for(let i=0;i<count;i++){const group=Math.floor(i/5),x=290+group*106+(i%5)*18;c.beginPath();if(i%5<4){c.moveTo(x+random()*4,y-34);c.lineTo(x+random()*6-3,y+32);}else{c.moveTo(x-86,y+22);c.lineTo(x+4,y-26);}c.stroke();}};
    row('Milo',38,220,'#23406a');row('Curtis',31,340,'#2d5b3a');row('3817',12,460,INK);row('Lucy',3,580,RED);
    c.font=hand(50);c.fillStyle=RED;c.fillText('(she sat down on 2 every time)',520,584,w-560);c.fillStyle='#23406a';c.font=hand(56);c.fillText('Loser cooks Sunday.',40,694);});
  cell('tag',(w,h)=>{c.fillStyle='#d9b23a';c.beginPath();c.roundRect(6,6,w-12,h-12,18);c.fill();c.fillStyle='#4c4f49';c.beginPath();c.arc(w/2,34,13,0,7);c.fill();c.fillStyle=INK;c.font=block(24,900);c.fillText('INSPECTED',w/2,80);c.font=hand(30);c.fillStyle='#23406a';['11 / 87  MJ','06 / 88  CR','12 / 88  MJ'].forEach((line,i)=>c.fillText(line,w/2,134+i*56));});
  cell('lucy',(w,h)=>{c.fillStyle='#3a2a1c';c.font=hand(78);c.fillText('LUCY',w/2,50);c.font=hand(30);c.fillText('do not crush',w/2,104);});
  cell('aid',(w,h)=>{c.fillStyle=CREAM;c.beginPath();c.roundRect(4,4,w-8,h-8,12);c.fill();c.fillStyle='#406c58';c.fillRect(w/2-20,24,40,110);c.fillRect(w/2-55,59,110,40);c.font=block(26,900);c.fillText('FIRST AID',w/2,162);});
  cell('fragile',(w,h)=>{c.strokeStyle=c.fillStyle=RED;c.lineWidth=8;c.strokeRect(10,10,w-20,h-20);c.font=block(72,900);c.fillText('FRAGILE',w/2,66);c.font=block(30,700);c.fillText('CREW SPARES / T-03',w/2,132);wear(w,h,200,4);});
  cell('load',(w,h)=>{c.fillStyle=CREAM;c.font=block(38,800);c.fillText('MAX 400 KG',w/2,46);c.font=block(28,700);c.fillText('PRESSURE STAIR / FR 02',w/2,98);wear(w,h,220,4);});
}

// [cell, wall, across (x on the rear wall, z on the outer one), height, width, height above the wall, turn in degrees]
const both=level=>{const y=level*DECK,name=['three','two','one'][level],plate=['plate3','plate2','plate1'][level];return[
  [name,'rear',-13.03,y+.56,.62,.0125],[plate,'rear',level?-15.33:-15.00,y+(level?1.62:1.43),level?.74:.60,0],
  ['coolant','rear',-13.80,y+1.52,.20,-.128+.05,90],['water','rear',-13.94,y+1.52,.20,-.128+.05,90],['tag','rear',-13.70,y+.93,.075,-.004,-6]];};
const NOTES=[['roster',-.31,.10,.20,2],['note',-.06,.13,.18,-3],['recipe',-.09,-.15,.15,4],['photo',.17,.16,.15,3],['drawing',.33,.05,.13,-5],['lost',.17,-.12,.20,-2],['swap',-.34,-.18,.115,-6]];
const BOARD=(y,list)=>list.map(([key,x,up,width,angle])=>[key,'outer',.52-x,y+1.44+up,width,.024+.0142,angle]);
const landing=y=>[['load','outer',1.72,y+.62,.34,.0125],['head','front',-16.8,y-.156,.56,2.4015]];
const TOWERS={
  left:[...both(0),...both(1),...both(2),...landing(MID),...landing(DECK+MID),...BOARD(MID,NOTES),...BOARD(DECK+MID,[['laps',0,0,.84,0]]),
    ['climb','rear',-15.00,1.63,.34,0],['wall1','rear',-16.55,2*DECK+1.95,1.25,0],['lucy','carton',0,0,.15,0]],
  right:[...both(0),...both(1),...landing(MID),...BOARD(MID,[['laps',0,0,.84,0]]),['climb','rear',-15.00,1.63,.34,0],['wall2','rear',-16.55,DECK+1.75,1.15,0]],
};
const CARTON=new THREE.Matrix4().makeRotationY(14*Math.PI/180).setPosition(-16.62,0,1.72).multiply(new THREE.Matrix4().makeTranslation(-.165,.27,.21));

let ink=null;
export function createStairTowerSigns(side){
  const mirrored=side==='right',signs=TOWERS[side].map(([key,wall,across,y,width,height,turn=0])=>{
    const frame=new THREE.Matrix4();
    if(wall==='carton')frame.copy(CARTON);
    else if(wall==='outer')frame.set(0,0,1,OUTER+height,0,1,0,y,-1,0,0,across,0,0,0,1);
    else frame.set(1,0,0,across,0,1,0,y,0,0,1,wall==='front'?height:REAR+height,0,0,0,1);
    return{key,width,frame:frame.multiply(new THREE.Matrix4().makeRotationZ((mirrored?-1:1)*turn*Math.PI/180))};
  });
  const sheet={cells:CELLS,width:SIZE,height:TALL};
  ink??=createSignInk({name:'Stair tower / lettering',...sheet,draw});
  return createSignMesh(signs,{name:'Stair tower signs',...sheet,ink,mirrored});
}
