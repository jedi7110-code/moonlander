// The flesh of the trial cat (studies/lucy-ginger): what to add to her skin at rest so that it is round and lies
// on the floor once the bones sit, lie, stretch or sleep, and the lids that close over her eyes.
import {Matrix4,Quaternion,Vector3} from 'three';

const V=(x,y,z)=>new Vector3(x,y,z);
export const smooth=(a,b,t)=>{const u=Math.max(0,Math.min(1,(t-a)/(b-a)));return u*u*(3-2*u);};

// The skin of one part as the bones hold it now: its points and each one's matrix.
function posed(cat,i){
  const {skeleton}=cat.rig,{position:pos,skinIndex:si,skinWeight:sw}=cat.skins[i].geometry.attributes,e=new Float64Array(16);
  const mats=skeleton.bones.map((b,k)=>new Matrix4().compose(b.position,b.quaternion,V(1,1,1)).multiply(skeleton.boneInverses[k]));
  return {at(v){
    e.fill(0);for(let k=0;k<4;k++){const w=sw.getComponent(v,k);if(w)mats[si.getComponent(v,k)].elements.forEach((q,n)=>{e[n]+=q*w;});}
    const M=new Matrix4().fromArray(e);return {M,p:V(pos.getX(v),pos.getY(v),pos.getZ(v)).applyMatrix4(M)};
  },count:pos.count};
}
// Where the skins of body and head overlap, along the neck from inside the breast (studies/lucy-ginger/build.py): each
// ends under the other. Handed back: how deep a point of the skin at rest lies there.
const ROOT=V(0,.165,.030),ALONG=V(0,.685,.728).normalize(),CUT=.020,HOLD=.052;
const dive=(p,head)=>{const s=(p.y-ROOT.y)*ALONG.y+(p.z-ROOT.z)*ALONG.z;return .004*(head?smooth(CUT+.020,CUT,s):smooth(HOLD-.012,HOLD+.002,s));};

// Her front runs from the throat to the fore legs in one even line, the same for body and head. Handed back: how
// far forward a point of part i must go, posed at p and at rest at q. low, high: the heights the line spans; order 2
// allows it one bend only; apart: in this pose the two skins have come away from each other, and each finds the line by itself. turn: with the
// neck stretched forward the line lies along its underside, so many degrees from the upright; low and high run along it. taut: no curve
// but a cord drawn tight along the head's own skin, which bridges the hollow under her throat and pulls nothing in.
export function breastLine(cat,{low,high,back=0,order=3,apart=false,turn=0,taut=false}){
  const co=Math.cos(turn*Math.PI/180),si=Math.sin(turn*Math.PI/180),lay=p=>V(p.x,p.y*co+p.z*si,p.z*co-p.y*si);
  const n=30,step=(high-low)/(n-1),mid=cat.rig.bones.pelvis.position.x,blank=()=>new Float64Array(n).fill(-1),reach=apart?.0032:.006;
  const fronts=cat.skins.map((_,i)=>{const front=blank(),skin=posed(cat,i);for(let v=0;v<skin.count;v++){const p=lay(skin.at(v).p);if(Math.abs(p.x-mid)>.012||p.z<back)continue;for(let k=0;k<n;k++)if(Math.abs(p.y-low-k*step)<reach)front[k]=Math.max(front[k],p.z);}return front;});
  const front=blank().map((_,k)=>Math.max(...fronts.map(f=>f[k])));
  const even=a=>{for(let r=0;r<4;r++){const b=a.slice();for(let k=1;k<n-1;k++)a[k]=(b[k-1]+2*b[k]+b[k+1])/4;}return a;};
  if(!apart)even(front);
  // A cubic (or less) through all heights, least squares, eased in at both ends.
  const X=[...front.keys()].filter(k=>front[k]>-1),A=Array.from({length:4},()=>new Float64Array(5));
  for(const k of X){const t=k/(n-1),b=[1,t,t*t,order>2?t*t*t:0],w=k<2||k>n-3?4:1;for(let r=0;r<4;r++){for(let c=0;c<4;c++)A[r][c]+=w*b[r]*b[c];A[r][4]+=w*b[r]*front[k];}}
  if(order<3)A[3][3]=1;
  for(let r=0;r<4;r++){const q=A[r][r];for(let c=r;c<5;c++)A[r][c]/=q;for(let o=0;o<4;o++)if(o!==r){const f=A[o][r];for(let c=r;c<5;c++)A[o][c]-=f*A[r][c];}}
  const cubic=t=>A[0][4]+t*(A[1][4]+t*(A[2][4]+t*A[3][4]));
  // The cord: from every height the highest straight line between two others that pass it on either side.
  const cord=f=>even(f.map((v,k)=>{let most=v;for(let a=0;a<k;a++)if(f[a]>-1)for(let b=k+1;b<n;b++)if(f[b]>-1)most=Math.max(most,f[a]+(f[b]-f[a])*(k-a)/(b-a));return most;}));
  // Close by the breast the hollow is as deep as a little farther out, or a slit would stay open along it.
  const bare=f=>f.map((v,k)=>Math.min(...[-2,-1,0,1,2].map(o=>f[k+o]).filter(z=>z>-1),v>-1?v:Infinity));
  const lines=taut?fronts.map((f,i)=>{if(i!==cat.face)return {z:f,shift:blank().fill(0)};const most=cord(f),z=bare(f);return {z,most,shift:most.map((v,k)=>f[k]>-1?Math.max(0,v-z[k]):0)};}):apart?fronts.map(f=>{                          // heights a skin does not reach take the nearest it has
    const has=[...f.keys()].filter(k=>f[k]>-1),z=f.map((v,k)=>v>-1||!has.length?v:f[has.reduce((a,b)=>Math.abs(b-k)<Math.abs(a-k)?b:a)]);return {z,shift:z.map((v,k)=>cubic(k/(n-1))-v)};
  }):[{z:front,shift:even(front.map((z,k)=>cubic(k/(n-1))-z))}];
  const line=(at,q,i)=>{
    const p=lay(at),t=(p.y-low)/step;if(t<=0||t>=n-1)return 0;
    const l=lines[apart||taut?i:0],k=Math.floor(t),z=l.z[k]+(l.z[k+1]-l.z[k])*(t-k);let d=l.shift[k]+(l.shift[k+1]-l.shift[k])*(t-k);
    if(taut&&!d)return 0;
    if(l.most)d=Math.min(d,Math.max(0,l.most[k]+(l.most[k+1]-l.most[k])*(t-k)-p.z));
    if(apart)d-=dive(q,i===cat.face);
    return d*smooth(0,taut?3:6,t)*smooth(n-1,n-7,t)*smooth(.055,.004,z-p.z)*smooth(.055,.006,Math.abs(p.x-mid));
  };
  line.out=V(0,-si,co);return line;
}

// Head low between the fore legs, her nape would fall in behind the skull as if the neck were broken, and the shoulders stand out behind it.
// Instead one hollow line runs from behind the ears to the loin, `sag` under the straight one at its deepest: skin that lies under it comes up,
// skin that stands over it goes down. The skull itself keeps its shape. skins: her skin so far. Handed back: how far up a point of it goes,
// posed at p and at rest at q.
export function napeLine(cat,skins,{sag,wide=[.012,.054]}){
  const {pelvis,'Bone.001':loin,'Bone.004':skull}=cat.rig.bones,mid=pelvis.position.x,low=loin.position.z+.018,high=skull.position.z+.010,n=64,step=(high-low)/(n-1),top=new Float64Array(n).fill(-1);
  // The height of the skin along the middle of her, read off its edges: on her back the points stand far apart.
  for(const {p,ring} of skins)p.forEach((a,j)=>{for(const o of ring[j]){
    const b=p[o];if(o<j||Math.max(a.z,b.z)<low-step||Math.min(Math.abs(a.x-mid),Math.abs(b.x-mid))>.02)continue;
    const m=Math.ceil(a.distanceTo(b)/.0008);for(let k=0;k<=m;k++){const t=k/m,c=Math.round((a.z+(b.z-a.z)*t-low)/step);if(c>=0&&c<n&&Math.abs(a.x+(b.x-a.x)*t-mid)<.010)top[c]=Math.max(top[c],a.y+(b.y-a.y)*t);}
  }});
  const rise=top.map((v,k)=>{const u=k/(n-1);return top[0]+(top[n-1]-top[0])*u-4*sag*u*(1-u)-v;});
  for(let r=0;r<2;r++){const b=rise.slice();for(let k=1;k<n-1;k++)rise[k]=(b[k-1]+2*b[k]+b[k+1])/4;}
  return (p,q,head)=>{
    const s=(q.y-ROOT.y)*ALONG.y+(q.z-ROOT.z)*ALONG.z,front=(q.z-ROOT.z)*ALONG.y-(q.y-ROOT.y)*ALONG.z;
    // The neck is drawn in so far that the edge of the body's skin would look out over the head's: it goes deeper under it.
    const under=head?0:.014*smooth(HOLD-.011,HOLD-.001,s)*smooth(.012,-.010,front);
    const t=(p.z-low)/step;if(t<=0||t>=n-1)return -under;
    const k=Math.floor(t),at=a=>a[k]+(a[k+1]-a[k])*(t-k);
    return -under+at(rise)*smooth(.034,.006,at(top)-p.y)*smooth(wide[1],wide[0],Math.abs(p.x-mid))*smooth(.132,.108,s);
  };
}

// The unwraps cut the skin into islands: one point per place, and who stands next to whom.
function welded(g){
  const pos=g.attributes.position,n=pos.count,key=new Map(),own=new Int32Array(n),first=[];
  for(let i=0;i<n;i++){const k=[pos.getX(i),pos.getY(i),pos.getZ(i)].map(v=>Math.round(v*1e5)).join();if(!key.has(k)){key.set(k,first.length);first.push(i);}own[i]=key.get(k);}
  const near=first.map(()=>new Set()),tri=g.index.array;
  for(let t=0;t<tri.length;t+=3){const [a,b,c]=[own[tri[t]],own[tri[t+1]],own[tri[t+2]]];near[a].add(b).add(c);near[b].add(a).add(c);near[c].add(a).add(b);}
  return {own,first,ring:near.map(s=>[...s]),tri};
}
function normalsOf(p,{own,tri}){
  const out=p.map(()=>new Vector3()),u=new Vector3(),v=new Vector3();
  for(let t=0;t<tri.length;t+=3){const [a,b,c]=[own[tri[t]],own[tri[t+1]],own[tri[t+2]]];u.copy(p[b]).sub(p[a]).cross(v.copy(p[c]).sub(p[a]));out[a].add(u);out[b].add(u);out[c].add(u);}
  return out.map(v=>v.normalize());
}

// Skin drawn afresh between its edges, as even as a sheet can be: the free points go where the bends of the whole come out least, and
// the sheet meets the skin around it without a kink. rest: the skin at rest, whose grain it keeps. Least squares, by conjugate gradients.
function drawSheet(p,rest,ring,free){
  const m=p.length,row=[],own=[];for(let j=0;j<m;j++)if(free[j]||ring[j].some(o=>free[o]))row.push(j);for(let j=0;j<m;j++)if(free[j])own.push(j);
  const share=row.map(j=>{const w=ring[j].map(o=>1/Math.max(1e-5,rest[j].distanceTo(rest[o]))),sum=w.reduce((a,b)=>a+b,0);return w.map(v=>v/sum);});
  const bends=x=>{const y=new Float64Array(m);row.forEach((j,a)=>{let v=x[j];const w=share[a],near=ring[j];for(let k=0;k<near.length;k++)v-=w[k]*x[near[k]];y[j]=v;});return y;};
  const back=y=>{const x=new Float64Array(m);row.forEach((j,a)=>{const v=y[j],w=share[a],near=ring[j];x[j]+=v;for(let k=0;k<near.length;k++)x[near[k]]-=w[k]*v;});for(let j=0;j<m;j++)if(!free[j])x[j]=0;return x;};
  const dot=(a,b)=>{let v=0;for(const j of own)v+=a[j]*b[j];return v;};
  for(const axis of ['x','y','z']){
    const x=Float64Array.from(p,v=>v[axis]),g=back(bends(x)).map(v=>-v),q=g.slice();let size=dot(g,g);const enough=size*1e-10;
    for(let n=0;n<1500&&size>enough;n++){const h=back(bends(q)),a=size/dot(q,h);for(const j of own){x[j]+=a*q[j];g[j]-=a*h[j];}const next=dot(g,g);for(const j of own)q[j]=g[j]+next/size*q[j];size=next;}
    for(const j of own)p[j][axis]=x[j];
  }
}

// The shape of part `index` in the pose the bones hold now. masses: round flesh, middle and radii, x to either side;
// `on` names the bones whose skin it may move. press: how far above the floor her weight still flattens her.
// sheet: the head's skin is drawn afresh in one piece, without a fold, between these two heights along the neck, at the nape and at the throat.
// nape: napeLine's lift, which is measured on this skin as it is before: look hands that back.
export function shapeRest(cat,index,{masses=[],line=null,press=0,rounds=5,sheet=null,nape=null,look=false}){
  const {skeleton,bones}=cat.rig,names=skeleton.bones.map(b=>b.name),g=cat.skins[index].geometry,pos=g.attributes.position,nor=g.attributes.normal,si=g.attributes.skinIndex,sw=g.attributes.skinWeight,n=pos.count;
  const net=g.userData.welded??=welded(g),{own,first,ring}=net,m=first.length,skin=[],p=[],now=posed(cat,index);
  for(const i of first){const {M,p:q}=now.at(i);skin.push(M);p.push(q);}
  const held=(j,list,side)=>{let sum=0;const i=first[j];for(let k=0;k<4;k++){const name=names[si.getComponent(i,k)];if(list.some(o=>o.endsWith('_')?name===o+side:name===o))sum+=sw.getComponent(i,k);}return sum;};
  const mid=bones.pelvis.position.x,start=p.map(v=>v.clone()),free=new Float32Array(m),ground=cat.floor+.0015;
  const lumps=masses.flatMap(({at,r,on})=>(at[0]?[1,-1]:[0]).map(x=>({x,r,c:V(mid+x*at[0],at[1],at[2]),
    grip:Float32Array.from({length:m},(_,j)=>smooth(.05,.45,x?held(j,on,x>0?'L':'R'):Math.max(held(j,on,'L'),held(j,on,'R'))))})));
  const d=new Vector3(),swell=()=>{
    for(const {x,r,c,grip} of lumps)for(let j=0;j<m;j++){
      if(!grip[j])continue;
      d.copy(p[j]).sub(c);const l=Math.hypot(d.x/r[0],d.y/r[1],d.z/r[2]);
      if(x&&d.x*x<-.6*r[0])continue;                          // a haunch swells outwards, not through her
      free[j]=Math.max(free[j],grip[j]*smooth(1.5,1.05,l));
      if(l<1&&l>.15)p[j].addScaledVector(d,(1/l-1)*grip[j]);
    }
  };
  const sweep=k=>{const next=p.map((v,j)=>{if(free[j]<.02)return v;const a=new Vector3();for(const o of ring[j])a.add(p[o]);return v.clone().lerp(a.multiplyScalar(1/ring[j].length),k*free[j]);});for(let j=0;j<m;j++)p[j].copy(next[j]);};
  const down=()=>{for(let j=0;j<m;j++)if(p[j].y<ground)p[j].y=ground;};
  if(line)p.forEach((q,j)=>{q.addScaledVector(line.out,line(q,V(pos.getX(first[j]),pos.getY(first[j]),pos.getZ(first[j])),index));});
  if(sheet&&index===cat.face){
    const rest=first.map(i=>V(pos.getX(i),pos.getY(i),pos.getZ(i)));
    rest.forEach((q,j)=>{const y=q.y-ROOT.y,z=q.z-ROOT.z,s=y*ALONG.y+z*ALONG.z,front=smooth(-.03,.03,z*ALONG.y-y*ALONG.z);const [low,high]=[0,1].map(k=>sheet.nape[k]+(sheet.throat[k]-sheet.nape[k])*front);free[j]=s>low&&s<high?1:0;});
    drawSheet(p,rest,ring,free);const loose=free.slice();for(let j=0;j<m;j++)if(!loose[j]&&ring[j].some(o=>loose[o]))free[j]=.25;
  }
  if(look)return {p,ring};
  if(nape)p.map((q,j)=>nape(q,V(pos.getX(first[j]),pos.getY(first[j]),pos.getZ(first[j])),index===cat.face)).forEach((up,j)=>{p[j].y+=up;free[j]=Math.max(free[j],smooth(0,.004,Math.abs(up)));});
  if(nape&&index===cat.face)for(let i=0;i<120;i++)sweep(.6);      // the neck drawn in, its skin would lie in folds
  // Swell and smooth by turns: smoothing alone would draw the leg thin again.
  if(lumps.length){
    for(let k=0;k<rounds;k++){swell();for(let i=0;i<5;i++)sweep(.6);}
    swell();for(let i=0;i<3;i++)sweep(.5);
    for(let k=0;k<2;k++)free.set(free.map((v,j)=>ring[j].reduce((s,o)=>s+free[o],0)/ring[j].length*.5+v*.5));
    sweep(.5);sweep(.5);
    for(let j=0;j<m;j++)if(free[j]>.02)p[j].y=Math.max(p[j].y,ground);
  }
  if(press){                                                 // what would sink into the floor spreads on it, and the skin round it gives
    for(let j=0;j<m;j++)free[j]=Math.max(free[j],.8*smooth(ground+press,ground-.002,start[j].y));
    down();for(let i=0;i<8;i++){sweep(.5);down();}
  }
  // Back through each point's own matrix, with the light on the new surface.
  const turned=normalsOf(p,net),shift=new Float32Array(n*3),tilt=new Float32Array(n*3),back=skin.map(M=>M.clone().invert()),u=new Vector3(),v=new Vector3();
  for(let i=0;i<n;i++){
    const j=own[i],far=p[j].distanceTo(start[j]);if(free[j]<.004&&far<1e-6)continue;
    u.copy(p[j]).applyMatrix4(back[j]);shift.set([u.x-pos.getX(i),u.y-pos.getY(i),u.z-pos.getZ(i)],i*3);
    v.copy(turned[j]).transformDirection(back[j]);const w=Math.min(1,free[j]*4);
    tilt.set([(v.x-nor.getX(i))*w,(v.y-nor.getY(i))*w,(v.z-nor.getZ(i))*w],i*3);
  }
  return {shift,tilt};
}

// Closed eyes: the furred lids slide over the balls and meet a little below the middle.
const LID={brow:50,cheek:34,seam:.30};                      // degrees of skin above and below the edge that give way, and where the lids meet
export function shutEyes(cat,index){
  const g=cat.skins[index].geometry,pos=g.attributes.position,nor=g.attributes.normal,n=pos.count,net=g.userData.welded??=welded(g),{own,first}=net;
  const p=first.map(i=>V(pos.getX(i),pos.getY(i),pos.getZ(i))),moved=new Uint8Array(p.length),loose=new Float32Array(p.length),home=p.map(q=>q.clone()),before=normalsOf(p,net),v=new Vector3(),DEG=180/Math.PI;
  cat.eyes.forEach((eye,k)=>{
    const mx=k?.09:-.09,to=eye.quaternion.clone(),from=to.clone().invert(),r=eye.scale.x,near=[];
    p.forEach((q,j)=>{v.copy(q).sub(eye.position).applyQuaternion(from).divideScalar(r);if(v.z>-.1&&v.length()<2.8)near.push([j,v.clone()]);});
    // The opening as she has it: the innermost point of the edge in every direction, then the edge above and below each x.
    const rays=60,edge=Array(rays).fill(null),wide=q=>Math.hypot((q.x-mx)*.8,q.y-.06),up=q=>Math.atan2(q.y,q.z)*DEG;
    for(const [,q] of near){if(q.length()<.985||q.z<.3)continue;const k=Math.floor((Math.atan2(q.y-.06,(q.x-mx)*.8)/(2*Math.PI)+1)*rays)%rays;if(!edge[k]||wide(q)<wide(edge[k]))edge[k]=q;}
    const ring=edge.filter(Boolean),rim=ring.map((q,k)=>{const a=ring.at(k-1),b=ring[(k+1)%ring.length];return V((a.x+2*q.x+b.x)/4,(a.y+2*q.y+b.y)/4,(a.z+2*q.z+b.z)/4);}),left=rim.reduce((a,q)=>q.x<a.x?q:a),right=rim.reduce((a,q)=>q.x>a.x?q:a),chord=x=>up(left)+(up(right)-up(left))*(x-left.x)/(right.x-left.x);
    const side=sign=>[left,...rim.filter(q=>q!==left&&q!==right&&(up(q)-chord(q.x))*sign>0).sort((a,b)=>a.x-b.x),right].map(q=>[q.x,up(q)]);
    const read=(list,x)=>{if(x<=list[0][0])return list[0][1];for(let i=1;i<list.length;i++)if(x<=list[i][0]){const [a,b]=[list[i-1],list[i]];return a[1]+(b[1]-a[1])*(x-a[0])/Math.max(1e-6,b[0]-a[0]);}return list.at(-1)[1];};
    const over=side(1),under=side(-1),seamAt=x=>{const low=read(under,x);return low+LID.seam*(read(over,x)-low);};
    // How far each edge travels, looked up blurred: away from the edge the skin follows more widely and more gently.
    const steps=81,grid=[...Array(steps).keys()].map(k=>-1.6+3.2*k/(steps-1)),inset=.08,run=.34,
      // Past the corners the pull runs out over a stretch of skin, or a groove would stand there.
      ease=f=>x=>x>right.x-inset?f(right.x-inset)*(1-smooth(0,run,x-right.x+inset)):x<left.x+inset?f(left.x+inset)*(1-smooth(0,run,left.x+inset-x)):f(x),
      lap=x=>2+5*smooth(.30,.06,Math.min(x-left.x,right.x-x)),way={over:grid.map(ease(x=>seamAt(x)-lap(x)-read(over,x))),under:grid.map(ease(x=>seamAt(x)+2-read(under,x)))};
    const travel=(list,x,spread)=>{let sum=0,w=0;grid.forEach((q,k)=>{const e=Math.exp(-(((q-x)/spread)**2));sum+=e*list[k];w+=e;});return sum/w;};
    for(const [j,q] of near){
      const e=up(q),top=e>seamAt(q.x),out=Math.max(0,top?e-read(over,q.x):read(under,q.x)-e),u=out/(top?LID.brow:LID.cheek),far=q.length();
      if(u>=1)continue;
      const turn=travel(top?way.over:way.under,q.x,.045+.42*u)*(1-smooth(0,1,u))*smooth(2.7,1.7,far);if(Math.abs(turn)<.05)continue;
      const a=(e+turn)/DEG,flat=Math.hypot(q.y,q.z),full=Math.sqrt(Math.max(.02,(top?1.085:1.05)**2-q.x*q.x)),give=Math.min(1,Math.abs(turn)/12)*(1-u);
      const l=flat+(Math.max(flat,full)-flat)*give*smooth(.86,.97,far);   // the lining behind the edge stays behind it
      p[j].set(q.x,l*Math.sin(a),l*Math.cos(a)).multiplyScalar(r).applyQuaternion(to).add(eye.position);moved[j]=1;loose[j]=smooth(.06,.40,u);
    }
  });
  // Away from the edge the skin shares out what it is pulled by: no groove runs from the corner of the eye.
  let pull=p.map((q,j)=>q.clone().sub(home[j]));
  for(let k=0;k<24;k++)pull=pull.map((d,j)=>{const w=moved[j]?loose[j]:net.ring[j].some(o=>moved[o])?1:0;if(!w)return d;const a=new Vector3();for(const o of net.ring[j])a.add(pull[o]);return d.clone().lerp(a.multiplyScalar(1/net.ring[j].length),.6*w);});
  pull.forEach((d,j)=>{if(d.lengthSq()>1e-12){p[j].copy(home[j]).add(d);moved[j]=1;}});
  const after=normalsOf(p,net),shift=new Float32Array(n*3),tilt=new Float32Array(n*3);
  for(let i=0;i<n;i++){const j=own[i];if(!moved[j]&&before[j].distanceToSquared(after[j])<1e-8)continue;shift.set([p[j].x-pos.getX(i),p[j].y-pos.getY(i),p[j].z-pos.getZ(i)],i*3);v.copy(after[j]).sub(before[j]);tilt.set([v.x,v.y,v.z],i*3);}
  return {shift,tilt};
}

// Afraid, she turns her ears out and back and lays them low. Each bends over the line where it stands on the skull: a middle on that
// line, its upright, the length over which the bend is shared out, and degrees: opening turned outwards, tipped outwards, tipped back.
// A head of another size (studies/lucy-ginger/head-size.mjs) brings its own middle and length.
export const EARS={root:[.0345,.278,.104],up:[.69,.72,0],over:.018,open:52,out:30,back:16};
export function layEars(cat,index){
  const {root:at,over}={...EARS,...cat.ears},up=V(...EARS.up).normalize(),D=Math.PI/180,q=new Quaternion(),one=new Quaternion(),v=new Vector3(),n=new Vector3();
  const bend=side=>{const turn=(axis,a)=>new Quaternion().setFromAxisAngle(axis,a*D);
    return turn(V(0,0,1),-side*EARS.out).multiply(turn(V(1,0,0),-EARS.back)).multiply(turn(V(side*.35,.94,0).normalize(),side*EARS.open));};
  const bends={1:bend(1),'-1':bend(-1)};
  const lay=(pos,nor)=>{
    const shift=new Float32Array(pos.count*3),tilt=nor&&new Float32Array(pos.count*3);
    for(let i=0;i<pos.count;i++){
      const x=pos.getX(i),side=x>0?1:-1,root=V(side*at[0],at[1],at[2]);v.fromBufferAttribute(pos,i).sub(root);
      const w=smooth(0,over,side*v.x*up.x+v.y*up.y);if(!w)continue;
      q.copy(one).slerp(bends[side],w);n.copy(v).applyQuaternion(q).sub(v);shift.set([n.x,n.y,n.z],i*3);
      if(nor){n.fromBufferAttribute(nor,i);v.copy(n).applyQuaternion(q).sub(n);tilt.set([v.x,v.y,v.z],i*3);}
    }
    return {shift,tilt};
  };
  const g=cat.skins[index].geometry.attributes;return {skin:lay(g.position,g.normal),tufts:lay(cat.tufts.geometry.attributes.position).shift};
}
