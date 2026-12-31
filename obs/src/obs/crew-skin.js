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
const shining=(dry,oil,tight,least)=>lights.replace('reflectedLight.directSpecular += irradiance * BRDF_GGX( directLight.direction, geometryViewDir, geometryNormal, material );',`
    PhysicalMaterial oil=material;oil.roughness=max(${least.toFixed(2)},material.roughness*${tight.toFixed(2)});
    reflectedLight.directSpecular+=irradiance*(${dry.toFixed(2)}*BRDF_GGX(directLight.direction,geometryViewDir,geometryNormal,material)+${oil.toFixed(2)}*BRDF_GGX(directLight.direction,geometryViewDir,geometryNormal,oil));`);
// `matt`: washed and dry, with only a trace of the glint. (Both duller since 2027-01-01: the user found the skin too shiny.)
const oiled=shining(.85,.30,.66,.20),matt=sheen=>shining(.30*sheen,.02,.90,.60);

// A face close to: the sheen lies broad and faint over it, and the glint of oil, on nose and forehead, is broken up by
// pores and fine lines (poreNormal), never one smooth patch of light: that is what makes a rubber mask.
// (`sheen`: how much of the broad one. Dark skin shows its form by it: with Milo's share Curtis's face went flat and black.)
const alive=sheen=>lights.replace('reflectedLight.directSpecular += irradiance * BRDF_GGX( directLight.direction, geometryViewDir, geometryNormal, material );',`
    PhysicalMaterial oil=material;oil.roughness=clamp(material.roughness*.72,.33,.60);
    reflectedLight.directSpecular+=irradiance*${(.17*sheen).toFixed(3)}*BRDF_GGX(directLight.direction,geometryViewDir,geometryNormal,material);
    reflectedLight.directSpecular+=saturate(dot(poreNormal,directLight.direction))*directLight.color*deck*smoothstep(.62,.40,material.roughness)*.14*BRDF_GGX(directLight.direction,geometryViewDir,poreNormal,oil);`);
// The finest relief, half a millimetre and less, in the measure of the head itself so that no picture is stretched over it;
// it is only worked out where a pixel is small enough to show it. `at`: the place at rest, in millimetres.
const PORES=at=>`
      // flesh light
      poreNormal=normal;
      { vec3 q=${at};float px=max(length(dFdx(q)),length(dFdy(q))),show=1.-smoothstep(.22,.62,px);
        if(show>.01){
          const vec2 e=vec2(.16,0.);
          float h=poreRelief(q);vec3 g=(vec3(poreRelief(q+e.xyy),poreRelief(q+e.yxy),poreRelief(q+e.yyx))-h)/e.x;
          vec3 gv=normalize(normalMatrix*g+1e-6)*length(g);gv-=normal*dot(gv,normal);
          poreNormal=normalize(normal-gv*.30*show);normal=normalize(normal-gv*.075*show);
        } }
      // end of flesh light
`;

// The cabin is lit evenly from everywhere, which flattens a face. The crew alone are modelled as by one broad lamp
// high on the left: no lamp and no shadow is added, only how much a place takes of the light there is, by the way
// it faces. Blood tints it where it turns away. `depth`: 1 for skin, less for hair.
export const MODELLING=(depth=1)=>`
      { float facesLamp=smoothstep(-.45,.80,dot(normal,normalize((viewMatrix*vec4(-.74,.48,.47,0.)).xyz)));
        vec3 modelled=mix(vec3(1.),mix(vec3(.78,.68,.65),vec3(1.15,1.13,1.10),facesLamp),${depth.toFixed(2)});
        reflectedLight.directDiffuse*=modelled;reflectedLight.indirectDiffuse*=modelled;
        reflectedLight.directSpecular*=mix(1.,mix(.45,1.30,facesLamp),${depth.toFixed(2)}); }`;
// Close under a lamp dry skin keeps its colour: a cheek that burns out to white reads as wet, whatever its gloss.
const HELD=`
      { float skinLight=dot(reflectedLight.directDiffuse,vec3(.2126,.7152,.0722))/max(dot(material.diffuseColor,vec3(.2126,.7152,.0722)),.002);
        if(skinLight>.42)reflectedLight.directDiffuse*=(.42+.30*(1.-exp((.42-skinLight)/.30)))/skinLight; }`;
// Curtis's share of the broad sheen, on his face; his arms have about half of it more than Milo's.
export const SHEEN=3.6;
// Marked, so that the outline (milo-toon.js), which has no lights, can take it out again.
export const FLESH_LIGHT=/\/\/ flesh light[\s\S]*?\/\/ end of flesh light\n/g;
export function fleshLight(shader,spread='vec3(.22,.12,.09)',{oil=true,dry=false,pores='',sheen=1}={}){
  shader.fragmentShader=shader.fragmentShader
    .replace('#include <lights_fragment_end>',`#include <lights_fragment_end>${MODELLING(pores?1.2:1)}${dry?HELD:''}`)
    .replace('#include <lights_physical_pars_fragment>',`// flesh light\nconst vec3 fleshSpread=${spread};\n${pores?PORE_RELIEF:''}${pores?alive(sheen):dry?matt(sheen):oil?oiled:lights}\n// end of flesh light\n`)
    .replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>${pores?PORES(pores):''}`)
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

const PORE_RELIEF=`uniform mat3 normalMatrix;
vec3 poreNormal;${SKIN_GRAIN}
const mat3 askew=mat3(.36,.48,-.80,-.80,.60,0.,.48,.64,.60); // (off the axes, or the noise's own lattice shows like weave)
float poreRelief(vec3 p){p=askew*p;float a=skinNoise(p*1.9+.8*skinNoise(p*.9)),b=skinNoise(askew*p*3.7+7.);return .30*(1.-abs(2.*a-1.))+.16*(1.-abs(2.*b-1.));}
`;
