// Study gait: diagonal pairs and a short, low paw recovery follow the healthy
// controls in Machado et al. (2015), https://doi.org/10.7554/eLife.07892.
// These distances are authored for this model, not measurements from the paper.
// Longer steps match the faster crossing at the existing footfall tempo.
// Three complete cycles in the 58 cm emergence leave all paws grounded.
export const MOUSE_STRIDE=.58/3;
const DUTY=.52;
const wrap=n=>{const p=((n%1)+1)%1;return p>1-1e-9||p<1e-9?0:p;};
const ease=t=>t*t*t*(10+t*(-15+6*t));

export function mouseRunCycle(distance){
  const phase=wrap(distance/MOUSE_STRIDE),feet={};
  for(const [key,offset]of Object.entries({frontL:0,frontR:.5,rearL:.5,rearR:0})){
    const p=wrap(phase-offset),planted=p<=DUTY,rear=key.startsWith('rear');
    let z=MOUSE_STRIDE*(DUTY/2-p),lift=0,roll=0;
    if(!planted){
      const u=(p-DUTY)/(1-DUTY),arc=16*u*u*(1-u)*(1-u);
      // The -p term cancels body travel throughout stance. During swing the
      // paw's world position only moves forward, easing out of and into contact.
      z+=MOUSE_STRIDE*ease(u);
      lift=(rear?.009:.007)*arc;roll=(rear?.18:.30)*arc;
    }
    feet[key]={z,lift,roll,planted};
  }
  return {phase,feet};
}

// The rebuilt mouse (mouse-body.js) steps by measure. Bellardita & Kiehn (2015),
// https://doi.org/10.1016/j.cub.2015.04.005: walking mice take 2.7 strides of 3.4 cm a
// second with every paw down for about 70% of it; bounding ones ten of 9.8 cm, hind
// paws together, then the fore paws. She is 1.9 times a real mouse, so are her strides.
const EMERGENCE=.58,WALK={stride:EMERGENCE/9,duty:.75,lift:.0055},RUN={stride:MOUSE_STRIDE,duty:.30,lift:.009},SETTLE=.16;
const PAWS={rearL:[0,0],frontL:[.25,.50],rearR:[.50,.07],frontR:[.75,.58]};      // when each lands: walking, bounding
const GROWTH=(RUN.stride-WALK.stride)/SETTLE,LEAST=Math.log(RUN.stride/WALK.stride)/GROWTH;
const mix=(a,b,t)=>a+(b-a)*t,soft=t=>{t=Math.max(0,Math.min(1,t));return t*t*(3-2*t);};
// Strides gone by after d metres when she took to her heels at `from`.
function strides(d,from){
  const x=d-from,start=Math.min(d,from)/WALK.stride;if(!(x>0))return d/WALK.stride;
  return start+(x<SETTLE?Math.log(1+GROWTH*x/WALK.stride)/GROWTH:LEAST+(x-SETTLE)/RUN.stride);
}
const haste=(d,from)=>soft((d-from)/SETTLE),strideAt=(d,from)=>mix(WALK.stride,RUN.stride,Math.max(0,Math.min(1,(d-from)/SETTLE)));
// Where every paw is, from the way she has come alone: a paw on the ground stays where it landed.
export function mouseSteps(distance,runFrom=Infinity){
  const from=Number.isFinite(runFrom)?runFrom:1e9,run=haste(distance,from),feet={};
  for(const key in PAWS){
    const [walk,bound]=PAWS[key],count=d=>strides(d,from)-mix(walk,bound,haste(d,from)),now=count(distance)+1e-9,n=Math.floor(now),p=now-n;
    const landing=k=>{let low=distance-RUN.stride*2.2,high=distance+RUN.stride*2.2;for(let i=0;i<44;i++){const m=(low+high)/2;if(count(m)<k)low=m;else high=m;}return high;};
    const spot=d=>d+strideAt(d,from)*mix(WALK.duty,RUN.duty,haste(d,from))/2;
    const here=landing(n),duty=mix(WALK.duty,RUN.duty,haste(here,from)),planted=p<=duty+1e-6;
    let z=spot(here)-distance,lift=0,swing=0;
    if(!planted){swing=(p-duty)/(1-duty);z=mix(spot(here),spot(landing(n+1)),ease(swing))-distance;lift=mix(WALK.lift,RUN.lift,run)*(key.startsWith('rear')?1:mix(.60,.80,run))*16*swing*swing*(1-swing)*(1-swing);}
    feet[key]={z,lift,planted,stance:planted?Math.min(1,p/duty):0,swing};
  }
  return {phase:((strides(distance,from)%1)+1)%1,run,feet};
}
// She shuffles her paws together under her before she sits up, one after the other, and back before she walks on.
const TURNS={frontL:.02,rearR:.12,frontR:.10,rearL:.31},SHUFFLE=.18;
export function mouseGather(mouse,key){
  const t=mouse.phaseTime??0,u=t2=>Math.max(0,Math.min(1,(t2-TURNS[key])/SHUFFLE));
  if(mouse.phase==='rest')return {amount:1,lift:0,moving:false};
  if(mouse.phase!=='survey'&&mouse.phase!=='settle')return {amount:0,lift:0,moving:false};
  const step=u(t),moving=step>0&&step<1;
  return {amount:mouse.phase==='survey'?soft(step):1-soft(step),lift:moving?.0045*Math.sin(Math.PI*step)**2:0,moving};
}
