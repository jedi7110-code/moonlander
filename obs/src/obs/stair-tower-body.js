// The stair towers as they are seen. Built in studies/stair-tower/build; the measures come from stair-route.js.
import {cabinPlate,cabinPlateReady,loadCabinPlate,useCabinPlate} from './cabin-plate.js';

const TOWERS={left:['base','leftMiddle','leftTop','dressLeft'],right:['base','rightTop','dressRight']};
export const useStairTowerBody=(data,maps)=>useCabinPlate('stairs',data,maps);
export const stairTowerBodyReady=()=>cabinPlateReady('stairs');
export const loadStairTowerBody=options=>loadCabinPlate('stairs',options);
// side: 'left' or 'right'; the right one is drawn on the left and mirrored by its parent.
export function createStairTowerBody(side){
  const root=cabinPlate('stairs',TOWERS[side],`stairs ${side}`);
  if(root)root.name='Stair tower body';
  return root;
}
