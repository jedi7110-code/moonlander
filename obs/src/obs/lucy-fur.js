// Lucy's rebuilt body with a real coat (studies/lucy-fur). It wears the rig, the clips
// and the clock of the approved cat; only what is drawn over them is new.
import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {createLucyPosture} from './lucy-fur-pose.js';

const LAYERS=20;
export const LUCY_FUR_VERSION='20261223-1';
const asset=name=>`${import.meta.env?.BASE_URL??'/obs/'}assets/obs/lucy/${name}?v=${LUCY_FUR_VERSION}`;
// Her size on the screen decides how many layers of hair are worth drawing.
const DETAIL=[[45,3],[90,5],[180,8],[480,12],[800,16]];
export const furLayers=pixels=>DETAIL.find(([size])=>pixels<size)?.[1]??LAYERS;

export async function loadLucyFur({body=asset('lucy-fur.glb'),coat=asset('lucy-coat.webp'),anisotropy=8}={}){
  const [gltf,map]=await Promise.all([new GLTFLoader().loadAsync(body),new THREE.TextureLoader().loadAsync(coat)]);
  map.colorSpace=THREE.SRGBColorSpace;map.flipY=false;map.anisotropy=anisotropy;
  return prepareLucyFur(gltf,map,anisotropy);
}
export function prepareLucyFur(gltf,map=null,anisotropy=8){
  const mesh=gltf.scene.getObjectByName('Lucy_body'),far=gltf.scene.getObjectByName('Lucy_body_far').geometry.index;
  return {geometry:mesh.geometry,near:mesh.geometry.index,far,shapes:mesh.morphTargetDictionary,facts:mesh.userData.eyes?mesh.userData:gltf.scene.getObjectByName('Lucy_body').userData,map,strands:strandMap(anisotropy)};
}

// A tile of hair tips. Red: how tall the hair here is. Green: its own shade.
function strandMap(anisotropy,size=512,count=5200){
  const height=new Float32Array(size*size),tone=new Float32Array(size*size);
  let seed=7;const random=()=>{seed=seed*1664525+1013904223>>>0;return seed/4294967296;};
  for(let i=0;i<count;i++){
    const x=random()*size,y=random()*size,r=2.6+2.0*random(),top=.35+.65*Math.pow(random(),.55),shade=random();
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

const LIGHT=`
  outgoingLight-=(reflectedLight.directSpecular+reflectedLight.indirectSpecular)*.80*furry;
  float facing=saturate(dot(normalize(vViewPosition),normal));
  // Light catches in the tips where the coat turns away from the eye.
  outgoingLight*=(1.0+.40*pow(1.0-facing,3.0)*furry)*coatLight;
`;

const MATT={
  lamps:THREE.ShaderChunk.lights_physical_pars_fragment.replace(/reflectedLight\.directSpecular \+= irradiance \* BRDF_GGX\w*\([^;]*;/,''),
  room:THREE.ShaderChunk.lights_fragment_maps.replace(/radiance \+= getIBLRadiance\([^;]*;/g,''),
};
function furMaterial(asset,shell,clippingPlanes,{breath,layers,coatLight}){
  const m=new THREE.MeshStandardMaterial({name:shell?'Lucy fur':'Lucy skin',map:asset.map,roughness:shell?.74:.62,metalness:0,envMapIntensity:.24,clippingPlanes});
  m.alphaToCoverage=shell;
  // Alpha only picks the samples: left in the picture, it would let the page show through the coat.
  if(shell)Object.assign(m,{blending:THREE.CustomBlending,blendEquation:THREE.AddEquation,blendSrc:THREE.OneFactor,blendDst:THREE.ZeroFactor,blendSrcAlpha:THREE.ZeroFactor,blendDstAlpha:THREE.OneFactor});
  const tile=asset.facts.hairDensity/.034;                  // one tile of hair covers .034 of the model's units
  m.onBeforeCompile=s=>{
    Object.assign(s.uniforms,{strands:{value:asset.strands},layers,furScale:{value:asset.facts.furScale},tile:{value:tile},breath,coatLight});
    m.userData.uniforms=s.uniforms;
    s.vertexShader=s.vertexShader.replace('#include <common>',`#include <common>
      attribute vec4 coat;attribute vec3 _comb;
      uniform float layers,furScale,breath;varying vec2 vHair;varying vec3 vCoat;varying float vHeight;`)
      // The coat rises along the skin's own normal; objectNormal has been turned with the bones by the time it is needed.
      .replace('#include <skinbase_vertex>','vec3 coatNormal=normalize(objectNormal);\n#include <skinbase_vertex>')
      .replace('#include <begin_vertex>',`#include <begin_vertex>
      vHair=uv1;vCoat=coat.rgb;vHeight=0.0;
      // Asleep, the flank that is uppermost rises and falls.
      transformed+=normal*breath*smoothstep(-.02,.03,position.x)*smoothstep(.080,.125,position.y)*smoothstep(-.035,.040,position.z)*(1.0-smoothstep(.155,.195,position.z));
      ${shell?`vHeight=1.0-float(gl_InstanceID)/layers;                 // outermost first: what it hides is never shaded
      // Each hair leaves the skin steeply and then lies over towards the tail.
      transformed+=coat.r*furScale*(coatNormal*(.62*vHeight+.10)+_comb*(1.35*vHeight*vHeight));`:''}`);
    s.fragmentShader=s.fragmentShader.replace('#include <common>',`#include <common>
      uniform sampler2D strands;uniform float tile,layers,coatLight;varying vec2 vHair;varying vec3 vCoat;varying float vHeight;`)
      .replace('#include <map_fragment>',`#include <map_fragment>
      float furry=smoothstep(.02,.10,vCoat.r)*(1.0-vCoat.b);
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
      diffuseColor.rgb*=(1.0+.60*tone)*mix(mix(.46,.70,smoothstep(.15,.5,diffuseColor.r*diffuseColor.b*1.6)),1.08,pow(vHeight,.9));`
      :'diffuseColor.rgb*=mix(1.0,.60,furry);'}
      diffuseColor.rgb*=mix(.42,1.0,vCoat.g);`)
      .replace('#include <opaque_fragment>',LIGHT+'\n#include <opaque_fragment>')
      .replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\nroughnessFactor=mix(roughnessFactor,.34,vCoat.b);');
    // Hair shows no highlights here, so its layers skip the ship's thirty lamps' gloss and the mirror of the room.
    if(shell)s.fragmentShader=s.fragmentShader.replace('#define OPAQUE','').replace('#include <opaque_fragment>','gl_FragColor=vec4(outgoingLight,diffuseColor.a);')
      .replace('#include <lights_physical_pars_fragment>',MATT.lamps).replace('#include <lights_fragment_maps>',MATT.room);
  };
  m.customProgramCacheKey=()=>'lucy-fur-'+shell;
  return m;
}

// The iris lies behind the cornea, so the slit shifts as the eye turns.
function eyeMaterial(clippingPlanes){
  const m=new THREE.MeshPhysicalMaterial({name:'Lucy eye',roughness:.30,clearcoat:.5,clearcoatRoughness:.02,envMapIntensity:.22,clippingPlanes});
  m.onBeforeCompile=s=>{
    m.userData.uniforms=s.uniforms;s.uniforms.slit={value:m.userData.slit??.40};
    s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 vEye,vLook;')
      .replace('#include <begin_vertex>','#include <begin_vertex>\nvEye=position;vLook=(inverse(modelMatrix)*vec4(cameraPosition,1.0)).xyz-position;');
    s.fragmentShader=s.fragmentShader.replace('#include <common>',`#include <common>
      uniform float slit;varying vec3 vEye,vLook;
      float speck(float a){return fract(sin(a*91.7)*4375.5);}
      float fibre(float a,float n){float x=a*n,i=floor(x);return mix(speck(mod(i,n*6.2832)),speck(mod(i+1.0,n*6.2832)),smoothstep(0.0,1.0,fract(x)));}`)
      .replace('#include <map_fragment>',`
      vec3 e=normalize(vEye),ray=refract(-normalize(vLook),e,1.0/1.36);
      vec3 hit=e+ray*max(0.0,(e.z-.70)/max(.15,-ray.z));
      // Seen from the side the bent ray misses the iris: fall back to the surface.
      vec2 q=mix(e.xy*1.15,hit.xy,smoothstep(.45,.80,-ray.z)*smoothstep(.40,.60,e.z));
      float r=length(q),a=atan(q.y,q.x)+3.1416;
      float lines=.55*fibre(a,14.0)+.45*fibre(a,37.0);
      vec3 iris=mix(vec3(.22,.24,.045),vec3(.27,.34,.085),smoothstep(.22,.62,r));
      iris*=.50+.62*lines;
      iris=mix(iris,vec3(.42,.25,.03),.55*smoothstep(.40,.16,r));
      iris*=mix(1.0,.10,smoothstep(.70,.86,length(e.xy)));
      float open=slit*sqrt(max(0.0,1.0-pow(q.y/.62,2.0)));
      float hole=1.0-smoothstep(open-.018,open+.018,abs(q.x));
      iris=mix(iris,vec3(.003),hole*step(abs(q.y),.63));
      // The upper lid shades the ball; a window glints in it.
      iris*=mix(1.0,.40,smoothstep(.15,.65,e.y));
      iris+=vec3(.95,.97,1.0)*(1.0-smoothstep(.085,.125,length((e.xy-vec2(.20,.27))*vec2(1.0,.85))));
      diffuseColor.rgb=iris;`)
      .replace('#include <emissivemap_fragment>','#include <emissivemap_fragment>\ntotalEmissiveRadiance+=diffuseColor.rgb*.07;');
  };
  return m;
}

// Where a pointer meets her: rods along the bones, not 33,000 triangles posed for every move of a mouse.
const RODS=[['pelvis','Bone001',.047],['Bone001','Bone002',.047],['Bone002','Bone004',.038],['Bone004',null,.041],['tail1','tail2',.012],['tail2','tail3',.011],['tail3','tail4',.010],['tail4','tail5',.010],
  ...['L','R'].flatMap(s=>[['paw1_'+s,'paw2_'+s,.021],['paw2_'+s,'paw3_'+s,.013],['leg1_'+s,'leg2_'+s,.031],['leg2_'+s,'leg3_'+s,.014],['leg3_'+s,'feet_'+s,.010]])];
// face, tip: the point the skull reaches forward to, and what it hangs on.
export function touchable(mesh,face,tip=[0,.172,.240],prefix=''){
  const bones=new Map(mesh.skeleton.bones.map(b=>[b.name.slice(prefix.length).replace('.',''),b])),a=new THREE.Vector3(),b=new THREE.Vector3(),on=new THREE.Vector3(),near=new THREE.Vector3(),size=new THREE.Vector3(),ball=new THREE.Sphere();
  return (raycaster,hits)=>{
    const ray=raycaster.ray,scale=mesh.getWorldScale(size).y;
    if(!ray.intersectsSphere(ball.copy(mesh.boundingSphere).applyMatrix4(mesh.matrixWorld)))return;
    let best=null;
    for(const [from,to,radius] of RODS){
      a.setFromMatrixPosition(bones.get(from).matrixWorld);
      // The skull reaches forward from its joint.
      if(to)b.setFromMatrixPosition(bones.get(to).matrixWorld);else b.fromArray(tip).applyMatrix4(face.matrixWorld);
      const r=radius*scale,off=ray.distanceSqToSegment(a,b,on,near);
      if(off>r*r)continue;
      const distance=Math.max(0,ray.origin.distanceTo(on)-Math.sqrt(r*r-off));
      if(distance>=raycaster.near&&distance<=raycaster.far&&(!best||distance<best.distance))best={distance,point:ray.at(distance,new THREE.Vector3()),object:mesh};
    }
    if(best)hits.push(best);
  };
}

// Tapered hairs drawn as thin three-sided tubes.
function hairs(curves,radius,steps=10){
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
// Every hair grows from a point of the skin that the build found for it.
function whiskers(roots){
  let seed=5;const r=()=>{seed=seed*1664525+1013904223>>>0;return seed/4294967296;};
  const v=(x,y,z)=>new THREE.Vector3(x,y,z),out=[],tufts=[],at=q=>v(q[0]-q[3]*.0004,q[1]-q[4]*.0004,q[2]-q[5]*.0004);
  for(const [side,s] of [['L',1],['R',-1]]){
    const own=roots[side];
    own.whiskers.forEach((q,i)=>{
      const row=2-Math.floor(i/3),k=i%3,root=at(q),length=.036+.022*r()+(k===1?.008:0),lift=(row-1.4)*.30+.12*(r()-.5);
      const way=v(s*.93,lift,-.10-.16*k).normalize();
      out.push({thick:.8+.4*r(),curve:new THREE.CatmullRomCurve3([root,root.clone().addScaledVector(way,length*.45).add(v(0,.0022,.0012)),root.clone().addScaledVector(way,length).add(v(0,-.0030,-.004))])});
    });
    own.brows.forEach((q,k)=>{const root=at(q);
      out.push({thick:.6,curve:new THREE.CatmullRomCurve3([root,root.clone().add(v(s*.005,.013,.002)),root.clone().add(v(s*(.014+.003*k),.024-.003*k,-.002))])});
    });
    for(const q of own.ears){                                // the pale fringe inside each ear
      const root=at(q),tip=root.clone().add(v(s*(.004+.005*r()),.003+.004*r(),.0012+.0015*r()));
      tufts.push({curve:new THREE.CatmullRomCurve3([root,root.clone().lerp(tip,.55).add(v(-s*.0010,.0012,.0014)),tip])});
    }
  }
  return {out,tufts};
}

// Takes the first cat out of the picture and leaves her bones, clips and clock at work.
export function undress(root){
  const old=[];root.traverse(m=>{if(m.isMesh)old.push(m);});
  const coat=old.find(m=>m.isSkinnedMesh&&m.material.name==='Lucy calico coat'),before=old.map(m=>({m,mask:m.layers.mask,shadow:m.castShadow}));
  old.forEach(m=>{m.layers.set(31);m.castShadow=false;});  // no camera looks at layer 31
  return {old,coat,planes:coat.material.clippingPlanes,back(){before.forEach(({m,mask,shadow})=>{m.layers.mask=mask;m.castShadow=shadow;});}};
}
// light: how much of the room's light the coat takes. A studio shows it all; under
// the ship's strong lamps white fur would burn out to a flat patch.
export function dressLucy(root,asset,{layers=LAYERS,light=1}={}){
  const {old,coat,planes,back}=undress(root);
  const {geometry,facts}=asset;
  if(!geometry.attributes.uv1)throw new Error('The coat needs its second unwrap');
  if(!geometry.attributes.coat){geometry.setAttribute('coat',geometry.attributes.color);geometry.deleteAttribute('color');}
  const shells=new THREE.InstancedBufferGeometry();shells.index=geometry.index;Object.assign(shells.attributes,geometry.attributes);shells.instanceCount=layers;
  if(!geometry.userData.unpacked){                           // stored halved, so that they fit
    geometry.morphAttributes.normal=geometry.morphAttributes.normal.map(a=>{
      const out=new Float32Array(a.count*3);
      for(let i=0;i<a.count;i++){out[i*3]=2*a.getX(i);out[i*3+1]=2*a.getY(i);out[i*3+2]=2*a.getZ(i);}
      return new THREE.BufferAttribute(out,3);
    });
    geometry.userData.unpacked=true;
  }
  shells.morphAttributes=geometry.morphAttributes;shells.morphTargetsRelative=true;
  const breath={value:0},count={value:layers},coatLight={value:light},shared={breath,layers:count,coatLight};
  const skin=new THREE.SkinnedMesh(geometry,furMaterial(asset,false,planes,shared)),fur=new THREE.SkinnedMesh(shells,furMaterial(asset,true,planes,shared));
  skin.name='Lucy skin';fur.name='Lucy fur';
  for(const m of [skin,fur]){m.boundingSphere=new THREE.Sphere(new THREE.Vector3(0,.10,0),.45);m.receiveShadow=true;m.castShadow=m===skin;m.material.clipShadows=true;coat.parent.add(m);m.bind(coat.skeleton,coat.bindMatrix);}
  fur.raycast=()=>{};fur.renderOrder=-2;skin.renderOrder=-1;
  // The head is one rigid bone, so everything on the face hangs from it.
  const i=coat.skeleton.bones.findIndex(b=>b.name==='Bone.004'||b.name==='Bone004'),head=new THREE.Group();head.name='Lucy face';
  coat.skeleton.boneInverses[i].decompose(head.position,head.quaternion,head.scale);coat.skeleton.bones[i].add(head);
  skin.raycast=touchable(skin,head);
  const eyes=[],eyeMat=eyeMaterial(planes);
  for(const side of ['L','R']){
    const e=facts.eyes[side],g=new THREE.Group(),v=k=>new THREE.Vector3(...e[k]);
    g.position.fromArray(e.at);g.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(v('right'),v('up'),v('forward')));
    const ball=new THREE.Mesh(new THREE.SphereGeometry(1,40,28),eyeMat);ball.scale.setScalar(facts.eyeRadius);ball.quaternion.setFromEuler(new THREE.Euler(0,(side==='L'?1:-1)*.04,(side==='L'?-1:1)*facts.eyeRoll));
    g.add(ball);eyes.push(ball);head.add(g);
  }
  const {out,tufts}=whiskers(facts.hairs);
  head.add(new THREE.Mesh(hairs(out,.00018,14),new THREE.MeshStandardMaterial({color:'#e9e6dc',roughness:.45,clippingPlanes:planes})));
  head.add(new THREE.Mesh(hairs(tufts,.00012,7),new THREE.MeshStandardMaterial({color:'#d9cfc0',roughness:.8,clippingPlanes:planes})));
  const posture=createLucyPosture(root,facts);
  const shape=(name,amount)=>{for(const m of [skin,fur])m.morphTargetInfluences[asset.shapes[name]]=amount;};
  // The furred lids are part of the skin.
  const blink=amount=>shape('Blink',amount);
  // Up to a dozen layers she is small enough for the lighter mesh, too.
  const setLayers=n=>{
    shells.instanceCount=n;count.value=n;
    const index=n<=12?asset.far:asset.near;if(geometry.index!==index)geometry.setIndex(index),shells.setIndex(index);
  },at=new THREE.Vector3();
  const tipAt=geometry.attributes.position;let k=0;for(let i=0;i<tipAt.count;i++)if(tipAt.getZ(i)>tipAt.getZ(k))k=i;
  return {skin,fur,eyes,eyeMat,head,blink,old,setLayers,coatLight,nose:new THREE.Vector3().fromBufferAttribute(tipAt,k).toArray(),
    // Pixels from nose to rump, as this camera sees her on a picture so many pixels high.
    setDetail(camera,height,most=LAYERS){
      skin.getWorldPosition(at);
      const away=Math.max(.05,at.distanceTo(camera.position)),size=.29*skin.getWorldScale(new THREE.Vector3()).y;
      setLayers(Math.min(most,furLayers(size*height/(2*Math.tan(camera.fov*Math.PI/360)*away))));
    },
    // Takes the posture off the bones again, for a routine that poses them itself.
    release:posture.release,
    dispose(){
      posture.release();
      back();
      for(const m of [skin,fur,head])m.removeFromParent();
      const spent=new Set([skin.material,fur.material]);head.traverse(m=>{if(m.isMesh){m.geometry.dispose();spent.add(m.material);}});
      spent.forEach(m=>m.dispose());geometry.dispose();shells.dispose();asset.map?.dispose();asset.strands.dispose();
    },
    // Call after animateCabinLucy, with the same options.
    update(options){
      const depth=posture(options),{lids=[],sleepWeight=0}=root.userData.cabin??{};
      for(const rest in depth)shape(rest,depth[rest]);
      // Shut for good, the approved cat swaps her eyes for modelled lids and leaves the shape at rest.
      blink(lids.some(m=>m.visible)?1:coat.morphTargetInfluences?.[coat.morphTargetDictionary?.Blink]??0);
      breath.value=.0016*sleepWeight*(.5-.5*Math.cos((options?.actionTime??0)*Math.PI*2/3.8));
    }};
}
