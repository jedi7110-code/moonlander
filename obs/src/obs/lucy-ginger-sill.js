// How the trial cat (studies/lucy-ginger) steps over the sill of a wall passage. Her walk knows nothing of it: here every paw is told
// how much farther or shorter to step, so that none comes down on the edge, and how high the ground is where it goes.
import {CAT_PORT} from './layout.js';
import {smooth} from './lucy-ginger-shapes.js';

// Metres on board. edge, top: where the sill begins and how high it is (cat-ports.js; behind it lies the floor of the duct, as high).
// toe, heel: how far a paw reaches before and behind its joint. over: how far the toes may stand over the edge on the way out.
export const SILL={edge:CAT_PORT.wallZ+.245,top:.053,toe:.055,heel:.024,over:.026};
const mix=(a,b,t)=>a+(b-a)*t;

export function createSill(){
  let paws={};
  // Handed back: d, how much farther she steps; h, how high the ground is there; low, how much of the paw's own lift to leave out.
  // z: the paw in the depth of the ship; way: 1 when she comes out, -1 when she goes in; stride: from one print of a paw to its next.
  function step(n,z,{way,stride},dt){
    const into=way<0,s=(z-SILL.edge)*way,q=paws[n]??={s,d:null,h:0,low:0,down:true};       // s: how far past the edge, the way she goes
    const free=into?[-SILL.toe,SILL.heel]:[SILL.over-SILL.toe,SILL.heel];              // no paw may stand between these two
    const shift=s=>s<=free[0]||s>=free[1]?0:(s<(free[0]+free[1])/2?free[0]:free[1])-s,height=s=>(s>0)===into?SILL.top:0;
    const still=q.was===undefined||dt<=0||Math.abs(s-q.was)/dt<.12;q.was=s;
    if(q.d===null){q.d=shift(s);q.h=height(s+q.d);}
    if(still){
      const near=(a,b)=>a+Math.max(-.6*dt,Math.min(.6*dt,b-a));
      q.s=s;q.down=true;q.low=0;q.d=near(q.d,shift(s));q.h=near(q.h,height(s+q.d));
    }else{
      if(q.down){q.down=false;q.from=[q.s,q.d,q.h];}
      const [s0,d0,h0]=q.from,s1=s0+stride,d1=shift(s1),h1=height(s1+d1),u=Math.max(0,Math.min(1,(s-s0)/stride));
      q.d=mix(d0,d1,smooth(.25,1,u));q.low=h1>h0?.6*smooth(0,.2,u)*(1-smooth(.75,1,u)):0;      // going up she needs less of the arc of a level step
      if(h1>h0){const at=Math.max(.15,Math.min(.88,(-SILL.toe-s0-d0)/stride-.07));q.h=mix(h0,h1,smooth(Math.max(0,at-.35),at,u));}      // up before the toes get there
      else{const at=Math.min(.80,(SILL.heel-s0-d0)/stride);q.h=mix(h0,h1,smooth(Math.max(.2,at),1,u));}                              // down when the heel has left it
    }
    return q;
  }
  return {step,forget(){paws={};}};
}
