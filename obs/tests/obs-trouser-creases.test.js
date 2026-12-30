// The light on the folds of the trousers is a picture on the flat pattern: it has to fit the pattern the trousers are cut from.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,stat} from 'node:fs/promises';
import {MeshStandardMaterial,ShaderLib,Vector3} from 'three';
import {createMilo,animateMilo} from '../src/obs/characters.js';
import {loadMiloBody} from '../src/obs/milo-body.js';
import {creaseHead,mirrored} from '../src/obs/trouser-creases.js';
import {wearClothes} from './support/clothes.js';

wearClothes();
await loadMiloBody('data:application/json;base64,'+(await readFile(new URL('../public/assets/obs/milo/body.json',import.meta.url))).toString('base64'));
const figure=options=>createMilo(new Proxy({},{get:(o,k)=>o[k]??=new MeshStandardMaterial()}),undefined,options);
const drawing=await readFile(new URL('../studies/clothes/creases.py',import.meta.url),'utf8');
const number=name=>Number(drawing.match(new RegExp(`${name}[^=\\n]*= (-?[.\\d]+)`))[1]);

test('the knees are rubbed pale where his knees are',()=>{
  const root=figure(),{legs,clothes}=root.userData,{pattern,cut,part}=clothes.trousers.geometry.attributes;
  root.updateMatrixWorld(true);const knee=legs[0].knee.getWorldPosition(new Vector3()).y,all=[];
  for(let i=0;i<part.count;i++)if(part.getX(i)===0&&Math.abs(pattern.getY(i)-knee)<.010)all.push(cut.getY(i));
  const at=all.reduce((a,b)=>a+b)/all.length;assert.ok(Math.abs(at-number('KNEE'))<.03,`drawn at ${number('KNEE')} of the pattern, his knee lies at ${at.toFixed(3)}`);
});

test('the trousers have room, hang smooth from the knee down on a straight leg, and lie in folds above it, on no leg like the other',()=>{
  const {clothes}=figure().userData,{position,part,cut}=clothes.trousers.geometry.attributes,round=(side,y,width=.012)=>{
    // the length once round the leg on the flat pattern: front and seat, from inseam to side seam
    let f=[9,-9],b=[9,-9];for(let i=0;i<part.count;i++){const u=cut.getX(i)*side;if(part.getX(i)!==0||u<=0||Math.abs(cut.getY(i)-y)>width)continue;const e=u<.97?f:b;e[0]=Math.min(e[0],u);e[1]=Math.max(e[1],u);}return f[1]-f[0]+b[1]-b[0];};
  for(const side of [-1,1]){const knee=round(side,-.505),hem=round(side,-.885);assert.ok(knee>.59&&knee<.63,`${knee.toFixed(3)} m round the knee`);assert.ok(hem>.48&&hem<.53&&hem<knee,`${hem.toFixed(3)} m round the hem`);}
  // how the leg goes in and out on its way down, in steps of 15 mm: its outermost place towards `way`
  const line=(side,from,to,way)=>Array.from({length:Math.round((to-from)/.015)+1},(_,k)=>{const y=from+k*.015;let far=-9;for(let i=0;i<part.count;i++)if(part.getX(i)===0&&position.getX(i)*side>.03&&Math.abs(position.getY(i)-y)<.0085)far=Math.max(far,way(position.getX(i)*side,position.getZ(i)));return far;});
  const front=(x,z)=>z,back=(x,z)=>-z,outside=x=>x,bumps=z=>z.slice(2,-2).map((_,k)=>Math.abs(z[k+2]-(z[k]+z[k+4])/2)*1000),mean=a=>a.reduce((s,v)=>s+v,0)/a.length;
  const seen={};for(const side of [1,-1])for(const [name,way]of Object.entries({front,back,outside}))seen[`${name} ${side>0?'left':'right'}`]=Math.max(...bumps(line(side,.21,.63,way)));
  // ("standing upright there are no creases at the knee": the user, 2026-12-30)
  for(const [name,most]of Object.entries(seen))assert.ok(most<2,`${name}, knee and shin: ${most.toFixed(1)} mm in or out`);
  // the thighs: how the front of either rises and falls, all over it
  const lap=side=>{const at=new Map();for(let i=0;i<part.count;i++){const u=cut.getX(i)*side,y=cut.getY(i);if(part.getX(i)!==0||u<.55||u>.72||y>-.18||y<-.38)continue;const key=[Math.round(u/.017),Math.round(y/.017)].join();if(!at.has(key))at.set(key,position.getZ(i));}return at;};
  const [left,right]=[lap(1),lap(-1)],rough=at=>{const d=[];for(const [key,z]of at){const [u,y]=key.split(',').map(Number),up=at.get([u,y+1].join()),down=at.get([u,y-1].join());if(up!==undefined&&down!==undefined)d.push(Math.abs(z-(up+down)/2)*1000);}return mean(d);};
  const both=[...left].filter(([k])=>right.has(k)).map(([k,z])=>(z-right.get(k))*1000),shift=mean(both),other=mean(both.map(v=>Math.abs(v-shift)));
  assert.ok(rough(left)>2&&rough(right)>2,`folds of ${rough(left).toFixed(1)} and ${rough(right).toFixed(1)} mm`);assert.ok(other>2.5,`the thighs differ by ${other.toFixed(1)} mm`);
});

test('the picture covers every piece of the legs, and is read by the breadths it was drawn with',async()=>{
  const {cut,part}=figure().userData.clothes.trousers.geometry.attributes;
  const [f0,f1,b0,b1]=drawing.match(/FRONT, BACK = \(([.\d]+), ([.\d]+)\), \(([.\d]+), ([.\d]+)\)/).slice(1).map(Number),[top,low]=drawing.match(/TOP, LOW = ([-.\d]+), ([-.\d]+)/).slice(1).map(Number);
  for(let i=0;i<part.count;i++){
    const u=Math.abs(cut.getX(i)),y=cut.getY(i);if(part.getX(i)!==0||y>-.02||y<-.98)continue;
    assert.ok(u<.97?u>f0&&u<f1:u>b0&&u<b1,`${u.toFixed(3)}, ${y.toFixed(3)} lies outside`);
  }
  const total=2*(f1-f0+b1-b0);
  const n=(x,d)=>x.toFixed(d).replace(/^(-?)0/,'$1');
  for(const part of [`u-${n(f0,2)}+leg*${n(f1-f0,2)}`,`u-${n(b0,2)}+${n(2*(f1-f0),2)}+leg*${n(b1-b0,2)}`,`/${total.toFixed(1)}`,`(cut.y+${n(-low,2)})/${n(top-low,2)}`])
    assert.ok(creaseHead.includes(part),`${part} in the shader`);
  const {size}=await stat(new URL('../public/assets/obs/milo/trouser-creases.webp',import.meta.url));assert.ok(size>5e4&&size<6e5,size+' bytes');
});

test('a bent hip and knee reach the folds of that leg only, and Curtis wears the trousers as in a mirror',()=>{
  const root=figure(),{legs,clothes}=root.userData,bends=clothes.trousers.userData.bends.value,compiled=mesh=>{const shader={uniforms:{},...structuredClone({vertexShader:ShaderLib.standard.vertexShader,fragmentShader:ShaderLib.standard.fragmentShader})};mesh.material.onBeforeCompile(shader);return shader;};
  animateMilo(root,{moving:false,climbing:false,facing:1,time:0});root.updateMatrixWorld(true);
  assert.ok(Math.max(...bends.toArray())<.05,'standing: '+bends.toArray().map(v=>v.toFixed(2)));
  const right=legs.find(l=>l.side<0);right.leg.rotation.x=-1.2;right.knee.rotation.x=1.4;root.updateMatrixWorld(true);
  assert.ok(bends.x>.6&&bends.z>.6&&Math.abs(bends.y)<.05&&bends.w<.05,'his right leg bent: '+bends.toArray().map(v=>v.toFixed(2)));
  const milo=compiled(clothes.trousers),curtis=compiled(figure({wear:{openShirt:{}}}).userData.clothes.trousers);
  assert.equal(milo.uniforms.creaseBends.value,bends);assert.notEqual(milo.uniforms.creaseSwap.value,curtis.uniforms.creaseSwap.value);assert.ok(curtis.uniforms.creaseRubbed.value>milo.uniforms.creaseRubbed.value);
  const {geometry:{attributes:a}}=clothes.trousers,{geometry:{attributes:b}}=figure({wear:{openShirt:{}}}).userData.clothes.trousers;
  for(const i of [10,900,4000])for(const name of ['position','cut','pattern'])assert.equal(b[name].getX(i),-a[name].getX(i));
  // twice in the mirror is as it was
  const garment={geometry:clothes.trousers.geometry,joints:null,bones:['Milo skin L_leg','Milo skin R_knee','Milo skin spine'],share:[{kind:'hip',side:-1}]},once=mirrored(garment),twice=mirrored(once);
  assert.deepEqual(once.bones,['Milo skin R_leg','Milo skin L_knee','Milo skin spine']);assert.deepEqual(twice.bones,garment.bones);assert.deepEqual(twice.share,garment.share);assert.deepEqual([...twice.geometry.index.array.slice(0,60)],[...garment.geometry.index.array.slice(0,60)]);
  // only the trousers pay for it
  assert.ok(milo.fragmentShader.includes('creaseAt')&&!compiled(clothes.tee).fragmentShader.includes('creaseAt'));
});
