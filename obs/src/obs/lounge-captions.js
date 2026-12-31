import {Vector3} from 'three';
import {lineOf} from './lounge-talk.js';

// What Milo and Curtis say on the sofa, along the lower edge of the picture, for as long as the picture shows them.
const at=new Vector3(),NEAR=5; // m: this near to them the eye of whoever is on board hears them, wherever it looks
export function showsLounge(view,{seatX,peer}){
  at.set((seatX+peer.position.x)/2,peer.position.y+1.2,.06);
  if(view.characterCamera?.active)return at.distanceTo(view.camera.getWorldPosition(new Vector3()))<NEAR;
  at.project(view.camera);return Math.abs(at.x)<1.02&&Math.abs(at.y)<1.02&&at.z<1;
}
export function createLoungeCaptions(parent,language){
  const el=document.createElement('p');el.className='talk-sub';el.hidden=true;el.setAttribute('role','status');el.setAttribute('aria-live','polite');parent.append(el);
  return{el,update(brain,view){
    const talk=brain.leisure==='conversation'&&brain.isSeatedInLounge()?brain.loungeCompanion:null;
    const line=talk?.peer.active&&talk.peer.step?.kind==='relax'?lineOf(talk.talk,talk.age):null,words=line&&showsLounge(view,talk)?line[language()]:'';
    if(el.textContent!==words)el.textContent=words;
    if(el.hidden===Boolean(words))el.hidden=!words;
  }};
}
