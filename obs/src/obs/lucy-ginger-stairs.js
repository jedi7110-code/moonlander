// How the trial cat (studies/lucy-ginger) goes up and down the ship's stairs, on legs of her own length.
//
// From the gait of today's Lucy (cat-stair-gait.js) come the treads, the order and the beat of the four paws. The
// rest is her own: a paw stays on its tread until it leaves; towards the end the heel comes up and she pushes off
// from the toes (there today's Lucy lets the paw float); it goes up first and then forward over the edge; hips and
// shoulders ride evenly over the line of the stairs.
import {Quaternion,Vector3} from 'three';
import {STAIRS} from './stair-route.js';
import {CAT_STAIR_GAIT} from './cat-stair-gait.js';
import {smooth} from './lucy-ginger-shapes.js';

const V=(x,y,z)=>new Vector3(x,y,z),UP=V(0,1,0),LEFT=V(1,0,0),mix=(a,b,t)=>a+(b-a)*t;
// In metres of the model. Height of shoulder and hip joint over the line of the stairs, and how far the middle between
// the two is ahead of the driver's place; clearance over the edge; toe: from the paw's joint to where it rolls.
export const STAIR={
  up:{shoulder:.134,hip:.145,ahead:-.037,clear:.020,roll:62},
  down:{shoulder:.158,hip:.134,ahead:.020,clear:.009,roll:62},
  toe:{paw3:.0177,feet:.024},
};
// The line of the stairs under x: through the middle of the treads, eased into both landings.
function line(flight,x){
  const d=(x-flight.a[0])*flight.sign,soft=(a,b,k=.16)=>{const h=Math.max(0,Math.min(1,.5+.5*(a-b)/k));return mix(b,a,h)+k*h*(1-h);};
  return -soft(-soft(flight.a[1]+STAIRS.rise*(d/STAIRS.tread+.5),flight.a[1]),-flight.b[1]);
}
// Where a smoothstep has reached y.
const when=y=>.5-Math.sin(Math.asin(1-2*Math.max(0,Math.min(1,y)))/3);
const steep=(flight,x)=>Math.max(0,Math.min(1,Math.abs(line(flight,x+.05)-line(flight,x-.05))/.10/(STAIRS.rise/STAIRS.tread)));

export function createStairs(rest,size){
  let left={};                                                // where each paw stood last, and how it was tipped as it went
  const names=['paw3_L','paw3_R','feet_L','feet_R'],nameOf=f=>(f.leg.rear?'feet_':'paw3_')+(f.leg.side>0?'L':'R');
  // plan: what sampleCatPath says for this moment. at, yaw: the driver's place. Handed back: heights of hip and shoulder
  // (seen from her own floor), and for each paw a function that, given its shoulder or hip joint, says where it is.
  // later: the same a little farther on. That much earlier than today's Lucy she lifts a paw.
  function sample({plan,later,up},at,yaw,dt){
    const P=up?STAIR.up:STAIR.down,{flight}=plan.body,ahead=V(Math.sin(yaw),0,Math.cos(yaw)),back=new Quaternion().setFromAxisAngle(UP,-yaw);
    const local=(x,y,z)=>V(x,y,z).sub(at).applyQuaternion(back).divideScalar(size);
    const half=(rest.paw1_L.z-rest.leg1_L.z)/2,middle=(rest.paw1_L.z+rest.leg1_L.z)/2;
    const centre=local(plan.center.x,at.y,plan.center.z).z;      // the even way forward, without the sway of the driver's body
    // Girdles: the same distance apart as in her body, laid along the line.
    const girdle=(sign,flat,high)=>{
      let z=0,y=0;const c=mix(middle,P.ahead,plan.weight);
      const lean=steep(flight,at.x)*Math.atan(STAIRS.rise/STAIRS.tread);z=centre+c+sign*half*Math.cos(lean);
      const x=at.x+ahead.x*z*size;y=(line(flight,x)-at.y)/size+mix(flat,high,steep(flight,x));return {y,z};
    };
    const out={hip:girdle(-1,rest.leg1_L.y-.005,P.hip),shoulder:girdle(1,rest.paw1_L.y-.005,P.shoulder),paws:{}};
    const lead=later.phase-plan.phase,air=1-CAT_STAIR_GAIT.duty,T=STAIRS.tread,along=x=>(x-flight.a[0])*flight.sign;
    plan.feet.forEach((f,i)=>{
      const n=nameOf(f),r=rest[n],soon=later.feet[i],going=!f.planted||!soon.planted,toe=STAIR.toe[n.slice(0,4)],sole=.0075;
      const spot=q=>{const p=local(q.x,q.y,q.z);return V(mix(p.x,r.x,.6),p.y+r.y,p.z);};
      // Rolled up by `a` over its toes, which stay where they are.
      const rolled=(p,a)=>V(p.x,p.y-sole+toe*Math.sin(a)+sole*Math.cos(a),p.z+toe-toe*Math.cos(a)+sole*Math.sin(a));
      out.paws[n]=(joint,reach)=>{
        if(!going||!left[n]&&f.planted){
          const p=spot(f),most=P.roll*Math.PI/180;let a=.42*most*smooth(.5,1-lead/CAT_STAIR_GAIT.duty,f.stance);
          const far=k=>rolled(p,k).distanceTo(joint);
          if(far(a)>reach){                                  // roll up as far as the leg asks for, and no farther than it helps
            let low=a,high=most;for(let i=0;i<18;i++){const m=(low*2+high)/3,w=(low+high*2)/3;if(far(m)<far(w))high=w;else low=m;}
            if(far(high)>reach)a=high;else{let k=high;for(let i=0;i<14;i++){const m=(a+k)/2;if(far(m)>reach)a=m;else k=m;}a=k;}
          }
          const had=left[n]?.now??left[n]?.a??a,q=rolled(p,a=had+Math.max(-9*dt,Math.min(9*dt,a-had)));left[n]={x:f.x,y:f.y,z:f.z,a,lift:q.y-p.y,shift:q.z-p.z};
          return {p:q,tip:a,air:0,tuck:0};
        }
        const goal=f.planted?soon.next:f.next,to=spot(goal),was=left[n]??{...f,y:f.base,a:0,lift:0,shift:0},from=spot(was);from.y+=was.lift;from.z+=was.shift;
        const u=(f.planted?soon.swing*air:f.swing*air+lead)/(air+lead),rise=to.y-from.y,a=along(was.x),span=Math.abs(along(goal.x)-a)||1;
        // Up: first the height, then over the edge, the later the nearer the riser is. Down: first out over the edge, then down.
        let go,climb;
        if(rise>.02){const edge=(a<0?-a:T-a%T)-.058,w=when(edge/span),from=Math.max(0,Math.min(.46,(.52-w)/(1-w)));go=smooth(from,1,u);climb=smooth(0,.60,u);}
        else if(rise<-.02){const edge=(a>flight.run?a-flight.run:a%T)+.034,out=.88*when(edge/span);go=smooth(0,.88,u);climb=smooth(Math.max(.10,Math.min(.55,out-.10)),1,u);}
        else{go=smooth(.02,1,u);climb=go;}
        const p=V(mix(from.x,to.x,go),mix(from.y,to.y,climb)+P.clear*Math.sin(Math.PI*Math.pow(u,.8)),mix(from.z,to.z,go));
        const curl=(n[0]==='p'?.85:.60)*Math.sin(Math.PI*Math.min(1,u/.92))*(1-smooth(.55,.92,u)*.6);
        if(left[n])left[n].now=mix(was.a,0,smooth(0,.35,u))+curl;
        return {p,tip:mix(was.a,0,smooth(0,.35,u))+curl,air:smooth(0,.12,Math.min(u,1-u)),tuck:smooth(0,.30,u)*(1-smooth(.50,.86,u))};
      };
    });
    return out;
  }
  return {sample,forget(){left={};}};
}
export const tipped=(q,a)=>new Quaternion().setFromAxisAngle(LEFT,a).multiply(q);
