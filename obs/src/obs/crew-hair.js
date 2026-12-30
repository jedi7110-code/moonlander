import {MODELLING,SKIN_GRAIN} from './crew-skin.js';
import {BufferAttribute,BufferGeometry,Color,DoubleSide,MathUtils,Mesh,MeshStandardMaterial,Vector2,Vector3} from 'three';

// Ribbons of strands from studies/crew-figures/hair.py. Each carries two shapes, fresh from the
// clippers and fifteen days on; `grow` sets how far it has got between them.
const TONE={milo:{root:0x17100b,strand:0x35261b,tip:0x684e39},curtis:{root:0x050403,strand:0x120d0a,tip:0x2a201a}};
function hairMaterial(who,sheet,{tiles,cut=.32}){
  const tone=TONE[who],curly=tiles===4,material=new MeshStandardMaterial({color:0xffffff,roughness:.62,metalness:0,envMapIntensity:.3,side:DoubleSide,alphaMap:sheet??null,alphaTest:cut,alphaToCoverage:true});
  const colours=Object.fromEntries(Object.entries(tone).map(([k,v])=>[k,{value:new Color(v)}]));
  material.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,{hairRoot:colours.root,hairStrand:colours.strand,hairTip:colours.tip});
    shader.vertexShader=shader.vertexShader.replace('#include <common>',`#include <common>
      attribute float shade;attribute vec3 strand;
      #ifdef USE_MORPHTARGETS
      attribute vec3 strandGrown;
      #endif
      varying float vShade;varying vec3 vStrand;varying vec2 vHair;`)
      .replace('#include <begin_vertex>',`#include <begin_vertex>
      vShade=shade*2.;vHair=uv;vec3 along=strand;
      #ifdef USE_MORPHTARGETS
      along=mix(strand,strandGrown,morphTargetInfluences[0]);
      #endif
      vStrand=normalize(normalMatrix*along);`);
    shader.fragmentShader=shader.fragmentShader.replace('#include <common>',`#include <common>
      uniform vec3 hairRoot,hairStrand,hairTip;varying float vShade;varying vec3 vStrand;varying vec2 vHair;`)
      .replace('#include <alphamap_fragment>',`
      vec2 sheet=vec2(${sheet?`textureSize(alphaMap,0)`:'vec2(1.)'});
      vec2 across=dFdx(vHair)*sheet,down=dFdy(vHair)*sheet;
      float level=max(0.,.5*log2(max(dot(across,across),dot(down,down))));
      vec4 drawn=texture2D(alphaMap,vHair);
      // Far away the strands blur together; cover grows to keep the hair as full as it is near by.
      diffuseColor.a=clamp(drawn.g*(1.+${curly?'.10':'.14'}*level),0.,1.);
      ${curly?`// A curl seen edge-on is a line, not a stick.
      vec3 flatOf=normalize(cross(dFdx(vViewPosition),dFdy(vViewPosition)));diffuseColor.a*=smoothstep(.10,.45,abs(dot(flatOf,normalize(vViewPosition))));`:''}
      vec3 tone=mix(hairRoot,mix(hairStrand,hairTip,drawn.r*smoothstep(.25,1.,vHair.y)),smoothstep(.0,.55,vHair.y));
      diffuseColor.rgb=tone*(.62+.76*drawn.r)*vShade;`)
      // The shading normal is the head's own, softened lock by lock: it has no back.
      .replace('#include <normal_fragment_begin>','vec3 normal=normalize(vNormal);vec3 nonPerturbedNormal=normal;float faceDirection=1.;')
      .replace('#include <lights_fragment_end>',`#include <lights_fragment_end>
      reflectedLight.directSpecular*=${curly?'.07':'.18'};reflectedLight.indirectSpecular*=.35;
      // The band of light that runs across combed hair.
      vec3 T=normalize(vStrand);
      #if NUM_DIR_LIGHTS>0
      { vec3 H=normalize(directionalLights[0].direction+geometryViewDir);float along=dot(T,H),sheen=pow(max(0.,sqrt(max(0.,1.-along*along))),46.);
        reflectedLight.directSpecular+=directionalLights[0].color*sheen*smoothstep(-.2,.5,dot(normal,directionalLights[0].direction))*(.012+.10*tone)*(.4+.9*drawn.r)${curly?'*.22':''}; }
      #endif${MODELLING(.6)}`);
  };
  material.customProgramCacheKey=()=>`crew-hair-${who}-${tiles}-${sheet?1:0}-v10`;
  return material;
}
const {smoothstep,lerp}=MathUtils;
// The file holds only the middle line of each ribbon; its two edges are laid out here.
export function ribbonGeometry({path,grown,facing,normal,width,shade,tile,jaw},{tiles,taper,clipped=false}){
  const n=shade.length,m=path.length/3/n,count=n*m*2,g=new BufferGeometry();
  const position=new Float32Array(count*3),uv=new Float32Array(count*2),light=new Float32Array(count*3),strand=new Float32Array(count*3),tone=new Float32Array(count),index=new Uint32Array(n*(m-1)*6);
  const narrow=Array.from({length:m},(_,k)=>{const s=k/(m-1);return lerp(1,taper,smoothstep(s,.25,1))*(clipped?.3+.7*smoothstep(s,0,.22):.75+.25*smoothstep(s,0,.15));});
  const edges=(line,size,out,ways)=>{
    for(let i=0;i<n;i++)for(let k=0;k<m;k++){
      const a=(i*m+Math.max(0,k-1))*3,b=(i*m+Math.min(m-1,k+1))*3,c=(i*m+k)*3;
      let tx=line[b]-line[a],ty=line[b+1]-line[a+1],tz=line[b+2]-line[a+2],l=Math.hypot(tx,ty,tz)||1;tx/=l;ty/=l;tz/=l;
      const fx=facing[i*3],fy=facing[i*3+1],fz=facing[i*3+2];
      let x=fy*tz-fz*ty,y=fz*tx-fx*tz,z=fx*ty-fy*tx;l=Math.hypot(x,y,z)||1;const w=size(i)*narrow[k]/2/l;x*=w;y*=w;z*=w;
      for(let e=0;e<2;e++){
        const v=((i*m+k)*2+e)*3,s=e?1:-1;out[v]=line[c]+x*s;out[v+1]=line[c+1]+y*s;out[v+2]=line[c+2]+z*s;
        if(ways){ways[v]=tx;ways[v+1]=ty;ways[v+2]=tz;}
      }
    }
  };
  edges(path,i=>width[i*2],position,strand);
  // A hair clipped close has no dark, sheltered length at its root: it shows its outer part alone.
  const from=new Float32Array(n);
  if(clipped)for(let i=0;i<n;i++){let l=0;for(let j=i*m*3;j<(i*m+m-1)*3;j+=3)l+=Math.hypot(path[j+3]-path[j],path[j+4]-path[j+1],path[j+5]-path[j+2]);from[i]=Math.max(.42*(1-smoothstep(l,.10,.55)),.30*(1-smoothstep(width[i*2],.020,.036)));}
  for(let i=0,q=0;i<n;i++)for(let k=0;k<m;k++)for(let e=0;e<2;e++){
    const v=(i*m+k)*2+e;uv[v*2]=(tile[i]+.03+.94*Math.abs(i%2-e))/tiles;uv[v*2+1]=lerp(from[i],1,k/(m-1));tone[v]=shade[i];
    for(let j=0;j<3;j++)light[v*3+j]=normal[i*3+j];
    if(!e&&k<m-1){index[q++]=v;index[q++]=v+1;index[q++]=v+3;index[q++]=v;index[q++]=v+3;index[q++]=v+2;}
  }
  const set=(name,a,k)=>g.setAttribute(name,new BufferAttribute(a,k));
  set('position',position,3);set('normal',light,3);set('uv',uv,2);set('strand',strand,3);set('shade',tone,1);g.setIndex(new BufferAttribute(index,1));
  if(grown){
    const far=new Float32Array(count*3),along=new Float32Array(count*3),turn=new Float32Array(count*3);
    edges(grown,i=>width[i*2+1],far,along);for(let i=0;i<far.length;i++)far[i]-=position[i];
    // Grown hair waves: it takes the light as it turns, square to its own run.
    for(let v=0;v<count*3;v+=3){
      const d=(light[v]*along[v]+light[v+1]*along[v+1]+light[v+2]*along[v+2])*.7;
      const x=light[v]-along[v]*d,y=light[v+1]-along[v+1]*d,z=light[v+2]-along[v+2]*d,l=Math.hypot(x,y,z)||1;
      turn[v]=x/l-light[v];turn[v+1]=y/l-light[v+1];turn[v+2]=z/l-light[v+2];
    }
    g.morphAttributes.position=[new BufferAttribute(far,3)];g.morphAttributes.normal=[new BufferAttribute(turn,3)];g.morphTargetsRelative=true;set('strandGrown',along,3);
    if(jaw){ // the second shape: the beard goes with the mouth
      const move=new Float32Array(count*3);for(let i=0;i<n;i++)for(let v=i*m*2;v<(i+1)*m*2;v++)for(let j=0;j<3;j++)move[v*3+j]=jaw[i*3+j];
      g.morphAttributes.position.push(new BufferAttribute(move,3));g.morphAttributes.normal.push(new BufferAttribute(new Float32Array(count*3),3));
    }
  }
  g.computeBoundingBox();g.computeBoundingSphere();return g;
}
// Seen small, a third of the locks fill the same outline. They lie in the file in random order.
const at=new Vector3(),FULL=250,LEAST=.27;
function thinByDistance(mesh){
  const whole=mesh.geometry.index.count;
  mesh.onBeforeRender=(renderer,scene,camera)=>{
    const height=renderer.getDrawingBufferSize(size).y*(renderer.getRenderTarget()?.height??0?renderer.getRenderTarget().height/size.y:1);
    const depth=camera.isPerspectiveCamera?-at.setFromMatrixPosition(mesh.matrixWorld).applyMatrix4(camera.matrixWorldInverse).z:1;
    const pixels=.24*camera.projectionMatrix.elements[5]*height/2/Math.max(.1,depth);
    mesh.geometry.setDrawRange(0,Math.round(whole*MathUtils.clamp(pixels/FULL,LEAST,1)/6)*6);
  };
  mesh.onAfterRender=()=>mesh.geometry.setDrawRange(0,Infinity);
}
const size=new Vector2();
export function createCrewHair(who,parts,sheets){
  const add=(name,geometry,material)=>{const mesh=new Mesh(geometry,material);mesh.name=name;mesh.castShadow=mesh.receiveShadow=true;mesh.frustumCulled=false;return mesh;};
  const out={},curly=Boolean(parts.core),tiles=curly?4:8;
  if(curly){
    const g=new BufferGeometry();g.setAttribute('position',new BufferAttribute(parts.core.position,3));g.setAttribute('normal',new BufferAttribute(parts.core.normal,3));g.setIndex(new BufferAttribute(parts.core.index,1));
    g.setAttribute('edge',new BufferAttribute(parts.core.edge,1));
    const material=new MeshStandardMaterial({color:TONE[who].root,roughness:.95});
    // It ends along the hairline itself, not along the triangles there.
    material.onBeforeCompile=shader=>{
      shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\nattribute float edge;varying float vEdge;').replace('#include <begin_vertex>','#include <begin_vertex>\nvEdge=edge;');
      // Seen between the curls it is more of them, deeper in: tufts and their gaps, not a smooth cap.
      shader.uniforms.hairStrand={value:new Color(TONE[who].strand)};
      shader.vertexShader=shader.vertexShader.replace('varying float vEdge;','varying float vEdge;varying vec3 vTuft;').replace('vEdge=edge;','vEdge=edge;vTuft=position;');
      shader.fragmentShader=shader.fragmentShader.replace('#include <common>',`#include <common>
        varying float vEdge;varying vec3 vTuft;uniform vec3 hairStrand;uniform mat3 normalMatrix;${SKIN_GRAIN}
        float tufts(vec3 p){p+=.55*vec3(skinNoise(p*1.7),skinNoise(p*1.7+9.),skinNoise(p*1.7+21.));float a=1.-abs(2.*skinNoise(p)-1.),b=1.-abs(2.*skinNoise(p*2.3+5.)-1.);return a*a*.65+b*b*.35;}`)
        .replace('#include <color_fragment>',`#include <color_fragment>
        // (far off, where a tuft is smaller than a pixel, all of this evens out: or it would sparkle)
        float tuftPixel=max(length(dFdx(vTuft)),length(dFdy(vTuft))),tuftShows=1.-smoothstep(.012,.035,tuftPixel),tuft=mix(.55,tufts(vTuft*17.),tuftShows);if(vEdge<.12+.22*(1.-tuft))discard;
        diffuseColor.rgb=mix(diffuseColor.rgb*.45,hairStrand*1.25,smoothstep(.25,.95,tuft));`)
        .replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
        if(tuftShows>.01){ const vec2 e=vec2(.012,0.);vec3 g=vec3(tufts((vTuft+e.xyy)*17.),tufts((vTuft+e.yxy)*17.),tufts((vTuft+e.yyx)*17.))-tuft;
          vec3 gv=normalMatrix*g/e.x*.030*tuftShows;gv-=normal*dot(gv,normal);gv/=max(1.,length(gv)/.9);normal=normalize(normal-gv); }`)
        .replace('#include <lights_fragment_end>','#include <lights_fragment_end>\nreflectedLight.directSpecular*=.12;reflectedLight.indirectSpecular*=.25;');
    };
    material.customProgramCacheKey=()=>'crew-hair-mass-v3';out.core=add('Crew hair mass',g,material);
  }
  out.hair=add('Crew hair',ribbonGeometry(parts.hair,{tiles,taper:curly?1:.5,clipped:who==='milo'}),hairMaterial(who,curly?sheets.curly:sheets.straight,{tiles,cut:curly?.42:.36}));
  out.beard=add('Crew beard',ribbonGeometry(parts.beard,{tiles:8,taper:.5,clipped:who==='milo'}),hairMaterial(who,sheets.straight,{tiles:8,cut:.34}));
  out.beard.castShadow=false;thinByDistance(out.hair);thinByDistance(out.beard);
  return out;
}
