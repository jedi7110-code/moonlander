import {ShaderChunk} from 'three';

// How the crew's skin takes light, on the face, the neck and the arms alike. Light bleeds a
// little way through flesh and comes out red where the shade begins; the cabin's lamps cast
// no shadows, so what would come up through the deck is held back.
const DECK=`float deck=smoothstep(-.35,.25,dot(directLight.direction,normalize((viewMatrix*vec4(0.,1.,0.,0.)).xyz)));`;
const lights=ShaderChunk.lights_physical_pars_fragment
  .replace('vec3 irradiance = dotNL * directLight.color;',`${DECK}
    vec3 irradiance=dotNL*directLight.color*deck;`)
  .replace('reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );',`
    float facing=dot(geometryNormal,directLight.direction);
    vec3 bled=clamp((facing+fleshSpread)/(1.+fleshSpread),0.,1.);bled*=bled*(3.-2.*bled)*.35+.65;
    // Only part of the difference in colour: close under a lamp a full one reads as a rash along the jaw.
    bled=mix(vec3(dot(bled,vec3(.3,.5,.2))),bled,.62);
    reflectedLight.directDiffuse+=bled*directLight.color*deck*BRDF_Lambert(material.diffuseColor);`);
// Skin shines twice: broadly from its dry surface, and in a tighter glint from the oil that lies on it.
const oiled=lights.replace('reflectedLight.directSpecular += irradiance * BRDF_GGX( directLight.direction, geometryViewDir, geometryNormal, material );',`
    PhysicalMaterial oil=material;oil.roughness=max(.20,material.roughness*.66);
    reflectedLight.directSpecular+=irradiance*(.85*BRDF_GGX(directLight.direction,geometryViewDir,geometryNormal,material)+.30*BRDF_GGX(directLight.direction,geometryViewDir,geometryNormal,oil));`);

// The cabin is lit evenly from everywhere, which flattens a face. The crew alone are modelled as by one broad lamp
// high on the left: no lamp and no shadow is added, only how much a place takes of the light there is, by the way
// it faces. Blood tints it where it turns away. `depth`: 1 for skin, less for hair.
export const MODELLING=(depth=1)=>`
      { float facesLamp=smoothstep(-.45,.80,dot(normal,normalize((viewMatrix*vec4(-.74,.48,.47,0.)).xyz)));
        vec3 modelled=mix(vec3(1.),mix(vec3(.78,.68,.65),vec3(1.15,1.13,1.10),facesLamp),${depth.toFixed(2)});
        reflectedLight.directDiffuse*=modelled;reflectedLight.indirectDiffuse*=modelled;
        reflectedLight.directSpecular*=mix(1.,mix(.45,1.30,facesLamp),${depth.toFixed(2)}); }`;
// Marked, so that the outline (milo-toon.js), which has no lights, can take it out again.
export const FLESH_LIGHT=/\/\/ flesh light[\s\S]*?\/\/ end of flesh light\n/g;
export function fleshLight(shader,spread='vec3(.22,.12,.09)',{oil=true}={}){
  shader.fragmentShader=shader.fragmentShader
    .replace('#include <lights_fragment_end>',`#include <lights_fragment_end>${MODELLING()}`)
    .replace('#include <lights_physical_pars_fragment>',`// flesh light\nconst vec3 fleshSpread=${spread};\n${oil?oiled:lights}\n// end of flesh light\n`)
    // Nothing glints inside a fold, under the hair or in the nostrils.
    .replace('#include <aomap_fragment>',`#include <aomap_fragment>
      #ifdef USE_AOMAP
        float skyOpen=texture2D(aoMap,vAoMapUv).r,glint=smoothstep(.15,.75,skyOpen);
        reflectedLight.directSpecular*=glint;reflectedLight.indirectSpecular*=glint;
        reflectedLight.directDiffuse*=mix(vec3(.70,.55,.50),vec3(1.),smoothstep(.05,.70,skyOpen));
      #endif`);
}

// Fine grain for skin without pictures of its own (the arms): pores and creases a fraction of a
// millimetre deep, in the coordinates of the body at rest.
export const SKIN_GRAIN=`
float skinHash(vec3 p){p=fract(p*.3183099+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float skinNoise(vec3 x){
  vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);
  return mix(mix(mix(skinHash(i),skinHash(i+vec3(1,0,0)),f.x),mix(skinHash(i+vec3(0,1,0)),skinHash(i+vec3(1,1,0)),f.x),f.y),
    mix(mix(skinHash(i+vec3(0,0,1)),skinHash(i+vec3(1,0,1)),f.x),mix(skinHash(i+vec3(0,1,1)),skinHash(i+vec3(1,1,1)),f.x),f.y),f.z);
}`;
