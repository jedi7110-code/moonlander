import * as THREE from 'three';

export const GROWTH_DAYS=15;
export const GROWTH_RATE=3;
// The two ends of the growth are shapes of their own (studies/crew-figures/hair.py), not a length in mm.
// The 15-day timeline is an art direction target, not a biological growth rate.
export const GROWTH_LENGTH={beard:.014};
export function growthAtDay(value){
  const day=THREE.MathUtils.clamp(Number.isFinite(Number(value))?Number(value):1,1,GROWTH_DAYS);
  const progress=Math.min(1,(day-1)*GROWTH_RATE/(GROWTH_DAYS-1));
  return{day,progress,beardMm:GROWTH_LENGTH.beard*1000*progress};
}
export function studyDate(start,day){
  if(!/^\d{4}-\d{2}-\d{2}$/.test(start))return null;
  const date=new Date(start+'T00:00:00Z');
  if(!Number.isFinite(date.getTime())||date.toISOString().slice(0,10)!==start)return null;
  const missionDay=Math.max(1,Number.isFinite(Number(day))?Number(day):1);
  date.setUTCDate(date.getUTCDate()+Math.floor(missionDay)-1);
  return date.toISOString().slice(0,10);
}

// The calendar keeps advancing: DAY 16 is the first freshly groomed day,
// followed by another 15-day growth cycle (next reset on DAY 31).
export function growthCycleAtDay(day){
  const missionDay=Math.max(1,Number.isFinite(Number(day))?Number(day):1);
  const cycle=Math.floor((missionDay-1)/GROWTH_DAYS);
  return{missionDay,cycle:cycle+1,resetDay:cycle*GROWTH_DAYS+1,...growthAtDay((missionDay-1)%GROWTH_DAYS+1)};
}

// How long hair and beard are on a head that carries both shapes, by progress or by day.
export function attachHairGrowth(head){
  const setGrowth=(hair,beard=hair)=>head.userData.setGrowth?.(hair,beard);
  return{setGrowth,setDay(day){const state=growthAtDay(day);setGrowth(state.progress);return state;}};
}
