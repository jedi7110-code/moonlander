import {BufferGeometry,DataTexture,EquirectangularReflectionMapping,Float32BufferAttribute,FloatType,Mesh,MeshPhysicalMaterial,RGBAFormat} from 'three';
import {fleshLight} from './crew-skin.js';

let reflection=null;
// What a wet eye mirrors: two soft windows in a dark room, whatever the cabin's own light.
function eyeRoom(){
  if(reflection)return reflection;
  const w=256,h=128,data=new Float32Array(w*h*4);
  for(let j=0;j<h;j++)for(let i=0;i<w;i++){
    const u=i/w,v=j/h,box=(cx,cy,sx,sy)=>Math.exp(-(((u-cx)/sx)**8)-(((v-cy)/sy)**8));
    const key=box(.68,.67,.036,.052)*6,fill=box(.26,.58,.075,.018)*1.1,k=(j*w+i)*4;
    data.set([.025+key+fill*.75,.03+key+fill*.87,.04+key+fill,1],k);
  }
  reflection=new DataTexture(data,w,h,RGBAFormat,FloatType);reflection.mapping=EquirectangularReflectionMapping;reflection.needsUpdate=true;
  return reflection;
}
const IRIS={
  milo:{outer:[.034,.040,.026],inner:[.104,.094,.056],ring:[.140,.082,.032],size:.487,pupil:.28,white:[.66,.62,.585],mirror:.42,deep:1}, // white: in the shade of brow and lid it is never white
  curtis:{outer:[.022,.010,.005],inner:[.085,.036,.014],ring:[.10,.045,.016],size:.487,pupil:.34,white:[.70,.62,.54],mirror:.42,deep:1}, // (size: asin(IRIS/BALL) in curtis_head.py)
};
// The front of an eyeball, looking along +z, with the cornea standing out over the iris. Its
// first point is the middle of the cornea; the cameras that see through his eyes start there.
function globe(radius,iris){
  const rows=26,cols=40,p=[0,0,radius*1.075],index=[];
  for(let r=1;r<=rows;r++){
    const a=r<=14?iris*1.12*r/14:iris*1.12+(1.95-iris*1.12)*(r-14)/(rows-14);
    const t=Math.min(1,a/(iris*1.12)),rise=1+.075*(1-t*t)**1.25;
    for(let c=0;c<cols;c++){
      const b=c/cols*Math.PI*2;p.push(Math.sin(a)*Math.cos(b)*radius*rise,Math.sin(a)*Math.sin(b)*radius*rise,Math.cos(a)*radius*rise);
      const i=1+(r-1)*cols+c,n=1+(r-1)*cols+(c+1)%cols;
      if(r===1)index.push(0,i,n);else index.push(i-cols,i,n-cols,n-cols,i,n);
    }
  }
  const geometry=new BufferGeometry();geometry.setAttribute('position',new Float32BufferAttribute(p,3));geometry.setIndex(index);geometry.computeVertexNormals();
  geometry.computeBoundingSphere();return geometry;
}
export function createCrewEye(who,{side,centre,radius}){
  const look=IRIS[who],vec=c=>`vec3(${c.map(v=>v.toFixed(4)).join()})`,inward=side==='R'?1:-1;
  const material=new MeshPhysicalMaterial({color:0xffffff,roughness:.38,metalness:0,clearcoat:1,clearcoatRoughness:.04,envMap:typeof document==='undefined'?null:eyeRoom(),envMapIntensity:look.mirror??.62});
  const mesh=new Mesh(globe(radius,look.size),material);mesh.name='Fitted Milo eye surface';mesh.position.fromArray(centre);mesh.userData.iris=Math.sin(look.size);mesh.receiveShadow=true;
  const turn={value:mesh.quaternion};
  material.onBeforeCompile=shader=>{
    shader.uniforms.gazeTurn=turn;
    shader.vertexShader=shader.vertexShader.replace('#include <common>',`#include <common>
      uniform vec4 gazeTurn;varying vec3 vEye;varying vec3 vSocket;`).replace('#include <begin_vertex>',`#include <begin_vertex>
      vEye=position;vSocket=normalize(position+2.*cross(gazeTurn.xyz,cross(gazeTurn.xyz,position)+gazeTurn.w*position));`);
    shader.fragmentShader=shader.fragmentShader.replace('#include <common>',`#include <common>
      varying vec3 vEye;varying vec3 vSocket;
      float eyeHash(float n){return fract(sin(n)*43758.5453);}
      float streak(float a,float k){float s=a*k,i=floor(s),f=fract(s);f=f*f*(3.-2.*f);return mix(eyeHash(mod(i,floor(6.28319*k))),eyeHash(mod(i+1.,floor(6.28319*k))),f);}`)
      .replace('#include <color_fragment>',`#include <color_fragment>
      vec3 d=normalize(vEye);float angle=acos(clamp(d.z,-1.,1.)),turn=atan(d.y,d.x)+3.14159,r=angle/${look.size.toFixed(4)};
      // The iris lies a little behind the cornea, so it shifts as you look past its edge.
      float fibres=.55*streak(turn,15.)+.45*streak(turn+1.,37.);
      vec3 iris=mix(${vec(look.outer)},${vec(look.inner)},fibres*.75+.15);
      iris=mix(iris,${vec(look.ring)}*(.6+.7*fibres),exp(-pow((r-.50-.05*fibres)/.10,2.))*.75);
      iris*=mix(1.15,.30,smoothstep(.72,1.,r));
      iris*=smoothstep(${(look.pupil-.03).toFixed(3)},${(look.pupil+.03).toFixed(3)},r+.02*fibres);
      vec3 white=mix(vec3(.60,.55,.49),vec3(.52,.36,.29),smoothstep(1.4,3.2,r));
      float vein=pow(streak(turn+angle*1.3,19.),7.)*smoothstep(1.15,2.6,r);
      white=mix(white,vec3(.42,.12,.09),vein*.5);
      // Pink flesh in the corner by the nose.
      white=mix(white,vec3(.42,.17,.13),smoothstep(.72,.92,vSocket.x*${inward.toFixed(1)}));
      ${look.white?`white*=${vec(look.white)};`:''}
      vec3 eye=mix(iris,white,smoothstep(.95,1.05,r));
      // The upper lid and the lashes shade the ball under them.
      eye*=mix(1.,.30,smoothstep(.02,.40,vSocket.y))*mix(1.,.72,smoothstep(-.12,-.34,vSocket.y))*mix(1.,.55,smoothstep(.55,.95,abs(vSocket.x)));
      ${look.deep?`// An eye set deep under a brow: the lid's own shadow lies as a band over the top of the iris, the white falls off to both corners.
      eye*=mix(1.,.34,smoothstep(.05,.30,vSocket.y))*mix(1.,.62,smoothstep(.34,.80,abs(vSocket.x)));`:''}
      diffuseColor.rgb=eye;`);
    fleshLight(shader,'vec3(.35,.28,.25)',{oil:false});
  };
  material.customProgramCacheKey=()=>`crew-eye-${who}-${side}-v11`;
  return mesh;
}
