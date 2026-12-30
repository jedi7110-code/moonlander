import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {useMiloClothes} from '../src/obs/milo-clothes.js';
import {tube,middles,fronts,strays} from './support/surface-bend.js';

const file=await readFile(new URL('../public/assets/obs/milo/clothes.bin',import.meta.url));
useMiloClothes(file.buffer.slice(file.byteOffset,file.byteOffset+file.byteLength));
const {character,MILO_MOTIONS}=await import('./support/arm-motions.js');

const root=character(),{legs,arms,bodySkin,clothes}=root.userData,DEG=Math.PI/180;
function settle(){root.updateMatrixWorld(true);root.userData.updateWristTwists();root.updateMatrixWorld(true);bodySkin.skeleton.update();}
function stand(){
  for(const {leg,knee,boot}of legs)for(const j of [leg,knee,boot])j.rotation.set(0,0,0);
  for(const {arm,elbow,hand,side}of arms){arm.rotation.set(0,0,0);elbow.rotation.set(0,0,0);hand.rotation.set(0,side*Math.PI/2,0);} // (palms in, as he was sculpted)
  settle();
}
stand();
// (the flesh of the upper arm lies along the line from the shoulder's middle to the elbow, milo-shoulder.js: along that it must be straight)
const lying=rig=>root.userData.shoulders.rigs.find(r=>r.rig===rig).steps.at(-1).bone;
const {part}=clothes.trousers.geometry.attributes,{armRegion}=bodySkin.geometry.attributes,parts=[];
for(const side of [-1,1]){
  const leg=legs.find(l=>l.side===side),arm=arms.find(a=>a.side===side),shell=(p,i)=>p.x*side>0&&part.getX(i)<.5,skin=(p,i)=>p.x*side>0&&armRegion.getX(i)>.95;
  parts.push(['trouser leg below the knee',tube({mesh:clothes.trousers,bone:leg.knee,of:shell,from:.12,to:.45})],['trouser leg above it',tube({mesh:clothes.trousers,bone:leg.leg,of:shell,from:.60,to:.78})],
    ['forearm',tube({mesh:bodySkin,bone:arm.elbow,of:skin,from:.93,to:1.12,step:.02})],['upper arm',tube({mesh:bodySkin,bone:lying(arm),of:skin,from:1.23,to:1.31,step:.02})]);
}
// (the trousers lie in folds: of them the visible line counts, over a hand's breadth)
const cloth=name=>/trouser/.test(name),line=(name,p)=>cloth(name)?fronts(p):middles(p),rest=parts.map(([name,p])=>line(name,p));
const worst=()=>Object.fromEntries(parts.map(([name,p],i)=>[name+i,Math.max(...strays(rest[i],line(name,p),cloth(name)?2:1))]));
const straight=(limit,at,loose=limit)=>{for(const [name,degrees]of Object.entries(worst()))assert(degrees<(cloth(name)?loose:limit),`${at}: the ${name.replace(/\d$/,'')} bends by ${degrees.toFixed(0)} degrees where it has no joint`);};

test('an ankle bends at the ankle: the trouser leg above it hangs straight',()=>{
  for(const ankle of [-35,-20,20,35]){stand();for(const l of legs)l.boot.rotation.x=ankle*DEG;settle();straight(4,`ankle ${ankle}`);}
});
test('a walking knee bends at the knee, thigh and shin stay straight',()=>{
  for(const knee of [15,30,45,60])for(const ankle of [-25,30]){stand();for(const l of legs){l.leg.rotation.x=-.45*knee*DEG;l.knee.rotation.x=knee*DEG;l.boot.rotation.x=ankle*DEG;}settle();straight(5,`knee ${knee}`,10);}
});
test('an elbow bends at the elbow, and turning the palm does not swing the forearm round',()=>{
  for(const elbow of [0,25,50,80])for(const palm of [0,45,90,130]){stand();for(const a of arms){a.elbow.rotation.x=-elbow*DEG;a.hand.rotation.y=a.side*palm*DEG;}settle();straight(12,`elbow ${elbow}, palm ${palm}`);}
});
// (with the knee bent double the cloth gathers behind it and at the hem, which moves its middle)
for(const name of ['walk','stairs, up','stairs, down','ladder, up through a well','ladder, down to deck 0','gym','console','tablet','extinguisher, spraying'])test(`${name}: no arm or leg bends between its joints`,()=>{
  let k=0;for(const t of MILO_MOTIONS[name](root,1/30)){if(k++%6)continue;settle();straight(13,`${name} at ${t.toFixed(2)} s`,22);}
});
