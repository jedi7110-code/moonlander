import{b0 as a}from"./three-DPR1F3vB.js";const c=Object.freeze({x:.186,y:1.5}),o=.11,s=.322;c.y-s;const d=.207,r=Object.freeze([0,1.649,-.009]),h=r[1]-.03,p=(e,t)=>{const i=Math.min(1,Math.max(0,(Math.abs(e)-.02)/.065));return 1.546-.3*t+.02*i*i*(3-2*i)},m=(e,t)=>`(1.546-.30*(${t})+.020*smoothstep(.02,.085,abs(${e})))`,g=Object.freeze({milo:1.82,curtis:1.88}),n="float deck=smoothstep(-.35,.25,dot(directLight.direction,normalize((viewMatrix*vec4(0.,1.,0.,0.)).xyz)));",l=a.lights_physical_pars_fragment.replace("vec3 irradiance = dotNL * directLight.color;",`${n}
    vec3 irradiance=dotNL*directLight.color*deck;`).replace("reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );",`
    float facing=dot(geometryNormal,directLight.direction);
    vec3 bled=clamp((facing+fleshSpread)/(1.+fleshSpread),0.,1.);bled*=bled*(3.-2.*bled)*.35+.65;
    // Only half of the difference in colour: close under a lamp a full one reads as a rash along the jaw.
    bled=mix(vec3(dot(bled,vec3(.3,.5,.2))),bled,.5);
    reflectedLight.directDiffuse+=bled*directLight.color*deck*BRDF_Lambert(material.diffuseColor);`),x=/\/\/ flesh light[\s\S]*?\/\/ end of flesh light\n/g;function v(e,t="vec3(.22,.12,.09)"){e.fragmentShader=e.fragmentShader.replace("#include <lights_physical_pars_fragment>",`// flesh light
const vec3 fleshSpread=${t};
${l}
// end of flesh light
`).replace("#include <aomap_fragment>",`#include <aomap_fragment>
      #ifdef USE_AOMAP
        float skyOpen=texture2D(aoMap,vAoMapUv).r,glint=smoothstep(.15,.75,skyOpen);
        reflectedLight.directSpecular*=glint;reflectedLight.indirectSpecular*=glint;
        reflectedLight.directDiffuse*=mix(vec3(.52,.36,.32),vec3(1.),smoothstep(.05,.80,skyOpen));
      #endif`)}const u=`
float skinHash(vec3 p){p=fract(p*.3183099+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float skinNoise(vec3 x){
  vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);
  return mix(mix(mix(skinHash(i),skinHash(i+vec3(1,0,0)),f.x),mix(skinHash(i+vec3(0,1,0)),skinHash(i+vec3(1,1,0)),f.x),f.y),
    mix(mix(skinHash(i+vec3(0,0,1)),skinHash(i+vec3(1,0,1)),f.x),mix(skinHash(i+vec3(0,1,1)),skinHash(i+vec3(1,1,1)),f.x),f.y),f.z);
}`;export{o as A,d as B,x as F,g as H,h as N,c as S,s as U,r as a,u as b,m as c,v as f,p as n};
