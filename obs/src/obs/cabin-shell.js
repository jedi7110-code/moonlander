// The lining of the rooms: rear wall with its ribs and recesses, and the walking surface, built in studies/cabin-shell/build.
// Wall face, floor height, ladder well and every opening are those of the plain parts it stands in for.
import * as THREE from 'three';
import {cabinPlate,cabinPlateReady,createOwnPlateMaterial,loadCabinPlate,useCabinPlate} from './cabin-plate.js';
import {footlightWash,FOOTLIGHT_KEY} from './viewing-footlights.js';

export const useCabinShell=(data,maps)=>useCabinPlate('shell',data,maps);
export const cabinShellReady=()=>cabinPlateReady('shell');
export const loadCabinShell=options=>loadCabinPlate('shell',options);
export const SHELL_WALL_Z=-1.606;

// Nothing stands behind the wall or under the floor that their shadow could fall on: the slabs already stop the lamps.
export function createCabinWalls(){
  const root=new THREE.Group();root.name='Room walls';
  for(const level of [1,2,3])root.add(cabinPlate('shell',[`wall${level}`],`wall ${level}`,{castShadow:false}));
  return root;
}
let surface=null;
// The floor lies under every lamp of its deck, also those the cheap light model leaves out: it never sinks into black.
function floorLight(footlights){
  const wash=footlightWash(footlights);
  return shader=>{wash(shader);shader.fragmentShader=shader.fragmentShader.replace('vec3(.128,.129,.127)','vec3(.170,.171,.167)');};
}
// `footlights`: the uniform that lights the strips under the front wall in first person.
export function createCabinFloor(level,footlights){
  if(!surface||surface.userData.footlights!==footlights){surface=createOwnPlateMaterial({also:floorLight(footlights),key:'-deck-'+FOOTLIGHT_KEY});surface.name='Cabin plate / deck';surface.userData.footlights=footlights;}
  const root=cabinPlate('shell',[`floor${level+1}`],`floor ${level+1}`,{surface,castShadow:false});root.name=`Deck plates ${level+1}`;return root;
}
