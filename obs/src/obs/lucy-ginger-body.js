// Lucy's body, coat, eyes and whiskers (studies/lucy-ginger). lucy-ginger.js puts it into the cabin.
import * as THREE from 'three';

const TYPES={float32:Float32Array,uint8:Uint8Array,uint32:Uint32Array};
export function readBody(buffer){
  const size=new DataView(buffer).getUint32(0,true),head=JSON.parse(new TextDecoder().decode(new Uint8Array(buffer,4,size))),from=4+size,g=new THREE.BufferGeometry();
  for(const [name,{at,type,size:n,count}] of Object.entries(head.arrays)){
    const a=new TYPES[type](buffer.slice(from+at,from+at+n*count*TYPES[type].BYTES_PER_ELEMENT));
    if(name==='index')g.setIndex(new THREE.BufferAttribute(a,1));else g.setAttribute(name,new THREE.BufferAttribute(a,n,type==='uint8'&&name!=='skinIndex'));
  }
  g.computeBoundingSphere();
  return {geometry:g,facts:head};
}
export async function loadGingerLucy({body,coat,anisotropy=8}){
  const [buffer,map]=await Promise.all([fetch(body).then(r=>{if(!r.ok)throw new Error('body '+r.status);return r.arrayBuffer();}),new THREE.TextureLoader().loadAsync(coat)]);
  map.colorSpace=THREE.SRGBColorSpace;map.flipY=false;map.anisotropy=anisotropy;
  return {...readBody(buffer),map,strands:strandMap(anisotropy)};
}

// A tile of hair tips. Red: how tall the hair here is. Green: its own shade.
export function strandMap(anisotropy,size=512,count=6200){
  const height=new Float32Array(size*size),tone=new Float32Array(size*size);
  let seed=7;const random=()=>{seed=seed*1664525+1013904223>>>0;return seed/4294967296;};
  for(let i=0;i<count;i++){
    const x=random()*size,y=random()*size,r=2.4+1.8*random(),top=.30+.70*Math.pow(random(),.6),shade=random();
    for(let j=Math.floor(y-r);j<=y+r;j++)for(let k=Math.floor(x-r);k<=x+r;k++){
      const d=Math.hypot(k-x,j-y)/r;if(d>=1)continue;
      const at=(j+size)%size*size+(k+size)%size,h=top*(1-Math.pow(d,1.6));
      if(h>height[at]){height[at]=h;tone[at]=shade;}
    }
  }
  const data=new Uint8Array(size*size*4);
  for(let i=0;i<height.length;i++){data[i*4]=height[i]*255;data[i*4+1]=tone[i]*255;data[i*4+3]=255;}
  const t=new THREE.DataTexture(data,size,size);
  t.wrapS=t.wrapT=THREE.RepeatWrapping;t.magFilter=THREE.LinearFilter;t.minFilter=THREE.LinearMipmapLinearFilter;t.generateMipmaps=true;t.anisotropy=anisotropy;t.needsUpdate=true;
  return t;
}

// Hair shows next to no gloss, so its layers skip every lamp's highlight and the mirror of the room (as today's fur does):
// under the ship's many lamps that is most of their cost.
const MATT={
  lamps:THREE.ShaderChunk.lights_physical_pars_fragment.replace(/reflectedLight\.directSpecular \+= irradiance \* BRDF_GGX\w*\([^;]*;/,''),
  room:THREE.ShaderChunk.lights_fragment_maps.replace(/radiance \+= getIBLRadiance\([^;]*;/g,''),
};
const LIGHT_NET=12;                                           // up to so many layers she is small enough for the lighter net
const TILE=.034;                                             // metres of skin under one tile of strands
function furMaterial(asset,shell,{layers,breath,coatLight,bounce,tone:coatTone,planes}){
  const m=new THREE.MeshStandardMaterial({name:shell?'Ginger fur':'Ginger skin',map:asset.map,roughness:shell?.82:.66,metalness:0,envMapIntensity:.30,clippingPlanes:planes,clipShadows:!!planes});
  m.alphaToCoverage=shell;m.userData.cabinCoat=true;        // the ship's fixed lamps, too, go by coatLight (startup-lighting.js)
  if(shell)Object.assign(m,{blending:THREE.CustomBlending,blendEquation:THREE.AddEquation,blendSrc:THREE.OneFactor,blendDst:THREE.ZeroFactor,blendSrcAlpha:THREE.ZeroFactor,blendDstAlpha:THREE.OneFactor});
  m.onBeforeCompile=s=>{
    Object.assign(s.uniforms,{strands:{value:asset.strands},layers,breath,coatLight,bounce,coatTone,loft:{value:asset.facts.loft},tile:{value:asset.facts.metresPerHairUv/TILE}});
    s.vertexShader=s.vertexShader.replace('#include <common>',`#include <common>
      attribute vec3 coat;attribute vec3 comb;
      uniform float layers,loft,breath;varying vec2 vHair;varying vec3 vCoat,vLie;varying float vHeight;`)
      .replace('#include <begin_vertex>',`#include <begin_vertex>
      vHair=uv1;vCoat=coat;vHeight=0.0;vec3 lie=comb;
      transformed+=normal*breath*smoothstep(-.15,-.07,position.z)*smoothstep(.08,.01,position.z)*smoothstep(.10,.14,position.y);
      #ifdef USE_SKINNING
      lie=(skinMatrix*vec4(lie,0.0)).xyz;
      #endif
      vLie=normalize(normalMatrix*lie);
      ${shell?`vHeight=1.0-float(gl_InstanceID)/layers;                 // outermost first: what it hides is never shaded
      transformed+=coat.r*loft*(normal*(.58*vHeight+.06)+comb*(.86*pow(vHeight,1.8)));`:''}`);
    s.fragmentShader=s.fragmentShader.replace('#include <common>',`#include <common>
      uniform sampler2D strands;uniform float tile,layers,coatLight;uniform vec2 coatTone;uniform vec3 bounce;varying vec2 vHair;varying vec3 vCoat,vLie;varying float vHeight;`)
      .replace('#include <map_fragment>',`#include <map_fragment>
      float furry=smoothstep(.02,.08,vCoat.r)*(1.0-vCoat.b);
      ${shell?`
      if(vCoat.r<.02)discard;
      vec2 at=vHair*tile;vec4 hair=texture2D(strands,at);
      float far=smoothstep(.5,1.9,log2(max(length(dFdx(at)),length(dFdy(at)))*512.0*.5+1e-5));
      float wide=max(fwidth(hair.r),.05);
      float cover=smoothstep(vHeight-wide*.5,vHeight+wide*.5,hair.r+.02);
      cover=mix(cover,1.0-smoothstep(.40,1.05,vHeight),far);
      if(cover<.12)discard;
      diffuseColor.a=cover;
      float tone=mix(hair.g,.5,far)-.5;
      diffuseColor.rgb*=(1.0+.56*tone)*mix(mix(.50,.74,smoothstep(.12,.5,diffuseColor.b*1.6)),1.10,pow(vHeight,.8));`
      :'diffuseColor.rgb*=mix(1.0,.66,furry);'}
      // The ship's picture deepens colours: ginger gives up some of its own, and black is lifted until its hair shows.
      float shade=dot(diffuseColor.rgb,vec3(.2126,.7152,.0722));
      float ginger=smoothstep(.25,.60,1.0-diffuseColor.b/max(diffuseColor.r,1e-4))*smoothstep(.015,.06,shade);
      diffuseColor.rgb=mix(diffuseColor.rgb,mix(vec3(shade),diffuseColor.rgb,coatTone.x),ginger);
      diffuseColor.rgb+=coatTone.y*vec3(1.0,.86,.74)*(1.0-smoothstep(.01,.07,shade));
      diffuseColor.rgb*=mix(.34,1.0,vCoat.g);`)
      .replace('#include <opaque_fragment>',`
      outgoingLight-=(reflectedLight.directSpecular+reflectedLight.indirectSpecular)*.86*furry;
      vec3 eyeWay=normalize(vViewPosition);float facing=saturate(dot(eyeWay,normal));
      // A soft band of light across the lie of the hair, and paler tips where the coat turns away.
      float across=sqrt(max(0.0,1.0-pow(dot(normalize(vLie),normalize(eyeWay+vec3(.25,.75,.35))),2.0)));
      outgoingLight*=(1.0+furry*(.34*pow(1.0-facing,3.0)+.16*pow(across,14.0)))*coatLight;
      // Light thrown back by the floor: the ship's lamps have none, and a white chin would turn black.
      float beneath=.5-.5*inverseTransformDirection(normal,viewMatrix).y;outgoingLight+=diffuseColor.rgb*bounce*beneath*beneath;
      ${shell?'gl_FragColor=vec4(outgoingLight,diffuseColor.a);':'#include <opaque_fragment>'}`);
    if(shell)s.fragmentShader=s.fragmentShader.replace('#define OPAQUE','').replace('#include <lights_physical_pars_fragment>',MATT.lamps).replace('#include <lights_fragment_maps>',MATT.room);
  };
  m.customProgramCacheKey=()=>'ginger-fur-'+shell;
  return m;
}

// What comes back from the mirror behind her retina. A lamp that shines in through the slit lights a patch at the back of
// the ball, wide and soft; whoever looks in through the slit sees the part of the back that lies behind it. So the green
// is there when lamp and eye stand on nearly the same side of her, sits off-centre in the slit, and goes as she turns away.
// DEEP: how far behind the slit the back lies, in radii of the ball; WIDE: how wide the patch is; GLOW: how bright.
const SHINE={deep:1.0,wide:.50,glow:.30};
const TAPETUM=`
      #ifdef TAPETUM
      varying mat3 vBall;
      vec3 tapetum(IncidentLight lamp,vec2 q,vec2 seen){
        vec3 l=normalize(lamp.direction*vBall),fall=refract(-l,vec3(0.0,0.0,1.0),1.0/1.33);
        vec2 off=q+${SHINE.deep.toFixed(3)}*(seen-fall.xy/max(.25,-fall.z));
        float lit=exp(-dot(off,off)/${(SHINE.wide**2).toFixed(4)})*smoothstep(.30,.72,l.z);
        return lamp.color*lit*mix(vec3(.02,.50,.26),vec3(.42,1.0,.16),lit);
      }
      #endif`;
function eyeMaterial(planes,slit,eyeshine){
  const m=new THREE.MeshPhysicalMaterial({name:'Ginger eye',roughness:.32,clearcoat:.7,clearcoatRoughness:.03,envMapIntensity:.35,clippingPlanes:planes});
  if(eyeshine)m.defines.TAPETUM='';
  m.onBeforeCompile=s=>{
    s.uniforms.slit=slit;
    s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 vEye,vLook;\n#ifdef TAPETUM\nvarying mat3 vBall;\n#endif')
      .replace('#include <begin_vertex>','#include <begin_vertex>\nvEye=position;vLook=(inverse(modelMatrix)*vec4(cameraPosition,1.0)).xyz-position;\n#ifdef TAPETUM\nvBall=mat3(modelViewMatrix);\n#endif');
    s.fragmentShader=s.fragmentShader.replace('#include <lights_pars_begin>','#include <lights_pars_begin>'+TAPETUM).replace('#include <lights_fragment_end>',`#include <lights_fragment_end>
      #ifdef TAPETUM
      {
        vec2 seen=ray.xy/max(.25,-ray.z);vec3 back=vec3(0.0);IncidentLight lamp;
        #if NUM_SPOT_LIGHTS>0
        for(int i=0;i<NUM_SPOT_LIGHTS;i++){getSpotLightInfo(spotLights[i],geometryPosition,lamp);back+=tapetum(lamp,q,seen);}
        #endif
        #if NUM_POINT_LIGHTS>0
        for(int i=0;i<NUM_POINT_LIGHTS;i++){getPointLightInfo(pointLights[i],geometryPosition,lamp);back+=tapetum(lamp,q,seen);}
        #endif
        #if NUM_DIR_LIGHTS>0
        for(int i=0;i<NUM_DIR_LIGHTS;i++){getDirectionalLightInfo(directionalLights[i],lamp);back+=tapetum(lamp,q,seen);}
        #endif
        // Seen from the side there is no way in; and the lid shades it as it shades the ball.
        totalEmissiveRadiance+=${SHINE.glow.toFixed(3)}*back*hole*(1.0-.7*smoothstep(.35,1.05,length(q/vec2(max(open,.02),.53))))*smoothstep(.40,.75,-ray.z)*mix(1.0,.34,smoothstep(.05,.52,e.y));
      }
      #endif`).replace('#include <common>',`#include <common>
      uniform float slit;varying vec3 vEye,vLook;
      float speck(float a){return fract(sin(a*91.7)*4375.5);}
      float fibre(float a,float n){float x=a*n,i=floor(x);return mix(speck(mod(i,n*6.2832)),speck(mod(i+1.0,n*6.2832)),smoothstep(0.0,1.0,fract(x)));}`)
      .replace('#include <map_fragment>',`
      vec3 e=normalize(vEye),ray=refract(-normalize(vLook),e,1.0/1.33);
      vec3 hit=e+ray*max(0.0,(e.z-.74)/max(.15,-ray.z));
      vec2 q=mix(e.xy*1.12,hit.xy,smoothstep(.45,.80,-ray.z)*smoothstep(.40,.60,e.z));
      float r=length(q),a=atan(q.y,q.x)+3.1416,lines=.55*fibre(a,16.0)+.45*fibre(a,41.0);
      vec3 iris=mix(vec3(.27,.215,.045),vec3(.185,.225,.070),smoothstep(.22,.58,r));
      iris*=.62+.48*lines;
      iris*=mix(1.0,.12,smoothstep(.66,.80,length(e.xy)));
      float open=slit*sqrt(max(0.0,1.0-pow(q.y/.52,2.0)));
      float hole=(1.0-smoothstep(open-.020,open+.020,abs(q.x)))*step(abs(q.y),.53);
      iris=mix(iris,vec3(.004),hole);
      // The upper lid and its hair shade the ball.
      iris*=mix(1.0,.34,smoothstep(.05,.52,e.y));
      diffuseColor.rgb=iris;`);
  };
  return m;
}

function hairs(curves,radius,steps=12){
  const position=[],normal=[],index=[],up=new THREE.Vector3(.13,.97,.2),t=new THREE.Vector3(),a=new THREE.Vector3(),b=new THREE.Vector3(),n=new THREE.Vector3();
  for(const {curve,thick=1} of curves){
    const base=position.length/3;
    for(let i=0;i<=steps;i++){
      const u=i/steps,p=curve.getPoint(u);curve.getTangent(u,t);a.crossVectors(t,up).normalize();b.crossVectors(t,a);
      const r=radius*thick*Math.pow(1-u,.7)+radius*.06;
      for(let k=0;k<3;k++){
        n.copy(a).multiplyScalar(Math.cos(k*2.0944)).addScaledVector(b,Math.sin(k*2.0944));
        normal.push(n.x,n.y,n.z);position.push(p.x+n.x*r,p.y+n.y*r,p.z+n.z*r);
        if(i<steps){const c=base+i*3+k,d=base+i*3+(k+1)%3;index.push(c,c+3,d,d,c+3,d+3);}
      }
    }
  }
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(position,3));g.setAttribute('normal',new THREE.Float32BufferAttribute(normal,3));g.setIndex(index);return g;
}
function whiskers({whiskers:sides,eyes,head=1}){
  let seed=11;const r=()=>{seed=seed*1664525+1013904223>>>0;return seed/4294967296;},v=(x,y,z)=>new THREE.Vector3(x,y,z),out=[];
  for(const [side,s] of [['L',1],['R',-1]]){
    for(const [x,y,z,dx,dy,dz] of sides[side]){
      const root=v(x,y,z),long=(.030+.024*r())*head,way=v(s*Math.max(.62,Math.abs(dx)),dy*.55+.10*(r()-.4),Math.min(dz,.15)-.10*r()).normalize();
      out.push({thick:.75+.5*r(),curve:new THREE.CatmullRomCurve3([root,root.clone().addScaledVector(way,long*.45).add(v(0,.0018,.0012)),root.clone().addScaledVector(way,long).add(v(0,-.0042,-.004))])});
    }
    const [ex,ey,ez]=eyes[side].at;
    for(let k=0;k<2;k++){const h=head,root=v(ex-s*.001+s*.003*k*h,ey+.0128*h,ez+(.0050-.0010*k)*h);
      out.push({thick:.42,curve:new THREE.CatmullRomCurve3([root,root.clone().add(v(s*.002,.006,.0050).multiplyScalar(h)),root.clone().add(v(s*(.007+.002*k),.013-.002*k,.0060).multiplyScalar(h))])});}
  }
  return out;
}

// parts: one cat, or a body and a head whose skins meet in the neck. light: how much of the room's light the coat takes
// (a studio shows it all; under the ship's lamps white fur would burn out). bounce: what the floor throws back, linear RGB. tone: how much of its colour the ginger keeps, and how far black is lifted. planes: what cuts her off, as the wall by a cat port.
// eyeshine: whether the lamps come back green out of her pupils.
export function createGingerLucy(parts,{layers=24,light=1,bounce=[0,0,0],tone=[1,0],planes=null,eyeshine=false}={}){
  const root=new THREE.Group(),count={value:layers},breath={value:0},coatLight={value:light},floorLight={value:new THREE.Color(...bounce)},shared={layers:count,breath,coatLight,bounce:floorLight,tone:{value:new THREE.Vector2(...tone)},planes},body=new THREE.Group(),skins=[],furs=[],{facts}=parts.find(p=>p.facts.eyes);root.name='Ginger Lucy';
  // With bones in the file she can move: they lie side by side, and whoever moves her writes each one's place.
  let rig=null;
  if(facts.bones){
    const bones={},rest={},list=facts.bones.map(([name,,x,y,z])=>{const b=bones[name]=new THREE.Bone();b.name=name;b.position.copy(rest[name]=new THREE.Vector3(x,y,z));body.add(b);return b;});
    rig={bones,rest,tailTip:new THREE.Vector3(...facts.tailTip),skeleton:new THREE.Skeleton(list,list.map(b=>new THREE.Matrix4().makeTranslation(-b.position.x,-b.position.y,-b.position.z)))};
  }
  const mesh=(geometry,material)=>{if(!rig)return new THREE.Mesh(geometry,material);const m=new THREE.SkinnedMesh(geometry,material);m.bind(rig.skeleton,new THREE.Matrix4());m.frustumCulled=false;m.boundingSphere=new THREE.Sphere(new THREE.Vector3(0,.16,-.05),.45);return m;};
  for(const asset of parts){
    const {geometry}=asset,shells=new THREE.InstancedBufferGeometry();shells.index=geometry.index;Object.assign(shells.attributes,geometry.attributes);shells.instanceCount=layers;shells.boundingSphere=geometry.boundingSphere;
    const skin=mesh(geometry,furMaterial(asset,false,shared)),fur=mesh(shells,furMaterial(asset,true,shared));
    skin.castShadow=skin.receiveShadow=fur.receiveShadow=true;fur.renderOrder=-2;skin.renderOrder=-1;
    skins.push(skin);furs.push(fur);body.add(skin,fur);
  }
  body.position.y=-facts.floor;root.add(body);
  // The face hangs on the skull.
  const face=new THREE.Group();if(rig){face.position.copy(rig.rest['Bone.004']).negate();rig.bones['Bone.004'].add(face);}else body.add(face);
  const pupil={value:.30},eyeMat=eyeMaterial(planes,pupil,eyeshine),eyes=[];      // how wide her pupils are open
  for(const [side,s] of [['L',1],['R',-1]]){
    const e=new THREE.Mesh(new THREE.SphereGeometry(1,48,32),eyeMat);
    e.position.fromArray(facts.eyes[side].at);e.scale.setScalar(facts.eyes[side].r);e.rotation.set(.02,s*.16,0,'YXZ');face.add(e);eyes.push(e);
  }
  // Long pale hairs cross the opening of each ear.
  let seed=3;const r=()=>{seed=seed*1664525+1013904223>>>0;return seed/4294967296;},v=(x,y,z)=>new THREE.Vector3(x,y,z),fringe=[];
  for(const [side,s] of [['L',1],['R',-1]])for(const [x,y,z,nx,ny,nz] of facts.tufts[side])for(let k=0;k<2;k++){
    const at=v(x+.0016*(r()-.5),y+.0016*(r()-.5),z),out=v(nx,ny,nz),long=(.0055+.0055*r())*(facts.head??1);
    fringe.push({thick:.7+.5*r(),curve:new THREE.CatmullRomCurve3([at,at.clone().addScaledVector(out,long*.42).add(v(s*.0010,long*.30,0)),at.clone().addScaledVector(out,long*.50).add(v(s*(.0030+.003*r()),long*.85,.0005))])});
  }
  const tufts=new THREE.Mesh(hairs(fringe,.00009,7),new THREE.MeshStandardMaterial({color:'#d8cdbd',roughness:.8,clippingPlanes:planes}));face.add(tufts);
  const hair=new THREE.Mesh(hairs(whiskers(facts),.00016),new THREE.MeshStandardMaterial({color:'#e9e6dc',roughness:.45,clippingPlanes:planes}));face.add(hair);
  const headPart=parts.findIndex(p=>p.facts.eyes),nose=new THREE.Vector3(),tip=parts[headPart].geometry.attributes.position;
  for(let i=0;i<tip.count;i++)if(tip.getZ(i)>nose.z)nose.fromBufferAttribute(tip,i);
  // The shapes she takes at rest, laid over the skin as she stands: {name: one {shift,tilt} for each part, or null}.
  const worn={};
  const addShapes=shapes=>{
    skins.forEach((skin,i)=>{
      const names=Object.keys(shapes).filter(n=>shapes[n][i]);
      for(const m of [skin,furs[i]]){
        const g=m.geometry;g.morphAttributes.position=names.map(n=>new THREE.BufferAttribute(shapes[n][i].shift,3));g.morphAttributes.normal=names.map(n=>new THREE.BufferAttribute(shapes[n][i].tilt,3));g.morphTargetsRelative=true;m.updateMorphTargets();
        names.forEach((n,k)=>(worn[n]??=[]).push([m,k]));
      }
    });
    for(const n in shapes)if(shapes[n].tufts){const g=tufts.geometry;g.morphAttributes.position=[new THREE.BufferAttribute(shapes[n].tufts,3)];g.morphTargetsRelative=true;tufts.updateMorphTargets();(worn[n]??=[]).push([tufts,0]);}
  };
  const setShape=(name,w)=>worn[name]?.forEach(([m,k])=>{m.morphTargetInfluences[k]=w;});
  // Half shut, a lid takes the short way through the ball: the ball makes room for it.
  const setLids=w=>{setShape('Blink',w);eyes.forEach((e,i)=>e.scale.setScalar(facts.eyes['LR'[i]].r*(1-.60*w*(1-w))));};
  return {root,rig,floor:facts.floor,ears:facts.ears,nose,face:headPart,tufts,pupil,breath,coatLight,floorLight,addShapes,setShape,setLids,skins,furs,eyes,eyeMat,hair,setCoat(on){furs.forEach(f=>f.visible=on);},setLayers(n){
      count.value=n;
      furs.forEach((f,i)=>{f.geometry.instanceCount=n;const {near,far}=parts[i];if(!far)return;const index=n<=LIGHT_NET?far:near;if(f.geometry.index!==index){f.geometry.setIndex(index);skins[i].geometry.setIndex(index);}});
    }};
}
