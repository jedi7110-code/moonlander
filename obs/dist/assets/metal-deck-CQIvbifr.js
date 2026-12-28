import{c as E,C as X,z as G,l as K,m as V,U as j,G as Z}from"./three-C98Wdrl4.js";import{L as x,E as f}from"./lighting-Wt4WmFKp.js";import{A as _,d as z}from"./layout-CIwC-bhM.js";import{f as q}from"./grooming-DFcyWxLn.js";import{c as J,b as Q}from"./materials-gbt6vDXd.js";import{O as ee,g as te,P as oe}from"./floor-level-marking-CzKs0jRQ.js";const k=1,I=1.6,T=k+I,R=24,ae=s=>Math.max(0,Math.min(1,s)),C=s=>{const e=ae(s);return e*e*(3-2*e)},$=s=>{const e=Math.sin(s*127.1+37.7)*43758.5453;return e-Math.floor(e)},ie=s=>$(s)*.065;async function Le({draw:s,reveal:e,nextFrame:o=()=>new Promise(i=>requestAnimationFrame(i))}){s(),await o(),s(),await e(),await o()}function re(s,e,o=!1){if(e>=T)return 1;const i=ie(s),r=e-k-i;if(r<=0)return 0;if(o)return C(r/(I-i));const t=.23+$(s+31)*.025,c=.4+$(s+79)*.065;return r<.15?.68*C(r/.025)*(1-C((r-.085)/.065)):r>=t&&r<t+.12?.82*C((r-t)/.025)*(1-C((r-t-.07)/.05)):C((r-c)/(I-i-c))}const ne=`
  uniform float cabinBootActive;
  varying vec3 vCabinBootWorld;
`,se=`
  vec4 bootPosition = vec4(transformed, 1.0);
  #ifdef USE_INSTANCING
    bootPosition = instanceMatrix * bootPosition;
  #endif
  vCabinBootWorld = (modelMatrix * bootPosition).xyz;
`,ce=`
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
      float row = clamp(floor((p.y - ${x.firstY.toFixed(2)}) / ${x.spacing.toFixed(3)} + 0.5 + 0.28), 0.0, ${(x.count-1).toFixed(1)});
      float lightY = ${x.firstY.toFixed(2)} + row * ${x.spacing.toFixed(3)} + (${x.sourceYOffset.toFixed(2)});
      vec3 left = vec3(-${x.sourceX.toFixed(2)}, lightY, ${x.sourceZ.toFixed(2)}) - p;
      vec3 right = vec3(${x.sourceX.toFixed(2)}, lightY, ${x.sourceZ.toFixed(2)}) - p;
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
`,le=`vec3 bakedSpill = cabinPracticalSpill(inverseTransformDirection(normal, viewMatrix));
            float bakedLit = cabinBootActive > 0.5 ? clamp(cabinBootPower(), 0.0, 1.0) : 1.0;
            gl_FragColor.rgb += diffuseColor.rgb * mix(bakedSpill, mix(vec3(dot(bakedSpill, vec3(0.2126, 0.7152, 0.0722))), bakedSpill, 0.2), bakedLit);`,fe="gl_FragColor.rgb += diffuseColor.rgb * coatLight * cabinPracticalSpill(inverseTransformDirection(normal, viewMatrix));",he=s=>`
  #define CABIN_SHADER_LIGHTS ${s}
  uniform float cabinShaderLightsOn;
  uniform vec3 cabinShaderLightPositions[CABIN_SHADER_LIGHTS];
  uniform vec3 cabinShaderLightColors[CABIN_SHADER_LIGHTS];
  uniform vec3 cabinShaderLightFalloff[CABIN_SHADER_LIGHTS];
`,de=`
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
`;class ye{constructor(e,{reducedMotion:o=!1,start:i=!0,waitForActivation:r=!1}={}){this.reducedMotion=o,this.time=0,this.done=!1,this.waiting=i&&r,this.materials=[],this.active={value:1},this.levels={value:new Float32Array(R)},this.roomLevels={value:new Float32Array(R)};const t=[],c=[];for(const a of e)a?.traverse(h=>{h.isPointLight&&h.userData.cabinShaderLight&&t.push(h),h.userData.bathroomLighting&&c.push(h.userData.bathroomLighting)});this.shaderLights={on:{value:1},positions:{value:t.map(a=>a.getWorldPosition(new E))},colors:{value:t.map(a=>new X().copy(a.color).multiplyScalar(a.intensity))},falloff:{value:t.map(a=>new E(a.distance,a.decay,a.name==="Ladder shaft fill"?1:0))}},this.bathrooms=c,this.addRoots(e),i||this.update(T)}addRoots(e){const o=this.shaderLights.positions.value,{bathrooms:i}=this,r=new Set;for(const t of e)t?.traverse(c=>{if(!(!c.isMesh||/toon outline$/.test(c.name)))for(const a of Array.isArray(c.material)?c.material:[c.material])a.userData.cabinAlwaysPowered||(a.isMeshStandardMaterial||a.isMeshToonMaterial||a.isMeshBasicMaterial)&&r.add(a)});for(const t of r){const c=t.onBeforeCompile,a=t.customProgramCacheKey,h=a.call(t),d=t.emissiveIntensity>1||/diffuser|light lens/i.test(t.name),l=!d&&!t.isMeshBasicMaterial,L=o.length&&!t.isMeshBasicMaterial,m=this,y=function(n,B){if(c.call(this,n,B),n.uniforms.cabinBootActive!==m.active&&!(!n.vertexShader.includes("#include <project_vertex>")||!n.fragmentShader.includes("#include <tonemapping_fragment>"))){if(n.uniforms.cabinBootActive=m.active,n.uniforms.cabinBootLevels=m.levels,n.uniforms.cabinBootRoomLevels=m.roomLevels,n.vertexShader=ne+n.vertexShader.replace("#include <project_vertex>",`#include <project_vertex>
`+se),L&&n.fragmentShader.includes("#include <lights_fragment_end>")){const{on:w,positions:p,colors:F,falloff:A}=m.shaderLights;Object.assign(n.uniforms,{cabinShaderLightsOn:w,cabinShaderLightPositions:p,cabinShaderLightColors:F,cabinShaderLightFalloff:A}),n.fragmentShader=he(o.length)+n.fragmentShader.replace("#include <lights_fragment_end>",de)}n.fragmentShader=(d?`#define CABIN_BOOT_FIXTURE
`:"")+(l?`#define CABIN_PRACTICAL_SPILL
`:"")+(l&&t.userData.cabinCoat?`#define CABIN_COAT_SPILL
`:"")+ce+n.fragmentShader.replace("#include <tonemapping_fragment>",`if (cabinBootActive > 0.5) gl_FragColor.rgb *= cabinBootPower();
          #ifdef CABIN_PRACTICAL_SPILL
            ${t.userData.cabinCoat?fe:t.userData.cabinBaked?le:"gl_FragColor.rgb += diffuseColor.rgb * cabinPracticalSpill(inverseTransformDirection(normal, viewMatrix));"}
          #endif
          #include <tonemapping_fragment>`),l&&q(n,i)}};t.onBeforeCompile=y,t.customProgramCacheKey=()=>h+"-cabin-boot-v15-"+Number(d)+"-"+Number(l)+"-"+(L?o.length:0)+"-"+i.length,t.needsUpdate=!0,this.materials.push({material:t,compile:c,key:a,wrapped:y})}}restart(e=this.reducedMotion,{waitForActivation:o=!1}={}){this.reducedMotion=e,this.time=0,this.done=!1,this.waiting=o,this.active.value=1,this.levels.value.fill(0),this.roomLevels.value.fill(0)}activate(){return!this.waiting||this.done?!1:(this.waiting=!1,this.time=k,this.update(0),!0)}update(e){if(!(this.done||this.waiting)){Number.isFinite(e)&&(this.time=Math.min(T,this.time+Math.max(0,e)));for(let o=0;o<R;o++){const i=re(o,this.time,this.reducedMotion);this.levels.value[o]=i,this.roomLevels.value[o]=this.reducedMotion?i:.88*C((this.time-k)/I)+.12*i}this.time>=T&&(this.done=!0,this.active.value=0)}}dispose(){this.active.value=0,this.done=!0,this.waiting=!1;for(const{material:e,compile:o,key:i,wrapped:r}of this.materials)e.onBeforeCompile===r&&(e.onBeforeCompile=o,e.customProgramCacheKey=i,e.needsUpdate=!0);this.materials=[]}}const Y={grey:{panel:5264981,frame:6976369,grille:3489855},brown:{panel:3419431,frame:5327168,grille:2630943}};function me(s){const e=[],r=z.deckBack,t=z.deckFront,c=(12.88-.565)/8,a=.38;for(const d of[-1,1])for(let l=0;l<8;l++)for(const[L,m,y]of[[0,r,a],[1,a,t]])e.push({x:d*(.565+(l+.5)*c),z:(m+y)/2,w:c-.014,d:y-m-.014,grate:L===1&&l>0&&l%2===0});const h=s===2?_.rearPanelZ:_.wellEdge;return e.push({x:0,z:(h+t)/2,w:1.12,d:t-h-.014,grate:!1}),e}function ue(){if(typeof document>"u")return null;const s=document.createElement("canvas");s.width=s.height=512;const e=s.getContext("2d");e.fillStyle="#d4d6d3",e.fillRect(0,0,512,512);let o=3817;const i=()=>(o=Math.imul(o,1664525)+1013904223>>>0,o/4294967296);for(let t=0;t<16e3;t++){const c=150+Math.floor(i()*90);e.fillStyle=`rgba(${c},${c},${c},.12)`,e.fillRect(i()*512,i()*512,1,1)}for(let t=0;t<40;t++){const c=i()*512,a=i()*512;e.strokeStyle="#ffffff10",e.lineWidth=.5,e.beginPath(),e.moveTo(c,a),e.lineTo(c+i()*5-2.5,a+i()*5-2.5),e.stroke()}const r=new K(s);return r.colorSpace=V,r.wrapS=r.wrapT=j,r.anisotropy=4,r}function we({tone:s="brown"}={}){const e=ue(),o={},i={value:0};for(const[a,h,d]of[["panel",.82,.48],["frame",.66,.62],["grille",.77,.62]]){const l=new G({name:`POV metal deck / ${a}`,map:e,roughness:h,metalness:d,envMapIntensity:.38});l.userData.cabinKeepSurface=!0,o[a]=l,ee(l,i)}const r=new G({name:"POV metal deck / recessed backing",color:725267,roughness:1,metalness:0});r.userData.cabinKeepSurface=!0;function t(a){const h=Y[a]??Y.grey;for(const d of Object.keys(o))o[d].color.setHex(h[d])}t(s);function c(a,h,d){const l=new Z;l.name=`Inset metal deck ${d}`;const{deckBack:L,deckFront:m}=z,y=m-L,n=(w,p,F,A,P,D,v=0,b=.04)=>{const g=Q(l,p,F,h+v-b/2,A,P,b,D);return g.name=w,g};for(const w of[-1,1])n("Deck structure",a.dark,w*6.7575,(L+m)/2,12.315,y,-.09,.24);const B=d===2?_.rearPanelZ:_.wellEdge;if(n("Bridge structure",a.dark,0,(m+B)/2,1.2,m-B,-.09,.24),n("Deck front fascia",a.dark,0,m-.01,26.22,.2,-.025,.305),te())return l.add(oe(d,i)),l;for(const w of me(d)){const{x:p,z:F,w:A,d:P,grate:D}=w;if(!D){n("Solid service plate",o.panel,p,F,A,P);continue}const v=1.08/3,b=1.32/3,g=.065/3,N=v+g*2,M=b+g*2;for(const H of[-1,1]){const S=F+H*P/4,O=P/2;for(const u of[-1,1])n("Grille surround",o.panel,p+u*(A+N)/4,S,(A-N)/2,O),n("Grille surround",o.panel,p,S+u*(O+M)/4,N,(O-M)/2),n("Recess frame",o.frame,p+u*(v+g)/2,S,g,M),n("Recess frame",o.frame,p,S+u*(b+g)/2,v,g);n("Recessed grille tray",r,p,S,v,b,-.072,.008);for(let u=0;u<=6;u++)n("Grille bearing bar",o.grille,p-v/2+u*v/6,S,.014,b,-.002,.022);for(let u=0;u<=4;u++)n("Grille cross tie",o.grille,p,S-b/2+u*b/4,v,.012,-.016,.016);for(const u of[-1,1])for(const W of[-1,1]){const U=J(l,o.frame,p+u*(v+g)/2,h-.001,S+W*(b+g)/2,.006,.004,.006,6);U.name="Flush grille fastener"}}}return l}return{buildFloor:c,setTone:t,setFootlightsVisible:a=>{i.value=Number(a)}}}export{ye as C,we as c,Le as r};
