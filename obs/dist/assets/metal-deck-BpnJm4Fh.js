import{V as U,C as V,h as K,j as E,a7 as Z,S as j,R as q,f as J}from"./three-D1PBwLxI.js";import{L as p,E as l,c as Q,b as ee}from"./lighting-OlnGtwpP.js";import{p as te}from"./stair-route-0PeBIEdQ.js";import{d as k,A as H}from"./layout-Cvn9Pncg.js";const I=1,D=1.6,T=I+D,z=24,oe=i=>Math.max(0,Math.min(1,i)),A=i=>{const e=oe(i);return e*e*(3-2*e)},O=i=>{const e=Math.sin(i*127.1+37.7)*43758.5453;return e-Math.floor(e)},ae=i=>O(i)*.065;async function ve({draw:i,reveal:e,nextFrame:t=()=>new Promise(r=>requestAnimationFrame(r))}){i(),await t(),i(),await e(),await t()}function ie(i,e,t=!1){if(e>=T)return 1;const r=ae(i),n=e-I-r;if(n<=0)return 0;if(t)return A(n/(D-r));const o=.23+O(i+31)*.025,c=.4+O(i+79)*.065;return n<.15?.68*A(n/.025)*(1-A((n-.085)/.065)):n>=o&&n<o+.12?.82*A((n-o)/.025)*(1-A((n-o-.07)/.05)):A((n-c)/(D-r-c))}const re=`
  uniform float cabinBootActive;
  varying vec3 vCabinBootWorld;
`,ne=`
  vec4 bootPosition = vec4(transformed, 1.0);
  #ifdef USE_INSTANCING
    bootPosition = instanceMatrix * bootPosition;
  #endif
  vCabinBootWorld = (modelMatrix * bootPosition).xyz;
`,se=`
  uniform float cabinBootActive;
  uniform float cabinBootLevels[24];
  uniform float cabinBootRoomLevels[24];
  varying vec3 vCabinBootWorld;
  float cabinGrowPower() {
    vec3 p = vCabinBootWorld;
    float row = clamp(floor((p.y - 0.78) / 0.62 + 0.5), 0.0, 2.0);
    float height = p.y - (0.78 + row * 0.62);
    return (1.0 - smoothstep(1.03, 1.42, abs(p.x + 7.09)))
      * (1.0 - smoothstep(0.24, 0.42, abs(height)))
      * (1.0 - smoothstep(0.36, 0.85, abs(p.z + 0.66)));
  }
  float cabinBootPower() {
    float column = clamp((vCabinBootWorld.x + 10.65) / 3.05, 0.0, 7.0);
    float deck = clamp(floor((vCabinBootWorld.y + 0.08) / 3.392), 0.0, 2.0);
    #ifdef CABIN_BOOT_FIXTURE
      return mix(0.002, 1.0, cabinBootLevels[int(deck * 8.0 + floor(column + 0.5))]);
    #else
      float left = floor(column);
      float a = cabinBootRoomLevels[int(deck * 8.0 + left)];
      float b = cabinBootRoomLevels[int(deck * 8.0 + min(left + 1.0, 7.0))];
      return max(cabinGrowPower(), mix(0.025, 1.0, mix(a, b, smoothstep(0.0, 1.0, fract(column)))));
    #endif
  }
  #ifdef CABIN_PRACTICAL_SPILL
    float cabinSoftPool(vec3 offset) {
      float falloff = max(0.0, 1.0 - dot(offset, offset));
      return falloff * falloff;
    }
    float cabinLadderSpill(vec3 p, vec3 surfaceNormal) {
      // Evaluate just the nearest pair, not 24 additional real-time lights.
      // Finite, rounded pools leave a dim interval between fixture heights.
      if (abs(p.x) > 1.3 || abs(p.z - ${p.sourceZ.toFixed(2)}) > 0.8) return 0.0;
      float row = clamp(floor((p.y - ${p.firstY.toFixed(2)}) / ${p.spacing.toFixed(2)} + 0.5), 0.0, ${(p.count-1).toFixed(1)});
      float lightY = ${p.firstY.toFixed(2)} + row * ${p.spacing.toFixed(2)} + (${p.sourceYOffset.toFixed(2)});
      vec3 left = vec3(-${p.sourceX.toFixed(2)}, lightY, ${p.sourceZ.toFixed(2)}) - p;
      vec3 right = vec3(${p.sourceX.toFixed(2)}, lightY, ${p.sourceZ.toFixed(2)}) - p;
      float leftFacing = max(0.0, dot(surfaceNormal, left / max(length(left), 0.001)));
      float rightFacing = max(0.0, dot(surfaceNormal, right / max(length(right), 0.001)));
      return cabinSoftPool(left / vec3(0.82, 0.62, 0.80)) * leftFacing
        + cabinSoftPool(right / vec3(0.82, 0.62, 0.80)) * rightFacing;
    }
    float cabinEVASpill(vec3 p, vec3 surfaceNormal) {
      // Three fixed overhead spots: evaluate only the closest suit's cone.
      // Masked to the upper deck so no light leaks through into the cabin below.
      if (p.x < 7.15 || p.x > 10.95 || p.y < ${l.floorY.toFixed(3)} || p.y > ${(l.floorY+l.sourceY).toFixed(3)}) return 0.0;
      float slot = clamp(floor((p.x - ${l.suitX[0].toFixed(2)}) / ${(l.suitX[1]-l.suitX[0]).toFixed(2)} + 0.5), 0.0, 2.0);
      vec3 source = vec3(${l.suitX[0].toFixed(2)} + slot * ${(l.suitX[1]-l.suitX[0]).toFixed(2)}, ${(l.floorY+l.sourceY).toFixed(3)}, ${l.sourceZ.toFixed(2)});
      vec3 delta = source - p;
      float distanceToLight = length(delta);
      vec3 toLight = delta / max(distanceToLight, 0.001);
      vec3 reverseAxis = normalize(vec3(0.0, ${(l.sourceY-l.targetY).toFixed(2)}, ${(l.sourceZ-l.targetZ).toFixed(2)}));
      float cone = smoothstep(${Math.cos(l.outerAngle*Math.PI/180).toFixed(6)}, ${Math.cos(l.innerAngle*Math.PI/180).toFixed(6)}, dot(toLight, reverseAxis));
      float fade = 1.0 - smoothstep(0.8, ${l.range.toFixed(2)}, distanceToLight);
      return cone * fade * fade * max(0.0, dot(surfaceNormal, toLight));
    }
    vec3 cabinPracticalSpill(vec3 surfaceNormal) {
      vec3 p = vCabinBootWorld;
      // The cutaway removes the near wall and its orange emergency fixtures.
      // Retain their soft pools on the INBOARD floor, not glowing front fascia.
      float deck = clamp(floor((p.y + 0.08) / 3.392), 0.0, 2.0);
      float height = p.y - deck * 3.392;
      float spacing = abs(mod(p.x + 1.4, 2.8) - 1.4);
      float emergency = cabinSoftPool(vec3(spacing / 1.65, height / 0.66, (p.z - 2.55) / 1.75));
      emergency *= smoothstep(0.7, 1.05, abs(p.x)) * (1.0 - smoothstep(12.6, 13.0, abs(p.x)));
      emergency *= 1.0 - smoothstep(2.52, 2.75, p.z);
      // The access shaft is on a separate, steady safety circuit.
      float shaft = (1.0 - smoothstep(0.38, 0.95, abs(p.x))) * (1.0 - smoothstep(0.35, 1.6, abs(p.z - ${(p.sourceZ-.06).toFixed(2)})));
      shaft *= smoothstep(-0.08, 0.12, p.y) * (1.0 - smoothstep(13.1, 13.4, p.y));
      // Three console screens and the tall monitor stack immediately to their
      // right. Rounded falloff keeps the green glow off unrelated rooms.
      vec3 consoleOffset = vec3(max(abs(p.x + 8.67) - 2.22, 0.0), max(abs(p.y - 8.514) - 0.32, 0.0), p.z + 0.45);
      vec3 monitorOffset = vec3(max(abs(p.x + 4.57) - 0.55, 0.0), max(abs(p.y - 8.204) - 0.70, 0.0), p.z + 1.30);
      // A recessed screen cannot light a bezel whose front faces AWAY from it.
      // Keep only the cosine-weighted bounce on surfaces facing the glass.
      vec3 consoleSource = vec3(clamp(p.x, -10.8, -6.54), clamp(p.y, 8.209, 8.819), -0.45);
      vec3 monitorSource = vec3(clamp(p.x, -5.15, -3.99), clamp(p.y, 7.439, 8.969), -1.30);
      float consoleFacing = max(0.0, dot(surfaceNormal, normalize(consoleSource - p + vec3(0.0, 0.00001, 0.0))));
      float monitorFacing = max(0.0, dot(surfaceNormal, normalize(monitorSource - p + vec3(0.0, 0.00001, 0.0))));
      float screens = max(cabinSoftPool(consoleOffset / vec3(1.35, 1.25, 1.75)) * consoleFacing, cabinSoftPool(monitorOffset / vec3(1.15, 1.10, 1.75)) * monitorFacing);
      // Independent standby displays: small, surface-facing pools on each deck.
      vec3 medicalSource = vec3(clamp(p.x, 3.17, 4.33), clamp(p.y, 8.329, 8.979), -0.675);
      vec3 coffeeSource = vec3(clamp(p.x, 9.8235, 10.2765), clamp(p.y, 5.166, 5.438), -0.770);
      vec3 medicalOffset = vec3(max(abs(p.x - 3.75) - 0.58, 0.0), max(abs(p.y - 8.654) - 0.325, 0.0), p.z + 0.675);
      vec3 coffeeOffset = vec3(max(abs(p.x - 10.05) - 0.2265, 0.0), max(abs(p.y - 5.302) - 0.136, 0.0), p.z + 0.770);
      float medicalFacing = max(0.0, dot(surfaceNormal, normalize(medicalSource - p + vec3(0.0, 0.00001, 0.0))));
      float coffeeFacing = max(0.0, dot(surfaceNormal, normalize(coffeeSource - p + vec3(0.0, 0.00001, 0.0))));
      screens = max(screens, cabinSoftPool(medicalOffset / vec3(0.85, 0.85, 1.10)) * medicalFacing);
      screens = max(screens, cabinSoftPool(coffeeOffset / vec3(0.48, 0.48, 0.65)) * coffeeFacing);
      // Spill from the grow shelf reaches the near aisle floor, not just leaves.
      float growFloor = cabinSoftPool(vec3((p.x + 7.09) / 2.1, p.y / 0.30, (p.z - 0.75) / 2.0));
      growFloor *= max(0.0, surfaceNormal.y);
      return vec3(0.85, 0.58, 0.25) * emergency + vec3(0.16, 0.12, 0.075) * shaft + vec3(0.90, 0.80, 0.63) * cabinLadderSpill(p, surfaceNormal) + vec3(1.35, 1.18, 0.94) * cabinEVASpill(p, surfaceNormal) + vec3(0.028, 0.15, 0.055) * screens + vec3(0.35, 0.42, 0.24) * cabinGrowPower() + vec3(0.95, 1.08, 0.85) * growFloor;
    }
  #endif
`,ce=i=>`
  #define CABIN_SHADER_LIGHTS ${i}
  uniform float cabinShaderLightsOn;
  uniform vec3 cabinShaderLightPositions[CABIN_SHADER_LIGHTS];
  uniform vec3 cabinShaderLightColors[CABIN_SHADER_LIGHTS];
  uniform vec2 cabinShaderLightFalloff[CABIN_SHADER_LIGHTS];
`,le=`
  #ifdef RE_Direct
    if (cabinShaderLightsOn > 0.5) {
      for (int i = 0; i < CABIN_SHADER_LIGHTS; i++) {
        vec3 toLight = cabinShaderLightPositions[i] - vCabinBootWorld;
        float lightDistance = length(toLight);
        // Both attenuation models reach exactly zero at the cutoff distance.
        if (lightDistance < cabinShaderLightFalloff[i].x) {
          directLight.direction = normalize((viewMatrix * vec4(toLight, 0.0)).xyz);
          directLight.color = cabinShaderLightColors[i] * getDistanceAttenuation(lightDistance, cabinShaderLightFalloff[i].x, cabinShaderLightFalloff[i].y);
          #ifdef LEGACY_LIGHTS
            directLight.color *= PI;
          #endif
          directLight.visible = true;
          RE_Direct(directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight);
        }
      }
    }
  #endif
  #include <lights_fragment_end>
`;class be{constructor(e,{reducedMotion:t=!1,start:r=!0,waitForActivation:n=!1}={}){this.reducedMotion=t,this.time=0,this.done=!1,this.waiting=r&&n,this.materials=[],this.active={value:1},this.levels={value:new Float32Array(z)},this.roomLevels={value:new Float32Array(z)};const o=[],c=[];for(const a of e)a?.traverse(m=>{m.isPointLight&&m.userData.cabinShaderLight&&o.push(m),m.userData.bathroomLighting&&c.push(m.userData.bathroomLighting)});this.shaderLights={on:{value:1},positions:{value:o.map(a=>a.getWorldPosition(new K))},colors:{value:o.map(a=>new V().copy(a.color).multiplyScalar(a.intensity))},falloff:{value:o.map(a=>new U(a.distance,a.decay))}},this.bathrooms=c,this.addRoots(e),r||this.update(T)}addRoots(e){const t=this.shaderLights.positions.value,{bathrooms:r}=this,n=new Set;for(const o of e)o?.traverse(c=>{if(!(!c.isMesh||/toon outline$/.test(c.name)))for(const a of Array.isArray(c.material)?c.material:[c.material])a.userData.cabinAlwaysPowered||(a.isMeshStandardMaterial||a.isMeshToonMaterial||a.isMeshBasicMaterial)&&n.add(a)});for(const o of n){const c=o.onBeforeCompile,a=o.customProgramCacheKey,m=a.call(o),d=o.emissiveIntensity>1||/diffuser|light lens/i.test(o.name),f=!d&&!o.isMeshBasicMaterial,S=t.length&&!o.isMeshBasicMaterial,h=this,w=function(s,B){if(c.call(this,s,B),s.uniforms.cabinBootActive!==h.active&&!(!s.vertexShader.includes("#include <project_vertex>")||!s.fragmentShader.includes("#include <tonemapping_fragment>"))){if(s.uniforms.cabinBootActive=h.active,s.uniforms.cabinBootLevels=h.levels,s.uniforms.cabinBootRoomLevels=h.roomLevels,s.vertexShader=re+s.vertexShader.replace("#include <project_vertex>",`#include <project_vertex>
`+ne),S&&s.fragmentShader.includes("#include <lights_fragment_end>")){const{on:F,positions:g,colors:C,falloff:P}=h.shaderLights;Object.assign(s.uniforms,{cabinShaderLightsOn:F,cabinShaderLightPositions:g,cabinShaderLightColors:C,cabinShaderLightFalloff:P}),s.fragmentShader=ce(t.length)+s.fragmentShader.replace("#include <lights_fragment_end>",le)}s.fragmentShader=(d?`#define CABIN_BOOT_FIXTURE
`:"")+(f?`#define CABIN_PRACTICAL_SPILL
`:"")+se+s.fragmentShader.replace("#include <tonemapping_fragment>",`if (cabinBootActive > 0.5) gl_FragColor.rgb *= cabinBootPower();
          #ifdef CABIN_PRACTICAL_SPILL
            gl_FragColor.rgb += diffuseColor.rgb * cabinPracticalSpill(inverseTransformDirection(normal, viewMatrix));
          #endif
          #include <tonemapping_fragment>`),f&&te(s,r)}};o.onBeforeCompile=w,o.customProgramCacheKey=()=>m+"-cabin-boot-v11-"+Number(d)+"-"+Number(f)+"-"+(S?t.length:0)+"-"+r.length,o.needsUpdate=!0,this.materials.push({material:o,compile:c,key:a,wrapped:w})}}restart(e=this.reducedMotion,{waitForActivation:t=!1}={}){this.reducedMotion=e,this.time=0,this.done=!1,this.waiting=t,this.active.value=1,this.levels.value.fill(0),this.roomLevels.value.fill(0)}activate(){return!this.waiting||this.done?!1:(this.waiting=!1,this.time=I,this.update(0),!0)}update(e){if(!(this.done||this.waiting)){Number.isFinite(e)&&(this.time=Math.min(T,this.time+Math.max(0,e)));for(let t=0;t<z;t++){const r=ie(t,this.time,this.reducedMotion);this.levels.value[t]=r,this.roomLevels.value[t]=this.reducedMotion?r:.88*A((this.time-I)/D)+.12*r}this.time>=T&&(this.done=!0,this.active.value=0)}}dispose(){this.active.value=0,this.done=!0,this.waiting=!1;for(const{material:e,compile:t,key:r,wrapped:n}of this.materials)e.onBeforeCompile===n&&(e.onBeforeCompile=t,e.customProgramCacheKey=r,e.needsUpdate=!0);this.materials=[]}}const L={firstX:-11.8,spacing:1.52,count:16,width:1.34,height:.018,y:.105,inset:.045,wallFaceZ:k.deckFront-.098};function fe(i,e){i.onBeforeCompile=t=>{t.uniforms.povFootlights=e,t.vertexShader=t.vertexShader.replace("#include <common>",`#include <common>
varying vec3 vPovDeckPosition;`).replace("#include <begin_vertex>",`#include <begin_vertex>
vPovDeckPosition = (modelMatrix * vec4(transformed, 1.0)).xyz;`),t.fragmentShader=t.fragmentShader.replace("#include <common>",`#include <common>
varying vec3 vPovDeckPosition;
uniform float povFootlights;`).replace("#include <emissivemap_fragment>",`#include <emissivemap_fragment>
        float slot = clamp(floor((vPovDeckPosition.x - (${L.firstX})) / ${L.spacing} + 0.5), 0.0, ${L.count-1}.0);
        float dx = abs(vPovDeckPosition.x - ((${L.firstX}) + slot * ${L.spacing}));
        float across = 1.0 - smoothstep(${L.width/2-.08}, ${L.width/2+.16}, dx);
        float away = 1.0 - smoothstep(0.0, 0.60, max(0.0, ${L.wallFaceZ.toFixed(3)} - vPovDeckPosition.z));
        totalEmissiveRadiance += diffuseColor.rgb * vec3(0.85, 0.56, 0.30) * across * away * away * povFootlights;
      `)},i.customProgramCacheKey=()=>"pov-recessed-footlight-wash-v1"}const G={grey:{panel:5264981,frame:6976369,grille:3489855},brown:{panel:3419431,frame:5327168,grille:2630943}};function me(i){const e=[],n=k.deckBack,o=k.deckFront,c=(12.88-.565)/8,a=.38;for(const d of[-1,1])for(let f=0;f<8;f++)for(const[S,h,w]of[[0,n,a],[1,a,o]])e.push({x:d*(.565+(f+.5)*c),z:(h+w)/2,w:c-.014,d:w-h-.014,grate:S===1&&f>0&&f%2===0});const m=i===2?n:H.wellEdge;return e.push({x:0,z:(m+o)/2,w:1.12,d:o-m-.014,grate:!1}),e}function de(){if(typeof document>"u")return null;const i=document.createElement("canvas");i.width=i.height=512;const e=i.getContext("2d");e.fillStyle="#d4d6d3",e.fillRect(0,0,512,512);let t=3817;const r=()=>(t=Math.imul(t,1664525)+1013904223>>>0,t/4294967296);for(let o=0;o<16e3;o++){const c=150+Math.floor(r()*90);e.fillStyle=`rgba(${c},${c},${c},.12)`,e.fillRect(r()*512,r()*512,1,1)}for(let o=0;o<40;o++){const c=r()*512,a=r()*512;e.strokeStyle="#ffffff10",e.lineWidth=.5,e.beginPath(),e.moveTo(c,a),e.lineTo(c+r()*5-2.5,a+r()*5-2.5),e.stroke()}const n=new Z(i);return n.colorSpace=j,n.wrapS=n.wrapT=q,n.anisotropy=4,n}function xe({tone:i="brown"}={}){const e=de(),t={},r={value:0};for(const[a,m,d]of[["panel",.82,.48],["frame",.66,.62],["grille",.77,.62]]){const f=new E({name:`POV metal deck / ${a}`,map:e,roughness:m,metalness:d,envMapIntensity:.38});f.userData.cabinKeepSurface=!0,t[a]=f,fe(f,r)}const n=new E({name:"POV metal deck / recessed backing",color:725267,roughness:1,metalness:0});n.userData.cabinKeepSurface=!0;function o(a){const m=G[a]??G.grey;for(const d of Object.keys(t))t[d].color.setHex(m[d])}o(i);function c(a,m,d){const f=new J;f.name=`Inset metal deck ${d}`;const{deckBack:S,deckFront:h}=k,w=h-S,s=(F,g,C,P,_,$,b=0,x=.04)=>{const v=ee(f,g,C,m+b-x/2,P,_,x,$);return v.name=F,v};for(const F of[-1,1])s("Deck structure",a.dark,F*6.73,(S+h)/2,12.37,w,-.09,.24);const B=d===2?S:H.wellEdge;s("Bridge structure",a.dark,0,(h+B)/2,1.12,h-B,-.09,.24),s("Deck front fascia",a.dark,0,h-.01,26.22,.2,-.025,.305);for(const F of me(d)){const{x:g,z:C,w:P,d:_,grate:$}=F;if(!$){s("Solid service plate",t.panel,g,C,P,_);continue}const b=1.08/3,x=1.32/3,v=.065/3,M=b+v*2,N=x+v*2;for(const Y of[-1,1]){const y=C+Y*_/4,R=_/2;for(const u of[-1,1])s("Grille surround",t.panel,g+u*(P+M)/4,y,(P-M)/2,R),s("Grille surround",t.panel,g,y+u*(R+N)/4,M,(R-N)/2),s("Recess frame",t.frame,g+u*(b+v)/2,y,v,N),s("Recess frame",t.frame,g,y+u*(x+v)/2,b,v);s("Recessed grille tray",n,g,y,b,x,-.072,.008);for(let u=0;u<=6;u++)s("Grille bearing bar",t.grille,g-b/2+u*b/6,y,.014,x,-.002,.022);for(let u=0;u<=4;u++)s("Grille cross tie",t.grille,g,y-x/2+u*x/4,b,.012,-.016,.016);for(const u of[-1,1])for(const W of[-1,1]){const X=Q(f,t.frame,g+u*(b+v)/2,m-.001,y+W*(x+v)/2,.006,.004,.006,6);X.name="Flush grille fastener"}}}return f}return{buildFloor:c,setTone:o,setFootlightsVisible:a=>{r.value=Number(a)}}}export{be as C,L as F,xe as c,ve as r};
