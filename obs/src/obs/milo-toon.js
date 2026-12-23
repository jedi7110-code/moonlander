import {finishPreparationSteps} from './background-preparation.js';
import {FLESH_LIGHT} from './crew-skin.js';
import {BackSide,Color,Mesh,MeshBasicMaterial,NotEqualStencilFunc,ReplaceStencilOp,ShaderLib,SkinnedMesh,Vector2} from 'three';

const INK_MESHES=new Set(['Continuous sample-based human body','Milo scanned head',
  'Worn T-shirt','Worn cargo trousers','Worn open shirt',
  'Continuous leather boot upper','Anatomical combat boot sole','Crew hair mass']);
const outlineMesh=mesh=>INK_MESHES.has(mesh.name);

function copyMaterial(source){
  // userData contains live Texture references. Material.clone JSON-serializes
  // them (including image PNG encoding); these uniforms are shared below.
  const copySource=Object.create(source);copySource.userData={};
  const material=new source.constructor().copy(copySource);
  // These uniforms are driven by the live rig (bruises, mouth and appearance).
  material.userData={...source.userData};if(source.clothPrint)material.clothPrint=source.clothPrint;
  material.onBeforeCompile=(shader,renderer)=>{
    source.onBeforeCompile(shader,renderer);
    // The cabin's drawn surfaces answer its lamps in three fixed tones, up to just over their own
    // colour. The crew take the same range without the steps: brightness levels off instead of
    // bleaching out close to a lamp.
    shader.fragmentShader=shader.fragmentShader.replace('vec3 outgoingLight = totalDiffuse + totalSpecular + totalEmissiveRadiance;',`
      vec3 lampLight=totalDiffuse/max(diffuseColor.rgb*(1.-metalnessFactor),vec3(.0001));
      float lampLevel=max(dot(lampLight,vec3(.2126,.7152,.0722)),.0001),lampHeld=1.16*(1.-exp(-.82*lampLevel))/lampLevel;
      vec3 outgoingLight=totalDiffuse*lampHeld+totalSpecular*mix(lampHeld,1.,.35)+totalEmissiveRadiance;`);
  };
  material.customProgramCacheKey=()=>source.customProgramCacheKey()+'-crew-light-v3';
  material.stencilWrite=true;material.stencilRef=1;material.stencilZPass=ReplaceStencilOp;
  return material;
}

function inkMaterial(source,mesh,viewport){
  // Ink needs deformation, alpha and cutouts, but no lights, BRDF or normal maps.
  const material=new MeshBasicMaterial({
    map:source.map,alphaMap:source.alphaMap,alphaTest:source.alphaTest,
    opacity:source.opacity,transparent:source.transparent,vertexColors:source.vertexColors,
    clippingPlanes:source.clippingPlanes,clipIntersection:source.clipIntersection,
    stencilWrite:true,stencilRef:1,
  });
  material.name='Milo study ink';material.side=BackSide;
  material.toneMapped=false;material.depthWrite=false;
  // Both faces blend the same constant ink: their order is immaterial.
  material.forceSinglePass=true;
  material.stencilFunc=NotEqualStencilFunc;material.stencilWriteMask=0;
  material.onBeforeCompile=(shader,renderer)=>{
    // Keep the original vertex folds, moving mouth, eye openings and neckline
    // discard so the silhouette matches the actual visible surface.
    shader.vertexShader=ShaderLib.standard.vertexShader;
    shader.fragmentShader=ShaderLib.standard.fragmentShader;
    source.onBeforeCompile(shader,renderer);
    // Retain source hooks through opacity/cutouts; later PBR chunks are unused.
    shader.fragmentShader=shader.fragmentShader.replace(FLESH_LIGHT,'').split('#include <alphahash_fragment>')[0]+`
      #include <alphahash_fragment>
      vec3 outgoingLight = inkColor;
      #include <opaque_fragment>
      #include <colorspace_fragment>
      #include <fog_fragment>
      #include <premultiplied_alpha_fragment>
      #include <dithering_fragment>
    }`;
    const inkChunks=new Set(['common','packing','dithering_pars_fragment','color_pars_fragment',
      'uv_pars_fragment','map_pars_fragment','alphamap_pars_fragment','alphatest_pars_fragment',
      'alphahash_pars_fragment','fog_pars_fragment','logdepthbuf_pars_fragment','clipping_planes_pars_fragment',
      'clipping_planes_fragment','logdepthbuf_fragment','map_fragment','color_fragment',
      'alphamap_fragment','alphatest_fragment','alphahash_fragment','opaque_fragment',
      'colorspace_fragment','fog_fragment','premultiplied_alpha_fragment','dithering_fragment']);
    shader.fragmentShader=shader.fragmentShader.replace(/#include <(\w+)>/g,(include,name)=>inkChunks.has(name)?include:'');
    shader.vertexShader=shader.vertexShader.replace(/#include <shadowmap_(pars_vertex|vertex)>/g,'');
    shader.uniforms.inkViewport=viewport;
    shader.uniforms.inkColor={value:new Color(0x1a1d1f)};
    shader.vertexShader=shader.vertexShader.replace('#include <common>',
      '#include <common>\nuniform vec2 inkViewport;').replace('#include <project_vertex>',`
      #include <project_vertex>
      vec4 inkNormal = projectionMatrix * vec4(normalize(normalMatrix * objectNormal), 0.0);
      vec2 inkDirection = (inkNormal.xy * gl_Position.w - gl_Position.xy * inkNormal.w) * inkViewport;
      inkDirection /= max(length(inkDirection), 0.00001);
      gl_Position.xy += inkDirection * (2.0 * 0.9 / inkViewport) * gl_Position.w;
      gl_Position.z += 0.00002 * gl_Position.w;
    `);
    shader.fragmentShader=shader.fragmentShader.replace('#include <common>',
      '#include <common>\nuniform vec3 inkColor;');
  };
  material.customProgramCacheKey=()=>source.customProgramCacheKey()+'-milo-unlit-ink-v4';
  return material;
}

// The crew stand in a drawn cabin but are not drawn themselves: skin, cloth and hair keep their own
// light. What ties them to it is the ink round their outline, a little finer than the furniture's.
// Shared by the cabin and study; preserve the original materials, rig and geometry.
export function createMiloToon(root){return finishPreparationSteps(createMiloToonSteps(root));}
export function* createMiloToonSteps(root){
  const originals=[];root.traverse(mesh=>{if(mesh.isMesh)originals.push(mesh);});
  const replaced=[],outlines=[],viewport={value:new Vector2(1,1)};
  let batchStart=performance.now();
  for(const mesh of originals){
    if(performance.now()-batchStart>=4){yield;batchStart=performance.now();}
    if(Array.isArray(mesh.material))continue;
    const source=mesh.material,material=copyMaterial(source);
    mesh.material=material;replaced.push({mesh,source,material});
    if(!outlineMesh(mesh))continue;
    const ink=inkMaterial(source,mesh,viewport);
    const outline=mesh.isSkinnedMesh?new SkinnedMesh(mesh.geometry,ink):new Mesh(mesh.geometry,ink);
    outline.name='Milo toon outline';outline.frustumCulled=false;
    outline.renderOrder=mesh.renderOrder+1;
    outline.matrixAutoUpdate=false;outline.matrix=mesh.matrix;outline.raycast=()=>{};
    mesh.parent.add(outline);outlines.push({source:mesh,outline});
  }
  function update(width=1,height=1){
    viewport.value.set(Math.max(1,width),Math.max(1,height));
    for(const {source,outline} of outlines){
      outline.visible=source.visible;outline.geometry=source.geometry;
      outline.morphTargetDictionary=source.morphTargetDictionary;
      outline.morphTargetInfluences=source.morphTargetInfluences;
      if(source.isSkinnedMesh){
        outline.skeleton=source.skeleton;outline.bindMode=source.bindMode;
        outline.bindMatrix.copy(source.bindMatrix);outline.bindMatrixInverse.copy(source.bindMatrixInverse);
      }
    }
  }
  update();
  return {update,dispose(){
    outlines.forEach(({outline})=>{outline.removeFromParent();outline.material.dispose();});
    replaced.forEach(({mesh,source,material})=>{mesh.material=source;material.dispose();});
  }};
}
