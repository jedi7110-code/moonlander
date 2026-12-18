// A slow four-beat knuckle walk. The long support phase keeps two or three
// limbs planted while the next hand or foot swings forward.
export const WALK_CYCLE_SECONDS=1.85;
export const RUN_CYCLE_SECONDS=.72;
export const RUN_SPEED=.54/(.58*RUN_CYCLE_SECONDS);
export function knuckleWalk(time){
  const cycle=time/WALK_CYCLE_SECONDS;
  function step(offset,stride,lift){
    const phase=((cycle+offset)%1+1)%1,duty=.74;
    if(phase<duty)return {z:stride*(.5-phase/duty),lift:0,planted:true};
    const swing=(phase-duty)/(1-duty),ease=swing*swing*(3-2*swing);
    return {z:stride*(ease-.5),lift:lift*Math.sin(Math.PI*swing)**2,planted:false};
  }
  return {
    phase:((cycle%1)+1)%1,
    hands:[step(0,.22,.10),step(.5,.22,.10)],
    feet:[step(.75,.22,.065),step(.25,.22,.065)],
    sway:.023*Math.sin(cycle*Math.PI*2),
    bob:.010*Math.cos(cycle*Math.PI*4),
    lean:.025*Math.sin(cycle*Math.PI*2),
  };
}

// A heavy four-limb lope: the hands catch the falling chest in quick
// succession, then the hind legs drive it forward. Stance remains grounded.
export function knuckleRun(time){
  const cycle=time/RUN_CYCLE_SECONDS,phase=((cycle%1)+1)%1;
  function step(offset,lift){
    const p=((cycle+offset)%1+1)%1,duty=.58;
    if(p<duty)return {z:.54*(.5-p/duty),lift:0,planted:true};
    const swing=(p-duty)/(1-duty),ease=swing*swing*(3-2*swing);
    return {z:.54*(ease-.5),lift:lift*Math.sin(Math.PI*swing)**2,planted:false};
  }
  return {phase,hands:[step(0,.16),step(.14,.16)],feet:[step(.50,.12),step(.64,.12)],
    sway:.018*Math.sin(cycle*Math.PI*2),bob:.022*Math.cos(cycle*Math.PI*4)-.015,
    lean:.035*Math.sin(cycle*Math.PI*2),forward:.035+.025*Math.sin(cycle*Math.PI*2),hip:.025,
    headPitch:-.08,headYaw:0};
}

export function scaleGait(gait,weight){
  return {...gait,hands:gait.hands.map(s=>({...s,z:s.z*weight,lift:s.lift*weight})),
    feet:gait.feet.map(s=>({...s,z:s.z*weight,lift:s.lift*weight})),
    sway:gait.sway*weight,bob:gait.bob*weight,lean:gait.lean*weight,
    forward:(gait.forward??0)*weight,hip:(gait.hip??0)*weight};
}
