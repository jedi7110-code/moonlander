import{S as jt,n as qt,b as Lt,f as Ot,c as Et}from"./crew-skin-BXXl0Hre.js";import{h as x,Q as S,i as tt,v as pt,ae as E,b1 as et,j as Nt,a5 as At,$ as Dt,C as Rt,f as $t,q as Xt,b5 as Qt,S as Wt,aX as Ht,ak as yt,aH as Yt,aI as Gt,aY as Kt}from"./three-D1PBwLxI.js";const ft=Object.freeze({hyperextension:4,flexion:150,askew:5,turn:85,palmar:75,dorsal:70,sideways:30}),Vt={turn:62,palmar:48,dorsal:48,sideways:16,back:38,across:28,roll:62,raise:18,swing:.05},Zt={turn:80,palmar:70,dorsal:65,sideways:26,back:38,across:28,roll:62,raise:18,swing:.004},bt={wide:.19,deep:.17},y=180/Math.PI,ot=t=>Math.max(-1,Math.min(1,t)),H=t=>((t+180)%360+360)%360-180,w=(t,e)=>Math.max(0,t-e);function Y(t,e,o,a,s,n){n.turn=H(t*2*Math.atan2(o,s)*y-90);const l=-2*(e*o+s*a),r=-(1-2*(e*e+a*a)),c=-2*(o*a-s*e);return n.palmar=Math.atan2(c,-r)*y,n.sideways=Math.asin(ot(l))*y*t,n}function Tt({elbow:t,hand:e,side:o}){const a=t.quaternion,s=e.quaternion,n=Math.hypot(a.y,a.w)||1,l=(a.x*a.w-a.z*a.y)/n,r=(a.z*a.w+a.x*a.y)/n,c=Y(o,s.x,s.y,s.z,s.w,{flexion:H(-2*Math.atan2(l,n)*y),askew:2*Math.asin(ot(r))*y});return c.turn=H(c.turn+Ut(a,o)),c}const Ut=(t,e)=>e*2*Math.atan2(t.y,t.w)*y;function Le(t){const e=Tt(t),o=ft;return{elbow:Math.max(w(-e.flexion,o.hyperextension),w(e.flexion,o.flexion)),askew:w(Math.abs(e.askew),o.askew),turn:w(Math.abs(e.turn),o.turn),bend:Math.max(w(e.palmar,o.palmar),w(-e.palmar,o.dorsal)),sideways:w(Math.abs(e.sideways),o.sideways)}}const V=new x,st=new x,_=new x,it=new x,Jt=new S,$=new S,Z=new S,X=new S,lt=new S,ct=new S,te=new S(-Math.SQRT1_2,0,0,Math.SQRT1_2),ee=new x(0,0,1),oe=new x,wt=new x,ae=new x(0,-1,0),ne=new x(0,1,0),z={},L={},O={};function _t(t,e,o,a){const{arm:s,elbow:n,hand:l,side:r}=t;if(it.copy(l.position).applyQuaternion(n.quaternion).add(n.position),V.copy(it).applyQuaternion(s.quaternion).normalize(),!(V.lengthSq()>.5))return 0;st.copy(it).normalize().applyQuaternion(Jt.copy(n.quaternion).invert()),e?lt.copy(e.quaternion).invert():lt.identity();const c=f=>(X.setFromAxisAngle(st,-f/y).multiply(l.quaternion),Y(r,X.x,X.y,X.z,X.w,z),w(Math.abs(z.turn),o.turn)**2+w(z.palmar,o.palmar)**2+w(-z.palmar,o.dorsal)**2+1.6*w(Math.abs(z.sideways),o.sideways)**2),u=(f,i)=>{Z.copy(s.quaternion).premultiply($.setFromAxisAngle(V,f/y)).premultiply(lt),_.copy(n.position).normalize().applyQuaternion(Z),ct.setFromUnitVectors(ee,oe.set(0,-1,0).applyQuaternion(Z)).multiply(te).invert().multiply(Z),i.roll=Math.abs(H(2*Math.atan2(ct.y,ct.w)*y)),i.back=_.y<.2?Math.atan2(-_.z,Math.max(.05,-_.y))*y:0,i.across=Math.asin(ot(-_.x*r))*y,i.raise=Math.asin(ot(_.y))*y;const d=n.position.length();return i.ribs=100*Math.max(0,1-Math.hypot((jt.x+_.x*r*d)/bt.wide,_.z*d/bt.deep)),i};if(!a&&c(0)<1e-9)return 0;u(0,L);const p=a?o.back:Math.max(o.back,L.back),h=a?o.across:Math.max(o.across,L.across),m=a?o.roll:Math.max(o.roll,L.roll),C=Math.max(o.raise,L.raise),F=a?0:L.ribs,b=f=>{const i=c(f)+o.swing*f*f;return u(f,O),i+w(O.back,p)**2+w(O.across,h)**2+.5*w(O.roll,m)**2+w(O.raise,C)**2+4*w(O.ribs,F)**2};let v=0,k=b(0);for(const f of[-4,4])for(let i=f,d=k;Math.abs(i)<=160;i+=f){const g=b(i);if(g>=d)break;d=g,g<k&&(k=g,v=i)}for(let f=2.5;f>.02;f/=2)for(const i of[v-f,v+f]){const d=b(i);d<k&&(k=d,v=i)}return s.quaternion.premultiply($.setFromAxisAngle(V,v/y)),l.quaternion.premultiply($.setFromAxisAngle(st,-v/y)),v}const Oe=(t,e=null)=>_t(t,e,Vt,!0),re=(t,e=null)=>_t(t,e,Zt,!1);function se({elbow:t,hand:e,side:o},a=ft){const s=Tt({elbow:t,hand:e,side:o}),n=Math.max(-a.hyperextension,Math.min(a.flexion,s.flexion)),l=Math.max(-a.askew,Math.min(a.askew,s.askew)),r=Math.abs(n-s.flexion)+Math.abs(l-s.askew);if(r<1e-6)return 0;const{y:c,w:u}=t.quaternion,p=Math.hypot(c,u),h=n/y/2,m=l/y/2;return $.set(0,p?c/p:0,0,p?u/p:1),t.quaternion.set(-Math.cos(m)*Math.sin(h),0,Math.sin(m),Math.cos(m)*Math.cos(h)).premultiply($),r}function ie(t,e=ft){const{elbow:o,hand:a,side:s}=t,n=a.quaternion,l=o?Ut(o.quaternion,s):0,r=Y(s,n.x,n.y,n.z,n.w,z);r.turn=H(r.turn+l);const c=Math.max(-e.turn,Math.min(e.turn,r.turn)),u=Math.max(-e.dorsal,Math.min(e.palmar,r.palmar)),p=Math.max(-e.sideways,Math.min(e.sideways,r.sideways)),h=Math.abs(c-r.turn)+Math.abs(u-r.palmar)+Math.abs(p-r.sideways);return h<1e-6?0:(zt(n,s,c-l,u,p),h)}function zt(t,e,o,a,s){const n=a/y,l=s*e/y;return wt.set(Math.sin(l),-Math.cos(l)*Math.cos(n),Math.cos(l)*Math.sin(n)),t.setFromAxisAngle(ne,e*(o+90)/y).multiply($.setFromUnitVectors(wt,ae))}function Ee(t,e,o,a,s){const n=Y(e,o.x,o.y,o.z,o.w,z),{turn:l,palmar:r,sideways:c}=n,u=Y(e,a.x,a.y,a.z,a.w,z),p=(h,m)=>h+(m-h)*s;return zt(t,e,p(l,u.turn),p(r,u.palmar),p(c,u.sideways))}const le=t=>{t.settled=[t.arm,t.elbow,t.hand].map(e=>e.quaternion.clone())};function ce({arms:t,chest:e}){for(const o of t){if(o.settled&&[o.arm,o.elbow,o.hand].every((s,n)=>s.quaternion.equals(o.settled[n])))continue;const a=se(o);re(o,e),o.forced=a+ie(o),le(o)}}const ue=`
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
`;function me(t){if(t?.condition?.kind==="injury"){const e=t.treatment;return e?.kind==="injury"?1-.35*tt.smoothstep(e.elapsed/e.duration,0,1):1}return .65*tt.smoothstep((t?.bandageTime??0)/180,0,1)}function Ne(t,e){const o=me(e);t.userData.bruiseStrength=o;const a=t.userData.bodySkin?.material.userData.bruiseStrength;a&&(a.value=o)}const{clamp:ut,smoothstep:q}=tt,he={tee:["forward","aside"],jacket:["forward","aside"],trousers:["hip","knee"]};let Q=null;function pe(t){const e=new DataView(t);if(e.getUint32(0,!0)!==1213484099)throw new Error("Not a clothes file");const o=e.getUint32(4,!0),a=JSON.parse(new TextDecoder().decode(new Uint8Array(t,8,o))),s={};for(const{name:n,bones:l,poses:r,count:c,triangles:u,bytes:p}of a){let h=8+o+p;const m=(P,A,M)=>{const D=new P(t,h,A);return h+=Math.ceil(D.byteLength/4)*4,M?Float32Array.from(D,U=>U*M):D},C=m(Uint16Array,u*3),F=m(Uint8Array,c*4),b=m(Uint8Array,c*4,1/255),v=m(Int16Array,c*3,1/16e3),k=m(Uint8Array,c,1/4e3),f=m(Uint8Array,c),i=m(Uint8Array,c,1/255),d=m(Int16Array,c*2,1/16e3),g=m(Uint8Array,c,1/4e3),T=m(Int16Array,c*3,1/16e3),nt=m(Int8Array,c*3,1/127),G=r.map(()=>({position:m(Int16Array,c*3,1/16e3),normal:m(Int8Array,c*3,1/63)})),I=new pt,B=(P,A,M)=>I.setAttribute(P,new E(A,M));B("position",T,3),B("normal",nt,3),B("pattern",v,3),B("rim",k,1),B("part",Float32Array.from(f),1),B("region",i,1),B("cut",d,2),B("seam",g,1),B("skinWeight",b,4),I.setIndex(new E(C,1));const rt={position:[],normal:[]},dt=[],vt=(P,A)=>{const M=Float32Array.from(P.position),D=Float32Array.from(P.normal);for(let U=0;U<c;U++){const gt=A(v[U*3],v[U*3+1]);for(let K=0;K<3;K++)M[U*3+K]*=gt,D[U*3+K]*=gt}rt.position.push(new E(M,3)),rt.normal.push(new E(D,3))};for(const P of he[n])for(const A of[-1,1])dt.push({kind:P,side:A}),n==="trousers"?vt(G[0],(M,D)=>q(M*A,-.03,.03)*(P==="knee"?1-q(D,.66,.78):q(D,.66,.78))):vt(G[r.indexOf(P)],M=>q(M*A,-.05,.05));I.morphAttributes=rt,I.morphTargetsRelative=!0,I.computeBoundingBox(),I.computeBoundingSphere(),s[n]={geometry:I,joints:F,bones:l,share:dt}}return s}async function fe(t="/obs/assets/obs/milo/clothes.bin"){if(Q)return Q;try{const e=await fetch(t);if(!e.ok)throw Object.assign(new Error("The clothes could not be loaded"),{status:e.status});return Q=pe(await e.arrayBuffer())}catch(e){throw Object.assign(e,{assetName:"clothes.bin"})}}const de=`
attribute vec3 pattern;attribute float rim;attribute float part;attribute float region;attribute vec2 cut;attribute float seam;
varying vec3 vPattern;varying float vRim;varying float vPart;varying float vRegion;varying vec2 vCut;varying float vSeam;
`,ve=`
varying vec3 vPattern;varying float vRim;varying float vPart;varying float vRegion;varying vec2 vCut;varying float vSeam;
uniform vec3 clothColor;uniform sampler2D clothMap;
uniform sampler2D backPrint;uniform float backPrintStrength;uniform sampler2D print;
float isPart(float n){return 1.-step(.5,abs(vPart-n));}
float seamLine(float d,float w){float e=max(fwidth(d),.0004);return 1.-smoothstep(w,w+e,abs(d));}
// The clothes are cut from flat pieces: threads and prints run straight on each of them.
float threadsOf(vec2 s){return dot(texture2D(clothMap,vCut*s).rgb,vec3(.2126,.7152,.0722));}
`,ge=`
  // Inside a sleeve or a leg little light arrives.
  float within=max(isPart(1.),gl_FrontFacing?0.:1.);
  cloth*=1.-.52*within;
  diffuseColor.rgb=cloth;
`;function mt(t,{color:e,map:o,key:a,body:s,uniforms:n={},under:l=null}){const r=new Nt({color:16777215,roughness:.96,metalness:0,side:At});return r.shadowSide=Dt,r.name=t,r.userData.clothColor=new Rt(e),r.clothPrint=n.backPrint?.value??n.print?.value??null,r.onBeforeCompile=c=>{Object.assign(c.uniforms,{clothColor:{value:r.userData.clothColor},clothMap:{value:o}},n),c.vertexShader=de+c.vertexShader.replace("#include <begin_vertex>",`#include <begin_vertex>
vPattern=pattern;vRim=rim;vPart=part;vRegion=region;vCut=cut;vSeam=seam;`).replace("#include <project_vertex>",l?`#include <project_vertex>
      {vec4 behind=projectionMatrix*vec4(mvPosition.xy,mvPosition.z-(${l}),1.);gl_Position.z=behind.z/behind.w*gl_Position.w;}`:"#include <project_vertex>"),c.fragmentShader=c.fragmentShader.replace("#include <common>",`#include <common>
`+ve).replace("#include <color_fragment>",`#include <color_fragment>
{${s}${ge}}`)},r.customProgramCacheKey=()=>"cabin-clothes-"+a+(l?"-under":"")+"-v2",r}const ye=`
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
`,be=`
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
`,we=`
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
`,xe=new S,R=new x;function ke(t,{chest:e,arms:o,legs:a}){const s=t.morphTargetInfluences;t.userData.share.forEach(({kind:n,side:l},r)=>{if(n==="hip"||n==="knee"){const m=a.find(C=>C.side===l);n==="knee"?s[r]=ut(2*Math.atan2(m.knee.quaternion.x,m.knee.quaternion.w)/1.606,0,1.05)**2:(R.set(0,-1,0).applyQuaternion(m.leg.quaternion),s[r]=ut(Math.atan2(R.z,-R.y)/1.571,0,1.15));return}const c=o.find(m=>m.side===l);R.set(0,-1,0).applyQuaternion(xe.copy(e.quaternion).invert().multiply(c.arm.quaternion));const u=Math.acos(ut(-R.y,-1,1)),p=Math.hypot(R.x,R.z)||1,h=Math.max(0,n==="forward"?R.z:R.x*l)/p;s[r]=Math.min(1,u/1.5)*h*h})}function Ft(t,e){const o=[];for(let a=0;a<t.length;a+=3)e(t[a])&&e(t[a+1])&&e(t[a+2])||o.push(t[a],t[a+1],t[a+2]);return o}function Me(t,{sleeve:e,rides:o,room:a}){const{position:s,normal:n,armRegion:l}=t.geometry.attributes;for(let r=0;r<s.count;r++){const c=l.getX(r)>.3?a*(.35*q(s.getY(r),e-.014,e+.004)+.65*q(s.getY(r),e,e+.04)):0;c&&s.setXYZ(r,s.getX(r)-n.getX(r)*c,s.getY(r)-n.getY(r)*c,s.getZ(r)-n.getZ(r)*c)}t.material.userData.sleeveLine&&(t.material.userData.sleeveLine.value=e),t.userData.wholeBody=t.geometry.index,t.geometry.setIndex(Ft(t.geometry.index.array,r=>{const c=s.getX(r),u=s.getY(r),p=l.getX(r);if(p>.3)return u>e+.022+(o-.022)*q(p,.7,.97);const h=s.getZ(r);return u>.21&&(Math.hypot(c,h+.009)>.16||u<qt(c,h)-.005)}))}function Se({pattern:t,part:e,region:o},a){return s=>{const n=Math.abs(t.getX(s)),l=t.getY(s),r=t.getZ(s),c=e.getX(s);return a!=="tee"?c>=3&&l>.88&&(r<.02||n>.115):o.getX(s)>.45?l>1.245:r<-.045||n>.125||(l<1.47?r<.02:l>1.51&&Math.hypot(n,r+.037)>.118)}}function $e(t,{map:e,trousers:o,shirt:a=11251372,backPrint:s=null,openShirt:n=null}){const l=t.userData.bodySkin;if(!Q||!l)return;const{bones:r}=l.skeleton,c=t.userData.clothes={},u={tee:()=>mt("T-shirt",{color:a,map:e,key:"tee",body:ye,under:n&&".022",uniforms:{backPrint:{value:s},backPrintStrength:{value:s?1:0}}}),trousers:()=>mt("Cargo trousers",{color:o,map:e,key:"trousers",body:be,under:n&&".022*smoothstep(.80,.90,pattern.y)+.024*(1.-smoothstep(-.05,.0,pattern.z))*smoothstep(.84,.92,pattern.y)"}),jacket:n&&(()=>mt("Open shirt",{color:16777215,map:e,key:"open-shirt",body:we,uniforms:{print:{value:n}}}))};for(const[p,{geometry:h,joints:m,bones:C,share:F}]of Object.entries(Q)){if(!u[p])continue;const b=new pt;Object.assign(b.attributes,h.attributes),b.index=h.index,b.morphAttributes=h.morphAttributes,b.morphTargetsRelative=!0,b.boundingBox=h.boundingBox,b.boundingSphere=h.boundingSphere;const v=C.map(d=>r.findIndex(g=>g.name===d));b.setAttribute("skinIndex",new E(Uint16Array.from(m,d=>v[d]),4));let k=h.index.array;const{pattern:f}=h.attributes;n&&p!=="jacket"&&(k=Ft(k,Se(h.attributes,p))),b.setIndex([...k]);const i=new et(b,u[p]());i.name={tee:"Worn T-shirt",trousers:"Worn cargo trousers",jacket:"Worn open shirt"}[p],i.bind(l.skeleton,l.bindMatrix),i.castShadow=i.receiveShadow=!0,i.frustumCulled=!1,i.userData.share=F,i.raycast=()=>{},i.updateMatrixWorld=function(d){ke(this,t.userData),et.prototype.updateMatrixWorld.call(this,d)},l.parent.add(i),c[p]=i}Me(l,n?{sleeve:1.245,rides:.095,room:.015}:{sleeve:1.302,rides:.075,room:.02})}const It=Object.freeze([{name:"fore1",y:1.05,turn:.25,fold:0,middle:[.0107,-.0287]},{name:"fore2",y:1,turn:.5,fold:0,middle:[.0118,-.016]},{name:"wrist1",y:.95,turn:.75,fold:0,middle:[.0107,-.0047]},{name:"wrist2",y:.915,turn:.9,fold:.5,middle:[.0115,-.0012]}]),xt=1.178,Pe=.904,kt=[.012,0],Mt=Object.freeze({z:-.025,scale:Object.freeze([1.16,1.05,1.08])}),Ce=t=>Math.min(1,(xt-t)/(xt-Pe)),Be=new Map(It.map(t=>[t.name,{...t,along:Ce(t.y)}]));function Ae(t){return t.forearm=It.map(({name:e})=>{const o=new $t,{turn:a,fold:s,along:n,middle:[l,r]}=Be.get(e);return t.elbow.add(o),{name:e,driver:o,turn:a,fold:s,along:n,middle:new x(t.side*l,0,r)}})}const J=new S,St=new S,De=new S,Pt=new x(0,1,0),Re=new x,ht=new x,Ct=new x;function Te({forearm:t,hand:e,side:o}){const a=e.quaternion;J.set(0,a.y,0,a.w).normalize();const s=o*Math.PI/2,n=s+tt.euclideanModulo(2*Math.atan2(J.y,J.w)-s+Math.PI,Math.PI*2)-Math.PI;St.copy(a).multiply(J.invert()),ht.set(o*kt[0],0,kt[1]),Ct.copy(ht).applyAxisAngle(Pt,n).sub(ht);for(const{driver:l,turn:r,fold:c,along:u,middle:p}of t)l.position.copy(e.position),l.position.z*=u,l.scale.set(1,1,1).lerp(e.scale,c),l.quaternion.identity().slerp(St,c).multiply(De.setFromAxisAngle(Pt,n*r)),l.position.add(p).sub(Re.copy(p).applyQuaternion(l.quaternion)).addScaledVector(Ct,u)}let N=null,W=null,at=null,j=null;const Ue=()=>j;function _e(t){t&&(t.userData.poseBoundsStale=!0)}async function ze(t="/obs/assets/obs/milo/body.json"){if(N)return N;const e="/obs/",o=typeof document<"u"?new Xt:null,a=o?Promise.all(["tattoo-cosmo-atomic-bold.webp","tattoo-cat-red.webp","tshirt-back-print.webp","tattoo-right-upper.webp"].map(r=>o.loadAsync(`${e}assets/obs/milo/${r}`))):null,s=o?fe():null;a?.catch(()=>{}),s?.catch(()=>{});const n=await fetch(t);if(!n.ok)throw Object.assign(new Error("Milo body could not be loaded"),{assetName:t.split("/").at(-1),status:n.status});const l=await n.json();if(a){const r=await a;W=r.slice(0,2),j=r[2],at=r[3];for(const h of[...W,at])h.colorSpace=Qt,h.anisotropy=4;const c=j.image,u=document.createElement("canvas");u.width=Math.min(1024,c.width),u.height=Math.round(u.width*c.height/c.width);const p=u.getContext("2d");p.imageSmoothingQuality="high",p.drawImage(c,0,0,u.width,u.height),j.image=u,j.colorSpace=Wt,j.anisotropy=4,j.needsUpdate=!0}return await s,N=l,N}function Fe(t,e){const o=new pt,a=(s,n,l,r=Float32Array)=>o.setAttribute(s,new E(r.from(n),l));if(a("position",t.positions,3),a("normal",t.normals,3),a("uv",t.uvs,2),a("skinIndex",t.joints,4,Uint16Array),a("skinWeight",t.weights,4),a("armRegion",t.armRegions,1),a("digit",t.digits,3),a("tone",t.tones,3),a("tattooUv",t.tattooUvs,2),a("tattooMask",t.tattooMasks,1),a("bruiseUv",t.bruiseUvs,2),a("bruiseMask",t.bruiseMasks,1),e){const s=o.attributes.position.array;for(let n=0;n<s.length;n++)s[n]+=t.lean[n]*1e-5}return o.setIndex(t.indices),o.computeBoundingBox(),o.computeBoundingSphere(),o}const Bt=`if(vBodyPosition.y>${Et("vBodyPosition.x","vBodyPosition.z")}+.008)discard;`;function*Ie(t,e,o,a,{lean:s=!1,palms:n=null}={}){if(!N)return null;const{body:l,chest:r,head:c,arms:u,legs:p}=t.userData,h=N,m={body:l,chest:r,head:c};for(let i=0;i<u.length;i++){const d=u[i].side<0?"L":"R";u[i].hand.position.z=Mt.z,u[i].hand.scale.fromArray(Mt.scale);for(const g of["arm","elbow","hand"])m[d+"_"+g]=u[i][g];for(const g of["leg","knee","boot"])m[d+"_"+g]=p[i][g];u[i].fingers.forEach((g,T)=>{[g,...g.userData.links].forEach((nt,G)=>m[`${d}_finger${T}_${G}`]=nt)}),m[d+"_thumb"]=u[i].thumb,m[d+"_thumbIP"]=u[i].thumb.userData.ip;for(const{name:g,driver:T}of Ae(u[i]))m[`${d}_${g}`]=T}const C=h.bones.map(i=>{const d=new Ht;return d.name="Milo skin "+i.name,m[i.name].add(d),d}),F=h.bones.map(({target:i})=>new yt().makeTranslation(...i.map(d=>-d)));yield;const b=Fe(h,s);yield;const v=e.skin.clone();v.roughness=.56,v.envMapIntensity=.3,v.userData.bruiseStrength={value:0},v.userData.sleeveLine={value:9},v.tattooRightUpper=at,v.side=At,v.shadowSide=Dt;const k={value:new Rt(n??13212294)};v.onBeforeCompile=i=>{i.uniforms.palmColour=k,i.uniforms.bruiseStrength=v.userData.bruiseStrength,i.uniforms.sleeveLine=v.userData.sleeveLine,i.uniforms.tattooAtom={value:W?.[0]??null},i.uniforms.tattooCat={value:W?.[1]??null},i.uniforms.tattooStrength={value:W?.88:0},i.uniforms.tattooRightUpper={value:at},i.vertexShader=i.vertexShader.replace("#include <common>",`#include <common>
      uniform float sleeveLine;attribute float bruiseMask;attribute vec2 bruiseUv;attribute float armRegion;attribute vec2 tattooUv;attribute float tattooMask;attribute vec3 digit;attribute vec3 tone;
      varying float vBruiseMask;varying vec2 vBruiseUv;varying vec3 vBodyPosition;varying float vArmRegion;varying vec2 vTattooUv;varying float vTattooMask;varying vec3 vDigit;varying vec3 vTone;`).replace("#include <begin_vertex>",`#include <begin_vertex>
      vBruiseMask=bruiseMask;vBruiseUv=bruiseUv;vDigit=digit;vTone=tone;
      vBodyPosition=position;vArmRegion=armRegion;vTattooUv=tattooUv;vTattooMask=tattooMask;`).replace("#include <project_vertex>",`#include <project_vertex>
      float inSleeve=mix(step(sleeveLine,5.)*smoothstep(1.46,1.48,position.y)*1.7,smoothstep(sleeveLine-.004,sleeveLine+.010,position.y),step(.5,armRegion)); // (and the trunk's round the collar)
      if(inSleeve>0.){vec4 behind=projectionMatrix*vec4(mvPosition.xy,mvPosition.z-.012*inSleeve,1.);gl_Position.z=behind.z/behind.w*gl_Position.w;}`),i.fragmentShader=i.fragmentShader.replace("#include <common>",`#include <common>
      uniform float bruiseStrength;uniform vec3 palmColour;varying float vBruiseMask;varying vec2 vBruiseUv;uniform sampler2D tattooAtom;uniform sampler2D tattooCat;uniform sampler2D tattooRightUpper;uniform float tattooStrength;
      varying vec3 vBodyPosition;varying float vArmRegion;varying vec2 vTattooUv;varying float vTattooMask;varying vec3 vDigit;varying vec3 vTone;
      float skinRelief=0.,nail=0.;
      ${ue}${Lt}`).replace("#include <color_fragment>",`#include <color_fragment>
      ${Bt}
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
      }`),Ot(i)},v.customProgramCacheKey=()=>"crew-bare-body-v36";const f=new et(b,v);f.name="Continuous sample-based human body",f.castShadow=!0,f.receiveShadow=!0,f.frustumCulled=!1,l.add(f),f.raycast=function(i,d){this.userData.poseBoundsStale&&(this.boundingBox=null,this.boundingSphere=null,this.userData.poseBoundsStale=!1);const{geometry:g}=this,T=g.index;g.index=this.userData.wholeBody??T;try{et.prototype.raycast.call(this,i,d)}finally{g.index=T}},f.customDepthMaterial=new Yt({depthPacking:Gt}),f.customDepthMaterial.onBeforeCompile=i=>{i.vertexShader=i.vertexShader.replace("#include <common>",`#include <common>
varying vec3 vBodyPosition;`).replace("#include <begin_vertex>",`#include <begin_vertex>
vBodyPosition=position;`),i.fragmentShader=i.fragmentShader.replace("#include <common>",`#include <common>
varying vec3 vBodyPosition;`).replace("#include <clipping_planes_fragment>",`#include <clipping_planes_fragment>
      ${Bt}
    `)},f.customDepthMaterial.customProgramCacheKey=()=>"milo-shirt-neckline-shadow-v1",f.bind(new Kt(C,F),new yt),f.normalizeSkinWeights();for(const i of a)i.visible=!1;return t.userData.updateWristTwists=()=>{ce(t.userData),u.forEach(Te)},t.userData.bodySkin=f,t.userData.bodySource=h.source,f}const Xe=Object.freeze(Object.defineProperty({__proto__:null,attachMiloBodySteps:Ie,invalidateMiloSkinBounds:_e,loadMiloBody:ze,miloBackPrint:Ue},Symbol.toStringTag,{value:"Module"}));export{Zt as A,ie as a,Ie as b,Ue as c,$e as d,Tt as e,Le as f,Xe as g,_e as i,ze as l,le as m,Oe as p,Ee as t,Ne as u};
