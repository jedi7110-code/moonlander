// A small property-based testing helper for node:test, without dependencies.
//
// Generators draw every random decision from a recorded "choice sequence" (numbers in [0,1)), the
// approach of Hypothesis. A failing case is therefore shrunk generically: the sequence is cut and
// its numbers pushed toward 0, which the generators map to their simplest values (the minimum of a
// range, the first item of a list, an empty array). The failure report gives the seed and the
// shrunk value, and `PBT_SEED=<seed> PBT_RUNS=<n>` replays or widens a run.
import assert from 'node:assert/strict';

export function mulberry32(seed){
  let a=seed>>>0;
  return ()=>{a=(a+0x6D2B79F5)>>>0;let t=a;t=Math.imul(t^(t>>>15),t|1);t^=t+Math.imul(t^(t>>>7),t|61);return((t^(t>>>14))>>>0)/4294967296;};
}

// The draw source. Replaying a recorded sequence past its end yields 0 (the simplest choice).
class Source{
  constructor(rng,replay=null){this.rng=rng;this.replay=replay;this.choices=[];}
  next(){
    const v=this.replay?(this.replay[this.choices.length]??0):this.rng();
    this.choices.push(v);return v;
  }
}

export const gen={
  float:(min,max)=>s=>min+(max-min)*s.next(),
  int:(min,max)=>s=>min+Math.min(max-min,Math.floor((max-min+1)*s.next())),
  bool:(p=.5)=>s=>s.next()>=1-p,
  pick:items=>s=>items[Math.min(items.length-1,Math.floor(items.length*s.next()))],
  array:(item,min=0,max=8)=>s=>{const n=gen.int(min,max)(s);return Array.from({length:n},()=>item(s));},
  record:shape=>s=>Object.fromEntries(Object.entries(shape).map(([k,g])=>[k,g(s)])),
  tuple:(...items)=>s=>items.map(g=>g(s)),
  map:(g,f)=>s=>f(g(s)),
  // a seed for code that takes its own random(): a deterministic stream derived from one choice
  random:()=>s=>mulberry32(Math.floor(s.next()*2**32)),
  constant:v=>()=>v,
};

function fails(generator,property,source){
  let value;
  try{value=generator(source);}catch(error){return {value:undefined,error:new Error(`generator threw: ${error.message}`)};}
  try{const ok=property(value);if(ok===false)return {value,error:new Error('property returned false')};return null;}
  catch(error){return {value,error};}
}

function shrink(generator,property,choices,budget){
  let best=choices,failure=fails(generator,property,new Source(null,best));
  if(!failure)return {choices,failure:null};
  const attempt=candidate=>{
    if(budget--<=0)return false;
    const source=new Source(null,candidate),f=fails(generator,property,source);
    if(!f)return false;
    best=source.choices.slice(0,Math.max(candidate.length,0));failure=f;return true;
  };
  let improved=true;
  while(improved&&budget>0){
    improved=false;
    // cut blocks of the sequence (fewer array items, earlier ends)
    for(const size of [8,4,2,1])for(let i=0;i+size<=best.length;){
      const c=best.slice(0,i).concat(best.slice(i+size));
      if(attempt(c))improved=true;else i++;
    }
    // push each choice to 0, then halve it
    for(let i=0;i<best.length;i++){
      if(best[i]===0)continue;
      for(const v of [0,best[i]/2,best[i]*.9]){const c=best.slice();c[i]=v;if(attempt(c)){improved=true;break;}}
    }
  }
  return {choices:best,failure};
}

const show=v=>{try{return JSON.stringify(v,(k,x)=>typeof x==='number'?Number(x.toFixed(4)):typeof x==='function'?'[fn]':x);}catch{return String(v);}};

// Check `property(value)` for `runs` generated values. It fails by throwing or returning false.
export function forAll(generator,property,{runs=100,seed=undefined,shrinkBudget=400}={}){
  const base=Number(process.env.PBT_SEED??seed??0x5eed);
  const n=Number(process.env.PBT_RUNS??runs);
  for(let run=0;run<n;run++){
    const runSeed=(base+run*0x9E3779B1)>>>0;
    const source=new Source(mulberry32(runSeed));
    const failure=fails(generator,property,source);
    if(!failure)continue;
    const shrunk=shrink(generator,property,source.choices,shrinkBudget);
    const f=shrunk.failure??failure,value=shrunk.failure?shrunk.failure.value:failure.value;
    assert.fail(`property failed (seed ${runSeed}, run ${run}/${n}; replay with PBT_SEED=${runSeed} PBT_RUNS=1)\n`+
      `shrunk input: ${show(value)}\n${f.error?.stack??f.error}`);
  }
}
