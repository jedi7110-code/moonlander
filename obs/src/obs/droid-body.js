// The working body of droid 3817: baked castings, hoses and bolted guards on the
// joints that droid-model.js animates. Shaped and painted in studies/droid/build.
import * as THREE from 'three';
import {createDroidFaceAtlasSteps} from './droid-textures.js';

const V=(...v)=>new THREE.Vector3(...v);
let stock=null;

export function parseDroidBody(buffer){
  const view=new DataView(buffer);if(view.getUint32(0,false)!==0x44523137)throw new Error('Not a droid file');
  const size=view.getUint32(4,true),spec=JSON.parse(new TextDecoder().decode(new Uint8Array(buffer,8,size))),parts={};
  for(const {name,vertices,triangles,at}of spec.parts){
    let offset=8+size+at;
    const take=(Type,count)=>{const a=new Type(buffer,offset,count);offset+=a.byteLength;return a;};
    parts[name]={vertices,position:take(Int16Array,vertices*3),normal:take(Int16Array,vertices*3),uv:take(Uint16Array,vertices*2),index:take(Uint16Array,triangles*3)};
  }
  return {...spec,parts};
}
// Tests hand over the shape alone; the page brings the painted images with it.
export function useDroidBody(data,maps={}){stock={data,maps};return stock;}
export const droidBodyReady=()=>Boolean(stock);
// copy: '-light' for the cabin's own pictures (studies/light-copies), nothing for the originals.
export async function loadDroidBody({base=`${import.meta.env?.BASE_URL??'/obs/'}assets/obs/droid/`,anisotropy=4,copy=''}={}){
  if(stock)return stock;
  const loader=new THREE.TextureLoader();
  const [data,map,normalMap,orm]=await Promise.all([
    // (also a file cut short, or a page in its place)
    fetch(base+'droid.bin').then(response=>{if(!response.ok)throw Object.assign(new Error('The droid could not be loaded'),{status:response.status});return response.arrayBuffer();})
      .then(parseDroidBody).catch(error=>{throw Object.assign(error,{assetName:'droid.bin'});}),
    ...['colour','normal','orm'].map(name=>loader.loadAsync(`${base}droid${copy}-${name}.webp`))]);
  for(const t of [map,normalMap,orm]){t.flipY=false;t.anisotropy=anisotropy;}
  map.colorSpace=THREE.SRGBColorSpace;
  return useDroidBody(data,{map,normalMap,orm});
}
// What close-pictures.js needs to show him in his original pictures. The small ones have 375 points to a metre.
export function droidCloseUp(root,base=`${import.meta.env?.BASE_URL??'/obs/'}assets/obs/droid/`){
  const {map,normalMap,orm}=stock?.maps??{},at=new THREE.Vector3();if(!map)return null;
  return {sharp:330,pictures:[[map,'colour'],[normalMap,'normal'],[orm,'orm']].map(([texture,name])=>[texture,`${base}droid-${name}.webp`]),
    place(box){root.getWorldPosition(at);box.min.set(at.x-.35,at.y,at.z-.35);box.max.set(at.x+.35,at.y+1.85,at.z+.35);return true;}};
}

const group=(parent,name,p=[0,0,0])=>{const g=new THREE.Group();g.name=name;g.position.set(...p);parent.add(g);return g;};
const marker=(parent,name,p)=>{const o=new THREE.Object3D();o.name=name;o.position.set(...p);parent.add(o);return o;};

export function* createDroidBodySteps(spec,expressions,expressionPaths){
  if(!stock)throw new Error('Load the droid body first (loadDroidBody)');
  const {data,maps}=stock,faceTexture=yield* createDroidFaceAtlasSteps(Object.keys(expressions),expressionPaths);
  const body=new THREE.MeshStandardMaterial({name:'Droid / painted guards and castings',map:maps.map??null,normalMap:maps.normalMap??null,
    roughnessMap:maps.orm??null,metalnessMap:maps.orm??null,aoMap:maps.orm??null,roughness:maps.orm?1:.6,metalness:maps.orm?1:.3,normalScale:new THREE.Vector2(1,-1)});
  // Shop enamel and cast iron, not chrome: only half of the room shows in them.
  body.envMapIntensity=.5;body.userData.cabinKeepSurface=true;
  const amber=new THREE.MeshBasicMaterial({name:'Droid OBS / nixie cathode bitmap',map:faceTexture,toneMapped:false});
  const m={body,amber,faceTexture},root=new THREE.Group();root.name='Household service droid 3817';
  const fittings=[],fit=(joint,part,options={})=>{fittings.push({joint,part:data.parts[part],...options});return joint;};
  root.userData.droidFittings=fittings;
  const chassis=fit(group(root,'Torso chassis'),'chassis');
  const neckPivot=fit(group(chassis,'Head support pivot',[0,.542,-.015]),'neck');
  const head=fit(group(neckPivot,'Droid / hooded head',data.head),'head');
  yield;
  const face=createFace(head,m,data.face,Object.keys(expressions));
  const arms=[],legs=[],actuators=[];
  const ram=(kind,start,end,mirror)=>{
    const {a,b,housing,rod}=data.rams[kind];
    actuators.push({barrelLength:housing,rodLength:rod,a:marker(start,'Ram eye',a),b:marker(end,'Ram eye',b),
      housing:fit(group(root,'Ram barrel'),kind+'Barrel',{mirror}),shaft:fit(group(root,'Ram rod'),kind+'Rod',{mirror})});
  };
  for(const side of [-1,1]){
    yield;
    const mirror=side<0,limb=(name,part)=>fit(group(root,name),part,{mirror});
    const palm=hand(limb((side<0?'Left':'Right')+' service hand','hand'),side,fit);
    arms.push({side,upper:limb('Upper arm','upperArm'),lower:limb('Forearm','forearm'),palm});
    legs.push({side,upper:limb('Upper leg / forward thigh','thigh'),middle:limb('Knee to reverse hock link','link'),lower:limb('Lower leg / reverse hock','shin'),foot:limb('Grounded foot','foot')});
    ram('arm',arms.at(-1).upper,arms.at(-1).lower,mirror);
    ram('thigh',legs.at(-1).upper,legs.at(-1).middle,mirror);
    ram('shank',legs.at(-1).middle,legs.at(-1).lower,mirror);
  }
  const tray=group(root,'Service tray',[0,1.058,.421]);
  const trayMesh=new THREE.Mesh(yield* mergePartsSteps([{part:data.parts.tray}]),body);trayMesh.castShadow=trayMesh.receiveShadow=true;tray.add(trayMesh);
  return {root,m,chassis,neckPivot,head,face,arms,legs,tray,actuators,battery:data.battery};
}

function createFace(head,m,{at,size},names){
  const mesh=new THREE.Mesh(new THREE.PlaneGeometry(...size),m.amber);mesh.name='OBS droid / nixie expression image';mesh.position.set(...at);head.add(mesh);
  const expressions=Object.fromEntries(names.map(name=>[name,group(head,'Expression / '+name)]));
  const eyes=[-1,1].map(side=>marker(head,'Eye',[side*size[0]*.23,at[1]+size[1]*.15,at[2]]));
  const uv=mesh.geometry.attributes.uv,original=uv.array.slice();let current=null;
  const setExpression=name=>{
    const tile=names.indexOf(name);if(tile<0)return false;if(name===current)return true;current=name;
    for(let i=0;i<uv.count;i++)uv.setXY(i,(tile%4+original[i*2])/4,(Math.floor(tile/4)+1-original[i*2+1])/2);
    uv.needsUpdate=true;for(const [id,g]of Object.entries(expressions))g.visible=id===name;return true;
  };
  setExpression('neutral');
  // The character view looks out from just in front of the glass, between the eyes.
  return {eyes,expressions,setExpression,viewpoint:V(0,at[1]+size[1]*.15,at[2]+.021),get expression(){return current;}};
}

function hand(root,side,fit){
  const mirror=side<0,fingers=[];
  for(let i=0;i<4;i++){
    const chain=[],scale=i===0||i===3?.87:1;let joint=group(root,'Finger base',[(i-1.5)*.020,-.076,0]);
    for(const [k,length]of [['a',.027],['b',.023],['c',.019]]){fit(joint,'finger'+k,{scale});chain.push(joint);joint=group(joint,'Finger joint',[0,-length*scale,0]);}
    fingers.push(chain);
  }
  const thumb=fit(group(root,'Opposed thumb',[side*.044,-.021,.004]),'thumb',{mirror});thumb.rotation.z=side*.7;
  // Contacts: the palm, the palm's side for carrying, and the middle of a 28 mm rung.
  return {root,fingers,thumb,grip:marker(root,'Palm contact',[0,-.082,.018]),carryGrip:marker(root,'Palm side contact',[0,-.041,.018]),ladderGrip:marker(root,'Rung contact',[0,-.076,.036])};
}

// Two counter-rotating flywheels in the open bay below the breastplate.
export function addDroidBalanceRotor(chassis){
  const {parts,rotor}=stock.data;let root=chassis;while(root.parent&&!root.userData.droidFittings)root=root.parent;
  const fit=(joint,part)=>{root.userData.droidFittings.push({joint,part});return joint;};
  const bay=group(chassis,'Balance rotor / abdomen cassette',rotor);
  const cradle=fit(group(bay,'Balance rotor / tilting cradle'),parts.cradle);
  const rotors=[-1,1].map(side=>fit(group(cradle,side<0?'Balance rotor / lower drum':'Balance rotor / upper drum',[0,side*.023,0]),parts.rotor));
  function update(time,{rest=0,walkAmount=0,lean=0}={}){
    const running=1-THREE.MathUtils.clamp(rest,0,1),phase=time*Math.PI*1.5*running;
    rotors[0].rotation.y=phase;rotors[1].rotation.y=-phase+Math.PI/3;
    cradle.rotation.x=running?THREE.MathUtils.clamp(-lean*.35,-.07,.07)*running:0;
    cradle.rotation.z=running?Math.sin(time*Math.PI*2/1.46)*.045*walkAmount*running:0;
  }
  update(0);return {root:bay,cradle,rotors,update};
}

// One indexed geometry from many parts; `matrix` seats each one, `bone` binds it rigidly.
function* mergePartsSteps(list){
  const vertices=list.reduce((n,{part})=>n+part.vertices,0),corners=list.reduce((n,{part})=>n+part.index.length,0),bound=list[0].bone!==undefined;
  const position=new Float32Array(vertices*3),normal=new Float32Array(vertices*3),uv=new Float32Array(vertices*2),index=new (vertices>65535?Uint32Array:Uint16Array)(corners);
  const bones=bound?new Uint16Array(vertices*4):null,weights=bound?new Float32Array(vertices*4):null,p=V(),n=V();
  let v=0,c=0,since=performance.now();
  for(const {part,matrix,mirror=false,scale=1,bone}of list){
    if(performance.now()-since>=4){yield;since=performance.now();}
    const flip=mirror?-1:1;
    for(let i=0;i<part.vertices;i++){
      p.fromArray(part.position,i*3).multiplyScalar(1/32000);p.x*=flip;p.y*=scale;n.fromArray(part.normal,i*3);n.x*=flip;
      if(matrix){p.applyMatrix4(matrix);n.transformDirection(matrix);}else n.normalize();
      p.toArray(position,(v+i)*3);n.toArray(normal,(v+i)*3);uv[(v+i)*2]=part.uv[i*2]/65535;uv[(v+i)*2+1]=part.uv[i*2+1]/65535;
      if(bound){bones[(v+i)*4]=bone;weights[(v+i)*4]=1;}
    }
    for(let i=0;i<part.index.length;i+=3){index[c++]=v+part.index[i];index[c++]=v+part.index[i+(mirror?2:1)];index[c++]=v+part.index[i+(mirror?1:2)];}
    v+=part.vertices;
  }
  const geometry=new THREE.BufferGeometry(),set=(name,array,size)=>geometry.setAttribute(name,new THREE.BufferAttribute(array,size));
  set('position',position,3);set('normal',normal,3);set('uv',uv,2);
  if(bound){set('skinIndex',bones,4);set('skinWeight',weights,4);}
  geometry.setIndex(new THREE.BufferAttribute(index,1));return geometry;
}

// Where a pointer meets it: a box round each rigid part, not 95,000 triangles posed for every move of a mouse.
function touchable(mesh,list){
  const boxes=list.map(({part,mirror=false,scale=1,joint})=>{
    const box=new THREE.Box3(),p=V();
    for(let i=0;i<part.vertices;i++){p.fromArray(part.position,i*3).multiplyScalar(1/32000);if(mirror)p.x*=-1;p.y*=scale;box.expandByPoint(p);}
    return {box,joint};
  }),ball=new THREE.Sphere(),inverse=new THREE.Matrix4(),ray=new THREE.Ray(),at=V();
  return (raycaster,hits)=>{
    if(!raycaster.ray.intersectsSphere(ball.copy(mesh.boundingSphere).applyMatrix4(mesh.matrixWorld)))return;
    let best=null;
    for(const {box,joint}of boxes){
      ray.copy(raycaster.ray).applyMatrix4(inverse.copy(joint.matrixWorld).invert());if(!ray.intersectBox(box,at))continue;
      const distance=raycaster.ray.origin.distanceTo(at.applyMatrix4(joint.matrixWorld));
      if(distance>=raycaster.near&&distance<=raycaster.far&&(!best||distance<best.distance))best={distance,point:at.clone(),object:mesh};
    }
    if(best)hits.push(best);
  };
}

// All of it is one draw. A vertex has exactly one joint, so steel never bends.
export function* skinDroidBodySteps(root,material){
  root.updateMatrixWorld(true);const inverse=root.matrixWorld.clone().invert(),bones=[],list=[];
  for(const {joint,...fitting}of root.userData.droidFittings){
    const bone=new THREE.Bone();bone.name='Rigid skin / '+joint.name;joint.add(bone);
    list.push({...fitting,joint,bone:bones.length,matrix:new THREE.Matrix4().multiplyMatrices(inverse,joint.matrixWorld)});bones.push(bone);
  }
  delete root.userData.droidFittings;
  yield;
  const geometry=yield* mergePartsSteps(list);root.updateMatrixWorld(true);
  yield 'droid-merged';
  const skeleton=new THREE.Skeleton(bones),mesh=new THREE.SkinnedMesh(geometry,material);mesh.name='OBS droid / rigid textured skin';mesh.userData.cabinRigidSkin=true;
  mesh.castShadow=true;mesh.receiveShadow=true;mesh.frustumCulled=false;root.add(mesh);mesh.bind(skeleton);
  // A conservative sphere avoids rebuilding a bounds volume for every joint.
  mesh.boundingSphere=new THREE.Sphere(V(0,.90,.05),1.28);mesh.raycast=touchable(mesh,list);
  return {mesh,skeleton};
}
