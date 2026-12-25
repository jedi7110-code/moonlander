import{V as U,C as V,h as X,j as z,a7 as K,S as j,R as Z,f as q}from"./three-BbfMVaiF.js";import{L as g,E as f,c as J,b as Q}from"./lighting-BklSQVDN.js";import{p as ee}from"./stair-route-ByIJUqL8.js";import{A as G,d as $}from"./layout-IdxXsux-.js";import{F as te,c as oe,G as ae}from"./floor-level-marking-Bbyo0boJ.js";const T=1,k=1.6,_=T+k,R=24,ie=s=>Math.max(0,Math.min(1,s)),F=s=>{const e=ie(s);return e*e*(3-2*e)},E=s=>{const e=Math.sin(s*127.1+37.7)*43758.5453;return e-Math.floor(e)},re=s=>E(s)*.065;async function Se({draw:s,reveal:e,nextFrame:t=()=>new Promise(i=>requestAnimationFrame(i))}){s(),await t(),s(),await e(),await t()}function ne(s,e,t=!1){if(e>=_)return 1;const i=re(s),r=e-T-i;if(r<=0)return 0;if(t)return F(r/(k-i));const o=.23+E(s+31)*.025,c=.4+E(s+79)*.065;return r<.15?.68*F(r/.025)*(1-F((r-.085)/.065)):r>=o&&r<o+.12?.82*F((r-o)/.025)*(1-F((r-o-.07)/.05)):F((r-c)/(k-i-c))}const se=`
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
  #ifdef CABIN_PRACTICAL_SPILL
    float cabinSoftPool(vec3 offset) {
      float falloff = max(0.0, 1.0 - dot(offset, offset));
      return falloff * falloff;
    }
    float cabinLadderSpill(vec3 p, vec3 surfaceNormal) {
      // Evaluate just the nearest pair, not 24 additional real-time lights.
      // Finite, rounded pools leave a dim interval between fixture heights.
      if (abs(p.x) > 1.3 || abs(p.z - ${g.sourceZ.toFixed(2)}) > 0.8) return 0.0;
      float row = clamp(floor((p.y - ${g.firstY.toFixed(2)}) / ${g.spacing.toFixed(2)} + 0.5), 0.0, ${(g.count-1).toFixed(1)});
      float lightY = ${g.firstY.toFixed(2)} + row * ${g.spacing.toFixed(2)} + (${g.sourceYOffset.toFixed(2)});
      vec3 left = vec3(-${g.sourceX.toFixed(2)}, lightY, ${g.sourceZ.toFixed(2)}) - p;
      vec3 right = vec3(${g.sourceX.toFixed(2)}, lightY, ${g.sourceZ.toFixed(2)}) - p;
      float leftFacing = max(0.0, dot(surfaceNormal, left / max(length(left), 0.001)));
      float rightFacing = max(0.0, dot(surfaceNormal, right / max(length(right), 0.001)));
      return cabinSoftPool(left / vec3(0.82, 0.62, 0.80)) * leftFacing
        + cabinSoftPool(right / vec3(0.82, 0.62, 0.80)) * rightFacing;
    }
    float cabinEVASpill(vec3 p, vec3 surfaceNormal) {
      // Three fixed overhead spots: evaluate only the closest suit's cone.
      // Masked to the upper deck so no light leaks through into the cabin below.
      if (p.x < 7.15 || p.x > 10.95 || p.y < ${f.floorY.toFixed(3)} || p.y > ${(f.floorY+f.sourceY).toFixed(3)}) return 0.0;
      float slot = clamp(floor((p.x - ${f.suitX[0].toFixed(2)}) / ${(f.suitX[1]-f.suitX[0]).toFixed(2)} + 0.5), 0.0, 2.0);
      vec3 source = vec3(${f.suitX[0].toFixed(2)} + slot * ${(f.suitX[1]-f.suitX[0]).toFixed(2)}, ${(f.floorY+f.sourceY).toFixed(3)}, ${f.sourceZ.toFixed(2)});
      vec3 delta = source - p;
      float distanceToLight = length(delta);
      vec3 toLight = delta / max(distanceToLight, 0.001);
      vec3 reverseAxis = normalize(vec3(0.0, ${(f.sourceY-f.targetY).toFixed(2)}, ${(f.sourceZ-f.targetZ).toFixed(2)}));
      float cone = smoothstep(${Math.cos(f.outerAngle*Math.PI/180).toFixed(6)}, ${Math.cos(f.innerAngle*Math.PI/180).toFixed(6)}, dot(toLight, reverseAxis));
      float fade = 1.0 - smoothstep(0.8, ${f.range.toFixed(2)}, distanceToLight);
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
      float shaft = (1.0 - smoothstep(0.38, 0.95, abs(p.x))) * (1.0 - smoothstep(0.35, 1.6, abs(p.z - ${(g.sourceZ-.06).toFixed(2)})));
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
            gl_FragColor.rgb += diffuseColor.rgb * mix(bakedSpill, mix(vec3(dot(bakedSpill, vec3(0.2126, 0.7152, 0.0722))), bakedSpill, 0.2), bakedLit);`,de=s=>`
  #define CABIN_SHADER_LIGHTS ${s}
  uniform float cabinShaderLightsOn;
  uniform vec3 cabinShaderLightPositions[CABIN_SHADER_LIGHTS];
  uniform vec3 cabinShaderLightColors[CABIN_SHADER_LIGHTS];
  uniform vec2 cabinShaderLightFalloff[CABIN_SHADER_LIGHTS];
`,me=`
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
`;class Le{constructor(e,{reducedMotion:t=!1,start:i=!0,waitForActivation:r=!1}={}){this.reducedMotion=t,this.time=0,this.done=!1,this.waiting=i&&r,this.materials=[],this.active={value:1},this.levels={value:new Float32Array(R)},this.roomLevels={value:new Float32Array(R)};const o=[],c=[];for(const a of e)a?.traverse(d=>{d.isPointLight&&d.userData.cabinShaderLight&&o.push(d),d.userData.bathroomLighting&&c.push(d.userData.bathroomLighting)});this.shaderLights={on:{value:1},positions:{value:o.map(a=>a.getWorldPosition(new X))},colors:{value:o.map(a=>new V().copy(a.color).multiplyScalar(a.intensity))},falloff:{value:o.map(a=>new U(a.distance,a.decay))}},this.bathrooms=c,this.addRoots(e),i||this.update(_)}addRoots(e){const t=this.shaderLights.positions.value,{bathrooms:i}=this,r=new Set;for(const o of e)o?.traverse(c=>{if(!(!c.isMesh||/toon outline$/.test(c.name)))for(const a of Array.isArray(c.material)?c.material:[c.material])a.userData.cabinAlwaysPowered||(a.isMeshStandardMaterial||a.isMeshToonMaterial||a.isMeshBasicMaterial)&&r.add(a)});for(const o of r){const c=o.onBeforeCompile,a=o.customProgramCacheKey,d=a.call(o),m=o.emissiveIntensity>1||/diffuser|light lens/i.test(o.name),l=!m&&!o.isMeshBasicMaterial,S=t.length&&!o.isMeshBasicMaterial,h=this,y=function(n,P){if(c.call(this,n,P),n.uniforms.cabinBootActive!==h.active&&!(!n.vertexShader.includes("#include <project_vertex>")||!n.fragmentShader.includes("#include <tonemapping_fragment>"))){if(n.uniforms.cabinBootActive=h.active,n.uniforms.cabinBootLevels=h.levels,n.uniforms.cabinBootRoomLevels=h.roomLevels,n.vertexShader=se+n.vertexShader.replace("#include <project_vertex>",`#include <project_vertex>
`+ce),S&&n.fragmentShader.includes("#include <lights_fragment_end>")){const{on:w,positions:p,colors:C,falloff:A}=h.shaderLights;Object.assign(n.uniforms,{cabinShaderLightsOn:w,cabinShaderLightPositions:p,cabinShaderLightColors:C,cabinShaderLightFalloff:A}),n.fragmentShader=de(t.length)+n.fragmentShader.replace("#include <lights_fragment_end>",me)}n.fragmentShader=(m?`#define CABIN_BOOT_FIXTURE
`:"")+(l?`#define CABIN_PRACTICAL_SPILL
`:"")+le+n.fragmentShader.replace("#include <tonemapping_fragment>",`if (cabinBootActive > 0.5) gl_FragColor.rgb *= cabinBootPower();
          #ifdef CABIN_PRACTICAL_SPILL
            ${o.userData.cabinBaked?fe:"gl_FragColor.rgb += diffuseColor.rgb * cabinPracticalSpill(inverseTransformDirection(normal, viewMatrix));"}
          #endif
          #include <tonemapping_fragment>`),l&&ee(n,i)}};o.onBeforeCompile=y,o.customProgramCacheKey=()=>d+"-cabin-boot-v11-"+Number(m)+"-"+Number(l)+"-"+(S?t.length:0)+"-"+i.length,o.needsUpdate=!0,this.materials.push({material:o,compile:c,key:a,wrapped:y})}}restart(e=this.reducedMotion,{waitForActivation:t=!1}={}){this.reducedMotion=e,this.time=0,this.done=!1,this.waiting=t,this.active.value=1,this.levels.value.fill(0),this.roomLevels.value.fill(0)}activate(){return!this.waiting||this.done?!1:(this.waiting=!1,this.time=T,this.update(0),!0)}update(e){if(!(this.done||this.waiting)){Number.isFinite(e)&&(this.time=Math.min(_,this.time+Math.max(0,e)));for(let t=0;t<R;t++){const i=ne(t,this.time,this.reducedMotion);this.levels.value[t]=i,this.roomLevels.value[t]=this.reducedMotion?i:.88*F((this.time-T)/k)+.12*i}this.time>=_&&(this.done=!0,this.active.value=0)}}dispose(){this.active.value=0,this.done=!0,this.waiting=!1;for(const{material:e,compile:t,key:i,wrapped:r}of this.materials)e.onBeforeCompile===r&&(e.onBeforeCompile=t,e.customProgramCacheKey=i,e.needsUpdate=!0);this.materials=[]}}const O={grey:{panel:5264981,frame:6976369,grille:3489855},brown:{panel:3419431,frame:5327168,grille:2630943}};function he(s){const e=[],r=$.deckBack,o=$.deckFront,c=(12.88-.565)/8,a=.38;for(const m of[-1,1])for(let l=0;l<8;l++)for(const[S,h,y]of[[0,r,a],[1,a,o]])e.push({x:m*(.565+(l+.5)*c),z:(h+y)/2,w:c-.014,d:y-h-.014,grate:S===1&&l>0&&l%2===0});const d=s===2?r:G.wellEdge;return e.push({x:0,z:(d+o)/2,w:1.12,d:o-d-.014,grate:!1}),e}function ue(){if(typeof document>"u")return null;const s=document.createElement("canvas");s.width=s.height=512;const e=s.getContext("2d");e.fillStyle="#d4d6d3",e.fillRect(0,0,512,512);let t=3817;const i=()=>(t=Math.imul(t,1664525)+1013904223>>>0,t/4294967296);for(let o=0;o<16e3;o++){const c=150+Math.floor(i()*90);e.fillStyle=`rgba(${c},${c},${c},.12)`,e.fillRect(i()*512,i()*512,1,1)}for(let o=0;o<40;o++){const c=i()*512,a=i()*512;e.strokeStyle="#ffffff10",e.lineWidth=.5,e.beginPath(),e.moveTo(c,a),e.lineTo(c+i()*5-2.5,a+i()*5-2.5),e.stroke()}const r=new K(s);return r.colorSpace=j,r.wrapS=r.wrapT=Z,r.anisotropy=4,r}function ye({tone:s="brown"}={}){const e=ue(),t={},i={value:0};for(const[a,d,m]of[["panel",.82,.48],["frame",.66,.62],["grille",.77,.62]]){const l=new z({name:`POV metal deck / ${a}`,map:e,roughness:d,metalness:m,envMapIntensity:.38});l.userData.cabinKeepSurface=!0,t[a]=l,te(l,i)}const r=new z({name:"POV metal deck / recessed backing",color:725267,roughness:1,metalness:0});r.userData.cabinKeepSurface=!0;function o(a){const d=O[a]??O.grey;for(const m of Object.keys(t))t[m].color.setHex(d[m])}o(s);function c(a,d,m){const l=new q;l.name=`Inset metal deck ${m}`;const{deckBack:S,deckFront:h}=$,y=h-S,n=(w,p,C,A,B,I,b=0,x=.04)=>{const v=Q(l,p,C,d+b-x/2,A,B,x,I);return v.name=w,v};for(const w of[-1,1])n("Deck structure",a.dark,w*6.73,(S+h)/2,12.37,y,-.09,.24);const P=m===2?S:G.wellEdge;if(n("Bridge structure",a.dark,0,(h+P)/2,1.12,h-P,-.09,.24),n("Deck front fascia",a.dark,0,h-.01,26.22,.2,-.025,.305),oe())return l.add(ae(m,i)),l;for(const w of he(m)){const{x:p,z:C,w:A,d:B,grate:I}=w;if(!I){n("Solid service plate",t.panel,p,C,A,B);continue}const b=1.08/3,x=1.32/3,v=.065/3,M=b+v*2,D=x+v*2;for(const H of[-1,1]){const L=C+H*B/4,N=B/2;for(const u of[-1,1])n("Grille surround",t.panel,p+u*(A+M)/4,L,(A-M)/2,N),n("Grille surround",t.panel,p,L+u*(N+D)/4,M,(N-D)/2),n("Recess frame",t.frame,p+u*(b+v)/2,L,v,D),n("Recess frame",t.frame,p,L+u*(x+v)/2,b,v);n("Recessed grille tray",r,p,L,b,x,-.072,.008);for(let u=0;u<=6;u++)n("Grille bearing bar",t.grille,p-b/2+u*b/6,L,.014,x,-.002,.022);for(let u=0;u<=4;u++)n("Grille cross tie",t.grille,p,L-x/2+u*x/4,b,.012,-.016,.016);for(const u of[-1,1])for(const Y of[-1,1]){const W=J(l,t.frame,p+u*(b+v)/2,d-.001,L+Y*(x+v)/2,.006,.004,.006,6);W.name="Flush grille fastener"}}}return l}return{buildFloor:c,setTone:o,setFootlightsVisible:a=>{i.value=Number(a)}}}export{Le as C,ye as c,Se as r};
