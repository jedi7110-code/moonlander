import {Box3,Group,Vector3} from 'three';
import {createHangingSuit,createEVARifle,createRifleCradle} from '../../src/obs/eva-gear.js';

export const STUDY_FOCUS={
  body:{label:'全身',target:[0,1.17,0],height:2.62},
  helmet:{label:'ヘルメット・首',target:[0,1.76,-.02],height:.74},
  chest:{label:'胸・操作盤',target:[0,1.36,.05],height:.74},
  gloves:{label:'腕・手袋',target:[.36,1.02,.04],height:.74},
  boots:{label:'すね・ブーツ',target:[0,.27,.02],height:.80},
  backpack:{label:'背面装置',target:[0,1.38,-.25],height:.92},
};
export const STUDY_VIEWS={oblique:{label:'斜め',direction:[.85,.23,1]},front:{label:'正面',direction:[0,0,1]},back:{label:'背面',direction:[0,0,-1]},left:{label:'左側',direction:[-1,0,0]},right:{label:'右側',direction:[1,0,0]}};
export const STUDY_MODES=['white','red','all','rifle'];
export const RIFLE_FRAME={target:[0,1,0],height:1.46};

export function createStudyModel(){
  const root=new Group();root.name='Production EVA gear study';
  const suits=[0,1,2].map(createHangingSuit),rifle=new Group();rifle.name='Rifle in its cradle';
  rifle.add(createRifleCradle(),createEVARifle());rifle.position.y=1;root.add(...suits,rifle);
  const surfaces=new Set();root.traverse(object=>{if(object.isMesh)surfaces.add(object.material);});
  function select(mode){
    const active=mode==='red'?1:0;rifle.visible=mode==='rifle';
    suits.forEach((suit,i)=>{suit.visible=mode==='all'||mode!=='rifle'&&i===active;suit.position.set(mode==='all'?(i-1)*1.06:0,0,0);});
  }
  select('white');
  return{root,suits,rifle,select,setWireframe:enabled=>surfaces.forEach(material=>material.wireframe=enabled)};
}

export function studyFraming({focus='body',view='oblique',mode='white',aspect=1}={}){
  const item=mode==='rifle'?RIFLE_FRAME:STUDY_FOCUS[focus]??STUDY_FOCUS.body,direction=new Vector3(...(STUDY_VIEWS[view]??STUDY_VIEWS.oblique).direction).normalize();
  const target=new Vector3(...item.target);
  if(mode==='all')target.x=0;
  // Keep three suits and the selected detail inside even a narrow viewport.
  const width=mode==='all'?3.12:mode==='rifle'?.5:focus==='body'?1.06:item.height;
  const height=Math.max(item.height,width/Math.max(.2,aspect));
  return{target,position:target.clone().addScaledVector(direction,6),height};
}

export function visibleBounds(root){
  root.updateMatrixWorld(true);const bounds=new Box3();
  root.traverseVisible(mesh=>{if(mesh.isMesh){mesh.geometry.computeBoundingBox();bounds.union(mesh.geometry.boundingBox.clone().applyMatrix4(mesh.matrixWorld));}});
  return bounds;
}
