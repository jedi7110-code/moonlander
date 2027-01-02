import{l as I,m as E,$ as T,c as y,V as S,R as k,z as O,b as w,P as A,ab as L,aT as R,S as D,C as N,a6 as $,bb as W}from"./three-Bqe9kc3q.js";function B(){const t=document.createElement("canvas");t.width=256,t.height=576;const i=t.getContext("2d"),r=(a,o,x,l,b)=>{i.fillStyle=b,i.fillRect(a,o,x,l)},f=(a,o,x=11,l="#28271c",b=!1)=>{i.fillStyle=l,i.font=`${b?"bold ":""}${x}px Arial`,i.textAlign="center",i.fillText(a,128,o)};r(10,8,236,440,"#4c4325"),r(14,12,228,432,"#d8b737"),r(18,17,220,52,"#24251b"),f("CAUTION",55,34,"#e1c550",!0),i.beginPath(),i.moveTo(128,93),i.lineTo(81,174),i.lineTo(175,174),i.closePath(),i.strokeStyle="#302e20",i.lineWidth=4,i.stroke(),f("!",160,49,"#302e20",!0),f("MOVING LOADS",204,20,"#28271c",!0),f("KEEP CLEAR OF",231,14,"#28271c",!0),f("SUSPENDED CARGO",250,14,"#28271c",!0),r(29,264,198,2,"#665621"),["SECURE CARGO BEFORE","OPERATING THE HATCH.","CHECK ALL RESTRAINTS","AND LIFTING EQUIPMENT.","","DO NOT STAND BENEATH","THE HOIST OR MOVING LOAD."].forEach((a,o)=>f(a,284+o*16,11)),r(18,415,220,22,"#2c2b1e"),f("AUTHORIZED PERSONNEL ONLY",430,9,"#dfc453",!0),r(10,462,236,106,"#574923"),r(14,466,228,98,"#d8b737"),r(18,471,220,24,"#2c2b1e"),f("CAUTION",489,16,"#dfc453",!0),f("KEEP THIS AREA",521,12,"#28271c",!0),f("CLEAR AT ALL TIMES",541,12,"#28271c",!0),i.save(),i.beginPath(),i.rect(10,8,236,440),i.rect(10,462,236,106),i.clip();let s=7110;const u=()=>(s=Math.imul(s,1664525)+1013904223>>>0,s/4294967296);for(let a=0;a<1600;a++)r(u()*256,u()*576,1+u()*4,1+u()*2,a%2?"#362b1d18":"#f4e4a21c");for(const a of[9,445,463,565])for(let o=0;o<32;o++)r(10+u()*236,a-2,1+u()*5,2+u()*3,"#e5d8aa99");i.restore();const p=new I(t);return p.colorSpace=E,p.anisotropy=4,p.name="Cargo hatch / worn yellow caution label",p}const z={x:11.21925,height:1.68,width:.48,angle:4*Math.PI/180},U={x:11.88075,height:1.69,width:.48,angle:-2*Math.PI/180},j={x:7.96,height:1.78,width:1.4,angle:0},K={x:10.66,height:1.32,width:.2,angle:0,floor:0,aspect:576/256},G=[{x:2.3473,height:1.63,width:.21,angle:1*Math.PI/180,file:"time-mag.jpg",aspect:1442/1091},{x:2.6073,height:1.63,width:.21,angle:-1*Math.PI/180,file:"time2.jpg",aspect:1456/1080},{x:2.3473,height:1.25,width:.21,angle:-2*Math.PI/180,file:"newsweek.jpg",aspect:1456/1080},{x:2.6073,height:1.25,width:.21,angle:2*Math.PI/180,file:"newyorker.jpg",aspect:1442/1091}],V=[{x:-4.915,height:1.485,width:.19,angle:-4*Math.PI/180,file:"milo-family-01.webp"},{x:-4.695,height:1.455,width:.19,angle:3*Math.PI/180,file:"milo-family-02.webp"},{x:-4.835,height:1.285,width:.19,angle:-2*Math.PI/180,file:"milo-family-03.webp"}];function _(t,i){if(!i?.length)return;const r=t.onBeforeCompile,f=t.customProgramCacheKey();i.forEach((s,u)=>{t[`bunkPrintMap${u}`]=s.map}),t.onBeforeCompile=(s,u)=>{r.call(t,s,u);let p=`varying vec3 vBunkCalendarWorld;
`,a="";i.forEach((o,x)=>{const l=`bunkPrint${x}`;Object.assign(s.uniforms,{[`${l}Map`]:{value:o.map},[`${l}Center`]:{value:o.center},[`${l}Size`]:{value:o.size},[`${l}Angle`]:{value:o.angle}}),p+=`uniform sampler2D ${l}Map;
        uniform vec3 ${l}Center;
        uniform vec2 ${l}Size;
        uniform float ${l}Angle;
`,a+=`{
        vec2 offset=vBunkCalendarWorld.xy-${l}Center.xy;
        float ca=cos(${l}Angle),sa=sin(${l}Angle);
        vec2 photoUV=vec2(ca*offset.x-sa*offset.y,sa*offset.x+ca*offset.y)/${l}Size+0.5;
        if(abs(vBunkCalendarWorld.z-${l}Center.z)<0.001 &&
          all(greaterThanEqual(photoUV,vec2(0.0))) && all(lessThanEqual(photoUV,vec2(1.0)))){
          vec4 photograph=texture2D(${l}Map,photoUV);
          diffuseColor.rgb=mix(diffuseColor.rgb,photograph.rgb,photograph.a);
        }
      }
`}),s.vertexShader=`varying vec3 vBunkCalendarWorld;
`+s.vertexShader.replace("#include <project_vertex>",`#include <project_vertex>
vBunkCalendarWorld=(modelMatrix*vec4(transformed,1.0)).xyz;`),s.fragmentShader=p+s.fragmentShader.replace("#include <map_fragment>",`#include <map_fragment>
`+a)},t.customProgramCacheKey=()=>`${f}/bunk-prints-v2/${i.length}`}const M=/^Cabin plate \/ (wall|locker|berth)/;function F(t,i,r,f,s,u){const p=new O({name:`Wall print / ${u}`,color:13223613,roughness:.8,metalness:0,transparent:!0,alphaTest:.5});p.userData.castShadow=!1,p.userData.cabinNoOutline=!0;const a=new w(new A(r,f),p);return a.name=`Wall print / ${u}`,a.position.copy(i),a.position.z+=.003,a.rotation.z=s,a.receiveShadow=!0,t.add(a),a}function X(t,i,r){if(typeof Image>"u")return;t.updateMatrixWorld(!0);const f="/obs/",s=new Map,u=[{...z,file:"bunk-calendar-1987.webp",aspect:1261/1247},{...U,file:"bunk-beach-poster.webp",aspect:1427/1102},{...j,file:"lounge-paradise-poster.jpg",aspect:1200/1800},...G,...V.map(p=>({...p,aspect:2/3})),{...K,map:B()}];for(const{x:p,height:a,width:o,angle:x,file:l,aspect:b,map:e,floor:n=r}of u){const c=new T(new y(p,n+a,0),new y(0,0,-1)).intersectObject(t,!0).find(({object:g,face:P})=>(g.material===i.enamel||M.test(g.name))&&P.normal.z>.999);if(!c)continue;const h=M.test(c.object.name)?F(t,c.point,o,o*b,x,l??"cargo caution"):null,d=new S(o,o*b),v=e??new k().load(`${f}assets/obs/${l}`,g=>{d.y=o*g.image.height/g.image.width});if(v.colorSpace=E,v.anisotropy=4,l&&(v.name=l),h){h.material.map=v;continue}s.has(c.object)||s.set(c.object,[]),s.get(c.object).push({map:v,center:c.point.clone(),size:d,angle:x})}for(const[p,a]of s){const o=p.material.clone();o.name="Cabin wall with supplied prints",o.userData.wallPrints=a,_(o,a),p.material=o,p.name="Cabin calendar and poster wall"}}const H=new Set(["Industrial / wet chain","Industrial / wet floor"]),q=t=>t.userData.cabinKeepSurface===!0,Y=t=>t.isMeshStandardMaterial&&!t.transparent&&!H.has(t.name)&&!t.isMeshPhysicalMaterial;function Z(t,i){const r=Math.min(1,Math.max(0,(i/t-1)/1.5));return r*r*(3-2*r)}function Q(t){const i=new W({name:"Cabin toon / "+t.name,color:t.color,map:t.map,vertexColors:t.vertexColors,side:t.side,alphaMap:t.alphaMap,alphaTest:t.alphaTest,emissive:t.emissive,emissiveMap:t.emissiveMap,emissiveIntensity:t.emissiveIntensity,lightMap:t.lightMap,lightMapIntensity:t.lightMapIntensity,clippingPlanes:t.clippingPlanes,clipIntersection:t.clipIntersection,clipShadows:t.clipShadows,depthWrite:t.depthWrite});return i.onBeforeCompile=r=>{r.fragmentShader=r.fragmentShader.replace("#include <lights_toon_pars_fragment>",`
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
    `)},i.customProgramCacheKey=()=>"cabin-study-bands-v2",_(i,t.userData.wallPrints),i}function C(t=1){return new D({name:"Cabin study ink",side:$,toneMapped:!1,depthWrite:!1,clipping:!0,uniforms:{viewport:{value:new S(1,1)},ink:{value:new N(1581855)},width:{value:t}},vertexShader:`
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
      }`})}function ee(t){const i=[],r=new Map,f=[],s=C(),u=new Map,p=[];function a(e,n){let m=s;for(let d=e;d;d=d.parent){const v=d.userData.toonOutlineWidth;if(!(!Number.isFinite(v)||v<0)){u.has(v)||u.set(v,C(v)),m=u.get(v);break}}const c=n.clippingPlanes;if(!c?.length)return m;let h=p.find(d=>d.base===m&&d.planes===c&&d.intersection===n.clipIntersection);if(!h){const d=m.clone();d.name="Cabin study ink / clipped",d.uniforms=m.uniforms,d.clipping=!0,d.clippingPlanes=c,d.clipIntersection=n.clipIntersection,d.clipShadows=n.clipShadows,h={base:m,planes:c,intersection:n.clipIntersection,material:d},p.push(h)}return h.material}for(const e of t)e.updateMatrixWorld(!0),e.traverse(n=>{n.isMesh&&i.push({mesh:n,source:n.material})});for(const{mesh:e,source:n}of i){if(Array.isArray(n))continue;const m=q(n);if(!Y(n)&&!m||(!m&&!r.has(n)&&r.set(n,Q(n)),n.userData.cabinNoOutline||n.side===L||n.emissiveIntensity>1||/cable|rubber|rope/i.test(n.name)||e.isSkinnedMesh&&!e.userData.cabinRigidSkin||n.alphaTest>0))continue;e.geometry.boundingBox||e.geometry.computeBoundingBox();const c=e.geometry.boundingBox,h=e.matrixWorld.elements;if(Math.max((c.max.x-c.min.x)*Math.hypot(h[0],h[1],h[2]),(c.max.y-c.min.y)*Math.hypot(h[4],h[5],h[6]),(c.max.z-c.min.z)*Math.hypot(h[8],h[9],h[10]))<.24)continue;const v=a(e,n),g=e.isSkinnedMesh?new R(e.geometry,v):new w(e.geometry,v);g.name="Cabin toon outline",g.matrixAutoUpdate=!1,e.isSkinnedMesh&&(g.skeleton=e.skeleton,g.bindMode=e.bindMode,g.bindMatrix.copy(e.bindMatrix),g.bindMatrixInverse.copy(e.bindMatrixInverse),g.frustumCulled=!1),g.matrix=e.matrix,g.renderOrder=e.renderOrder+1,g.raycast=()=>{},e.parent.add(g),f.push({mesh:e,shell:g})}let o="current";function x(e){if(["current","cartoon","flat"].includes(e)){o=e;for(const{mesh:n,source:m}of i)n.material=o==="current"?m:r.get(m)??m;l()}}function l(e,n,m,c){e&&n&&(s.uniforms.viewport.value.set(e,n),u.forEach(h=>h.uniforms.viewport.value.set(e,n))),m>0&&c>0&&(s.uniforms.width.value=Z(m,c));for(const{mesh:h,shell:d}of f)d.visible=o==="cartoon"&&d.material.uniforms.width.value>1e-6&&h.visible,d.geometry=h.geometry}function b(e){const n=new w(e.geometry,a(e,e.material)),m={mesh:e,shell:n};return n.name="Cabin toon outline",n.matrixAutoUpdate=!1,n.matrix=e.matrix,n.renderOrder=e.renderOrder+1,n.raycast=()=>{},n.frustumCulled=e.frustumCulled,e.parent.add(n),f.push(m),l(),()=>{n.removeFromParent();const c=f.indexOf(m);c>=0&&f.splice(c,1)}}return x("current"),{setStyle:x,update:l,add:b,get width(){return o==="cartoon"?s.uniforms.width.value:0},dispose(){for(const{mesh:e,source:n}of i)e.material=n;f.forEach(({shell:e})=>e.removeFromParent()),r.forEach(e=>e.dispose()),s.dispose(),u.forEach(e=>e.dispose()),p.forEach(({material:e})=>e.dispose())}}}export{ee as c,X as f};
