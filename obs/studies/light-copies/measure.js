// What the light copies save, and what they look like, against the originals: the same cabin, drawn twice.
//   const {measure}=await import('/obs/@fs/…/studies/light-copies/measure.js');
//   await measure('before',{original:true})   …then, in a freshly loaded page…   await measure('after')
// Pictures go to a receiver on port 8783. suit: the closest zoom, with the originals fetched as in the cabin.
export async function measure(tag,{original=false,only=null}={}){
  if(original){const swap=u=>String(u).replace(/(gear|boots)-light/,'$1'),f=window.fetch.bind(window);window.fetch=(u,...r)=>f(typeof u==='string'?swap(u):u,...r);const d=Object.getOwnPropertyDescriptor(HTMLImageElement.prototype,'src');Object.defineProperty(HTMLImageElement.prototype,'src',{...d,set(v){d.set.call(this,swap(v));}});}
  document.querySelectorAll('canvas').forEach(c=>c.remove());
  const C=window.C=await import('/obs/@fs/Users/abedaisuke/Documents/site/moon/obs/studies/crew-figures/cabin.js?v='+tag);await C.ready;
  const v=C.view,info=v.renderer.info,gl=v.renderer.getContext(),px=new Uint8Array(4),PC=v.camera.constructor,out=[tag];
  C.stand('milo',{x:2.9,z:.7,yaw:.35});C.stand('curtis',{x:3.75,z:.7,yaw:-.25});
  const snap=(aim,h,W=1600,H=990)=>{const c=new PC(2*Math.atan(h/80)*180/Math.PI,W/H,1,150);c.position.set(aim[0],aim[1]+1.6,Math.sqrt(1600-2.56)+aim[2]);c.lookAt(...aim);c.updateMatrixWorld(true);v.renderer.setPixelRatio(1);v.renderer.setSize(W,H,false);v.cabinToon.update(W,H,h,16.1);v.characterToon.forEach(t=>t.update(W,H));C.toon.update(W,H);v.renderScene(c);snap.camera=c;return v.renderer.domElement;};
  const save=async(n,cv)=>{const o=document.createElement('canvas');o.width=cv.width;o.height=cv.height;o.getContext('2d').drawImage(cv,0,0);await fetch('http://127.0.0.1:8783/'+tag+'-'+n+'.png',{method:'POST',body:o.toDataURL('image/png')});};
  const views={wide:[[0,5.1,0],16.1],room:[[9,8.3,-.7],4.1],crew:[[3.3,C.deck+.95,.7],2.6],feet:[[3.3,C.deck+.55,.7],1.9],suit:[[9,8.6,-.7],1.9]};
  for(const [n,[aim,h]] of Object.entries(views)){
    if(only&&!only.includes(n))continue;
    snap(aim,h);if(n==='suit'&&!original)for(let i=0;i<60&&v.closePictures.models[0].state!=='large';i++){v.closePictures.update(snap.camera,990);await new Promise(q=>setTimeout(q,65));}
    await save(n,snap(aim,h));const ms=[];
    for(let i=0;i<40;i++){const s=performance.now();snap(aim,h);gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,px);ms.push(performance.now()-s);}ms.sort((a,b)=>a-b);
    info.autoReset=false;info.reset();snap(aim,h);out.push(`${n}: ${(info.render.triangles/1e6).toFixed(2)}M triangles, ${info.render.calls} draws, ${ms[20].toFixed(1)} ms (best ${ms[2].toFixed(1)})`);info.autoReset=true;}
  let tex=0,geo=0;const T=new Set(),A=new Set();v.scene.traverse(o=>{for(const m of [o.material].flat())if(m)for(const k in m){const t=m[k];if(t?.isTexture&&!T.has(t.source)){T.add(t.source);const {width:w,height:h}=t.image??{};if(w)tex+=w*h*4*(t.generateMipmaps?4/3:1);}}
    const g=o.geometry;if(g)for(const a of [g.index,...Object.values(g.attributes)]){const arr=a?.array??a?.data?.array;if(arr&&!A.has(arr)){A.add(arr);geo+=arr.byteLength;}}});
  out.push(`pictures ${(tex/1e6).toFixed(0)} MB, shapes ${(geo/1e6).toFixed(0)} MB on the GPU`);return out.join('\n');
}
