// Baked plate, castings, pipes and belongings for the fixed parts of the cabin: colour, wear and shade sit in the
// points, one pair of sheets (shared with the ships outside) carries rivets, dirt and chips. One material for all of it.
import * as THREE from 'three';
import {createCraftMaterial,unpackCraft} from './exterior-craft-body.js';
import {smallerOnPhone} from './phone.js';

const FILES={stairs:'stairs/tower.bin',deck:'deck/frame.bin',rooms:'rooms/rooms.bin',shell:'shell/shell.bin',ready:'ready/ready.bin',fittings:'fittings/fittings.bin',rear:'rear/rear.bin',fixtures:'fixtures/fixtures.bin',wall:'wall/wall.bin',ladder:'ladder/bay.bin',wash:'wash/wash.bin',cargo:'cargo/cargo.bin',lobby:'lobby/lobby.bin',berth:'berth/berth.bin'};
let material=null,sheets=null,painted=null;
const shapes={},loading={};

// Whole numbers in the file, plain metres here: the cabin merges its fixed parts by material.
function metres({geometry,centre,scale}){
  const {position,normal,uv,craftTint,craftSurface,craftNormal}=geometry.attributes,count=position.count,out=new THREE.BufferGeometry();
  const points=new Float32Array(count*3),directions=new Float32Array(count*3),sheet=new Float32Array(count*2);
  for(let i=0;i<count;i++){
    points[i*3]=position.getX(i)*scale+centre[0];points[i*3+1]=position.getY(i)*scale+centre[1];points[i*3+2]=position.getZ(i)*scale+centre[2];
    directions[i*3]=normal.getX(i);directions[i*3+1]=normal.getY(i);directions[i*3+2]=normal.getZ(i);
    sheet[i*2]=uv.getX(i);sheet[i*2+1]=uv.getY(i);
  }
  out.setAttribute('position',new THREE.BufferAttribute(points,3));out.setAttribute('normal',new THREE.BufferAttribute(directions,3));out.setAttribute('uv',new THREE.BufferAttribute(sheet,2));
  out.setAttribute('craftTint',craftTint);out.setAttribute('craftSurface',craftSurface);out.setAttribute('craftNormal',craftNormal);
  out.setIndex(geometry.index);return out;
}
// The room's lamps on painted plate, worked out cheaply: these walls can fill the whole picture. The usual model
// would sample the surroundings four times a pixel and measure lamps that hang ten metres further on.
const LAMPS=`
  void RE_Direct_Plate(const in IncidentLight light,const in vec3 geometryPosition,const in vec3 geometryNormal,const in vec3 geometryViewDir,
    const in vec3 geometryClearcoatNormal,const in PhysicalMaterial material,inout ReflectedLight reflectedLight){
    float facing=dot(geometryNormal,light.direction);if(facing<=0.)return;
    // The rest of the cabin takes only the strength of its lamps; keep a trace of their colour, not a wash of it.
    vec3 arriving=facing*mix(vec3(dot(light.color,vec3(.2126,.7152,.0722))),light.color,.22)*RECIPROCAL_PI,halfway=normalize(light.direction+geometryViewDir);
    reflectedLight.directDiffuse+=arriving*material.diffuseColor;
    float a=material.roughness*material.roughness,n=saturate(dot(geometryNormal,halfway)),v=saturate(dot(geometryViewDir,halfway)),d=n*n*(a*a-1.)+1.;
    reflectedLight.directSpecular+=arriving*material.specularColor*min(6.,a*a/(d*d*max(.1,v*v)*(material.roughness*4.+2.)));
  }
  #undef RE_Direct
  #define RE_Direct RE_Direct_Plate
  #undef RE_Direct_RectArea
`;
const SURROUNDINGS=`
  // Close to a lamp the paint gets no brighter than paint can be: ceilings do not burn out, red stays red.
  float plateLight=dot(reflectedLight.directDiffuse,vec3(.2126,.7152,.0722))/max(dot(material.diffuseColor,vec3(.2126,.7152,.0722)),.002);
  if(plateLight>.62){float plateHold=(.62+.34*(1.-exp((.62-plateLight)/.34)))/plateLight;reflectedLight.directDiffuse*=plateHold;reflectedLight.directSpecular*=plateHold;}
  vec3 plateUp=inverseTransformDirection(geometryNormal,viewMatrix),plateSeen=inverseTransformDirection(reflect(-geometryViewDir,geometryNormal),viewMatrix);
  vec2 plateGloss=DFGApprox(geometryNormal,geometryViewDir,material.roughness);
  reflectedLight.indirectDiffuse+=material.diffuseColor*(mix(vec3(dot(irradiance,vec3(.2126,.7152,.0722))),irradiance,.22)*RECIPROCAL_PI+mix(vec3(.058,.059,.059),vec3(.128,.129,.127),plateUp.y*.5+.5));
  // A dim room with a bright strip of lamps overhead.
  vec3 plateRoom=mix(vec3(.057,.057,.057),vec3(.255,.255,.250),smoothstep(-.35,.8,plateSeen.y))+vec3(1.0,.97,.91)*smoothstep(.55+.3*material.roughness,1.05,plateSeen.y+.25*abs(plateSeen.z))*(1.-material.roughness*.6);
  reflectedLight.indirectSpecular+=plateRoom*(material.specularColor*plateGloss.x+material.specularF90*plateGloss.y);
`;
// `also`: a further change to the shader (the floor's lettering and light strips hook on to the emptied includes).
function createPlateMaterial(maps,{also=null,key=''}={}){
  const plate=createCraftMaterial(maps),craft=plate.onBeforeCompile;
  plate.envMap?.dispose();plate.envMap=null;
  plate.onBeforeCompile=function(shader,renderer){
    craft.call(this,shader,renderer);
    shader.fragmentShader='#undef USE_ENVMAP\n'+shader.fragmentShader
      .replace('#include <lights_physical_pars_fragment>','#include <lights_physical_pars_fragment>\n'+LAMPS)
      .replace('#include <lights_fragment_end>',SURROUNDINGS)
      .replace('diffuseColor.rgb=craftBase;','diffuseColor.rgb=craftBase;\n#include <map_fragment>')
      .replace('*craftHeat;','*craftHeat;\n#include <emissivemap_fragment>');
    also?.call(this,shader,renderer);
  };
  plate.customProgramCacheKey=()=>'cabin-plate-v3'+key;
  plate.name='Cabin plate / baked casting and pipe';plate.userData.cabinKeepSurface=plate.userData.cabinBaked=true;
  return plate;
}
// Tests hand over the shapes alone; the page brings the painted sheets with them.
export function useCabinPlate(name,data,maps){
  painted??=maps;material??=createPlateMaterial(maps);
  shapes[name]=Object.fromEntries(Object.entries(data.nodes).map(([node,pieces])=>[node,pieces.map(metres)]));
}
// A plate material of its own for one part of the ship, with its own change to the shader.
export const createOwnPlateMaterial=options=>createPlateMaterial(painted,options);
// `node`: also ask for one piece (a file from before that piece was added leaves the plain one standing).
export const cabinPlateReady=(name,node=null)=>Boolean(node===null?shapes[name]:shapes[name]?.[node]);
// The bare shapes, for what brings a surface of its own.
export const cabinShapes=(name,node)=>shapes[name]?.[node]??[];
export function loadCabinPlate(name,{base=`${import.meta.env?.BASE_URL??'/obs/'}assets/obs/`,anisotropy=4}={}){
  if(shapes[name])return Promise.resolve();
  return loading[name]??=(async()=>{
    const loader=new THREE.TextureLoader();
    sheets??=Promise.all(['detail','normal'].map(sheet=>loader.loadAsync(`${base}exterior/craft-${sheet}.webp`))).then(async maps=>{
      for(const map of maps){map.flipY=false;map.wrapS=map.wrapT=THREE.RepeatWrapping;map.anisotropy=anisotropy;}
      await Promise.all(maps.map(smallerOnPhone));
      return{detail:maps[0],relief:maps[1]};
    });
    const [maps,data]=await Promise.all([sheets,fetch(base+FILES[name]).then(response=>{if(!response.ok)throw Object.assign(new Error(`${FILES[name]} could not be loaded`),{status:response.status});return response.arrayBuffer();}).then(unpackCraft)]);
    useCabinPlate(name,data,maps);
  })().catch(error=>{delete loading[name];sheets=null;throw error;});
}
// The ship is put together, and what it was made of may go (phone.js): all but the files that things brought in later are
// taken from (an extinguisher, the trolley, a lighter, the wall toward space), and the ceilings, where the cables that come
// down are looked up.
const LATER=new Set(['rooms','fixtures','fittings','wall']);
export function letGoOfPlates(){
  for(const [name,nodes]of Object.entries(shapes))if(!LATER.has(name))for(const node of Object.keys(nodes))if(!/^ceil/.test(node))delete nodes[node];
}
// `region`: parts of one region stay one mesh of their own when the ship is merged, so what is out of sight is skipped.
export function cabinPlate(name,nodes,region,{surface=material,castShadow=true}={}){
  if(!shapes[name])return null;
  const root=new THREE.Group();
  for(const node of nodes)for(const geometry of shapes[name][node]??[]){
    const mesh=new THREE.Mesh(geometry,surface);mesh.name=`Cabin plate / ${node}`;mesh.userData.region=region;mesh.castShadow=castShadow;mesh.receiveShadow=true;if(!castShadow)mesh.userData.castShadow=false;root.add(mesh);
  }
  return root;
}
