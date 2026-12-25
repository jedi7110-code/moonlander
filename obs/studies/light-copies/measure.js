// What the light copies save, and what they look like, against the originals: the same cabin, drawn twice.
//   const {measure}=await import('/obs/@fs/…/studies/light-copies/measure.js');
//   await measure('before',{original:true})   …then, in a freshly loaded page…   await measure('after')
// Pictures go to a receiver on port 8783. As in the cabin, a view that comes close enough fetches the originals first.
export async function measure(tag,{original=false,only=null}={}){
  if(original){const swap=u=>String(u).replace(/(gear|boots|droid|milo|curtis)-light/,'$1'),f=window.fetch.bind(window);window.fetch=(u,...r)=>f(typeof u==='string'?swap(u):u,...r);const d=Object.getOwnPropertyDescriptor(HTMLImageElement.prototype,'src');Object.defineProperty(HTMLImageElement.prototype,'src',{...d,set(v){d.set.call(this,swap(v));}});}
  document.querySelectorAll('canvas').forEach(c=>c.remove());
  const C=window.C=await import('../crew-figures/cabin.js?v='+tag);await C.ready;
  const v=C.view,info=v.renderer.info,gl=v.renderer.getContext(),px=new Uint8Array(4),V=v.camera.position.constructor,PC=v.camera.constructor,out=[tag],W=1600,H=990;
  v.closePictures.add(C.curtis.userData.head.userData.closeUp);
  C.stand('milo',{x:2.9,z:.7,yaw:.35});C.stand('curtis',{x:3.75,z:.7,yaw:-.25});v.scene.updateMatrixWorld(true);
  const draw=(c,h)=>{c.updateMatrixWorld(true);v.renderer.setPixelRatio(1);v.renderer.setSize(W,H,false);v.cabinToon.update(W,H,h,16.1);v.characterToon.forEach(t=>t.update(W,H));C.toon.update(W,H);v.renderScene(c);return v.renderer.domElement;};
  // The cutaway camera of the cabin, 40 m off, and a pair of eyes somewhere in it.
  const cutaway=(aim,h)=>{const c=new PC(2*Math.atan(h/80)*180/Math.PI,W/H,1,150);c.position.set(aim[0],aim[1]+1.6,Math.sqrt(1600-2.56)+aim[2]);c.lookAt(...aim);return [c,h];};
  const eyes=(target,offset,fov)=>{const c=new PC(fov,W/H,.025,150);c.position.copy(target).add(new V(...offset));c.lookAt(target);return [c,1];};
  const face=root=>root.userData.head.userData.face.localToWorld(root.userData.head.userData.face.geometry.boundingSphere.center.clone()),droid=v.droidBay.droid.root.getWorldPosition(new V());
  const views={wide:cutaway([0,5.1,0],16.1),room:cutaway([9,8.3,-.7],4.1),crew:cutaway([3.3,C.deck+.95,.7],2.6),feet:cutaway([3.3,C.deck+.55,.7],1.9),faces:cutaway([3.3,C.deck+1.55,.7],1.9),
    robot:cutaway([droid.x,droid.y+.95,droid.z],2.7),suit:cutaway([9,8.6,-.7],1.9),
    // just before the exchange: the small pictures at their worst
    lastFaces:cutaway([3.3,C.deck+1.66,.7],.86),lastRobot:cutaway([droid.x,droid.y+1.2,droid.z],3.08),lastRoom:cutaway([9,8.3,-.7],5.02),
    pillow:eyes(face(v.milo),[.10,.02,.38],78),pillow2:eyes(face(C.curtis),[-.08,.02,.38],78)};
  const save=async(n,cv)=>{const o=document.createElement('canvas');o.width=cv.width;o.height=cv.height;o.getContext('2d').drawImage(cv,0,0);await fetch('http://127.0.0.1:8783/'+tag+'-'+n+'.png',{method:'POST',body:o.toDataURL('image/png')});};
  const memory=()=>{let tex=0,geo=0;const T=new Set(),A=new Set();v.scene.traverse(o=>{for(const m of [o.material].flat())if(m)for(const k in m){const t=m[k];if(t?.isTexture&&!T.has(t.source)){T.add(t.source);const {width:w,height:h}=t.image??{};if(w)tex+=w*h*4*(t.generateMipmaps?4/3:1);}}
    const g=o.geometry;if(g)for(const a of [g.index,...Object.values(g.attributes)]){const arr=a?.array??a?.data?.array;if(arr&&!A.has(arr)){A.add(arr);geo+=arr.byteLength;}}});return `pictures ${(tex/1e6).toFixed(0)} MB, shapes ${(geo/1e6).toFixed(0)} MB`;};
  for(const [n,[camera,h]] of Object.entries(views)){
    if(only&&!only.includes(n))continue;
    draw(camera,h);camera.updateMatrixWorld(true);
    if(!original)for(let i=0;i<60;i++){v.closePictures.update(camera,H);if(i>1&&v.closePictures.models.every(m=>m.state!=='fetching'))break;await new Promise(q=>setTimeout(q,65));}
    draw(camera,h);await save(n,draw(camera,h));const ms=[];
    for(let i=0;i<20;i++){const s=performance.now();draw(camera,h);gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,px);ms.push(performance.now()-s);}ms.sort((a,b)=>a-b);
    info.autoReset=false;info.reset();draw(camera,h);
    out.push(`${n}: ${(info.render.triangles/1e6).toFixed(2)}M triangles, ${info.render.calls} draws, ${ms[10].toFixed(1)} ms; ${memory()}; close ${v.closePictures.models.map(m=>`${m.state} ${Math.round(v.closePictures.closeness(m,H/2*camera.projectionMatrix.elements[5]))}/${m.sharp}`).join(', ')}`);info.autoReset=true;
  }
  return out.join('\n');
}
