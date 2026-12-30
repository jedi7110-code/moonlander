import {MathUtils} from 'three';
import {ease} from './curtis-incident.js';

// Sample from the same impact clock as the fist. Keep the anchor bolts
// fixed and fold the pedestal against the floor under the loose top.
export function createTableCollapse(table,props){
  const post=table.getObjectByName('Table pedestal'),top=table.getObjectByName('Tabletop');
  const base=post.position.clone(),home=top.position.clone();
  let loose;
  return fight=>{
    const age=fight?.tableAge??-Infinity;
    if(age<0&&!loose)return;
    if(!loose){
      // Leisure props normally live on the animated ship root. Bind them
      // only once the fight has actually reached the table.
      loose=[table.getObjectByName('Lounge coffee mug'),...Object.values(props)].map(object=>{
        top.attach(object);
        return {object,position:object.position.clone(),rotation:object.rotation.clone()};
      });
    }
    const side=fight?.tableSide??1;
    const fall=ease(0,.34,age),bounce=ease(.34,.43,age)-ease(.43,.58,age);
    const arc=fall*Math.PI/2;
    post.rotation.z=side*arc;
    post.position.set(-side*.34*Math.sin(arc),MathUtils.lerp(.09,base.y,Math.cos(arc)),0);
    // (and shoved back under him, if he falls beside it)
    const crushed=ease(0,.40,(fight?.time??0)-(fight?.tableCrushedAt??Infinity));
    top.position.set(-side*.19*fall,home.y-.566*fall+.055*bounce*(1-crushed),-.17*fall-.13*crushed);
    top.rotation.z=side*(.26*Math.sin(Math.PI*fall)-.052*bounce);
    top.rotation.y=side*.105*fall;
    for(const [i,{object,position,rotation}] of loose.entries()){
      const u=ease(.02,.56+i*.026,age);
      object.position.copy(position);
      object.rotation.copy(rotation);
      object.position.y+=(.10+i*.018)*4*u*(1-u);
      object.position.x-=side*(.045+.013*i)*u;
      object.rotation.y+=side*(i%2?-.52:.38)*u;
      if(i===0){
        object.position.y+=.057*u;
        object.rotation.z=side*Math.PI/2*u;
      }
    }
  };
}
