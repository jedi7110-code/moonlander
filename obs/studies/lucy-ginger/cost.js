// What Lucy costs the running cabin: open obs.html?debug&opening=0 (add &cat=fur for the cat before her), then
//   const {cost}=await import('/obs/@fs/ABSOLUTE/PATH/studies/lucy-ginger/cost.js');await cost()
// Milliseconds for one picture of 2048 by 1536 with her in it, less the same picture without her. The graphics chip changes its pace
// from one second to the next, so the pictures take turns, one without her and one with each number of layers, and the quickest
// quarter counts. layers: numbers to try in turn; null is what the cabin itself would give her there.
import {animateCabinLucy} from '/obs/obs/lucy-cabin.js';
const PLACES={ship:[1.5,1.2,14,24],room:[1.5,1.2,7,24],body:[1.35,.62,1.75,24],face:[.35,.42,1.35,13,.38]};
export async function cost({rounds=40,mode='look',only=Object.keys(PLACES),layers=[null]}={}){
  const v=cabinView,r=v.renderer,gl=r.getContext(),d=v.catDress,c=v.cat,live=v.renderScene,draw=live.bind(v),cam=v.camera.clone(),{width:W,height:H}=v,ratio=r.getPixelRatio(),spot=[7.4,3.392,2.1],yaw=.6,px=new Uint8Array(4),out={};
  let clock=9000;const pose=()=>{d.release();c.position.set(...spot);c.visible=true;const o={time:clock+=1/60,dt:1/60,yaw,headingControlled:true,facing:1,walkDistance:0,mode,remaining:60,actionTime:6};animateCabinLucy(c,o);d.update(o);};
  v.renderScene=()=>{};r.setPixelRatio(1);r.setSize(2048,1536,false);
  try{
    for(let i=0;i<90;i++)pose();
    for(const name of only){
      const [side,up,ahead,fov,look=.22]=PLACES[name],cs=Math.cos(yaw),sn=Math.sin(yaw),kinds=[false,...layers],took=kinds.map(()=>[]);cam.fov=fov;cam.aspect=4/3;cam.near=.05;
      cam.position.set(spot[0]+side*cs+ahead*sn,spot[1]+up,spot[2]-side*sn+ahead*cs);cam.lookAt(spot[0],spot[1]+look,spot[2]);cam.updateProjectionMatrix();cam.updateMatrixWorld(true);
      for(let i=-6;i<rounds;i++)for(const [k,n] of kinds.entries()){
        pose();c.visible=n!==false;d.setDetail(cam,1536);if(n)d.setLayers(n);
        const t=performance.now();draw(cam);gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,px);if(i>=0)took[k].push(performance.now()-t);
        if(k===0&&i%5===4)await new Promise(q=>setTimeout(q,0));
      }
      const quick=a=>a.sort((x,y)=>x-y)[a.length>>2],bare=quick(took[0]);d.setDetail(cam,1536);let coat=0;c.traverse(m=>{const g=m.geometry;if(g?.isInstancedBufferGeometry)coat=g.instanceCount;});
      out[name]=`cabin ${bare.toFixed(1)}, `+layers.map((n,k)=>`she with ${n??coat} layers ${(quick(took[k+1])-bare).toFixed(1)}`).join(', ');
    }
    const t=performance.now();for(let i=0;i<300;i++)pose();out.moving=+((performance.now()-t)/300).toFixed(3);
  }finally{r.setPixelRatio(ratio);r.setSize(W,H,false);v.renderScene=live;}
  return out;
}
