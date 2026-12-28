// What a mouse does while she keeps still: she breathes, and now and then her nose, lips and whiskers twitch.
// Four small shapes added to her skin (mouse-body.js) and how far each is taken from moment to moment.
import {BufferAttribute} from 'three';

// Awake and at rest a mouse draws 100 to 200 breaths a minute, 3 to 5 a second when alert, up to 12 sniffing (review
// tables and sniffing studies, see studies/mouse/README.md). Her heart beats some ten times a second: under the fur nobody sees it.
export const BREATHS={rest:2.5,alert:4,spent:5};
export const TWITCH={wait:[1.4,5.2],last:[.35,1.1],beat:[7,9]};
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x)),smooth=(a,b,x)=>{const t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t);};

// The whiskers are pieces of their own that reach far out from the muzzle: point -> where the hair is rooted.
function whiskers(position,index){
  const parent=Array.from({length:position.count},(_,i)=>i),find=i=>{while(parent[i]!==i)i=parent[i]=parent[parent[i]];return i;},same=new Map();
  for(let i=0;i<position.count;i++){const key=[position.getX(i),position.getY(i),position.getZ(i)].map(v=>Math.round(v*1e5)).join();if(same.has(key))parent[find(i)]=find(same.get(key));else same.set(key,i);}
  for(let i=0;i<index.count;i+=3){const a=find(index.getX(i));parent[find(index.getX(i+1))]=a;parent[find(index.getX(i+2))]=find(a);}
  const pieces=new Map();for(let i=0;i<position.count;i++){const p=find(i);if(!pieces.has(p))pieces.set(p,[]);pieces.get(p).push(i);}
  const rooted=new Map();
  for(const piece of pieces.values()){
    const out=piece.map(i=>Math.abs(position.getX(i)));if(piece.length>200||Math.max(...out)<.018||Math.min(...piece.map(i=>position.getZ(i)))<.056)continue;
    const root=piece[out.indexOf(Math.min(...out))];for(const i of piece)rooted.set(i,root);
  }
  return rooted;
}
export function addMouseLife(skin){
  const {geometry}=skin,{position:p,skinIndex,skinWeight}=geometry.attributes,names=skin.skeleton.bones.map(b=>b.name),hair=whiskers(p,geometry.index),shapes=[0,1,2,3].map(()=>new Float32Array(p.count*3));
  const [breath,nose,lips,whisk]=shapes;
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),y=p.getY(i),z=p.getZ(i),side=Math.sign(x);let trunk=0,head=0;
    for(let k=0;k<4;k++){const n=names[skinIndex.getComponent(i,k)],w=skinWeight.getComponent(i,k);if(n==='loin'||n==='chest'||n==='pelvis')trunk+=w;if(/^(thigh|arm)/.test(n))trunk+=w*.8*smooth(.014,.028,y);if(n==='head')head+=w;}
    // Ribs and flanks widen, most behind the last rib, with the loose skin of thigh and shoulder upon them; back and belly give a little.
    const b=trunk*smooth(-.068,-.030,z)*(1-smooth(.006,.034,z));
    breath[i*3]=side*b*smooth(0,.018,Math.abs(x))*.0026;breath[i*3+1]=b*(.0010*smooth(.050,.070,y)-.0012*(1-smooth(.012,.034,y)));
    const root=hair.get(i);
    if(root!==undefined){
      // the hairs swing forward from their roots, and ride on the lips
      const r=Math.hypot(x-p.getX(root),z-p.getZ(root));whisk[i*3+2]=r*.15;whisk[i*3+1]=r*.03;whisk[i*3]=-side*r*.06;lips[i*3+1]=.0008;lips[i*3]=side*.0006;continue;
    }
    const tip=head*smooth(.0815,.0925,z);nose[i*3+1]=tip*.0017;nose[i*3+2]=-tip*.0009;
    const pad=head*smooth(.071,.080,z)*(1-smooth(.0885,.093,z))*(1-smooth(.024,.032,y))*smooth(.002,.007,Math.abs(x));lips[i*3]=side*pad*.0009;lips[i*3+1]=pad*.0015;
  }
  geometry.morphAttributes.position=shapes.map(s=>new BufferAttribute(s,3));geometry.morphTargetsRelative=true;skin.updateMorphTargets();
  return hair.size;
}

export class MouseLife{
  constructor(random=Math.random){this.random=random;this.age=null;this.phase=random();this.spent=0;this.left=0;this.length=1;this.beat=8;this.turn=0;this.wait=this.between(TWITCH.wait)*.5;}
  between([a,b]){return a+(b-a)*this.random();}
  // mouse: her state as mouse-body.js gets it; upright: how far she sits up. Gives how far each shape is taken.
  update({age,speed=0},upright){
    const passed=this.age===null?0:age-this.age,dt=passed>0&&passed<.25?passed:0;this.age=age;
    // out of breath after a run, for some seconds
    this.spent=clamp(this.spent+dt*(speed>.5?1.2:-.18),0,1);
    const rate=(BREATHS.rest+(BREATHS.alert-BREATHS.rest)*upright)*(1+.10*Math.sin(age*.63)+.06*Math.sin(age*1.71+1));
    this.phase=(this.phase+dt*(rate+(BREATHS.spent-rate)*this.spent))%1;
    // in quickly, out more slowly
    const u=this.phase,breath=u<.4?smooth(0,.4,u):1-smooth(.4,1,u);
    // only while she keeps still
    if(speed>.01){this.left=0;this.wait=Math.max(this.wait,.4);}
    else if(this.left>0){this.left=Math.max(0,this.left-dt);this.turn+=dt*this.beat;if(!this.left)this.wait=this.between(TWITCH.wait);}
    else if((this.wait-=dt)<=0){this.left=this.length=this.between(TWITCH.last);this.beat=this.between(TWITCH.beat);this.turn=0;}
    const on=this.left>0?smooth(0,.10,this.length-this.left)*smooth(0,.16,this.left):0,beat=.5-.5*Math.cos(this.turn*Math.PI*2),after=.5-.5*Math.cos(this.turn*Math.PI*2-.9);
    return [breath*(1+.5*this.spent),on*beat,on*(.25+.75*after),on*(after*1.5-.5)];
  }
}
