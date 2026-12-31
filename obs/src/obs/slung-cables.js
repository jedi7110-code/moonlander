// The bundles of cable slung along the open side of every deck (`festoon` in studies/deck-frame/build/frame.py). They are part
// of the ceiling, in one piece with it. Where somebody runs his head into one of them, that one is taken out of the ceiling and
// hung up again here, at the same place: every cable with its own weight, tension and stiffness, held in its gland at either
// end and clamped to the others where the rings are. They are power cables, copper within rubber: whoever gets his head under
// them can heave them up a little, with all that weight on it, and when he lets go they drop back and are soon still.
import {BufferAttribute,BufferGeometry,DynamicDrawUsage,Matrix4,Mesh,Quaternion,Vector3} from 'three';
import {cabinPlateReady,cabinShapes} from './cabin-plate.js';
import {CABIN_FLOOR_Y} from './layout.js';

const v=(x=0,y=0,z=0)=>new Vector3(x,y,z),clamp=(x,a,b)=>Math.min(b,Math.max(a,x));
const RINGS=13,SIDES=8;
export const NODES=41;

/* ---------------------------------------------------------------------------------------------- what hangs there */
// The pieces of a shape that lie wholly within the strip the bundles hang in.
function pieces(geometry,floorY){
  const p=geometry.attributes.position,n=p.count,up=new Int32Array(n),index=geometry.index.array,at=new Map(),found=new Map();
  for(let i=0;i<n;i++)up[i]=i;
  const root=i=>{while(up[i]!==i)i=up[i]=up[up[i]];return i;};
  for(let i=0;i<index.length;i+=3){const a=root(index[i]);up[root(index[i+1])]=a;up[root(index[i+2])]=a;}
  // (points that lie on one another belong together: a seam in the paint cuts a shape apart)
  for(let i=0;i<n;i++){
    if(p.getZ(i)<2.1||p.getZ(i)>2.42)continue;
    const key=`${Math.round(p.getX(i)*4e3)},${Math.round(p.getY(i)*4e3)},${Math.round(p.getZ(i)*4e3)}`,was=at.get(key);
    if(was===undefined)at.set(key,i);else up[root(i)]=root(was);
  }
  for(let i=0;i<n;i++){
    const k=root(i);let b=found.get(k);if(!b)found.set(k,b={points:[],corners:[],lo:[9e9,9e9,9e9],hi:[-9e9,-9e9,-9e9]});
    b.points.push(i);[p.getX(i),p.getY(i),p.getZ(i)].forEach((x,c)=>{b.lo[c]=Math.min(b.lo[c],x);b.hi[c]=Math.max(b.hi[c],x);});
  }
  const kept=[...found.values()].filter(b=>b.lo[2]>2.125&&b.hi[2]<2.41&&b.lo[1]>floorY+2.2);
  const whose=new Map();for(const b of kept)for(const i of b.points)whose.set(i,b);
  for(let i=0;i<index.length;i+=3)whose.get(index[i])?.corners.push(index[i],index[i+1],index[i+2]);
  return kept.map(b=>({...b,geometry}));
}
// One cable: the middle of each of its rings, how thick it is, and what the paint is like on them.
function cable({geometry,points}){
  const {position:p,uv}=geometry.attributes,order=[...points].sort((a,b)=>p.getX(a)-p.getX(b)),rows=[];
  for(const i of order){if(!rows.length||p.getX(i)-p.getX(rows.at(-1).at(-1))>.05)rows.push([]);rows.at(-1).push(i);}
  if(rows.length!==RINGS)return null;
  const rings=rows.map(row=>{
    // (the ends have a lid besides: the same places once more, without a place in the sheet of their own)
    const round=[...row].sort((a,b)=>uv.getY(a)-uv.getY(b)),line=round.length===SIDES+1?round:null,middle=v(),seen=new Set();
    for(const i of row){const key=[p.getX(i),p.getY(i),p.getZ(i)].map(x=>Math.round(x*2e3)).join();if(seen.has(key))continue;seen.add(key);middle.add(v().fromBufferAttribute(p,i));}
    return {middle:middle.multiplyScalar(1/seen.size),line,radius:0,row};
  });
  const some=rings[6];some.radius=some.row.reduce((sum,i)=>sum+v().fromBufferAttribute(p,i).distanceTo(some.middle),0)/some.row.length;
  rings[0].line=rings[1].line;rings[RINGS-1].line=rings[RINGS-2].line;
  return {geometry,middles:rings.map(r=>r.middle),lines:rings.map(r=>r.line),radius:some.radius};
}
const kept=new Map();
export function slungBundles(floor){
  if(kept.has(floor))return kept.get(floor);
  if(!cabinPlateReady('deck'))return [];
  const all=cabinShapes('deck','ceil'+(floor+1)).flatMap(geometry=>pieces(geometry,CABIN_FLOOR_Y[floor])),bundles=[];
  const long=all.filter(b=>b.hi[0]-b.lo[0]>1.5);
  for(const b of long){let at=bundles.find(o=>Math.abs(o.from-b.lo[0])<.3);if(!at)bundles.push(at={floor,from:b.lo[0],to:b.hi[0],cables:[],fittings:[],taken:[]});at.from=Math.min(at.from,b.lo[0]);at.to=Math.max(at.to,b.hi[0]);const one=cable(b);if(one){at.cables.push(one);at.taken.push(b);}}
  for(const b of all){
    if(b.hi[0]-b.lo[0]>1.5)continue;
    const bundle=bundles.find(o=>b.lo[0]>o.from-.25&&b.hi[0]<o.to+.25);if(!bundle)continue;
    // (the rings go with the cables; the glands and what they hang from stay)
    bundle.fittings.push({...b,ring:b.lo[0]>bundle.from+.3&&b.hi[0]<bundle.to-.3?(b.lo[0]+b.hi[0])/2:null});bundle.taken.push(b);
  }
  // low: how high over the deck the lowest of it is.
  for(const b of bundles)b.low=Math.min(...b.cables.map(c=>Math.min(...c.middles.map(p=>p.y))-c.radius))-CABIN_FLOOR_Y[floor];
  bundles.sort((a,b)=>a.from-b.from);kept.set(floor,bundles);return bundles;
}

/* ------------------------------------------------------------------------------------------------------ how it hangs */
// Everything per kilogram of cable. The tension holds up its weight; stretch: how little it gives. bend: how stiff it is, for
// one of 62 mm (some 60 N m2 at 4.5 kg to the metre: a cable of that size with its strands free to slip); a thicker one is so
// much stiffer. slip: what those strands take out of it as it bends, and rub: the clamps and glands.
const GRAVITY=9.81,STRETCH=3200,BEND=14,SLIP=.022,RUB=3.2,INNER=.02,CLAMP=2.6e4,APART=3.2e4;
// Stiffness is worked out for where a cable is going, not for where it is: nothing so stiff could be followed otherwise.
// (I + q D4) x = b along a cable held at both ends, five numbers to the row.
class Stiff{
  constructor(){const n=NODES-2;this.d=new Float64Array(n);this.e=new Float64Array(n);this.f=new Float64Array(n);}
  set(q){
    const {d,e,f}=this,n=NODES-2;
    for(let i=0;i<n;i++){
      const a=1+q*(i===0||i===n-1?7:6),e1=i>0?e[i-1]:0,f2=i>1?f[i-2]:0,d1=i>0?d[i-1]:0,d2=i>1?d[i-2]:0;
      d[i]=a-d1*e1*e1-d2*f2*f2;e[i]=i<n-1?(-4*q-d1*e1*(i>0?f[i-1]:0))/d[i]:0;f[i]=i<n-2?q/d[i]:0;
    }
    return this;
  }
  solve(x,first){ // in place, one axis: x[first], x[first+3] ...
    const {d,e,f}=this,n=NODES-2;
    for(let i=1;i<n;i++){const o=first+i*3;x[o]-=e[i-1]*x[o-3]+(i>1?f[i-2]*x[o-6]:0);}
    for(let i=0;i<n;i++)x[first+i*3]/=d[i];
    for(let i=n-2;i>=0;i--){const o=first+i*3;x[o]-=e[i]*x[o+3]+(i<n-2?f[i]*x[o+6]:0);}
  }
}
const smoothed=(points,t)=>{
  const s=t*(points.length-1),i=Math.min(points.length-2,Math.floor(s)),u=s-i,a=points[Math.max(0,i-1)],b=points[i],c=points[i+1],d=points[Math.min(points.length-1,i+2)];
  return v(...['x','y','z'].map(k=>.5*(2*b[k]+(c[k]-a[k])*u+(2*a[k]-5*b[k]+4*c[k]-d[k])*u*u+(3*b[k]-a[k]-3*c[k]+d[k])*u*u*u)));
};
export class SlungBundle{
  constructor(bundle){
    this.bundle=bundle;this.count=bundle.cables.length;const size=this.count*NODES*3;
    this.rest=new Float64Array(size);this.at=new Float64Array(size);this.speed=new Float64Array(size);this.pull=new Float64Array(size);this.held=new Float64Array(size);
    this.length=new Float64Array(this.count*NODES);this.tension=new Float64Array(this.count*NODES);
    this.radius=bundle.cables.map(c=>c.radius);this.shapes=bundle.cables.map(c=>Array.from({length:NODES},(_,i)=>smoothed(c.middles,i/(NODES-1))));
    const [a,b]=[this.shapes[0][0].x,this.shapes[0][NODES-1].x];
    this.rings=[...new Set(bundle.fittings.filter(f=>f.ring!==null).map(f=>Math.round((f.ring-a)/(b-a)*(NODES-1))))];
    this.stiff=Array.from({length:this.count},()=>new Stiff());this.hang();this.at.set(this.rest);
  }
  get from(){return this.shapes[0][0].x;}get to(){return this.shapes[0][NODES-1].x;}
  // The lowest of it, from the deck.
  lowest(){let y=9e9;for(let c=0;c<this.count;c++)for(let i=0;i<NODES;i++)y=Math.min(y,this.rest[(c*NODES+i)*3+1]-this.radius[c]);return y-CABIN_FLOOR_Y[this.bundle.floor];}
  hang(){
    const {rest,count}=this;
    this.shapes.forEach((line,c)=>line.forEach((p,i)=>p.toArray(rest,(c*NODES+i)*3)));
    // What the chain does by itself where it is at rest, taken away again: so it does rest there.
    for(let c=0;c<count;c++){
      const first=c*NODES*3,last=first+(NODES-1)*3,span=rest[last]-rest[first],middle=first+(NODES>>1)*3,sag=(rest[first+1]+rest[last+1])/2-rest[middle+1],flat=GRAVITY*span*span/(8*Math.max(.05,sag));
      for(let i=0;i<NODES-1;i++){const o=first+i*3,l=Math.hypot(rest[o+3]-rest[o],rest[o+4]-rest[o+1],rest[o+5]-rest[o+2]);this.length[c*NODES+i]=l;this.tension[c*NODES+i]=flat*l/Math.abs(rest[o+3]-rest[o]);}
    }
    this.held.fill(0);this.forces(rest);for(let i=0;i<this.held.length;i++)this.held[i]=-this.pull[i];
  }
  forces(at){
    const {pull,length,tension,held,rest,count}=this;
    for(let i=0;i<pull.length;i+=3){pull[i]=held[i];pull[i+1]=held[i+1]-GRAVITY;pull[i+2]=held[i+2];}
    for(let c=0;c<count;c++){
      const base=c*NODES;
      for(let i=0;i<NODES-1;i++){
        const o=(base+i)*3,x=at[o+3]-at[o],y=at[o+4]-at[o+1],z=at[o+5]-at[o+2],l=Math.sqrt(x*x+y*y+z*z),l0=length[base+i],f=Math.max(0,tension[base+i]+STRETCH*(l/l0-1))/(l0*l);
        pull[o]+=f*x;pull[o+1]+=f*y;pull[o+2]+=f*z;pull[o+3]-=f*x;pull[o+4]-=f*y;pull[o+5]-=f*z;
      }
    }
  }
  // Against being bent otherwise than it was hung.
  bend(c,h){
    const {at,rest,speed,pull}=this,k4=BEND*(this.radius[c]/.031)**2/((this.to-this.from)/(NODES-1))**4,u=i=>at[i]-rest[i],stiff=this.stiff[c];
    for(let k=0;k<3;k++){
      const o=c*NODES*3+k,last=o+(NODES-1)*3;
      for(let a=o+3;a<last;a+=3){
        const l=a>o+3?u(a-6):u(a),r=a<last-3?u(a+6):u(a); // (at a gland it goes straight on)
        speed[a]+=h*(pull[a]-k4*(l-4*u(a-3)+6*u(a)-4*u(a+3)+r));
      }
      stiff.solve(speed,o+3);
    }
  }
  /* against: what it lies against, {from:Matrix4,to:Matrix4,touch(point,radius,out)} each: where that was at the beginning of
     this time and where it is at the end (m, no scale); touch gives how deep a point is in it, and which way is out. */
  step(dt,against=[]){
    const {at,speed,pull,rest,radius,count,rings}=this,h2=((this.to-this.from)/(NODES-1))**2,steps=Math.max(1,Math.ceil(dt/(.62*Math.sqrt(h2/STRETCH)))),h=dt/steps; // (a pull runs from point to point in no less)
    for(let c=0;c<count;c++)this.stiff[c].set((h*h+h*SLIP)*BEND*(radius[c]/.031)**2/(h2*h2));
    const matrix=new Matrix4(),back=new Matrix4(),next=new Matrix4(),p=v(),out=v(),moved=v(),turn=new Quaternion(),place=v(),one=v(1,1,1);
    const bodies=against.map(b=>{const f={},t={};for(const [o,m]of [[f,b.from],[t,b.to]]){o.p=v();o.q=new Quaternion();m.decompose(o.p,o.q,v());}return {body:b,f,t,reach:b.reach??.4};});
    this.touching=0;
    for(let n=0;n<steps;n++){
      this.forces(at);
      for(let c=0;c<count;c++)for(let i=1;i<NODES-1;i++)for(let k=0;k<3;k++){const o=(c*NODES+i)*3+k;pull[o]+=-RUB*speed[o]+INNER*(speed[o-3]-2*speed[o]+speed[o+3])/h2;}
      // The rings keep them together, each in its own place in the bundle.
      for(const i of rings)for(let k=0;k<3;k++){
        let mean=0,fast=0;for(let c=0;c<count;c++){const o=(c*NODES+i)*3+k;mean+=at[o]-rest[o];fast+=speed[o];}mean/=count;fast/=count;
        for(let c=0;c<count;c++){const o=(c*NODES+i)*3+k;pull[o]-=CLAMP*(at[o]-rest[o]-mean)+140*(speed[o]-fast);}
      }
      // Two of them never closer than they are thick (or than they were hung).
      this.apart(APART);
      for(let c=0;c<count;c++)this.bend(c,h);
      for(let c=0;c<count;c++)for(let i=1;i<NODES-1;i++)for(let k=0;k<3;k++){const o=(c*NODES+i)*3+k;at[o]+=speed[o]*h;}
      for(const {body,f,t,reach}of bodies){
        const u=(n+1)/steps;place.lerpVectors(f.p,t.p,u);turn.slerpQuaternions(f.q,t.q,u);matrix.compose(place,turn,one);back.copy(matrix).invert();
        const w=n/steps;place.lerpVectors(f.p,t.p,w);turn.slerpQuaternions(f.q,t.q,w);next.compose(place,turn,one);place.setFromMatrixPosition(matrix);
        for(let c=0;c<count;c++)for(let i=1;i<NODES-1;i++){
          const o=(c*NODES+i)*3;p.set(at[o],at[o+1],at[o+2]);if(Math.abs(p.x-place.x)>reach||p.distanceToSquared(place)>reach*reach)continue;
          p.applyMatrix4(back);const deep=body.touch(p,radius[c],out);if(deep<=0)continue;
          // Out of it; and with it, as far as rubber holds on to a hide.
          moved.copy(p).applyMatrix4(matrix).sub(place.copy(p).applyMatrix4(next)).divideScalar(h);place.setFromMatrixPosition(matrix);
          out.transformDirection(matrix);at[o]+=out.x*deep;at[o+1]+=out.y*deep;at[o+2]+=out.z*deep;
          const sx=speed[o]-moved.x,sy=speed[o+1]-moved.y,sz=speed[o+2]-moved.z,into=sx*out.x+sy*out.y+sz*out.z;this.touching=Math.max(this.touching,1);
          if(into<0){
            const tx=sx-into*out.x,ty=sy-into*out.y,tz=sz-into*out.z,slip=Math.hypot(tx,ty,tz),grip=slip>1e-6?Math.min(1,.30*-into/slip):0;
            speed[o]-=into*out.x+grip*tx;speed[o+1]-=into*out.y+grip*ty;speed[o+2]-=into*out.z+grip*tz;
          }
        }
      }
    }
  }
  apart(much){
    const {at,rest,pull,radius,count}=this;
    for(let i=1;i<NODES-1;i++)for(let a=0;a<count;a++)for(let b=a+1;b<count;b++){
      const o=(a*NODES+i)*3,q=(b*NODES+i)*3,y=at[o+1]-at[q+1],z=at[o+2]-at[q+2],d=Math.sqrt(y*y+z*z),wide=radius[a]+radius[b];if(d>=wide||d<1e-5)continue;
      const least=Math.min(wide,Math.hypot(rest[o+1]-rest[q+1],rest[o+2]-rest[q+2]));if(d>=least)continue;
      const f=much*(least-d)/d;pull[o+1]+=f*y;pull[o+2]+=f*z;pull[q+1]-=f*y;pull[q+2]-=f*z;
    }
  }
  // How far it is from where it hangs, and how fast (m, m/s): the most of all of it.
  get stir(){let far=0,fast=0;for(let i=0;i<this.at.length;i++){far=Math.max(far,Math.abs(this.at[i]-this.rest[i]));fast=Math.max(fast,Math.abs(this.speed[i]));}return {far,fast};}
  still(){this.at.set(this.rest);this.speed.fill(0);}
}

/* ------------------------------------------------------------------------------------------------- what is seen of it */
const PAINT=['uv','craftTint','craftSurface','craftNormal'];
function shape(sim){
  const {bundle,count}=sim,row=SIDES+1,fittings=bundle.fittings.reduce((n,f)=>n+f.points.length,0),total=count*NODES*row+fittings,out=new BufferGeometry(),like=bundle.cables[0].geometry.attributes;
  const position=new BufferAttribute(new Float32Array(total*3),3).setUsage(DynamicDrawUsage),normal=new BufferAttribute(new Float32Array(total*3),3).setUsage(DynamicDrawUsage);
  const paint=Object.fromEntries(PAINT.map(name=>[name,new BufferAttribute(new like[name].array.constructor(total*like[name].itemSize),like[name].itemSize,like[name].normalized)])),index=[];
  let at=0;
  for(const {geometry,lines}of bundle.cables){
    for(let i=0;i<NODES;i++){
      const s=i/(NODES-1)*(RINGS-1),k=Math.min(RINGS-2,Math.floor(s)),u=s-k;
      for(let j=0;j<row;j++)for(const name of PAINT){const from=geometry.attributes[name];for(let c=0;c<from.itemSize;c++)paint[name].setComponent(at+i*row+j,c,from.getComponent(lines[k][j],c)*(1-u)+from.getComponent(lines[k+1][j],c)*u);}
      if(i<NODES-1)for(let j=0;j<SIDES;j++){const a=at+i*row+j,b=a+row;index.push(a,a+1,b,a+1,b+1,b);}
    }
    at+=NODES*row;
  }
  const loose=bundle.fittings.map(f=>{
    const now=new Map(),first=at,g=f.geometry.attributes;
    for(const i of f.points){now.set(i,at);position.setXYZ(at,g.position.getX(i),g.position.getY(i),g.position.getZ(i));normal.setXYZ(at,g.normal.getX(i),g.normal.getY(i),g.normal.getZ(i));for(const name of PAINT)for(let c=0;c<g[name].itemSize;c++)paint[name].setComponent(at,c,g[name].getComponent(i,c));at++;}
    for(const i of f.corners)index.push(now.get(i));
    return {first,count:f.points.length,ring:f.ring===null?null:Math.round((f.ring-sim.from)/(sim.to-sim.from)*(NODES-1)),position:position.array.slice(first*3,at*3),normal:normal.array.slice(first*3,at*3)};
  });
  out.setAttribute('position',position);out.setAttribute('normal',normal);for(const name of PAINT)out.setAttribute(name,paint[name]);out.setIndex(index);
  return {geometry:out,loose};
}
// Out of a mesh of the ship go the corners that are named, until they are put back.
function takeOut(geometry,named){
  if(!geometry?.index)return ()=>{};
  const p=geometry.attributes.position,index=geometry.index,mine=new Uint8Array(p.count),gone=[];
  for(let i=0;i<p.count;i++){const z=p.getZ(i);if(z>2.12&&z<2.41&&named.has(`${Math.round(p.getX(i)*2e3)},${Math.round(p.getY(i)*2e3)},${Math.round(z*2e3)}`))mine[i]=1;}
  for(let i=0;i<index.count;i+=3){const [a,b,c]=[index.getX(i),index.getX(i+1),index.getX(i+2)];if(mine[a]&&mine[b]&&mine[c]){gone.push(i,a,b,c);index.setXYZ(i,a,a,a);}}
  index.needsUpdate=true;
  return ()=>{for(let i=0;i<gone.length;i+=4)index.setXYZ(gone[i],gone[i+1],gone[i+2],gone[i+3]);index.needsUpdate=true;};
}
export class SlungCables{
  /* scene: where it is shown. ship: the meshes the ceilings are in (`region`); shadow(): what casts the shadow of the ship. */
  constructor({scene,ship,shadow=()=>null,toon=null}){Object.assign(this,{scene,ship,shadow,toon});this.sim=this.mesh=null;}
  // The bundle nearest to x on this deck, and how far it must go along the deck for x to be under the middle part of it.
  static over(floor,x,part=.12){
    let best=null;
    for(const bundle of slungBundles(floor)){const {from,to}=bundle,middle=(from+to)/2,half=part*(to-from),shift=x-clamp(x,middle-half,middle+half);if(!best||Math.abs(shift)<Math.abs(best.shift))best={bundle,shift};}
    return best;
  }
  // How high over the deck they hang there (m); without the ship's file, as high as most of them do.
  static height(floor,x){return SlungCables.over(floor,x)?.bundle.low??2.44;}
  // It takes the place of the one in the ceiling, as high as that one, and over x.
  take(floor,x){
    const {bundle,shift}=SlungCables.over(floor,x)??{};if(!bundle)return false;
    if(this.sim?.bundle!==bundle){
      this.release();this.sim=new SlungBundle(bundle);const {geometry,loose}=shape(this.sim);this.loose=loose;
      const ceiling=this.ship.children.filter(mesh=>mesh.isMesh&&mesh.userData.region===`ceiling ${floor+1}`),named=new Set();
      for(const {geometry:g,points}of bundle.taken)for(const i of points){const p=g.attributes.position;named.add(`${Math.round(p.getX(i)*2e3)},${Math.round(p.getY(i)*2e3)},${Math.round(p.getZ(i)*2e3)}`);}
      this.mesh=new Mesh(geometry,ceiling[0]?.material);this.mesh.name='Slung cables';this.mesh.castShadow=this.mesh.receiveShadow=true;this.mesh.frustumCulled=false;
      const back=[...ceiling.map(mesh=>mesh.geometry),this.shadow()?.geometry].map(g=>takeOut(g,named));this.back=()=>back.forEach(put=>put());
      this.scene.add(this.mesh);this.ink=this.toon?.add(this.mesh);
    }
    this.mesh.position.x=shift;this.sim.still();this.draw();return true;
  }
  // The film is over: back to its own place in the ship, as it swings.
  home(){if(this.sim)this.mesh.position.x=0;}
  // (in world space; the bundle may hang elsewhere than it was built)
  step(dt,against){
    if(!this.sim)return;const x=this.mesh.position.x;
    for(const b of against)for(const m of [b.from,b.to])m.elements[12]-=x;
    this.sim.step(dt,against);this.draw();
  }
  get stir(){return this.sim?.stir??{far:0,fast:0};}
  draw(){
    const {sim,mesh,loose}=this,{at,rest,radius,count}=sim,position=mesh.geometry.attributes.position,normal=mesh.geometry.attributes.normal,row=SIDES+1,t=v(),side=v(),up=v(),c0=v();
    for(let c=0;c<count;c++)for(let i=0;i<NODES;i++){
      const o=(c*NODES+i)*3,a=o-(i?3:0),b=o+(i<NODES-1?3:0);c0.set(at[o],at[o+1],at[o+2]);
      t.set(at[b]-at[a],at[b+1]-at[a+1],at[b+2]-at[a+2]).normalize();
      // (the seam lies underneath, as the sheet is laid on)
      up.set(0,1,0).addScaledVector(t,-t.y).normalize();side.crossVectors(t,up);
      for(let j=0;j<row;j++){const w=j/SIDES*2*Math.PI,x=-Math.cos(w),z=-Math.sin(w),n=(c*NODES+i)*row+j,nx=x*up.x+z*side.x,ny=x*up.y+z*side.y,nz=x*up.z+z*side.z;position.setXYZ(n,c0.x+radius[c]*nx,c0.y+radius[c]*ny,c0.z+radius[c]*nz);normal.setXYZ(n,nx,ny,nz);}
    }
    const was=v(),now=v(),turn=new Quaternion(),p=v(),pivot=v(),go=v();
    for(const f of loose){
      if(f.ring===null)continue;const i=f.ring;was.set(0,0,0);now.set(0,0,0);pivot.set(0,0,0);go.set(0,0,0);
      for(let c=0;c<count;c++){const o=(c*NODES+i)*3;was.add(p.set(rest[o+3]-rest[o-3],rest[o+4]-rest[o-2],rest[o+5]-rest[o-1]));now.add(p.set(at[o+3]-at[o-3],at[o+4]-at[o-2],at[o+5]-at[o-1]));pivot.add(p.set(rest[o],rest[o+1],rest[o+2]));go.add(p.set(at[o]-rest[o],at[o+1]-rest[o+1],at[o+2]-rest[o+2]));}
      pivot.divideScalar(count);go.divideScalar(count);turn.setFromUnitVectors(was.normalize(),now.normalize());
      for(let n=0;n<f.count;n++){
        p.fromArray(f.position,n*3);p.sub(pivot).applyQuaternion(turn).add(pivot).add(go);position.setXYZ(f.first+n,p.x,p.y,p.z);
        p.fromArray(f.normal,n*3).applyQuaternion(turn);normal.setXYZ(f.first+n,p.x,p.y,p.z);
      }
    }
    position.needsUpdate=normal.needsUpdate=true;
  }
  release(){
    if(!this.sim)return;this.back();this.ink?.();this.mesh.removeFromParent();this.mesh.geometry.dispose();this.sim=this.mesh=this.loose=this.ink=null;
  }
}

/* ----------------------------------------------------------------------------------------------- what it lies against */
// A head, as a shape seen from its middle: how far it reaches each way. points: on its skin (m), from the middle, in its own axes.
const ACROSS=48,DOWN=24;
export function bodyShape(points){
  const far=new Float64Array(ACROSS*DOWN),cell=(x,y,z,l)=>[Math.min(DOWN-1,Math.floor(Math.acos(clamp(y/l,-1,1))/Math.PI*DOWN)),Math.floor((Math.atan2(z,x)/(2*Math.PI)+1)*ACROSS)%ACROSS];
  for(const {x,y,z}of points){const l=Math.hypot(x,y,z);if(l<1e-6)continue;const [i,j]=cell(x,y,z,l),k=i*ACROSS+j;far[k]=Math.max(far[k],l);}
  // Where no point fell: from round about. Then a little smoother than it is.
  for(let n=0;n<40&&far.some(x=>!x);n++){const old=far.slice();for(let i=0;i<DOWN;i++)for(let j=0;j<ACROSS;j++){if(old[i*ACROSS+j])continue;let sum=0,m=0;for(let a=-1;a<=1;a++)for(let b=-1;b<=1;b++){const q=old[clamp(i+a,0,DOWN-1)*ACROSS+(j+b+ACROSS)%ACROSS];if(q){sum+=q;m++;}}if(m)far[i*ACROSS+j]=sum/m;}}
  const rough=far.slice();for(let i=0;i<DOWN;i++)for(let j=0;j<ACROSS;j++){let sum=0;for(let a=-1;a<=1;a++)for(let b=-1;b<=1;b++)sum+=rough[clamp(i+a,0,DOWN-1)*ACROSS+(j+b+ACROSS)%ACROSS]*(a?1:2)*(b?1:2);far[i*ACROSS+j]=Math.max(rough[i*ACROSS+j]*.985,sum/16);}
  const reach=(x,y,z)=>{
    const l=Math.hypot(x,y,z)||1e-6,a=clamp(Math.acos(clamp(y/l,-1,1))/Math.PI*DOWN-.5,0,DOWN-1.001),b=(Math.atan2(z,x)/(2*Math.PI)+1)*ACROSS-.5,i=Math.floor(a),j=Math.floor(b),s=a-i,t=b-j,at=(i,j)=>far[i*ACROSS+(j+ACROSS)%ACROSS];
    return (at(i,j)*(1-t)+at(i,j+1)*t)*(1-s)+(at(i+1,j)*(1-t)+at(i+1,j+1)*t)*s;
  };
  const most=Math.max(...far),e=.012;
  return {reach:most+.05,far:reach,touch(p,thick,out){
    const l=p.length(),deep=reach(p.x,p.y,p.z)+thick-l;if(deep<=0||l<1e-5)return 0;
    const f=(x,y,z)=>Math.hypot(x,y,z)-reach(x,y,z);
    out.set(f(p.x+e,p.y,p.z)-f(p.x-e,p.y,p.z),f(p.x,p.y+e,p.z)-f(p.x,p.y-e,p.z),f(p.x,p.y,p.z+e)-f(p.x,p.y,p.z-e)).normalize();
    // (what is deep along the way out from the middle is less deep straight up from the skin)
    return deep*Math.max(.35,out.dot(p)/l);
  }};
}
