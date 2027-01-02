import{c as E,C as j,z as G,l as X,m as K,U as V,G as Z}from"./three-Bqe9kc3q.js";import{L,E as d}from"./lighting-Cy4YL5az.js";import{A as _,d as z}from"./layout-BOjrNWx3.js";import{f as q}from"./grooming-gdZwJi3O.js";import{c as J,b as Q}from"./materials-C2BX-2mh.js";import{R as ee,h as te,S as oe}from"./floor-level-marking-DFpVa4rw.js";function ae(r,e){if(!e.length)return;const t=[],i=[];e.forEach((n,o)=>{Object.assign(r.uniforms,{[`berthPower${o}`]:n.power,[`berthBedside${o}`]:n.bedside,[`berthOrigin${o}`]:n.origin}),t.push(`uniform float berthPower${o}; uniform float berthBedside${o}; uniform vec3 berthOrigin${o};`),i.push(`{
      vec3 p = vCabinBootWorld - berthOrigin${o};
      if (abs(p.x) < 1.20 && p.y > 0.40 && p.y < 1.80 && p.z > -2.90 && p.z < -1.60) {
        float inside = 1.0 - smoothstep(-1.80, -1.60, p.z);
        // The tube on the rear wall: a line of light, felt from its nearest point.
        vec3 toTube = vec3(clamp(p.x, -0.62, 0.28), 1.62, -2.60) - p;
        float away = length(toTube);
        float facing = 0.24 + 0.76 * max(0.0, dot(n, toTube / max(away, 0.001)));
        vec3 glow = vec3(1.0, 0.70, 0.40) * berthPower${o} * facing * 1.05 / (0.42 + away * away * 1.9);
        // What the cream lining throws back.
        glow += vec3(1.0, 0.74, 0.48) * berthPower${o} * 0.16;
        // The reading lamp by the pillow.
        vec3 toBulb = vec3(-0.825, 1.43, -2.44) - p;
        float reach = length(toBulb);
        float cone = smoothstep(0.52, 0.86, dot(-toBulb / max(reach, 0.001), vec3(0.3576, -0.9045, 0.2314)));
        glow += vec3(1.0, 0.72, 0.42) * berthBedside${o} * cone * (0.2 + 0.8 * max(0.0, dot(n, toBulb / max(reach, 0.001)))) * 0.85 / (0.35 + reach * reach * 2.0);
        // The lamps of the deck come in only through the opening.
        return mix(shaded, shaded * mix(0.66, 0.44, 1.0 - smoothstep(-2.65, -1.75, p.z)) + albedo * glow, inside);
      }
    }`)}),r.fragmentShader=r.fragmentShader.replace("void main() {",`
    ${t.join(`
`)}
    vec3 berthLight(vec3 shaded, vec3 albedo, vec3 n) {
      ${i.join(`
`)}
      return shaded;
    }
    void main() {`),r.fragmentShader=r.fragmentShader.replace("#include <tonemapping_fragment>",`gl_FragColor.rgb = berthLight(gl_FragColor.rgb, diffuseColor.rgb, inverseTransformDirection(normal, viewMatrix));
#include <tonemapping_fragment>`)}const k=1,I=1.6,T=k+I,N=24,ie=r=>Math.max(0,Math.min(1,r)),F=r=>{const e=ie(r);return e*e*(3-2*e)},R=r=>{const e=Math.sin(r*127.1+37.7)*43758.5453;return e-Math.floor(e)},re=r=>R(r)*.065;async function ye({draw:r,reveal:e,nextFrame:t=()=>new Promise(i=>requestAnimationFrame(i))}){r(),await t(),r(),await e(),await t()}function ne(r,e,t=!1){if(e>=T)return 1;const i=re(r),n=e-k-i;if(n<=0)return 0;if(t)return F(n/(I-i));const o=.23+R(r+31)*.025,a=.4+R(r+79)*.065;return n<.15?.68*F(n/.025)*(1-F((n-.085)/.065)):n>=o&&n<o+.12?.82*F((n-o)/.025)*(1-F((n-o-.07)/.05)):F((n-a)/(I-i-a))}const se=`
  uniform float cabinBootActive;
  varying vec3 vCabinBootWorld;
`,ce=`
  vec4 bootPosition = vec4(transformed, 1.0);
  #ifdef USE_INSTANCING
    bootPosition = instanceMatrix * bootPosition;
  #endif
  vCabinBootWorld = (modelMatrix * bootPosition).xyz;
`,le=`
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
  // The ladder stands in a shaft behind the wall: its lamps reach the room through the doorways only.
  float cabinShaftOpen(vec3 p) {
    if (p.z > -0.656 || abs(p.x) > 1.19) return 0.0;
    float ahead = max(0.0, p.z + 1.606), height = p.y - 3.392 * clamp(floor((p.y + 0.10) / 3.392), 0.0, 2.0);
    // (they hang above the lintel: nothing of them goes up outside)
    return (1.0 - smoothstep(-0.06, -0.02, p.z + 1.606) * smoothstep(1.55, 2.12, height)) * (1.0 - smoothstep(0.0, 0.95, ahead)) * (1.0 - smoothstep(0.60 + 0.15 * ahead, 0.66 + 0.55 * ahead, abs(p.x)));
  }
  #ifdef CABIN_PRACTICAL_SPILL
    float cabinSoftPool(vec3 offset) {
      float falloff = max(0.0, 1.0 - dot(offset, offset));
      return falloff * falloff;
    }
    float cabinLadderSpill(vec3 p, vec3 surfaceNormal) {
      // Evaluate just the nearest pair, not every fixture as a real-time light.
      // Finite, rounded pools leave a dim interval between the decks.
      float open = cabinShaftOpen(p);
      if (open <= 0.0) return 0.0;
      float row = clamp(floor((p.y - ${L.firstY.toFixed(2)}) / ${L.spacing.toFixed(3)} + 0.5 + 0.28), 0.0, ${(L.count-1).toFixed(1)});
      float lightY = ${L.firstY.toFixed(2)} + row * ${L.spacing.toFixed(3)} + (${L.sourceYOffset.toFixed(2)});
      vec3 left = vec3(-${L.sourceX.toFixed(2)}, lightY, ${L.sourceZ.toFixed(2)}) - p;
      vec3 right = vec3(${L.sourceX.toFixed(2)}, lightY, ${L.sourceZ.toFixed(2)}) - p;
      float leftFacing = max(0.0, dot(surfaceNormal, left / max(length(left), 0.001)));
      float rightFacing = max(0.0, dot(surfaceNormal, right / max(length(right), 0.001)));
      // (up to where the next pair takes over the light of this one has run out)
      vec3 reach = vec3(1.05, p.y > lightY ? 0.72 : 2.45, 1.35);
      return open * (cabinSoftPool(left / reach) * leftFacing
        + cabinSoftPool(right / reach) * rightFacing);
    }
    float cabinEVASpill(vec3 p, vec3 surfaceNormal) {
      // Three fixed overhead spots: evaluate only the closest suit's cone.
      // Masked to the upper deck so no light leaks through into the cabin below.
      if (p.x < 7.15 || p.x > 10.95 || p.y < ${d.floorY.toFixed(3)} || p.y > ${(d.floorY+d.sourceY).toFixed(3)}) return 0.0;
      float slot = clamp(floor((p.x - ${d.suitX[0].toFixed(2)}) / ${(d.suitX[1]-d.suitX[0]).toFixed(2)} + 0.5), 0.0, 2.0);
      vec3 source = vec3(${d.suitX[0].toFixed(2)} + slot * ${(d.suitX[1]-d.suitX[0]).toFixed(2)}, ${(d.floorY+d.sourceY).toFixed(3)}, ${d.sourceZ.toFixed(2)});
      vec3 delta = source - p;
      float distanceToLight = length(delta);
      vec3 toLight = delta / max(distanceToLight, 0.001);
      vec3 reverseAxis = normalize(vec3(0.0, ${(d.sourceY-d.targetY).toFixed(2)}, ${(d.sourceZ-d.targetZ).toFixed(2)}));
      float cone = smoothstep(${Math.cos(d.outerAngle*Math.PI/180).toFixed(6)}, ${Math.cos(d.innerAngle*Math.PI/180).toFixed(6)}, dot(toLight, reverseAxis));
      float fade = 1.0 - smoothstep(0.8, ${d.range.toFixed(2)}, distanceToLight);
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
      #ifdef CABIN_COAT_SPILL
        // A cat stands wholly inside the pool: lit alike from every side she would seem to glow.
        // The fixtures are low on the near wall, so only what is turned to them is lit.
        emergency *= max(0.0, dot(surfaceNormal, vec3(0.0, 0.2425, 0.9701)));
      #endif
      // The access shaft is on a separate, steady safety circuit.
      float shaft = cabinShaftOpen(p) * (1.0 - smoothstep(0.35, 1.6, abs(p.z - ${(_.depth+.12).toFixed(2)})));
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
`,fe=`vec3 bakedSpill = cabinPracticalSpill(inverseTransformDirection(normal, viewMatrix));
            float bakedLit = cabinBootActive > 0.5 ? clamp(cabinBootPower(), 0.0, 1.0) : 1.0;
            gl_FragColor.rgb += diffuseColor.rgb * mix(bakedSpill, mix(vec3(dot(bakedSpill, vec3(0.2126, 0.7152, 0.0722))), bakedSpill, 0.2), bakedLit);`,he="gl_FragColor.rgb += diffuseColor.rgb * coatLight * cabinPracticalSpill(inverseTransformDirection(normal, viewMatrix));",de=r=>`
  #define CABIN_SHADER_LIGHTS ${r}
  uniform float cabinShaderLightsOn;
  uniform vec3 cabinShaderLightPositions[CABIN_SHADER_LIGHTS];
  uniform vec3 cabinShaderLightColors[CABIN_SHADER_LIGHTS];
  uniform vec3 cabinShaderLightFalloff[CABIN_SHADER_LIGHTS];
`,me=`
  #ifdef RE_Direct
    if (cabinShaderLightsOn > 0.5) {
      float shaftOpen = cabinShaftOpen(vCabinBootWorld);
      for (int i = 0; i < CABIN_SHADER_LIGHTS; i++) {
        if (cabinShaderLightFalloff[i].z > 0.5 && shaftOpen <= 0.0) continue;
        vec3 toLight = cabinShaderLightPositions[i] - vCabinBootWorld;
        float lightDistance = length(toLight);
        // Both attenuation models reach exactly zero at the cutoff distance.
        if (lightDistance < cabinShaderLightFalloff[i].x) {
          directLight.direction = normalize((viewMatrix * vec4(toLight, 0.0)).xyz);
          directLight.color = cabinShaderLightColors[i] * getDistanceAttenuation(lightDistance, cabinShaderLightFalloff[i].x, cabinShaderLightFalloff[i].y);
          if (cabinShaderLightFalloff[i].z > 0.5) directLight.color *= shaftOpen;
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
`;class we{constructor(e,{reducedMotion:t=!1,start:i=!0,waitForActivation:n=!1}={}){this.reducedMotion=t,this.time=0,this.done=!1,this.waiting=i&&n,this.materials=[],this.active={value:1},this.levels={value:new Float32Array(N)},this.roomLevels={value:new Float32Array(N)};const o=[],a=[],c=[];for(const s of e)s?.traverse(l=>{l.isPointLight&&l.userData.cabinShaderLight&&o.push(l),l.userData.bathroomLighting&&a.push(l.userData.bathroomLighting),l.userData.berthLighting&&c.push(l.userData.berthLighting)});this.shaderLights={on:{value:1},positions:{value:o.map(s=>s.getWorldPosition(new E))},colors:{value:o.map(s=>new j().copy(s.color).multiplyScalar(s.intensity))},falloff:{value:o.map(s=>new E(s.distance,s.decay,s.name==="Ladder shaft fill"?1:0))}},this.bathrooms=a,this.berths=c,this.addRoots(e),i||this.update(T)}addRoots(e){const t=this.shaderLights.positions.value,{bathrooms:i,berths:n}=this,o=new Set;for(const a of e)a?.traverse(c=>{if(!(!c.isMesh||/toon outline$/.test(c.name)))for(const s of Array.isArray(c.material)?c.material:[c.material])s.userData.cabinAlwaysPowered||(s.isMeshStandardMaterial||s.isMeshToonMaterial||s.isMeshBasicMaterial)&&o.add(s)});for(const a of o){const c=a.onBeforeCompile,s=a.customProgramCacheKey,l=s.call(a),f=a.emissiveIntensity>1||/diffuser|light lens/i.test(a.name),y=!f&&!a.isMeshBasicMaterial,g=t.length&&!a.isMeshBasicMaterial,v=this,m=function(h,C){if(c.call(this,h,C),h.uniforms.cabinBootActive!==v.active&&!(!h.vertexShader.includes("#include <project_vertex>")||!h.fragmentShader.includes("#include <tonemapping_fragment>"))){if(h.uniforms.cabinBootActive=v.active,h.uniforms.cabinBootLevels=v.levels,h.uniforms.cabinBootRoomLevels=v.roomLevels,h.vertexShader=se+h.vertexShader.replace("#include <project_vertex>",`#include <project_vertex>
`+ce),g&&h.fragmentShader.includes("#include <lights_fragment_end>")){const{on:p,positions:P,colors:A,falloff:B}=v.shaderLights;Object.assign(h.uniforms,{cabinShaderLightsOn:p,cabinShaderLightPositions:P,cabinShaderLightColors:A,cabinShaderLightFalloff:B}),h.fragmentShader=de(t.length)+h.fragmentShader.replace("#include <lights_fragment_end>",me)}h.fragmentShader=(f?`#define CABIN_BOOT_FIXTURE
`:"")+(y?`#define CABIN_PRACTICAL_SPILL
`:"")+(y&&a.userData.cabinCoat?`#define CABIN_COAT_SPILL
`:"")+le+h.fragmentShader.replace("#include <tonemapping_fragment>",`if (cabinBootActive > 0.5) gl_FragColor.rgb *= cabinBootPower();
          #ifdef CABIN_PRACTICAL_SPILL
            ${a.userData.cabinCoat?he:a.userData.cabinBaked?fe:"gl_FragColor.rgb += diffuseColor.rgb * cabinPracticalSpill(inverseTransformDirection(normal, viewMatrix));"}
          #endif
          #include <tonemapping_fragment>`),y&&(q(h,i),ae(h,n))}};a.onBeforeCompile=m,a.customProgramCacheKey=()=>l+"-cabin-boot-v16-"+Number(f)+"-"+Number(y)+"-"+(g?t.length:0)+"-"+i.length+"-"+n.length,a.needsUpdate=!0,this.materials.push({material:a,compile:c,key:s,wrapped:m})}}restart(e=this.reducedMotion,{waitForActivation:t=!1}={}){this.reducedMotion=e,this.time=0,this.done=!1,this.waiting=t,this.active.value=1,this.levels.value.fill(0),this.roomLevels.value.fill(0)}activate(){return!this.waiting||this.done?!1:(this.waiting=!1,this.time=k,this.update(0),!0)}update(e){if(!(this.done||this.waiting)){Number.isFinite(e)&&(this.time=Math.min(T,this.time+Math.max(0,e)));for(let t=0;t<N;t++){const i=ne(t,this.time,this.reducedMotion);this.levels.value[t]=i,this.roomLevels.value[t]=this.reducedMotion?i:.88*F((this.time-k)/I)+.12*i}this.time>=T&&(this.done=!0,this.active.value=0)}}dispose(){this.active.value=0,this.done=!0,this.waiting=!1;for(const{material:e,compile:t,key:i,wrapped:n}of this.materials)e.onBeforeCompile===n&&(e.onBeforeCompile=t,e.customProgramCacheKey=i,e.needsUpdate=!0);this.materials=[]}}const Y={grey:{panel:5264981,frame:6976369,grille:3489855},brown:{panel:3419431,frame:5327168,grille:2630943}};function ue(r){const e=[],n=z.deckBack,o=z.deckFront,a=(12.88-.565)/8,c=.38;for(const l of[-1,1])for(let f=0;f<8;f++)for(const[y,g,v]of[[0,n,c],[1,c,o]])e.push({x:l*(.565+(f+.5)*a),z:(g+v)/2,w:a-.014,d:v-g-.014,grate:y===1&&f>0&&f%2===0});const s=r===2?_.rearPanelZ:_.wellEdge;return e.push({x:0,z:(s+o)/2,w:1.12,d:o-s-.014,grate:!1}),e}function pe(){if(typeof document>"u")return null;const r=document.createElement("canvas");r.width=r.height=512;const e=r.getContext("2d");e.fillStyle="#d4d6d3",e.fillRect(0,0,512,512);let t=3817;const i=()=>(t=Math.imul(t,1664525)+1013904223>>>0,t/4294967296);for(let o=0;o<16e3;o++){const a=150+Math.floor(i()*90);e.fillStyle=`rgba(${a},${a},${a},.12)`,e.fillRect(i()*512,i()*512,1,1)}for(let o=0;o<40;o++){const a=i()*512,c=i()*512;e.strokeStyle="#ffffff10",e.lineWidth=.5,e.beginPath(),e.moveTo(a,c),e.lineTo(a+i()*5-2.5,c+i()*5-2.5),e.stroke()}const n=new X(r);return n.colorSpace=K,n.wrapS=n.wrapT=V,n.anisotropy=4,n}function Ce({tone:r="brown"}={}){const e=pe(),t={},i={value:0};for(const[c,s,l]of[["panel",.82,.48],["frame",.66,.62],["grille",.77,.62]]){const f=new G({name:`POV metal deck / ${c}`,map:e,roughness:s,metalness:l,envMapIntensity:.38});f.userData.cabinKeepSurface=!0,t[c]=f,ee(f,i)}const n=new G({name:"POV metal deck / recessed backing",color:725267,roughness:1,metalness:0});n.userData.cabinKeepSurface=!0;function o(c){const s=Y[c]??Y.grey;for(const l of Object.keys(t))t[l].color.setHex(s[l])}o(r);function a(c,s,l){const f=new Z;f.name=`Inset metal deck ${l}`;const{deckBack:y,deckFront:g}=z,v=g-y,m=(C,p,P,A,B,$,x=0,S=.04)=>{const b=Q(f,p,P,s+x-S/2,A,B,S,$);return b.name=C,b};for(const C of[-1,1])m("Deck structure",c.dark,C*6.7575,(y+g)/2,12.315,v,-.09,.24);const h=l===2?_.rearPanelZ:_.wellEdge;if(m("Bridge structure",c.dark,0,(g+h)/2,1.2,g-h,-.09,.24),m("Deck front fascia",c.dark,0,g-.01,26.22,.2,-.025,.305),te())return f.add(oe(l,i)),f;for(const C of ue(l)){const{x:p,z:P,w:A,d:B,grate:$}=C;if(!$){m("Solid service plate",t.panel,p,P,A,B);continue}const x=1.08/3,S=1.32/3,b=.065/3,D=x+b*2,O=S+b*2;for(const H of[-1,1]){const w=P+H*B/4,M=B/2;for(const u of[-1,1])m("Grille surround",t.panel,p+u*(A+D)/4,w,(A-D)/2,M),m("Grille surround",t.panel,p,w+u*(M+O)/4,D,(M-O)/2),m("Recess frame",t.frame,p+u*(x+b)/2,w,b,O),m("Recess frame",t.frame,p,w+u*(S+b)/2,x,b);m("Recessed grille tray",n,p,w,x,S,-.072,.008);for(let u=0;u<=6;u++)m("Grille bearing bar",t.grille,p-x/2+u*x/6,w,.014,S,-.002,.022);for(let u=0;u<=4;u++)m("Grille cross tie",t.grille,p,w-S/2+u*S/4,x,.012,-.016,.016);for(const u of[-1,1])for(const W of[-1,1]){const U=J(f,t.frame,p+u*(x+b)/2,s-.001,w+W*(S+b)/2,.006,.004,.006,6);U.name="Flush grille fastener"}}}return f}return{buildFloor:a,setTone:o,setFootlightsVisible:c=>{i.value=Number(c)}}}export{we as C,Ce as c,ye as r};
