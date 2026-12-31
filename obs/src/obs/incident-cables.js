import {Matrix4,Vector3} from 'three';
import {SCALE} from './creature-motion.js';
import {SlungCables,bodyShape,slungBundles} from './slung-cables.js';

// Where Curtis comes to himself (incident-waking.js) he gets up under a bundle of the ship's cables, and as he stretches his
// neck his head heaves it up, once, slowly and with all its weight; then he sinks clear of it, it drops back, and it hangs
// still while he is in convulsions: the two at once would only draw the eye away from each other (the user, 2026-12-31). It
// hangs as high as it does in the ship, and he gets up as far as that is; only along the deck the nearest bundle is moved to
// where he stands, behind a cut, and back behind another.
const HEAD=.75;                                          // his head before his hind feet (m)
export const cablesOver=f=>SlungCables.height(f.floor,f.curtisX-f.side*HEAD);
const PARTS={head:/^(head|sneer|[RL]_(up|low|brow|cheek))$/,chest:/^(chest|neck|spine2|[RL]_clavicle)$/};
// The skin of each part, from its middle, as it is on the bone that carries it.
function bodies({creature}){
  const {position,skinIndex,skinWeight}=creature.body.geometry.attributes,names=creature.body.skeleton.bones.map(b=>b.name),skin={head:[],chest:[]};
  for(let i=0;i<position.count;i++){
    let most=0;for(let k=1;k<4;k++)if(skinWeight.getComponent(i,k)>skinWeight.getComponent(i,most))most=k;
    const name=names[skinIndex.getComponent(i,most)],part=Object.keys(PARTS).find(part=>PARTS[part].test(name));
    if(part)skin[part].push(new Vector3().fromBufferAttribute(position,i).sub(creature.rest[part]).multiplyScalar(SCALE));
  }
  return Object.entries(skin).map(([bone,points])=>{
    const middle=points.reduce((sum,p)=>sum.add(p),new Vector3()).divideScalar(points.length);for(const p of points)p.sub(middle);
    return {bone,middle:new Matrix4().makeTranslation(...middle.toArray()),from:new Matrix4(),to:new Matrix4(),...bodyShape(points)};
  });
}
export function createIncidentCables(view,actor){
  const cables=new SlungCables({scene:view.scene,ship:view.ship.staticMesh,shadow:()=>view.shadowProxy,toon:view.cabinToon});
  let parts=null,film=false,time=0;
  function place(carrier){
    const c=actor.creature,one=new Vector3(1,1,1);
    for(const p of parts){p.from.copy(p.to);p.to.compose(c.P[p.bone].clone().multiplyScalar(SCALE).add(c.group.position),c.D[p.bone],one).premultiply(actor.group.matrix).premultiply(carrier.matrixWorld).multiply(p.middle);}
  }
  const against=()=>parts.map(({from,to,reach,touch})=>({from:from.clone(),to:to.clone(),reach,touch}));
  return {cables,
    // What takes a moment to find out, before there is any hurry.
    prepare(){parts??=bodies(actor);for(const floor of [0,1,2])slungBundles(floor);},
    // After he has been posed. It goes by the clock of the fight.
    update(fight,carrier){
      const on=fight?.waking!=null;
      if(!on&&!cables.sim)return;
      if(!fight||fight.finished||Math.abs(fight.y-carrier.position.y)>.5){this.release();return;}
      if(on&&!film){
        parts??=bodies(actor);place(carrier);place(carrier);
        cables.take(fight.floor,fight.curtisX-fight.side*HEAD);
      }else{
        if(!on&&film)cables.home();
        place(carrier);const dt=Math.min(.1,fight.time-time);if(dt>0)cables.step(dt,against());
      }
      film=on;time=fight.time;
      const {far,fast}=cables.stir;if(!on&&far<.006&&fast<.03)this.release();
    },
    release(){cables.release();film=false;}
  };
}
