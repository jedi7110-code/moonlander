// Bakes the skin of the head at one age into plain sheets: what deri() gives for every place of the UV square.
import {Gpu} from '/@nobody/ortak/gpu.ts';
import {kafaKur} from '/@nobody/kafes/kafa.ts';
import {ADAM} from '/@nobody/sozlesme/kisi.ts';
import {deriIscide,deriIsi,deriTopla} from '/@nobody/doku/hazir.ts';
import {deriKod,DERI_DUZEN} from '/@nobody/doku/deri.ts';
import {kilIs} from '/@nobody/sayfa/kil_is.ts';
import {birlestir} from '/@nobody/kil/kok.ts';
import {icYas} from '/@nobody/yas/yas.ts';
const q=new URLSearchParams(location.search),age=Number(q.get('age')??34),N=Number(q.get('n')??4096),T=512,log=(...a:unknown[])=>fetch('/log',{method:'POST',body:a.join(' ')});
const save=(name:string,b:ArrayBuffer|ArrayBufferView)=>fetch('/save?name='+name,{method:'POST',body:b as BodyInit});
(async()=>{
  const t0=performance.now(),at=()=>((performance.now()-t0)/1000).toFixed(1);
  const g=await Gpu.ac();await log(at(),g.bilgi);
  const kafa=kafaKur();await log(at(),'head');
  const bakis={L:[0,0] as [number,number],R:[0,0] as [number,number]},a=kilIs({kafa,kisi:ADAM,bakis,yari:'sac'}),b=kilIs({kafa,kisi:ADAM,bakis,yari:'oteki'}),teller=birlestir(a.teller,b.teller);await log(at(),'roots',teller.kok.sayi);
  const deri=await deriIscide(g,ADAM,deriTopla(v=>Promise.resolve(deriIsi(v)),kafa,ADAM,1),Promise.resolve(teller.kok));await log(at(),'skin',JSON.stringify(deri.sureMs));
  const inner=icYas(age);deri.yasla(inner,true);await g.bitti();
  for(let i=0;i<4000&&deri.yasAdim?.(400);i++)await g.bitti();
  deri.yasla(inner,true);await g.bitti();await log(at(),'age',age,'inner',inner.toFixed(2));
  const kod=deriKod(1)+`
struct Ne{x:u32,y:u32,n:u32,t:u32}
@group(0) @binding(0) var<uniform> ne:Ne;
@group(0) @binding(1) var<storage,read_write> cik:array<vec4u>;
@compute @workgroup_size(8,8) fn pisir(@builtin(global_invocation_id) i:vec3u){
  let n=f32(ne.n);let uv=(vec2f(vec2u(ne.x,ne.y)+i.xy)+0.5)/n;let d=deri(uv,vec2f(1.0/n,0.0),vec2f(0.0,1.0/n),vec3f(0.0));
  let k=2u*(i.y*ne.t+i.x);
  cik[k]=vec4u(pack2x16float(vec2f(d.melanin,d.kan)),pack2x16float(vec2f(d.oksijen,d.sakal)),pack2x16float(d.egim),pack2x16float(vec2f(d.yukseklik,d.oyuk)));
  cik[k+1u]=vec4u(pack2x16float(d.puruz.xy),pack2x16float(vec2f(d.yag,d.parlak)),pack2x16float(vec2f(d.film,d.islak.x)),pack2x16float(vec2f(d.islak.z,d.sacil)));
}`;
  const D=g.d,l0=D.createBindGroupLayout({entries:[{binding:0,visibility:4,buffer:{type:'uniform'}},{binding:1,visibility:4,buffer:{type:'storage'}}]}),l1=D.createBindGroupLayout({entries:DERI_DUZEN(4)});
  const m=await g.modul(kod,'pisir');await log(at(),'module');
  const p=await D.createComputePipelineAsync({layout:D.createPipelineLayout({bindGroupLayouts:[l0,l1]}),compute:{module:m,entryPoint:'pisir'}});await log(at(),'pipeline');
  const kay=(b:any)=>b instanceof GPUBuffer?{buffer:b}:b instanceof GPUTexture?b.createView({dimension:'2d-array'}):b;
  const g1=D.createBindGroup({layout:l1,entries:Object.entries(deri.bag).map(([n,r])=>({binding:Number(n),resource:kay(r)}))});
  const out=g.tampon(T*T*32),u=g.duzgun(16);
  for(let y=0;y<N;y+=T)for(let x=0;x<N;x+=T){
    D.queue.writeBuffer(u,0,new Uint32Array([x,y,N,T]));
    const g0=D.createBindGroup({layout:l0,entries:[{binding:0,resource:{buffer:u}},{binding:1,resource:{buffer:out}}]}),e=D.createCommandEncoder(),c=e.beginComputePass();c.setPipeline(p);c.setBindGroup(0,g0);c.setBindGroup(1,g1);c.dispatchWorkgroups(T/8,T/8);c.end();D.queue.submit([e.finish()]);await g.bitti(0);
    await save(`t-${x/T}-${y/T}.f16`,await g.oku(out));
  }
  await save('meta.json',new TextEncoder().encode(JSON.stringify({age,inner,N,T})));
  await log(at(),'done');
})().catch(e=>log('FAILED',e?.stack??e));
