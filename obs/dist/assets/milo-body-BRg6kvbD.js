import{S as Ne,p as We,n as Qe,b as Xe,f as He,c as Ye}from"./crew-head-B3qPDtjP.js";import{h as x,Q as P,q as Re,S as Te,a$ as G,aW as Ue,ag as X,v as se,ae as S,d as Ge,i as V,j as _e,a5 as ze,$ as Fe,C as Ie,f as Ve,b3 as Ke,aV as Ze,aF as Je,aG as et}from"./three-BbfMVaiF.js";const ve=Object.freeze({hyperextension:4,flexion:150,askew:5,turn:85,palmar:75,dorsal:70,sideways:30}),tt={turn:62,palmar:48,dorsal:48,sideways:16,back:38,across:28,roll:62,raise:18,swing:.05},ot={turn:80,palmar:70,dorsal:65,sideways:26,back:38,across:28,roll:62,raise:18,swing:.004},we={wide:.19,deep:.17},b=180/Math.PI,ne=e=>Math.max(-1,Math.min(1,e)),K=e=>((e+180)%360+360)%360-180,w=(e,t)=>Math.max(0,e-t);function Z(e,t,o,a,n,r){r.turn=K(e*2*Math.atan2(o,n)*b-90);const l=-2*(t*o+n*a),s=-(1-2*(t*t+a*a)),i=-2*(o*a-n*t);return r.palmar=Math.atan2(i,-s)*b,r.sideways=Math.asin(ne(l))*b*e,r}function Le({elbow:e,hand:t,side:o}){const a=e.quaternion,n=t.quaternion,r=Math.hypot(a.y,a.w)||1,l=(a.x*a.w-a.z*a.y)/r,s=(a.z*a.w+a.x*a.y)/r,i=Z(o,n.x,n.y,n.z,n.w,{flexion:K(-2*Math.atan2(l,r)*b),askew:2*Math.asin(ne(s))*b});return i.turn=K(i.turn+je(a,o)),i}const je=(e,t)=>t*2*Math.atan2(e.y,e.w)*b;function Gt(e){const t=Le(e),o=ve;return{elbow:Math.max(w(-t.flexion,o.hyperextension),w(t.flexion,o.flexion)),askew:w(Math.abs(t.askew),o.askew),turn:w(Math.abs(t.turn),o.turn),bend:Math.max(w(t.palmar,o.palmar),w(-t.palmar,o.dorsal)),sideways:w(Math.abs(t.sideways),o.sideways)}}const te=new x,ce=new x,F=new x,ue=new x,at=new P,W=new P,oe=new P,Q=new P,me=new P,he=new P,nt=new P(-Math.SQRT1_2,0,0,Math.SQRT1_2),rt=new x(0,0,1),st=new x,xe=new x,it=new x(0,-1,0),lt=new x(0,1,0),I={},O={},E={};function qe(e,t,o,a){const{arm:n,elbow:r,hand:l,side:s}=e;if(ue.copy(l.position).applyQuaternion(r.quaternion).add(r.position),te.copy(ue).applyQuaternion(n.quaternion).normalize(),!(te.lengthSq()>.5))return 0;ce.copy(ue).normalize().applyQuaternion(at.copy(r.quaternion).invert()),t?me.copy(t.quaternion).invert():me.identity();const i=f=>(Q.setFromAxisAngle(ce,-f/b).multiply(l.quaternion),Z(s,Q.x,Q.y,Q.z,Q.w,I),w(Math.abs(I.turn),o.turn)**2+w(I.palmar,o.palmar)**2+w(-I.palmar,o.dorsal)**2+1.6*w(Math.abs(I.sideways),o.sideways)**2),u=(f,c)=>{oe.copy(n.quaternion).premultiply(W.setFromAxisAngle(te,f/b)).premultiply(me),F.copy(r.position).normalize().applyQuaternion(oe),he.setFromUnitVectors(rt,st.set(0,-1,0).applyQuaternion(oe)).multiply(nt).invert().multiply(oe),c.roll=Math.abs(K(2*Math.atan2(he.y,he.w)*b)),c.back=F.y<.2?Math.atan2(-F.z,Math.max(.05,-F.y))*b:0,c.across=Math.asin(ne(-F.x*s))*b,c.raise=Math.asin(ne(F.y))*b;const d=r.position.length();return c.ribs=100*Math.max(0,1-Math.hypot((Ne.x+F.x*s*d)/we.wide,F.z*d/we.deep)),c};if(!a&&i(0)<1e-9)return 0;u(0,O);const h=a?o.back:Math.max(o.back,O.back),m=a?o.across:Math.max(o.across,O.across),p=a?o.roll:Math.max(o.roll,O.roll),A=Math.max(o.raise,O.raise),L=a?0:O.ribs,y=f=>{const c=i(f)+o.swing*f*f;return u(f,E),c+w(E.back,h)**2+w(E.across,m)**2+.5*w(E.roll,p)**2+w(E.raise,A)**2+4*w(E.ribs,L)**2};let v=0,k=y(0);for(const f of[-4,4])for(let c=f,d=k;Math.abs(c)<=160;c+=f){const g=y(c);if(g>=d)break;d=g,g<k&&(k=g,v=c)}for(let f=2.5;f>.02;f/=2)for(const c of[v-f,v+f]){const d=y(c);d<k&&(k=d,v=c)}return n.quaternion.premultiply(W.setFromAxisAngle(te,v/b)),l.quaternion.premultiply(W.setFromAxisAngle(ce,-v/b)),v}const Vt=(e,t=null)=>qe(e,t,tt,!0),ct=(e,t=null)=>qe(e,t,ot,!1);function ut({elbow:e,hand:t,side:o},a=ve){const n=Le({elbow:e,hand:t,side:o}),r=Math.max(-a.hyperextension,Math.min(a.flexion,n.flexion)),l=Math.max(-a.askew,Math.min(a.askew,n.askew)),s=Math.abs(r-n.flexion)+Math.abs(l-n.askew);if(s<1e-6)return 0;const{y:i,w:u}=e.quaternion,h=Math.hypot(i,u),m=r/b/2,p=l/b/2;return W.set(0,h?i/h:0,0,h?u/h:1),e.quaternion.set(-Math.cos(p)*Math.sin(m),0,Math.sin(p),Math.cos(p)*Math.cos(m)).premultiply(W),s}function mt(e,t=ve){const{elbow:o,hand:a,side:n}=e,r=a.quaternion,l=o?je(o.quaternion,n):0,s=Z(n,r.x,r.y,r.z,r.w,I);s.turn=K(s.turn+l);const i=Math.max(-t.turn,Math.min(t.turn,s.turn)),u=Math.max(-t.dorsal,Math.min(t.palmar,s.palmar)),h=Math.max(-t.sideways,Math.min(t.sideways,s.sideways)),m=Math.abs(i-s.turn)+Math.abs(u-s.palmar)+Math.abs(h-s.sideways);return m<1e-6?0:($e(r,n,i-l,u,h),m)}function $e(e,t,o,a,n){const r=a/b,l=n*t/b;return xe.set(Math.sin(l),-Math.cos(l)*Math.cos(r),Math.cos(l)*Math.sin(r)),e.setFromAxisAngle(lt,t*(o+90)/b).multiply(W.setFromUnitVectors(xe,it))}function Kt(e,t,o,a,n){const r=Z(t,o.x,o.y,o.z,o.w,I),{turn:l,palmar:s,sideways:i}=r,u=Z(t,a.x,a.y,a.z,a.w,I),h=(m,p)=>m+(p-m)*n;return $e(e,t,h(l,u.turn),h(s,u.palmar),h(i,u.sideways))}const ht=e=>{e.settled=[e.arm,e.elbow,e.hand].map(t=>t.quaternion.clone())};function pt({arms:e,chest:t}){for(const o of e){if(o.settled&&[o.arm,o.elbow,o.hand].every((n,r)=>n.quaternion.equals(o.settled[r])))continue;const a=ut(o);ct(o,t),o.forced=a+mt(o),ht(o)}}let M=null,ke=null;function ft(e,t={}){if(!e)return M=null;const{position:o,normal:a,uv:n,index:r}=We(e).meshes.boot,l={};for(const s of[1,-1]){const i=new se,u=h=>s>0?h:h.map((m,p)=>p%3?m:-m);i.setAttribute("position",new S(u(o),3)),i.setAttribute("normal",new S(u(a),3)),i.setAttribute("uv",new S(n,2)),i.setIndex(new S(s>0?r:r.map((h,m)=>r[m%3===1?m+1:m%3===2?m-1:m]),1)),i.computeBoundingBox(),i.computeBoundingSphere(),l[s]=i}return M={shapes:l,worn:{},maps:t,materials:{}}}function dt(e){return M?Promise.resolve(M):ke??=vt(e).finally(()=>{ke=null})}async function vt({base:e="/obs/assets/obs/crew/",copy:t=""}={}){const o=new Re,a=u=>o.loadAsync(`${e}boots${t}-${u}.webp`),[n,r,l,s,i]=await Promise.all([fetch(`${e}boots${t}.bin`).then(u=>{if(!u.ok)throw Object.assign(new Error("The boots could not be loaded"),{assetName:`boots${t}.bin`,status:u.status});return u.arrayBuffer()}),...["brown","black","normal","orm"].map(a)]);for(const u of[r,l,s,i])u.flipY=!1,u.anisotropy=8;return r.colorSpace=l.colorSpace=Te,ft(n,{brown:r,black:l,normal:s,orm:i})}const gt=()=>!!M;function bt(e){const{brown:t,black:o,normal:a,orm:n}=M.maps;return M.materials[e]??=new _e({name:`Work boot / ${e}`,color:t?16777215:e==="black"?1841946:6962210,map:{brown:t,black:o}[e]??null,normalMap:a??null,roughnessMap:n??null,metalnessMap:n??null,aoMap:n??null,roughness:n?1:.6,metalness:n?1:0,envMapIntensity:.55})}function Zt(e,t="brown"){const o=new Ge(M.shapes[e],bt(t));return o.name="Laced work boot",o.castShadow=o.receiveShadow=!0,o}function yt(e){if(M.worn[e])return M.worn[e];const t=M.shapes[e].clone(),{position:o}=t.attributes,a=new Uint16Array(o.count*4),n=new Float32Array(o.count*4);for(let r=0;r<o.count;r++){const l=V.smoothstep(o.getY(r),-.012,.046);a[r*4+1]=1,n[r*4]=l,n[r*4+1]=1-l}return t.setAttribute("skinIndex",new S(a,4)),t.setAttribute("skinWeight",new S(n,4)),M.worn[e]=t}function Jt(e,t){const o=e.getObjectByName("Laced work boot");if(!o)return;const a=o.geometry===M.shapes[1]?1:-1,n=new G(yt(a),o.material);n.name=o.name,n.castShadow=n.receiveShadow=!0,n.bind(new Ue([t,e],[new X().makeTranslation(e.position.x,e.position.y,e.position.z),new X]),new X),n.boundingSphere=n.geometry.boundingSphere.clone(),n.boundingSphere.radius+=.06,o.removeFromParent(),e.add(n)}const wt=`
float miloBruiseHash(vec2 p){
  vec3 h=fract(vec3(p.xyx)*.1031);
  h+=dot(h,h.yzx+33.33);
  return fract((h.x+h.y)*h.z);
}
float miloBruiseNoise(vec2 p){
  vec2 cell=floor(p),f=fract(p);
  f=f*f*(3.0-2.0*f);
  return mix(mix(miloBruiseHash(cell),miloBruiseHash(cell+vec2(1,0)),f.x),
    mix(miloBruiseHash(cell+vec2(0,1)),miloBruiseHash(cell+vec2(1,1)),f.x),f.y);
}
vec3 miloBruisedSkin(vec3 skin,vec2 p,float mask,float strength){
  if(mask<.001||strength<.001)return skin;
  float islands=miloBruiseNoise(p*3.8+vec2(8.2,2.9));
  float mottling=miloBruiseNoise(p*14.0+vec2(3.6,9.1));
  float grain=miloBruiseNoise(p*73.0+vec2(17.1,4.2));
  float fine=miloBruiseNoise(p*157.0+vec2(2.3,19.4));
  float field=.50*islands+.34*mottling+.16*grain;

  // A diffuse ochre undertone around/between the darker subcutaneous islands.
  // Keep the skin underneath visible; this is not an opaque wound decal.
  float edge=smoothstep(.0,.26,mask)*(1.0-smoothstep(.35,.85,mask));
  float halo=mask*.18+edge*.34;
  vec3 ochre=skin*vec3(.92,.78,.48);
  vec3 surface=mix(skin,ochre,halo*strength*(.65+.35*islands));

  // Uneven pale centre, with purple/burgundy concentrations rather than a ring.
  vec2 centre=(p-vec2(.12,-.10))/vec2(.34,.43);
  float clearing=exp(-dot(centre,centre)*1.8)*(.55+.35*mottling);
  float coverage=smoothstep(.08,.72,mask+(field-.5)*.40);
  float density=coverage*(.40+.60*smoothstep(.25,.72,field))*(1.0-.82*clearing);
  density*=.88+.12*fine;
  vec3 plum=vec3(.064,.019,.052),burgundy=vec3(.155,.034,.050);
  vec3 pigment=mix(plum,burgundy,smoothstep(.25,.72,mottling));
  pigment*=.84+.30*grain;
  surface=mix(surface,pigment,strength*density*.89);
  return mix(surface,ochre,clearing*coverage*strength*.32);
}
`;function xt(e){if(e?.condition?.kind==="injury"){const t=e.treatment;return t?.kind==="injury"?1-.35*V.smoothstep(t.elapsed/t.duration,0,1):1}return .65*V.smoothstep((e?.bandageTime??0)/180,0,1)}function eo(e,t){const o=xt(t);e.userData.bruiseStrength=o;const a=e.userData.bodySkin?.material.userData.bruiseStrength;a&&(a.value=o)}const{clamp:pe,smoothstep:$}=V,kt={tee:["forward","aside"],jacket:["forward","aside"],trousers:["hip","knee"]};let H=null;function Mt(e){const t=new DataView(e);if(t.getUint32(0,!0)!==1213484099)throw new Error("Not a clothes file");const o=t.getUint32(4,!0),a=JSON.parse(new TextDecoder().decode(new Uint8Array(e,8,o))),n={};for(const{name:r,bones:l,poses:s,count:i,triangles:u,bytes:h}of a){let m=8+o+h;const p=(C,R,B)=>{const T=new C(e,m,R);return m+=Math.ceil(T.byteLength/4)*4,B?Float32Array.from(T,z=>z*B):T},A=p(Uint16Array,u*3),L=p(Uint8Array,i*4),y=p(Uint8Array,i*4,1/255),v=p(Int16Array,i*3,1/16e3),k=p(Uint8Array,i,1/4e3),f=p(Uint8Array,i),c=p(Uint8Array,i,1/255),d=p(Int16Array,i*2,1/16e3),g=p(Uint8Array,i,1/4e3),_=p(Int16Array,i*3,1/16e3),ie=p(Int8Array,i*3,1/127),J=s.map(()=>({position:p(Int16Array,i*3,1/16e3),normal:p(Int8Array,i*3,1/63)})),j=new se,D=(C,R,B)=>j.setAttribute(C,new S(R,B));D("position",_,3),D("normal",ie,3),D("pattern",v,3),D("rim",k,1),D("part",Float32Array.from(f),1),D("region",c,1),D("cut",d,2),D("seam",g,1),D("skinWeight",y,4),j.setIndex(new S(A,1));const le={position:[],normal:[]},ge=[],be=(C,R)=>{const B=Float32Array.from(C.position),T=Float32Array.from(C.normal);for(let z=0;z<i;z++){const ye=R(v[z*3],v[z*3+1]);for(let ee=0;ee<3;ee++)B[z*3+ee]*=ye,T[z*3+ee]*=ye}le.position.push(new S(B,3)),le.normal.push(new S(T,3))};for(const C of kt[r])for(const R of[-1,1])ge.push({kind:C,side:R}),r==="trousers"?be(J[0],(B,T)=>$(B*R,-.03,.03)*(C==="knee"?1-$(T,.66,.78):$(T,.66,.78))):be(J[s.indexOf(C)],B=>$(B*R,-.05,.05));j.morphAttributes=le,j.morphTargetsRelative=!0,j.computeBoundingBox(),j.computeBoundingSphere(),n[r]={geometry:j,joints:L,bones:l,share:ge}}return n}async function St(e="/obs/assets/obs/milo/clothes.bin"){if(H)return H;try{const t=await fetch(e);if(!t.ok)throw Object.assign(new Error("The clothes could not be loaded"),{status:t.status});return H=Mt(await t.arrayBuffer())}catch(t){throw Object.assign(t,{assetName:"clothes.bin"})}}const Bt=`
attribute vec3 pattern;attribute float rim;attribute float part;attribute float region;attribute vec2 cut;attribute float seam;
varying vec3 vPattern;varying float vRim;varying float vPart;varying float vRegion;varying vec2 vCut;varying float vSeam;
`,Pt=`
varying vec3 vPattern;varying float vRim;varying float vPart;varying float vRegion;varying vec2 vCut;varying float vSeam;
uniform vec3 clothColor;uniform sampler2D clothMap;
uniform sampler2D backPrint;uniform float backPrintStrength;uniform sampler2D print;
float isPart(float n){return 1.-step(.5,abs(vPart-n));}
float seamLine(float d,float w){float e=max(fwidth(d),.0004);return 1.-smoothstep(w,w+e,abs(d));}
// The clothes are cut from flat pieces: threads and prints run straight on each of them.
float threadsOf(vec2 s){return dot(texture2D(clothMap,vCut*s).rgb,vec3(.2126,.7152,.0722));}
`,Ct=`
  // Inside a sleeve or a leg little light arrives.
  float within=max(isPart(1.),gl_FrontFacing?0.:1.);
  cloth*=1.-.52*within;
  diffuseColor.rgb=cloth;
`;function fe(e,{color:t,map:o,key:a,body:n,uniforms:r={},under:l=null}){const s=new _e({color:16777215,roughness:.96,metalness:0,side:ze});return s.shadowSide=Fe,s.name=e,s.userData.clothColor=new Ie(t),s.clothPrint=r.backPrint?.value??r.print?.value??null,s.onBeforeCompile=i=>{Object.assign(i.uniforms,{clothColor:{value:s.userData.clothColor},clothMap:{value:o}},r),i.vertexShader=Bt+i.vertexShader.replace("#include <begin_vertex>",`#include <begin_vertex>
vPattern=pattern;vRim=rim;vPart=part;vRegion=region;vCut=cut;vSeam=seam;`).replace("#include <project_vertex>",l?`#include <project_vertex>
      {vec4 behind=projectionMatrix*vec4(mvPosition.xy,mvPosition.z-(${l}),1.);gl_Position.z=behind.z/behind.w*gl_Position.w;}`:"#include <project_vertex>"),i.fragmentShader=i.fragmentShader.replace("#include <common>",`#include <common>
`+Pt).replace("#include <color_fragment>",`#include <color_fragment>
{${n}${Ct}}`)},s.customProgramCacheKey=()=>"cabin-clothes-"+a+(l?"-under":"")+"-v2",s}const At=`
  float yarn=threadsOf(vec2(5.,16.)),fibre=threadsOf(vec2(36.,48.));
  vec3 cloth=clothColor*mix(.88,1.10,smoothstep(.02,.13,yarn))*mix(.96,1.04,smoothstep(.02,.13,fibre));
  // ribbed collar, the double stitch of the sleeve hem, the seams between the pieces
  float rib=isPart(2.),around=atan(vPattern.x,vPattern.z+.037);
  cloth*=mix(1.,.90+.07*sin(around*150.),rib);
  float stitch=max(seamLine(vRim-.0195,.0006),seamLine(vRim-.0230,.0006))*step(.5,vRegion)*(1.-rib);
  float sewn=isPart(0.)*max(seamLine(vSeam,.0009),.45*seamLine(vSeam-.0045,.0006));
  cloth*=1.-.20*stitch-.34*sewn;
  // the print lies on the back piece, a hand's breadth under the collar
  vec2 printUv=vec2(.5-vCut.x/.30,.5+(vCut.y+.175)/(.30*1808.0/3538.0));
  float printed=step(0.,printUv.x)*step(printUv.x,1.)*step(0.,printUv.y)*step(printUv.y,1.)*isPart(0.)*backPrintStrength*(gl_FrontFacing?1.:0.);
  // (read for every point: inside a branch the edge of the picture shows as a line)
  vec4 ink=texture2D(backPrint,printUv);cloth=mix(cloth,ink.rgb,ink.a*printed);
`,Dt=`
  float weave=threadsOf(vec2(18.,24.));vec3 cloth=clothColor*mix(.90,1.08,smoothstep(.08,.42,weave));
  float shell=isPart(0.),u=abs(vCut.x),front=shell*step(.5,u)*step(u,.95);vec2 at=vec2(u-.6,vCut.y);
  // wear on the knees; flat-felled seams with their two rows of stitches; the hems
  cloth*=1.+.05*front*exp(-pow((at.y+.505)/.12,2.));
  float felled=shell*max(seamLine(vSeam,.0010),.5*max(seamLine(vSeam-.0040,.0006),seamLine(vSeam-.0095,.0006)));
  float hem=shell*seamLine(vRim-.0245,.0008)*(1.-smoothstep(.25,.30,vPattern.y));
  // the fly on his left front, and the slanted pockets from the waistband to the side seam
  float down=clamp((-.080-at.y)/.044,0.,1.),flyX=.036*sqrt(max(0.,1.-down*down)),fly=front*step(0.,vCut.x)*step(-.124,at.y)*max(seamLine(at.x-flyX,.0009),.7*seamLine(at.x-flyX+.008,.0006));
  float mouth=dot(at-vec2(.150,0.),vec2(.8128,.5825)),slant=front*step(-.150,at.y)*max(seamLine(mouth,.0020),.5*max(seamLine(mouth+.007,.0006),seamLine(mouth+.012,.0006)));
  cloth*=1.-.36*felled-.40*fly-.52*slant-.30*hem;
  float sewn=isPart(3.)+isPart(4.);
  cloth*=1.-sewn*(.42*(1.-smoothstep(.0006,.0026,vRim))+.26*seamLine(vRim-.0062,.0007))+.05*isPart(4.);
  cloth=mix(cloth,vec3(.012,.016,.015),isPart(5.));cloth=mix(cloth,vec3(.085,.092,.086),isPart(6.));
  // the hem turned up twice shows the cloth's other side: paler, the seam's back on it, and the edge of the first turn
  float turned=isPart(7.),under=seamLine(vSeam,.0011)+.45*seamLine(vSeam-.0068,.0007);
  cloth=mix(cloth,cloth*(1.13-.30*min(1.,under)-.10*seamLine(vRim-.0045,.0010)),turned);
`,Rt=`
  vec2 at=vCut*2.7+isPart(2.)*vec2(.37,.21);
  at.y+=.23*sin(at.x*3.7+.8)+.09*sin(at.x*8.3+2.1);
  float weave=threadsOf(vec2(9.,12.));vec3 cloth=texture2D(print,at).rgb*mix(.92,1.06,smoothstep(.05,.30,weave));
  cloth=mix(cloth,vec3(.115,.112,.118),.45*max(isPart(1.),gl_FrontFacing?0.:1.));
  float collar=isPart(2.),shell=isPart(0.);
  float stitch=seamLine(vRim-mix(.0245,.0055,collar),.0007),sewn=shell*max(seamLine(vSeam,.0010),.6*seamLine(vSeam-.0055,.0006));
  cloth*=1.-.30*max(stitch,1.2*sewn);
  // Buttons down his right front, the holes for them down the left; both hang open.
  float row=(-.215-vCut.y)/.088,near=(fract(row+.5)-.5)*.088,rows=shell*step(-.4,row)*step(row,4.4)*(gl_FrontFacing?1.:0.);
  float button=length(vec2(vCut.x-.634,near)),hole=max(abs(vCut.x-.766)-.0075,abs(near)-.0008);
  cloth=mix(cloth,vec3(.62,.58,.48)*(1.-.45*(1.-smoothstep(.0008,.0016,abs(button-.0035)))),rows*(1.-smoothstep(.0052,.0058,button)));
  cloth*=1.-.45*rows*(1.-smoothstep(0.,.0006,hole));
`,Tt=new P,U=new x;function Ut(e,{chest:t,arms:o,legs:a}){const n=e.morphTargetInfluences;e.userData.share.forEach(({kind:r,side:l},s)=>{if(r==="hip"||r==="knee"){const p=a.find(A=>A.side===l);r==="knee"?n[s]=pe(2*Math.atan2(p.knee.quaternion.x,p.knee.quaternion.w)/1.606,0,1.05)**2:(U.set(0,-1,0).applyQuaternion(p.leg.quaternion),n[s]=pe(Math.atan2(U.z,-U.y)/1.571,0,1.15));return}const i=o.find(p=>p.side===l);U.set(0,-1,0).applyQuaternion(Tt.copy(t.quaternion).invert().multiply(i.arm.quaternion));const u=Math.acos(pe(-U.y,-1,1)),h=Math.hypot(U.x,U.z)||1,m=Math.max(0,r==="forward"?U.z:U.x*l)/h;n[s]=Math.min(1,u/1.5)*m*m})}function Oe(e,t){const o=[];for(let a=0;a<e.length;a+=3)t(e[a])&&t(e[a+1])&&t(e[a+2])||o.push(e[a],e[a+1],e[a+2]);return o}function _t(e,{sleeve:t,rides:o,room:a}){const{position:n,normal:r,armRegion:l}=e.geometry.attributes;for(let s=0;s<n.count;s++){const i=l.getX(s)>.3?a*(.35*$(n.getY(s),t-.014,t+.004)+.65*$(n.getY(s),t,t+.04)):0;i&&n.setXYZ(s,n.getX(s)-r.getX(s)*i,n.getY(s)-r.getY(s)*i,n.getZ(s)-r.getZ(s)*i)}e.material.userData.sleeveLine&&(e.material.userData.sleeveLine.value=t),e.userData.wholeBody=e.geometry.index,e.geometry.setIndex(Oe(e.geometry.index.array,s=>{const i=n.getX(s),u=n.getY(s),h=l.getX(s);if(h>.3)return u>t+.022+(o-.022)*$(h,.7,.97);const m=n.getZ(s);return(u>.21||gt()&&u<.155)&&(Math.hypot(i,m+.009)>.16||u<Qe(i,m)-.005)}))}function zt({pattern:e,part:t,region:o},a){return n=>{const r=Math.abs(e.getX(n)),l=e.getY(n),s=e.getZ(n),i=t.getX(n);return a!=="tee"?i>=3&&l>.88&&(s<.02||r>.115):o.getX(n)>.45?l>1.245:s<-.045||r>.125||(l<1.47?s<.02:l>1.51&&Math.hypot(r,s+.037)>.118)}}function to(e,{map:t,trousers:o,shirt:a=11251372,backPrint:n=null,openShirt:r=null}){const l=e.userData.bodySkin;if(!H||!l)return;const{bones:s}=l.skeleton,i=e.userData.clothes={},u={tee:()=>fe("T-shirt",{color:a,map:t,key:"tee",body:At,under:r&&".022",uniforms:{backPrint:{value:n},backPrintStrength:{value:n?1:0}}}),trousers:()=>fe("Cargo trousers",{color:o,map:t,key:"trousers",body:Dt,under:r&&".022*smoothstep(.80,.90,pattern.y)+.024*(1.-smoothstep(-.05,.0,pattern.z))*smoothstep(.84,.92,pattern.y)"}),jacket:r&&(()=>fe("Open shirt",{color:16777215,map:t,key:"open-shirt",body:Rt,uniforms:{print:{value:r}}}))};for(const[h,{geometry:m,joints:p,bones:A,share:L}]of Object.entries(H)){if(!u[h])continue;const y=new se;Object.assign(y.attributes,m.attributes),y.index=m.index,y.morphAttributes=m.morphAttributes,y.morphTargetsRelative=!0,y.boundingBox=m.boundingBox,y.boundingSphere=m.boundingSphere;const v=A.map(d=>s.findIndex(g=>g.name===d));y.setAttribute("skinIndex",new S(Uint16Array.from(p,d=>v[d]),4));let k=m.index.array;const{pattern:f}=m.attributes;r&&h!=="jacket"&&(k=Oe(k,zt(m.attributes,h))),y.setIndex([...k]);const c=new G(y,u[h]());c.name={tee:"Worn T-shirt",trousers:"Worn cargo trousers",jacket:"Worn open shirt"}[h],c.bind(l.skeleton,l.bindMatrix),c.castShadow=c.receiveShadow=!0,c.frustumCulled=!1,c.userData.share=L,c.raycast=()=>{},c.updateMatrixWorld=function(d){Ut(this,e.userData),G.prototype.updateMatrixWorld.call(this,d)},l.parent.add(c),i[h]=c}_t(l,r?{sleeve:1.245,rides:.095,room:.015}:{sleeve:1.302,rides:.075,room:.02})}const Ee=Object.freeze([{name:"fore1",y:1.05,turn:.25,fold:0,middle:[.0107,-.0287]},{name:"fore2",y:1,turn:.5,fold:0,middle:[.0118,-.016]},{name:"wrist1",y:.95,turn:.75,fold:0,middle:[.0107,-.0047]},{name:"wrist2",y:.915,turn:.9,fold:.5,middle:[.0115,-.0012]}]),Me=1.178,Ft=.904,Se=[.012,0],Be=Object.freeze({z:-.025,scale:Object.freeze([1.16,1.05,1.08])}),It=e=>Math.min(1,(Me-e)/(Me-Ft)),Lt=new Map(Ee.map(e=>[e.name,{...e,along:It(e.y)}]));function jt(e){return e.forearm=Ee.map(({name:t})=>{const o=new Ve,{turn:a,fold:n,along:r,middle:[l,s]}=Lt.get(t);return e.elbow.add(o),{name:t,driver:o,turn:a,fold:n,along:r,middle:new x(e.side*l,0,s)}})}const ae=new P,Pe=new P,qt=new P,Ce=new x(0,1,0),$t=new x,de=new x,Ae=new x;function Ot({forearm:e,hand:t,side:o}){const a=t.quaternion;ae.set(0,a.y,0,a.w).normalize();const n=o*Math.PI/2,r=n+V.euclideanModulo(2*Math.atan2(ae.y,ae.w)-n+Math.PI,Math.PI*2)-Math.PI;Pe.copy(a).multiply(ae.invert()),de.set(o*Se[0],0,Se[1]),Ae.copy(de).applyAxisAngle(Ce,r).sub(de);for(const{driver:l,turn:s,fold:i,along:u,middle:h}of e)l.position.copy(t.position),l.position.z*=u,l.scale.set(1,1,1).lerp(t.scale,i),l.quaternion.identity().slerp(Pe,i).multiply(qt.setFromAxisAngle(Ce,r*s)),l.position.add(h).sub($t.copy(h).applyQuaternion(l.quaternion)).addScaledVector(Ae,u)}let N=null,Y=null,re=null,q=null;const Et=()=>q;function Nt(e){e&&(e.userData.poseBoundsStale=!0)}async function Wt(e="/obs/assets/obs/milo/body.json"){if(N)return N;const t="/obs/",o=typeof document<"u"?new Re:null,a=o?Promise.all(["tattoo-cosmo-atomic-bold.webp","tattoo-cat-red.webp","tshirt-back-print.webp","tattoo-right-upper.webp"].map(s=>o.loadAsync(`${t}assets/obs/milo/${s}`))):null,n=o?Promise.all([St(),dt({copy:"-light"})]):null;a?.catch(()=>{}),n?.catch(()=>{});const r=await fetch(e);if(!r.ok)throw Object.assign(new Error("Milo body could not be loaded"),{assetName:e.split("/").at(-1),status:r.status});const l=await r.json();if(a){const s=await a;Y=s.slice(0,2),q=s[2],re=s[3];for(const m of[...Y,re])m.colorSpace=Ke,m.anisotropy=4;const i=q.image,u=document.createElement("canvas");u.width=Math.min(1024,i.width),u.height=Math.round(u.width*i.height/i.width);const h=u.getContext("2d");h.imageSmoothingQuality="high",h.drawImage(i,0,0,u.width,u.height),q.image=u,q.colorSpace=Te,q.anisotropy=4,q.needsUpdate=!0}return await n,N=l,N}function Qt(e,t){const o=new se,a=(n,r,l,s=Float32Array)=>o.setAttribute(n,new S(s.from(r),l));if(a("position",e.positions,3),a("normal",e.normals,3),a("uv",e.uvs,2),a("skinIndex",e.joints,4,Uint16Array),a("skinWeight",e.weights,4),a("armRegion",e.armRegions,1),a("digit",e.digits,3),a("tone",e.tones,3),a("tattooUv",e.tattooUvs,2),a("tattooMask",e.tattooMasks,1),a("bruiseUv",e.bruiseUvs,2),a("bruiseMask",e.bruiseMasks,1),t){const n=o.attributes.position.array;for(let r=0;r<n.length;r++)n[r]+=e.lean[r]*1e-5}return o.setIndex(e.indices),o.computeBoundingBox(),o.computeBoundingSphere(),o}const De=`if(vBodyPosition.y>${Ye("vBodyPosition.x","vBodyPosition.z")}+.008)discard;`;function*Xt(e,t,o,a,{lean:n=!1,palms:r=null}={}){if(!N)return null;const{body:l,chest:s,head:i,arms:u,legs:h}=e.userData,m=N,p={body:l,chest:s,head:i};for(let c=0;c<u.length;c++){const d=u[c].side<0?"L":"R";u[c].hand.position.z=Be.z,u[c].hand.scale.fromArray(Be.scale);for(const g of["arm","elbow","hand"])p[d+"_"+g]=u[c][g];for(const g of["leg","knee","boot"])p[d+"_"+g]=h[c][g];u[c].fingers.forEach((g,_)=>{[g,...g.userData.links].forEach((ie,J)=>p[`${d}_finger${_}_${J}`]=ie)}),p[d+"_thumb"]=u[c].thumb,p[d+"_thumbIP"]=u[c].thumb.userData.ip;for(const{name:g,driver:_}of jt(u[c]))p[`${d}_${g}`]=_}const A=m.bones.map(c=>{const d=new Ze;return d.name="Milo skin "+c.name,p[c.name].add(d),d}),L=m.bones.map(({target:c})=>new X().makeTranslation(...c.map(d=>-d)));yield;const y=Qt(m,n);yield;const v=t.skin.clone();v.roughness=.56,v.envMapIntensity=.3,v.userData.bruiseStrength={value:0},v.userData.sleeveLine={value:9},v.tattooRightUpper=re,v.side=ze,v.shadowSide=Fe;const k={value:new Ie(r??13212294)};v.onBeforeCompile=c=>{c.uniforms.palmColour=k,c.uniforms.bruiseStrength=v.userData.bruiseStrength,c.uniforms.sleeveLine=v.userData.sleeveLine,c.uniforms.tattooAtom={value:Y?.[0]??null},c.uniforms.tattooCat={value:Y?.[1]??null},c.uniforms.tattooStrength={value:Y?.88:0},c.uniforms.tattooRightUpper={value:re},c.vertexShader=c.vertexShader.replace("#include <common>",`#include <common>
      uniform float sleeveLine;attribute float bruiseMask;attribute vec2 bruiseUv;attribute float armRegion;attribute vec2 tattooUv;attribute float tattooMask;attribute vec3 digit;attribute vec3 tone;
      varying float vBruiseMask;varying vec2 vBruiseUv;varying vec3 vBodyPosition;varying float vArmRegion;varying vec2 vTattooUv;varying float vTattooMask;varying vec3 vDigit;varying vec3 vTone;`).replace("#include <begin_vertex>",`#include <begin_vertex>
      vBruiseMask=bruiseMask;vBruiseUv=bruiseUv;vDigit=digit;vTone=tone;
      vBodyPosition=position;vArmRegion=armRegion;vTattooUv=tattooUv;vTattooMask=tattooMask;`).replace("#include <project_vertex>",`#include <project_vertex>
      float inSleeve=mix(step(sleeveLine,5.)*smoothstep(1.46,1.48,position.y)*1.7,smoothstep(sleeveLine-.004,sleeveLine+.010,position.y),step(.5,armRegion)); // (and the trunk's round the collar)
      if(inSleeve>0.){vec4 behind=projectionMatrix*vec4(mvPosition.xy,mvPosition.z-.012*inSleeve,1.);gl_Position.z=behind.z/behind.w*gl_Position.w;}`),c.fragmentShader=c.fragmentShader.replace("#include <common>",`#include <common>
      uniform float bruiseStrength;uniform vec3 palmColour;varying float vBruiseMask;varying vec2 vBruiseUv;uniform sampler2D tattooAtom;uniform sampler2D tattooCat;uniform sampler2D tattooRightUpper;uniform float tattooStrength;
      varying vec3 vBodyPosition;varying float vArmRegion;varying vec2 vTattooUv;varying float vTattooMask;varying vec3 vDigit;varying vec3 vTone;
      float skinRelief=0.,nail=0.;
      ${wt}${Xe}`).replace("#include <color_fragment>",`#include <color_fragment>
      ${De}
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
      vec2 plate=vec2(over/.74,(along-.905)/.082);
      float inside=1.-pow(pow(abs(plate.x),3.2)+pow(abs(plate.y),3.2),1./3.2);
      nail=smoothstep(-.02,.10,inside)*smoothstep(.10,.35,up)*step(.5,along);
      diffuseColor.rgb*=1.-.30*smoothstep(.16,.0,abs(inside))*smoothstep(.10,.35,up)*step(.5,along);
      diffuseColor.rgb=mix(diffuseColor.rgb,mix(diffuseColor.rgb*vec3(1.16,1.02,1.0),vec3(.62,.50,.43),smoothstep(.965,.985,along)*.7+.18),nail*.75);
      float fold=0.;for(int k=0;k<3;k++)fold+=smoothstep(.010+edge,.0,abs(along-.50-float(k-1)*.030))+smoothstep(.008+edge,.0,abs(along-.80-float(k-1)*.022));
      fold*=smoothstep(.15,.6,abs(up))*step(.05,along)*(1.-nail)*(1.-vTone.z);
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
      // Pigment below intact skin: no blood, cuts, displacement or wet gloss.
      diffuseColor.rgb=miloBruisedSkin(diffuseColor.rgb,vBruiseUv,vBruiseMask,
        bruiseStrength);
    `).replace("#include <roughnessmap_fragment>",`#include <roughnessmap_fragment>
      roughnessFactor=mix(roughnessFactor+.10*(middle-.5),.30,nail);roughnessFactor=mix(roughnessFactor,.95,sock);`).replace("#include <normal_fragment_maps>",`#include <normal_fragment_maps>
      {
        vec3 sx=dFdx(vViewPosition),sy=dFdy(vViewPosition),rx=cross(sy,normal),ry=cross(normal,sx);
        float det=dot(sx,rx)*faceDirection;vec3 slope=sign(det)*(dFdx(skinRelief)*rx+dFdy(skinRelief)*ry);
        normal=normalize(abs(det)*normal+clamp(slope,-abs(det)*.6,abs(det)*.6));
      }`),He(c)},v.customProgramCacheKey=()=>"crew-bare-body-v36";const f=new G(y,v);f.name="Continuous sample-based human body",f.castShadow=!0,f.receiveShadow=!0,f.frustumCulled=!1,l.add(f),f.raycast=function(c,d){this.userData.poseBoundsStale&&(this.boundingBox=null,this.boundingSphere=null,this.userData.poseBoundsStale=!1);const{geometry:g}=this,_=g.index;g.index=this.userData.wholeBody??_;try{G.prototype.raycast.call(this,c,d)}finally{g.index=_}},f.customDepthMaterial=new Je({depthPacking:et}),f.customDepthMaterial.onBeforeCompile=c=>{c.vertexShader=c.vertexShader.replace("#include <common>",`#include <common>
varying vec3 vBodyPosition;`).replace("#include <begin_vertex>",`#include <begin_vertex>
vBodyPosition=position;`),c.fragmentShader=c.fragmentShader.replace("#include <common>",`#include <common>
varying vec3 vBodyPosition;`).replace("#include <clipping_planes_fragment>",`#include <clipping_planes_fragment>
      ${De}
    `)},f.customDepthMaterial.customProgramCacheKey=()=>"milo-shirt-neckline-shadow-v1",f.bind(new Ue(A,L),new X),f.normalizeSkinWeights();for(const c of a)c.visible=!1;return e.userData.updateWristTwists=()=>{pt(e.userData),u.forEach(Ot)},e.userData.bodySkin=f,e.userData.bodySource=m.source,f}const oo=Object.freeze(Object.defineProperty({__proto__:null,attachMiloBodySteps:Xt,invalidateMiloSkinBounds:Nt,loadMiloBody:Wt,miloBackPrint:Et},Symbol.toStringTag,{value:"Module"}));export{ot as A,Wt as a,mt as b,Xt as c,to as d,gt as e,Jt as f,Zt as g,Et as h,Nt as i,Le as j,Gt as k,dt as l,ht as m,oo as n,Vt as p,Kt as t,eo as u};
