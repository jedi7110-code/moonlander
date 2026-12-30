// node head.mjs SRC OUT AGE : the head at one age, eyes open and shut, as plain arrays
import fs from 'node:fs';import path from 'node:path';import {pathToFileURL} from 'node:url';
const [,,src,out,shown]=process.argv,at=p=>import(pathToFileURL(path.join(src,'src',p)));
const {kafaKur}=await at('kafes/kafa.ts'),{BOLGELER}=await at('sozlesme/kafa.ts'),{icYas}=await at('yas/yas.ts'),O=await at('goz/kapak_oynat.ts');
const {agirlik,ANAHTAR}=await at('yas/yas.ts'),age=icYas(Number(shown)),base=kafaKur(),k=kafaKur({yas:age}),ana=O.kurguAl(base);
// Lids are recorded at the ages he was measured at; between them his page mixes the records, and so does this.
const add=(p,q,w)=>{for(let i=0;i<p.length;i++)p[i]+=w*q[i];},open=k.konum.slice(),shut=k.konum.slice();
agirlik(age).forEach((w,i)=>{
  if(w<1e-4)return;const y=ANAHTAR[i],head=y===58?base:kafaKur({yas:y}),own=y===58?ana:O.kurguEs(head,ana,y);
  const move=hal=>{const p=new Float32Array(k.konum.length);O.kaymaUygula(p,O.kapakKayma(head,hal,own));return p;};
  add(open,move({L:O.halBul(1,[0,0],0,'L'),R:O.halBul(1,[0,0],0,'R')}),w);add(shut,move({L:O.sonHal('L',y),R:O.sonHal('R',y)}),w);
});
const save=(n,a)=>fs.writeFileSync(path.join(out,n),Buffer.from(a.buffer,a.byteOffset,a.byteLength));
save('open.f32',open);save('shut.f32',shut);save('uv.f32',k.uv);save('ucgen.u32',k.ucgen);save('asil.u32',k.asil);save('bolge.u8',k.bolge);save('cene.f32',k.cene);save('kalinlik.f32',k.kalinlik);
for(const m of Object.keys(k.maske))save(`maske-${m}.f32`,k.maske[m]);
fs.writeFileSync(path.join(out,'meta.json'),JSON.stringify({BOLGELER,nokta:k.nokta,goz:k.goz,egri:Object.fromEntries(Object.entries(k.egri).map(([n,a])=>[n,[...a]])),maske:Object.keys(k.maske),shown:Number(shown),age}));
let m=0;for(let i=0;i<open.length;i++)m=Math.max(m,Math.abs(open[i]-shut[i]));console.log('points',open.length/3,'triangles',k.ucgen.length/3,'inner age',age.toFixed(2),'lid moves up to',(m*1000).toFixed(1),'mm');
