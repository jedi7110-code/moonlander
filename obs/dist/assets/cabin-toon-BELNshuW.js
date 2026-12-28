import{l as P,m as C,$ as T,c as b,V as E,R as k,z as A,b as S,P as L,ab as O,aS as R,S as D,C as N,a6 as $,ba as W}from"./three-C98Wdrl4.js";function B(){const e=document.createElement("canvas");e.width=256,e.height=576;const n=e.getContext("2d"),r=(a,o,w,s,t)=>{n.fillStyle=t,n.fillRect(a,o,w,s)},h=(a,o,w=11,s="#28271c",t=!1)=>{n.fillStyle=s,n.font=`${t?"bold ":""}${w}px Arial`,n.textAlign="center",n.fillText(a,128,o)};r(10,8,236,440,"#4c4325"),r(14,12,228,432,"#d8b737"),r(18,17,220,52,"#24251b"),h("CAUTION",55,34,"#e1c550",!0),n.beginPath(),n.moveTo(128,93),n.lineTo(81,174),n.lineTo(175,174),n.closePath(),n.strokeStyle="#302e20",n.lineWidth=4,n.stroke(),h("!",160,49,"#302e20",!0),h("MOVING LOADS",204,20,"#28271c",!0),h("KEEP CLEAR OF",231,14,"#28271c",!0),h("SUSPENDED CARGO",250,14,"#28271c",!0),r(29,264,198,2,"#665621"),["SECURE CARGO BEFORE","OPERATING THE HATCH.","CHECK ALL RESTRAINTS","AND LIFTING EQUIPMENT.","","DO NOT STAND BENEATH","THE HOIST OR MOVING LOAD."].forEach((a,o)=>h(a,284+o*16,11)),r(18,415,220,22,"#2c2b1e"),h("AUTHORIZED PERSONNEL ONLY",430,9,"#dfc453",!0),r(10,462,236,106,"#574923"),r(14,466,228,98,"#d8b737"),r(18,471,220,24,"#2c2b1e"),h("CAUTION",489,16,"#dfc453",!0),h("KEEP THIS AREA",521,12,"#28271c",!0),h("CLEAR AT ALL TIMES",541,12,"#28271c",!0),n.save(),n.beginPath(),n.rect(10,8,236,440),n.rect(10,462,236,106),n.clip();let c=7110;const p=()=>(c=Math.imul(c,1664525)+1013904223>>>0,c/4294967296);for(let a=0;a<1600;a++)r(p()*256,p()*576,1+p()*4,1+p()*2,a%2?"#362b1d18":"#f4e4a21c");for(const a of[9,445,463,565])for(let o=0;o<32;o++)r(10+p()*236,a-2,1+p()*5,2+p()*3,"#e5d8aa99");n.restore();const f=new P(e);return f.colorSpace=C,f.anisotropy=4,f.name="Cargo hatch / worn yellow caution label",f}const z={x:11.21925,height:1.68,width:.48,angle:4*Math.PI/180},j={x:11.88075,height:1.69,width:.48,angle:-2*Math.PI/180},U={x:7.96,height:1.78,width:1.4,angle:0},K={x:10.66,height:1.32,width:.2,angle:0,floor:0,aspect:576/256},G=[{x:2.3473,height:1.63,width:.21,angle:1*Math.PI/180,file:"time-mag.jpg",aspect:1442/1091},{x:2.6073,height:1.63,width:.21,angle:-1*Math.PI/180,file:"time2.jpg",aspect:1456/1080},{x:2.3473,height:1.25,width:.21,angle:-2*Math.PI/180,file:"newsweek.jpg",aspect:1456/1080},{x:2.6073,height:1.25,width:.21,angle:2*Math.PI/180,file:"newyorker.jpg",aspect:1442/1091}],V=[{x:-5.43,height:1.5,width:.19,angle:-4*Math.PI/180,file:"milo-family-01.webp"},{x:-5.19,height:1.46,width:.19,angle:3*Math.PI/180,file:"milo-family-02.webp"},{x:-5.34,height:1.26,width:.19,angle:-2*Math.PI/180,file:"milo-family-03.webp"}];function _(e,n){if(!n?.length)return;const r=e.onBeforeCompile,h=e.customProgramCacheKey();n.forEach((c,p)=>{e[`bunkPrintMap${p}`]=c.map}),e.onBeforeCompile=(c,p)=>{r.call(e,c,p);let f=`varying vec3 vBunkCalendarWorld;
`,a="";n.forEach((o,w)=>{const s=`bunkPrint${w}`;Object.assign(c.uniforms,{[`${s}Map`]:{value:o.map},[`${s}Center`]:{value:o.center},[`${s}Size`]:{value:o.size},[`${s}Angle`]:{value:o.angle}}),f+=`uniform sampler2D ${s}Map;
        uniform vec3 ${s}Center;
        uniform vec2 ${s}Size;
        uniform float ${s}Angle;
`,a+=`{
        vec2 offset=vBunkCalendarWorld.xy-${s}Center.xy;
        float ca=cos(${s}Angle),sa=sin(${s}Angle);
        vec2 photoUV=vec2(ca*offset.x-sa*offset.y,sa*offset.x+ca*offset.y)/${s}Size+0.5;
        if(abs(vBunkCalendarWorld.z-${s}Center.z)<0.001 &&
          all(greaterThanEqual(photoUV,vec2(0.0))) && all(lessThanEqual(photoUV,vec2(1.0)))){
          vec4 photograph=texture2D(${s}Map,photoUV);
          diffuseColor.rgb=mix(diffuseColor.rgb,photograph.rgb,photograph.a);
        }
      }
`}),c.vertexShader=`varying vec3 vBunkCalendarWorld;
`+c.vertexShader.replace("#include <project_vertex>",`#include <project_vertex>
vBunkCalendarWorld=(modelMatrix*vec4(transformed,1.0)).xyz;`),c.fragmentShader=f+c.fragmentShader.replace("#include <map_fragment>",`#include <map_fragment>
`+a)},e.customProgramCacheKey=()=>`${h}/bunk-prints-v2/${n.length}`}const y=/^Cabin plate \/ (wall|locker)/;function F(e,n,r,h,c,p){const f=new A({name:`Wall print / ${p}`,color:13223613,roughness:.8,metalness:0,transparent:!0,alphaTest:.5});f.userData.castShadow=!1,f.userData.cabinNoOutline=!0;const a=new S(new L(r,h),f);return a.name=`Wall print / ${p}`,a.position.copy(n),a.position.z+=.003,a.rotation.z=c,a.receiveShadow=!0,e.add(a),a}function X(e,n,r){if(typeof Image>"u")return;e.updateMatrixWorld(!0);const h="/obs/",c=new Map,p=[{...z,file:"bunk-calendar-1987.webp",aspect:1261/1247},{...j,file:"bunk-beach-poster.webp",aspect:1427/1102},{...U,file:"lounge-paradise-poster.jpg",aspect:1200/1800},...G,...V.map(f=>({...f,aspect:2/3})),{...K,map:B()}];for(const{x:f,height:a,width:o,angle:w,file:s,aspect:t,map:i,floor:u=r}of p){const l=new T(new b(f,u+a,0),new b(0,0,-1)).intersectObject(e,!0).find(({object:x,face:I})=>(x.material===n.enamel||y.test(x.name))&&I.normal.z>.999);if(!l)continue;const d=y.test(l.object.name)?F(e,l.point,o,o*t,w,s??"cargo caution"):null,v=new E(o,o*t),m=i??new k().load(`${h}assets/obs/${s}`,x=>{v.y=o*x.image.height/x.image.width});if(m.colorSpace=C,m.anisotropy=4,s&&(m.name=s),d){d.material.map=m;continue}c.has(l.object)||c.set(l.object,[]),c.get(l.object).push({map:m,center:l.point.clone(),size:v,angle:w})}for(const[f,a]of c){const o=f.material.clone();o.name="Cabin wall with supplied prints",o.userData.wallPrints=a,_(o,a),f.material=o,f.name="Cabin calendar and poster wall"}}const H=new Set(["Industrial / wet chain","Industrial / wet floor"]),q=e=>e.userData.cabinKeepSurface===!0,Y=e=>e.isMeshStandardMaterial&&!e.transparent&&!H.has(e.name)&&!e.isMeshPhysicalMaterial;function Z(e,n){const r=Math.min(1,Math.max(0,(n/e-1)/1.5));return r*r*(3-2*r)}function Q(e){const n=new W({name:"Cabin toon / "+e.name,color:e.color,map:e.map,vertexColors:e.vertexColors,side:e.side,alphaMap:e.alphaMap,alphaTest:e.alphaTest,emissive:e.emissive,emissiveMap:e.emissiveMap,emissiveIntensity:e.emissiveIntensity,lightMap:e.lightMap,lightMapIntensity:e.lightMapIntensity,clippingPlanes:e.clippingPlanes,clipIntersection:e.clipIntersection,clipShadows:e.clipShadows,depthWrite:e.depthWrite});return n.onBeforeCompile=r=>{r.fragmentShader=r.fragmentShader.replace("#include <lights_toon_pars_fragment>",`
      varying vec3 vViewPosition;
      struct ToonMaterial { vec3 diffuseColor; };
      void RE_Direct_Toon(const in IncidentLight light, const in vec3 geometryPosition, const in vec3 geometryNormal,
        const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal,
        const in ToonMaterial material, inout ReflectedLight reflectedLight) {
        reflectedLight.directDiffuse += saturate(dot(geometryNormal, light.direction)) * light.color * RECIPROCAL_PI;
      }
      void RE_IndirectDiffuse_Toon(const in vec3 irradiance, const in vec3 geometryPosition, const in vec3 geometryNormal,
        const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal,
        const in ToonMaterial material, inout ReflectedLight reflectedLight) {
        reflectedLight.indirectDiffuse += irradiance * RECIPROCAL_PI;
      }
      #define RE_Direct RE_Direct_Toon
      #define RE_IndirectDiffuse RE_IndirectDiffuse_Toon
    `).replace("vec3 outgoingLight = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse + totalEmissiveRadiance;",`
      float light = dot(reflectedLight.directDiffuse + reflectedLight.indirectDiffuse, vec3(0.2126, 0.7152, 0.0722));
      float edge = max(fwidth(light), 0.015);
      // Lift shadow and midtone bands gently; keep highlights and ink intact.
      vec3 shade = mix(vec3(0.47, 0.51, 0.55), vec3(0.82, 0.85, 0.83), smoothstep(0.58-edge, 0.58+edge, light));
      shade = mix(shade, vec3(1.10, 1.07, 1.00), smoothstep(1.04-edge, 1.04+edge, light));
      vec3 outgoingLight = diffuseColor.rgb * shade + totalEmissiveRadiance;
    `)},n.customProgramCacheKey=()=>"cabin-study-bands-v2",_(n,e.userData.wallPrints),n}function M(e=1){return new D({name:"Cabin study ink",side:$,toneMapped:!1,depthWrite:!1,clipping:!0,uniforms:{viewport:{value:new E(1,1)},ink:{value:new N(1581855)},width:{value:e}},vertexShader:`
      #include <common>
      #include <clipping_planes_pars_vertex>
      #include <skinning_pars_vertex>
      uniform vec2 viewport; uniform float width;
      void main(){
        #include <beginnormal_vertex>
        #include <skinbase_vertex>
        #include <skinnormal_vertex>
        #include <begin_vertex>
        #include <skinning_vertex>
        #include <project_vertex>
        #include <clipping_planes_vertex>
        vec4 n = projectionMatrix * vec4(normalize(normalMatrix * objectNormal), 0.0);
        vec2 direction = (n.xy * gl_Position.w - gl_Position.xy * n.w) * viewport;
        direction /= max(length(direction), 0.00001);
        gl_Position.xy += direction * (2.0 * width / viewport) * gl_Position.w;
        gl_Position.z += 0.00003 * gl_Position.w;
      }`,fragmentShader:`
      #include <common>
      #include <clipping_planes_pars_fragment>
      uniform vec3 ink;
      void main(){
        #include <clipping_planes_fragment>
        gl_FragColor=vec4(ink,1.0);
        #include <colorspace_fragment>
      }`})}function ee(e){const n=[],r=new Map,h=[],c=M(),p=new Map,f=[];function a(t,i){let u=c;for(let d=t;d;d=d.parent){const v=d.userData.toonOutlineWidth;if(!(!Number.isFinite(v)||v<0)){p.has(v)||p.set(v,M(v)),u=p.get(v);break}}const g=i.clippingPlanes;if(!g?.length)return u;let l=f.find(d=>d.base===u&&d.planes===g&&d.intersection===i.clipIntersection);if(!l){const d=u.clone();d.name="Cabin study ink / clipped",d.uniforms=u.uniforms,d.clipping=!0,d.clippingPlanes=g,d.clipIntersection=i.clipIntersection,d.clipShadows=i.clipShadows,l={base:u,planes:g,intersection:i.clipIntersection,material:d},f.push(l)}return l.material}for(const t of e)t.updateMatrixWorld(!0),t.traverse(i=>{i.isMesh&&n.push({mesh:i,source:i.material})});for(const{mesh:t,source:i}of n){if(Array.isArray(i))continue;const u=q(i);if(!Y(i)&&!u||(!u&&!r.has(i)&&r.set(i,Q(i)),i.userData.cabinNoOutline||i.side===O||i.emissiveIntensity>1||/cable|rubber|rope/i.test(i.name)||t.isSkinnedMesh&&!t.userData.cabinRigidSkin||i.alphaTest>0))continue;t.geometry.boundingBox||t.geometry.computeBoundingBox();const g=t.geometry.boundingBox,l=t.matrixWorld.elements;if(Math.max((g.max.x-g.min.x)*Math.hypot(l[0],l[1],l[2]),(g.max.y-g.min.y)*Math.hypot(l[4],l[5],l[6]),(g.max.z-g.min.z)*Math.hypot(l[8],l[9],l[10]))<.24)continue;const v=a(t,i),m=t.isSkinnedMesh?new R(t.geometry,v):new S(t.geometry,v);m.name="Cabin toon outline",m.matrixAutoUpdate=!1,t.isSkinnedMesh&&(m.skeleton=t.skeleton,m.bindMode=t.bindMode,m.bindMatrix.copy(t.bindMatrix),m.bindMatrixInverse.copy(t.bindMatrixInverse),m.frustumCulled=!1),m.matrix=t.matrix,m.renderOrder=t.renderOrder+1,m.raycast=()=>{},t.parent.add(m),h.push({mesh:t,shell:m})}let o="current";function w(t){if(["current","cartoon","flat"].includes(t)){o=t;for(const{mesh:i,source:u}of n)i.material=o==="current"?u:r.get(u)??u;s()}}function s(t,i,u,g){t&&i&&(c.uniforms.viewport.value.set(t,i),p.forEach(l=>l.uniforms.viewport.value.set(t,i))),u>0&&g>0&&(c.uniforms.width.value=Z(u,g));for(const{mesh:l,shell:d}of h)d.visible=o==="cartoon"&&d.material.uniforms.width.value>1e-6&&l.visible,d.geometry=l.geometry}return w("current"),{setStyle:w,update:s,get width(){return o==="cartoon"?c.uniforms.width.value:0},dispose(){for(const{mesh:t,source:i}of n)t.material=i;h.forEach(({shell:t})=>t.removeFromParent()),r.forEach(t=>t.dispose()),c.dispose(),p.forEach(t=>t.dispose()),f.forEach(({material:t})=>t.dispose())}}}export{ee as c,X as f};
