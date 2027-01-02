import {necklineGLSL} from './figure-size.js';
import {settleArms} from './arm-limits.js';
import * as THREE from 'three';
import {armBruiseShader} from './injury-appearance.js';
import {loadMiloClothes} from './milo-clothes.js';
import {loadCrewBoots} from './crew-boots.js';
import {attachHeldHand} from './held-hand.js';
import {HAND_FIT,createForearm,updateForearm} from './milo-forearm.js';
import {fleshLight,SHEEN,SKIN_GRAIN} from './crew-skin.js';
import {smallerOnPhone} from './phone.js';

let bodyData=null,tattooMaps=null,tattooRightUpper=null,shirtBackPrint=null;
// Pose changes only flag the skin bounds; the next raycast recomputes them.
export const miloBackPrint=()=>shirtBackPrint;
export function invalidateMiloSkinBounds(skin){if(skin)skin.userData.poseBoundsStale=true;}

export async function loadMiloBody(url=`${import.meta.env?.BASE_URL??'/obs/'}assets/obs/milo/body.json`){
  if(bodyData)return bodyData;
  // Request the prints and the clothes together with the body, not after it has arrived.
  const base=import.meta.env?.BASE_URL??'/obs/',loader=typeof document!=='undefined'?new THREE.TextureLoader():null;
  const prints=loader?Promise.all(['tattoo-cosmo-atomic-bold.webp','tattoo-cat-red.webp','tshirt-back-print.webp','tattoo-right-upper.webp'].map(name=>loader.loadAsync(`${base}assets/obs/milo/${name}`))):null;
  const clothes=loader?Promise.all([loadMiloClothes(),loadCrewBoots({copy:'-light'})]):null;
  prints?.catch(()=>{});clothes?.catch(()=>{});
  const response=await fetch(url);if(!response.ok)throw Object.assign(new Error('Milo body could not be loaded'),{assetName:url.split('/').at(-1),status:response.status});
  const data=await response.json();
  if(prints){
    const maps=await prints;
    tattooMaps=maps.slice(0,2);shirtBackPrint=maps[2];tattooRightUpper=maps[3];
    for(const map of [...tattooMaps,tattooRightUpper]){map.colorSpace=THREE.NoColorSpace;map.anisotropy=4;}
    await Promise.all([...tattooMaps,tattooRightUpper].map(smallerOnPhone));
    // Keep the original PNG on disk; a 1K upload is enough for the garment print.
    const artwork=shirtBackPrint.image,canvas=document.createElement('canvas');
    canvas.width=Math.min(1024,artwork.width);canvas.height=Math.round(canvas.width*artwork.height/artwork.width);
    const context=canvas.getContext('2d');context.imageSmoothingQuality='high';context.drawImage(artwork,0,0,canvas.width,canvas.height);
    shirtBackPrint.image=canvas;shirtBackPrint.colorSpace=THREE.SRGBColorSpace;shirtBackPrint.anisotropy=4;shirtBackPrint.needsUpdate=true;
  }
  await clothes;
  bodyData=data;return bodyData;
}

// The skin in its bind pose, as studies/crew-figures/body.py wrote it. `lean` is the slighter man.
function bodyGeometry(data,lean){
  const geometry=new THREE.BufferGeometry(),set=(name,values,size,Type=Float32Array)=>geometry.setAttribute(name,new THREE.BufferAttribute(Type.from(values),size));
  set('position',data.positions,3);set('normal',data.normals,3);set('uv',data.uvs,2);set('skinIndex',data.joints,4,Uint16Array);set('skinWeight',data.weights,4);
  set('armRegion',data.armRegions,1);set('digit',data.digits,3);set('tone',data.tones,3);
  // Tattoos and bruises are pigment in the skin: their coordinates stay with it through every pose.
  set('tattooUv',data.tattooUvs,2);set('tattooMask',data.tattooMasks,1);set('bruiseUv',data.bruiseUvs,2);set('bruiseMask',data.bruiseMasks,1);
  if(lean){const p=geometry.attributes.position.array;for(let i=0;i<p.length;i++)p[i]+=data.lean[i]*1e-5;}
  geometry.setIndex(data.indices);geometry.computeBoundingBox();geometry.computeBoundingSphere();return geometry;
}
// The neck of the head's own skin comes out of the collar (neckline in figure-size.js);
// the body's own neck stops just above its edge.
const NECKLINE=`if(vBodyPosition.y>${necklineGLSL('vBodyPosition.x','vBodyPosition.z')}+.008)discard;`;

// The animation controllers remain the authoritative joints. Bones live below
// those controllers, so walking, IK, sitting and reaching deform the same skin.
export function* attachMiloBodySteps(root,m,pants,legacy,{lean=false,palms=null}={}){
  if(!bodyData)return null;
  const {body,chest,head,arms,legs}=root.userData,data=bodyData,drivers={body,chest,head};
  for(let i=0;i<arms.length;i++){
    const prefix=arms[i].side<0?'L':'R';
    arms[i].hand.position.z=HAND_FIT.z;arms[i].hand.scale.fromArray(HAND_FIT.scale);
    for(const key of ['arm','elbow','hand'])drivers[prefix+'_'+key]=arms[i][key];
    for(const key of ['leg','knee','boot'])drivers[prefix+'_'+key]=legs[i][key];
    arms[i].fingers.forEach((finger,j)=>{
      [finger,...finger.userData.links].forEach((link,k)=>drivers[`${prefix}_finger${j}_${k}`]=link);
    });
    drivers[prefix+'_thumb']=arms[i].thumb;drivers[prefix+'_thumbIP']=arms[i].thumb.userData.ip;
    for(const {name,driver}of createForearm(arms[i]))drivers[`${prefix}_${name}`]=driver;
  }
  const bones=data.bones.map(spec=>{const bone=new THREE.Bone();bone.name='Milo skin '+spec.name;drivers[spec.name].add(bone);return bone;});
  const inverses=data.bones.map(({target})=>new THREE.Matrix4().makeTranslation(...target.map(v=>-v)));
  // (nothing hangs on these until he takes something in his fingers)
  for(const rig of arms){rig.skinElbow=bones.find(b=>b.name===`Milo skin ${rig.side<0?'L':'R'}_elbow`);const held=attachHeldHand(rig);bones.push(...held.bones);inverses.push(...held.inverses);}
  yield;
  const geometry=bodyGeometry(data,lean);
  yield;
  const material=m.skin.clone();material.roughness=.72;material.envMapIntensity=.2;
  material.userData.bruiseStrength={value:0};
  // The height on the arm where a sleeve begins (milo-clothes.js); a bare figure has none.
  material.userData.sleeveLine={value:9};
  // How far above it the arm is drawn.
  material.userData.sleeveRides={value:.075};
  // How far each arm is raised, 0 to 2 (his left with x > 0): one looks into the sleeve then, and the arm goes on to the armpit.
  material.userData.sleeveOpen={value:new THREE.Vector2()};
  material.tattooRightUpper=tattooRightUpper;
  material.side=THREE.DoubleSide;material.shadowSide=THREE.BackSide;
  const palmColour={value:new THREE.Color(palms??0xc99a86)};
  material.onBeforeCompile=shader=>{
    shader.uniforms.palmColour=palmColour;
    shader.uniforms.bruiseStrength=material.userData.bruiseStrength;shader.uniforms.sleeveLine=material.userData.sleeveLine;
    shader.uniforms.sleeveRides=material.userData.sleeveRides;shader.uniforms.sleeveOpen=material.userData.sleeveOpen;
    shader.uniforms.tattooAtom={value:tattooMaps?.[0]??null};shader.uniforms.tattooCat={value:tattooMaps?.[1]??null};shader.uniforms.tattooStrength={value:tattooMaps ? .88 : 0};
    shader.uniforms.tattooRightUpper={value:tattooRightUpper};
    shader.vertexShader=shader.vertexShader.replace('#include <common>',`#include <common>
      uniform float sleeveLine;uniform vec2 sleeveOpen;attribute float bruiseMask;attribute vec2 bruiseUv;attribute float armRegion;attribute vec2 tattooUv;attribute float tattooMask;attribute vec3 digit;attribute vec3 tone;
      varying float vBruiseMask;varying vec2 vBruiseUv;varying vec3 vBodyPosition;varying float vArmRegion;varying vec2 vTattooUv;varying float vTattooMask;varying vec3 vDigit;varying vec3 vTone;`)
      .replace('#include <begin_vertex>',`#include <begin_vertex>
      vBruiseMask=bruiseMask;vBruiseUv=bruiseUv;vDigit=digit;vTone=tone;
      vBodyPosition=position;vArmRegion=armRegion;vTattooUv=tattooUv;vTattooMask=tattooMask;`)
      // An arm inside its sleeve is drawn as if a little further off, so that the cloth lies over it even
      // where a twisted arm presses into the fold.
      .replace('#include <project_vertex>',`#include <project_vertex>
      // (straight up, less so: there the cloth lies clear of it, and the far side of the sleeve is close behind)
      float inSleeve=mix(step(sleeveLine,5.)*smoothstep(1.46,1.48,position.y)*1.7,smoothstep(sleeveLine-.004,sleeveLine+.010,position.y),step(.3,armRegion)); // (and the trunk's round the collar)
      if(inSleeve>0.){vec4 behind=projectionMatrix*vec4(mvPosition.xy,mvPosition.z-inSleeve*mix(.034,.012,armRegion>.3?clamp((position.x<0.?sleeveOpen.x:sleeveOpen.y)-1.,0.,1.):0.),1.);gl_Position.z=behind.z/behind.w*gl_Position.w;}`);
    shader.fragmentShader=shader.fragmentShader.replace('#include <common>',`#include <common>
      uniform float sleeveLine;uniform float sleeveRides;uniform vec2 sleeveOpen;uniform float bruiseStrength;uniform vec3 palmColour;varying float vBruiseMask;varying vec2 vBruiseUv;uniform sampler2D tattooAtom;uniform sampler2D tattooCat;uniform sampler2D tattooRightUpper;uniform float tattooStrength;
      varying vec3 vBodyPosition;varying float vArmRegion;varying vec2 vTattooUv;varying float vTattooMask;varying vec3 vDigit;varying vec3 vTone;
      float skinRelief=0.,nail=0.;
      ${armBruiseShader}${SKIN_GRAIN}`)
      .replace('#include <color_fragment>',`#include <color_fragment>
      ${NECKLINE}
      // Mottled like the face: paler and ruddier patches, veins showing faintly through, small spots.
      vec3 at=vBodyPosition;float reach=length(fwidth(at));
      float broad=skinNoise(at*34.),middle=skinNoise(at*96.+7.),speck=skinNoise(at*430.);
      diffuseColor.rgb*=.90+.14*broad+.10*(middle-.5);
      diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(1.10,.80,.74),clamp(vTone.x*.75+.28*smoothstep(.55,.85,middle*.6+broad*.4),0.,1.));
      float vein=1.-abs(2.*skinNoise(at*vec3(46.,17.,46.)+3.)-1.);vein=pow(vein,9.)*smoothstep(.9,1.,vArmRegion)*(1.-vTone.y);
      diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(.86,.94,.97),vein*.55);
      diffuseColor.rgb*=1.-.22*smoothstep(.80,.90,speck)*(1.-smoothstep(.0008,.0030,reach));
      diffuseColor.rgb=mix(diffuseColor.rgb,palmColour*(.90+.16*broad),vTone.y*.75);
      // Nails, set in the flat back of each finger end; creases over the joints.
      float up=vDigit.y,over=vDigit.z,along=vDigit.x,edge=max(fwidth(along)*1.2,.008);
      vec2 plate=vec2(over/.70,(along-.934)/.048);
      float inside=1.-pow(pow(abs(plate.x),3.2)+pow(abs(plate.y),3.2),1./3.2);
      nail=smoothstep(-.02,.10,inside)*smoothstep(.10,.35,up)*step(.5,along);
      diffuseColor.rgb*=1.-.30*smoothstep(.16,.0,abs(inside))*smoothstep(.10,.35,up)*step(.5,along);
      diffuseColor.rgb=mix(diffuseColor.rgb,mix(diffuseColor.rgb*vec3(1.16,1.02,1.0),vec3(.62,.50,.43),smoothstep(.971,.978,along)*.7+.18),nail*.75);
      float fold=0.;for(int k=0;k<3;k++)fold+=smoothstep(.010+edge,.0,abs(along-.50-float(k-1)*.030))+smoothstep(.008+edge,.0,abs(along-.80-float(k-1)*.022));
      fold*=smoothstep(.15,.6,abs(up))*step(.05,along)*(1.-nail)*(1.-vTone.z*step(along,.65));
      diffuseColor.rgb*=1.-.16*fold;
      skinRelief=(skinNoise(at*760.)*.55+skinNoise(at*1500.)*.45)*.00016*(1.-smoothstep(.0006,.0022,reach))-fold*.00022+nail*.00030;
      // Ribbed socks, seen above the boots when he sits.
      float sock=(1.-smoothstep(.318,.320,vBodyPosition.y))*(1.-smoothstep(.2,.4,vArmRegion));
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.040,.043,.047)*(.86+.14*sin(atan(vBodyPosition.z,abs(vBodyPosition.x)-.092)*44.)),sock);
      float tattooFrame=1.0-smoothstep(.98,1.0,max(abs(vTattooUv.x-.5),abs(vTattooUv.y-.5))*2.0);
      if(tattooFrame*vTattooMask*tattooStrength>0.001){
        vec2 uv=clamp(vTattooUv,0.0,1.0);
        // Preserve the complete source artwork. Transparent pixels (cosmos)
        // and white paper (cat) remain bare skin, including antialiased edges.
        vec4 artwork=vBodyPosition.x<0.0?texture2D(tattooCat,uv):texture2D(tattooAtom,uv);
        float pigment=min(artwork.r,min(artwork.g,artwork.b));
        // Render the cat's red source strokes with the same dark tattoo ink.
        vec3 inkColor=diffuseColor.rgb*vec3(.15,.19,.18);
        float ink=artwork.a*(1.0-smoothstep(.40,.96,pigment))*tattooFrame*vTattooMask*tattooStrength;
        diffuseColor.rgb=mix(diffuseColor.rgb,inkColor,ink);
      }
      // Anatomical right is -X. Set the artwork 8 mm below the sleeve hem so
      // a little more shows while the upper portion stays masked by the shirt.
      vec2 upperTattooUv=vec2(.5+(vBodyPosition.z+.035)/.130,.5+(vBodyPosition.y-1.287)/(.130*182.0/388.0));
      float upperTattooFrame=1.0-smoothstep(.98,1.0,max(abs(upperTattooUv.x-.5),abs(upperTattooUv.y-.5))*2.0);
      float upperTattooMask=upperTattooFrame*smoothstep(.215,.240,-vBodyPosition.x)*smoothstep(.90,.98,vArmRegion)*tattooStrength;
      if(upperTattooMask>.001){
        vec4 artwork=texture2D(tattooRightUpper,clamp(upperTattooUv,0.0,1.0));
        float pigment=min(artwork.r,min(artwork.g,artwork.b));
        float ink=artwork.a*(1.0-smoothstep(.40,.96,pigment))*upperTattooMask;
        diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(.15,.19,.18),ink);
      }
      // Deep in a sleeve the arm is not drawn (leaveOutCovered in milo-clothes.js): with the arm raised one looks in
      // there, and the ragged end is lost in the shade.
      float outer=smoothstep(.70,.97,vArmRegion),sleeveEnd=sleeveLine+.022+(sleeveRides-.022)*outer;
      sleeveEnd=mix(sleeveEnd,1.412,vBodyPosition.x<0.?sleeveOpen.x:sleeveOpen.y);
      diffuseColor.rgb*=1.-.72*step(sleeveLine,5.)*step(.3,vArmRegion)*smoothstep(sleeveEnd-.016*outer,sleeveEnd+.004,vBodyPosition.y);
      // Pigment below intact skin: no blood, cuts, displacement or wet gloss.
      diffuseColor.rgb=miloBruisedSkin(diffuseColor.rgb,vBruiseUv,vBruiseMask,
        bruiseStrength);
    `).replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
      roughnessFactor=mix(roughnessFactor+.10*(middle-.5),.42,nail);roughnessFactor=mix(roughnessFactor,.95,sock);`)
      .replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
      {
        vec3 sx=dFdx(vViewPosition),sy=dFdy(vViewPosition),rx=cross(sy,normal),ry=cross(normal,sx);
        float det=dot(sx,rx)*faceDirection;vec3 slope=sign(det)*(dFdx(skinRelief)*rx+dFdy(skinRelief)*ry);
        normal=normalize(abs(det)*normal+clamp(slope,-abs(det)*.6,abs(det)*.6));
      }`);
    fleshLight(shader,undefined,{dry:true,sheen:lean?SHEEN*.40:1}); // (lean: Curtis)
  };
  material.customProgramCacheKey=()=>`crew-bare-body-v53${lean?'-lean':''}`;
  const mesh=new THREE.SkinnedMesh(geometry,material);mesh.name='Continuous sample-based human body';
  mesh.castShadow=true;mesh.receiveShadow=true;mesh.frustumCulled=false;body.add(mesh);
  // Only raycasts need pose-accurate bounds. Discarding them every frame made the
  // renderer's depth sort CPU-skin all body vertices again on every frame.
  mesh.raycast=function(raycaster,intersects){
    if(this.userData.poseBoundsStale){this.boundingBox=null;this.boundingSphere=null;this.userData.poseBoundsStale=false;}
    const {geometry}=this,drawn=geometry.index;geometry.index=this.userData.wholeBody??drawn;
    try{THREE.SkinnedMesh.prototype.raycast.call(this,raycaster,intersects);}finally{geometry.index=drawn;}
  };
  mesh.customDepthMaterial=new THREE.MeshDepthMaterial({depthPacking:THREE.RGBADepthPacking});
  mesh.customDepthMaterial.onBeforeCompile=shader=>{
    shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 vBodyPosition;').replace('#include <begin_vertex>','#include <begin_vertex>\nvBodyPosition=position;');
    shader.fragmentShader=shader.fragmentShader.replace('#include <common>','#include <common>\nvarying vec3 vBodyPosition;').replace('#include <clipping_planes_fragment>',`#include <clipping_planes_fragment>
      ${NECKLINE}
    `);
  };
  mesh.customDepthMaterial.customProgramCacheKey=()=> 'milo-shirt-neckline-shadow-v1';
  mesh.bind(new THREE.Skeleton(bones,inverses),new THREE.Matrix4());mesh.normalizeSkinWeights();
  for(const surface of legacy)surface.visible=false;
  root.userData.updateWristTwists=()=>{settleArms(root.userData);arms.forEach(updateForearm);};
  root.userData.bodySkin=mesh;root.userData.bodySource=data.source;return mesh;
}
