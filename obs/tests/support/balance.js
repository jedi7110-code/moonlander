import {Vector3} from 'three';

// Where a man's weight is, by the parts of his body (de Leva 1996: share of the mass, and how far along the part from
// its upper end), and what he carries. All in the world; root: a figure of characters.js, load: [kg, place].
const PARTS={trunk:.4346,head:.0694,upper:.0271,fore:.0162,hand:.0061,thigh:.1416,shank:.0433,foot:.0137},MASS=82;
export function centreOfMass(root,load=null){
  const {body,chest,head,arms,legs}=root.userData,at=o=>o.getWorldPosition(new Vector3()),sum=new Vector3();let all=0;
  const add=(share,point)=>{sum.addScaledVector(point,share);all+=share;},between=(a,b,u)=>a.clone().lerp(b,u);
  root.updateMatrixWorld(true);
  const hips=between(at(legs[0].leg),at(legs[1].leg),.5),shoulders=between(at(arms[0].arm),at(arms[1].arm),.5);
  add(PARTS.trunk,between(shoulders,hips,.48));add(PARTS.head,at(head).add(new Vector3(0,.10,0)));
  for(const {arm,elbow,hand}of arms){add(PARTS.upper,between(at(arm),at(elbow),.577));add(PARTS.fore,between(at(elbow),at(hand),.457));add(PARTS.hand,at(hand));}
  for(const {leg,knee,boot}of legs){add(PARTS.thigh,between(at(leg),at(knee),.41));add(PARTS.shank,between(at(knee),at(boot),.446));add(PARTS.foot,boot.localToWorld(new Vector3(0,-.06,.05)));}
  if(load)add(load[0]/MASS,load[1]);
  return sum.divideScalar(all);
}
