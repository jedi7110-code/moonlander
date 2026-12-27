// The room the characters are looked at in: the spoke lobby of HAB / 03, another gravity section than the one the crew
// lives in, built in studies/spoke-lobby/build. A ladder leaves it for the ship's axis, where weight is gone and the
// bridge is; the terminal on the left shows that bridge. Nobody climbs there yet.
//
// The room keeps still in the picture while the camera goes round: it turns with the camera, and the turntable under the
// feet does not. So there is always the same wall behind whoever is on show, and no fourth wall is ever in the way.
import * as THREE from 'three';
import {cabinPlate,createOwnPlateMaterial,loadCabinPlate} from './cabin-plate.js';
import {blockType,createSignInk,createSignMesh} from './painted-signs.js';
import {HABITAT_ROTATION} from './habitat-rotation.js';
import {CABIN_FLOOR_Y} from './layout.js';

const V=(...p)=>new THREE.Vector3(...p);
// (studies/spoke-lobby/build/lobby.py)
export const LOBBY=Object.freeze({wall:-2.60,ceiling:3.16,half:4,front:7,ladder:1.82,table:.86,terminal:[-1.82,1.50,-2.33]});
// The ceiling lamps, the two caged ones on the ribs, and what falls down the well.
const CEILING=[[-1.82,3.02,.37],[1.82,3.02,.37]],RIBS=[[-.84,2.18,-2.37],[.84,2.18,-2.37]];
const point=([x,y,z])=>`vec3(${x.toFixed(3)},${y.toFixed(3)},${z.toFixed(3)})`;
// What lies before the room, as the page's own background is (character-viewer.js).
export const LOBBY_DARK='#14130f';
const DARK=new THREE.Color(LOBBY_DARK).toArray().map(n=>n.toFixed(5)).join();
function lampLight(turn,at){return shader=>{
  shader.uniforms.lobbyTurn=turn;shader.uniforms.lobbyAt=at;
  shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 vLobbyAt;').replace('#include <project_vertex>','#include <project_vertex>\nvLobbyAt=(modelMatrix*vec4(transformed,1.)).xyz;');
  shader.fragmentShader=shader.fragmentShader.replace('#include <common>',`#include <common>
    varying vec3 vLobbyAt;uniform vec2 lobbyTurn;uniform vec3 lobbyAt;
    vec3 inLobby(vec3 p){return vec3(lobbyTurn.x*p.x-lobbyTurn.y*p.z,p.y,lobbyTurn.y*p.x+lobbyTurn.x*p.z);}
    float lobbyLamp(vec3 lamp,vec3 at,vec3 up,float soft){vec3 way=lamp-at;float far=length(way);way/=max(far,.001);return max(0.,dot(up,way)*.85+.15)/(far*far+soft);}`)
    .replace('// A dim room with',`{
    vec3 at=inLobby(vLobbyAt-lobbyAt),up=inLobby(plateUp);
    float lit=0.,inside=step(at.z,-2.61)*step(abs(at.x-1.82),.70);
    ${CEILING.map(p=>`lit+=2.3*smoothstep(-.02,.40,normalize(${point(p)}-at).y)*lobbyLamp(${point(p)},at,up,.9);`).join('')}
    ${RIBS.map(p=>`lit+=.34*lobbyLamp(${point(p)},at,up,.16);`).join('')}
    // The room's lamps do not reach round into the well; the spoke's light comes out of its doorway on to the floor.
    lit=min(.40,lit)*mix(1.,.10,inside)+.050+.07*max(0.,-up.y)*(1.-inside);
    vec3 top=vec3(1.82,3.95,-3.00);float through=(-2.6-top.z)/max(.05,at.z-top.z);vec3 door=mix(top,at,clamp(through,0.,1.));
    float open=max(inside,smoothstep(2.40,1.90,door.y)*smoothstep(.72,.50,abs(door.x-1.82)));
    float spoke=open*7.5*lobbyLamp(top,at,up,2.2);
    float glow=.10*lobbyLamp(vec3(-1.99,1.74,-1.95),at,up,.10);
    reflectedLight.indirectDiffuse+=material.diffuseColor*(vec3(1.,.955,.87)*lit+vec3(.84,.95,1.)*min(1.05,spoke)+vec3(.55,.95,1.)*glow);
  }
  // A dim room with`);
  // Towards the near end of the floor everything sinks into the dark the page is made of: nobody sees where it stops.
  shader.fragmentShader=shader.fragmentShader.replace('#include <colorspace_fragment>',`gl_FragColor.rgb=mix(gl_FragColor.rgb,vec3(${DARK}),smoothstep(4.4,6.7,inLobby(vLobbyAt-lobbyAt).z));
#include <colorspace_fragment>`);
};}

// ------------------------------------------------------------------ lettering
const INK='#39382f',CREAM='#d9d5c1',YELLOW='#c39a35',RED='#a43a28';
// Weight on the way up, for a ship that turns once in eleven seconds: the axis is 25 m above this floor.
const {radius}=HABITAT_ROTATION,level=floor=>Math.max(0,radius-CABIN_FLOOR_Y[floor])/radius;
const TO_AXIS=radius-CABIN_FLOOR_Y[0],weight=height=>Math.max(0,(TO_AXIS-height)/radius);
const SCALE=[.14,.70,1.26];
const SHEET={width:1536,height:1024,cells:{
  section:[0,0,1000,170],deck:[0,180,1000,70],up:[1010,0,300,170],zero:[1010,180,300,120],g0:[1010,310,300,90],g1:[1010,410,300,90],g2:[1010,510,300,90],
  clip:[0,260,900,150],title:[0,420,760,56],small:[0,486,360,44],small2:[380,486,360,44],lockers:[0,540,560,70],hose:[580,540,380,70],
  note:[0,620,300,230],list:[320,620,300,380],shift:[640,620,360,270],mug:[1010,610,300,130],
}};
function draw(cell,c,{wear,random}){
  const hand=size=>`${size}px "Bradley Hand","Marker Felt","Comic Sans MS",cursive`;
  const line=(key,text,size,color=INK,gone=120,weightOf=800)=>cell(key,(w,h)=>{c.fillStyle=color;c.font=blockType(size,weightOf);c.fillText(text,w/2,h/2+2,w-10);if(gone)wear(w,h,gone,3);});
  line('section','HAB / 03',168,'#58604f',1100,900);line('deck','SPOKE LOBBY   —   LEVEL 1',52,'#58604f',420);
  SCALE.forEach((height,i)=>line('g'+i,`${weight(height).toFixed(2)} G`,82,CREAM,200));
  cell('up',(w,h)=>{c.fillStyle=YELLOW;c.beginPath();c.moveTo(w/2,6);c.lineTo(w-26,112);c.lineTo(w-96,112);c.lineTo(w-96,164);c.lineTo(96,164);c.lineTo(96,112);c.lineTo(26,112);c.closePath();c.fill();wear(w,h,160,4);});line('zero','0 G',124,YELLOW,160,900);
  cell('clip',(w,h)=>{c.fillStyle=YELLOW;c.beginPath();c.roundRect(3,3,w-6,h-6,12);c.fill();c.fillStyle=INK;c.font=blockType(58,900);c.fillText('CLIP ON BEFORE YOU CLIMB',w/2,50,w-50);c.font=blockType(40,700);c.fillText('You weigh less with every rung',w/2,110,w-50);wear(w,h,260,4);});
  line('title','HAB 3  /  SPOKE LOBBY TERMINAL',36,INK,40);line('small','SECTIONS',30,INK,20);line('small2','WEIGHT',30,INK,20);
  line('lockers','SOFT SHOES  /  TETHERS',44,CREAM,160);line('hose','FIRE HOSE',48,INK,160);
  cell('note',(w,h)=>{c.fillStyle='#2b2f2a';c.font=hand(44);['Bridge','heater is on','AGAIN.  M.'].forEach((t,i)=>c.fillText(t,w/2,52+i*62,w-16));});
  cell('list',(w,h)=>{c.fillStyle='#22282a';c.font=blockType(38,900);c.fillText('GOING UP',w/2,36);c.fillRect(20,64,w-40,3);c.textAlign='left';c.font='600 27px "Courier New",Courier,monospace';
    ['Shoes off','Pockets shut','Mug: lid ON','Tether','Feet first','coming down'].forEach((t,i)=>{const y=104+i*46;c.fillText(t,62,y,w-70);if(i<5){c.strokeStyle='#4a4f4a';c.lineWidth=3;c.strokeRect(22,y-14,26,26);}});});
  cell('shift',(w,h)=>{c.fillStyle='#22282a';c.font=blockType(34,900);c.fillText('BRIDGE WATCH',w/2,32);c.textAlign='left';c.font='600 28px "Courier New",Courier,monospace';
    ['00  3817','06  MILO','12  CURTIS','18  3817'].forEach((t,i)=>c.fillText(t,40,88+i*44));c.fillStyle='#23406a';c.font=hand(30);c.save();c.translate(262,150);c.rotate(-.2);c.fillText('Lucy?',0,0);c.restore();});
  cell('mug',(w,h)=>{c.fillStyle=RED;c.font=hand(40);c.fillText('whose mug is',w/2,40,w-10);c.fillText('up there?!',w/2,90,w-10);});
}
const at=(x,y,z,yaw=0,tilt=0)=>new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(0,yaw,tilt,'YXZ')).setPosition(x,y,z);
function lettering(){
  const [tx,ty,tz]=LOBBY.terminal,wall=(key,x,y,width,off=0,tilt=0)=>({key,width,frame:at(x,y,LOBBY.wall+off,0,tilt)});
  const board=(key,z,y,width,tilt)=>({key,width,frame:at(-LOBBY.half+.0145,1.72+y,-.35-z,Math.PI/2,tilt)});
  const ink=createSignInk({name:'Spoke lobby / lettering',...SHEET,draw});
  const mesh=createSignMesh([
    wall('section',0,2.375,1.10),wall('deck',0,2.215,1.10),
    ...SCALE.map((y,i)=>wall('g'+i,LOBBY.ladder,y,.40,-.82)),wall('up',LOBBY.ladder,1.82,.38,-.82),wall('zero',LOBBY.ladder,1.54,.42,-.82),
    wall('clip',3.40,2.20,.74),wall('lockers',-3.43,2.055,.50,.505),
    {key:'title',width:.46,frame:at(tx-.15,ty+.578,tz+.0165)},{key:'small',width:.13,frame:at(tx+.500,ty+.452,tz+.0165)},{key:'small2',width:.13,frame:at(tx+.500,ty+.008,tz+.0165)},
    {key:'mug',width:.100,frame:at(tx+.435,ty-.085,tz+.0185,0,-.05)},
    board('list',-.30,.05,.19,.05),board('shift',.02,.08,.24,-.03),board('note',.32,-.06,.16,.07),
  ],{name:'Spoke lobby lettering',...SHEET,ink});
  mesh.castShadow=false;return mesh;
}

// ------------------------------------------------------------------- pictures
function picture(width,height,paint){
  if(typeof document==='undefined')return null;
  const canvas=document.createElement('canvas');canvas.width=width;canvas.height=height;paint(canvas.getContext('2d'),width,height);
  const map=new THREE.CanvasTexture(canvas);map.colorSpace=THREE.SRGBColorSpace;map.anisotropy=8;return map;
}
const sign=()=>picture(1024,144,(c,w,h)=>{
  c.fillStyle='#e9dfc2';c.fillRect(0,0,w,h);c.fillStyle='#23261f';c.textBaseline='middle';
  c.beginPath();c.moveTo(88,20);c.lineTo(146,78);c.lineTo(110,78);c.lineTo(110,124);c.lineTo(66,124);c.lineTo(66,78);c.lineTo(30,78);c.closePath();c.fill();
  c.textAlign='left';c.font=blockType(92,900);c.fillText('BRIDGE',182,h/2+5);c.font=blockType(38,800);c.fillText('SHIP AXIS',568,48);c.fillText(`${Math.round(TO_AXIS)} m`,568,98);
  c.fillStyle='#a43a28';c.beginPath();c.roundRect(802,18,196,h-36,10);c.fill();c.fillStyle='#f3ead2';c.textAlign='center';c.font=blockType(80,900);c.fillText('0 G',900,h/2+5);
});
const TUBE='#9fd9cf',DIM='#4f7f79';
const sections=()=>picture(370,280,(c,w,h)=>{
  c.fillStyle='#07100f';c.fillRect(0,0,w,h);c.translate(w/2,h/2);c.strokeStyle=DIM;c.lineWidth=4;c.beginPath();c.arc(0,0,36,0,7);c.stroke();
  for(let i=0;i<3;i++){c.save();c.rotate(i*Math.PI*2/3);c.strokeStyle=DIM;c.beginPath();c.moveTo(0,-36);c.lineTo(0,-78);c.stroke();const here=i===2;c.fillStyle=here?'#f0b64c':'#07100f';c.strokeStyle=here?'#f0b64c':TUBE;c.beginPath();c.rect(-48,-120,96,40);c.fill();c.stroke();c.restore();
    const a=i*Math.PI*2/3-Math.PI/2;c.fillStyle=here?'#07100f':TUBE;c.font='700 27px "Courier New",monospace';c.textAlign='center';c.textBaseline='middle';c.fillText('0'+(i+1),Math.cos(a)*100,Math.sin(a)*100);}
});
const weights=()=>picture(370,280,(c,w,h)=>{
  c.fillStyle='#07100f';c.fillRect(0,0,w,h);c.textBaseline='middle';c.font='700 40px "Courier New",monospace';
  [['BRIDGE','0.00'],['LEVEL 1',level(0).toFixed(2)],['LEVEL 2',level(1).toFixed(2)],['LEVEL 3',level(2).toFixed(2)]].forEach(([name,g],i)=>{const y=48+i*60;c.fillStyle=i===1?'#f0b64c':TUBE;c.textAlign='left';c.fillText(name,20,y);c.textAlign='right';c.fillText(g,w-20,y);});
});
function lit(map,width,height,strength=1){
  const mesh=new THREE.Mesh(new THREE.PlaneGeometry(width,height),new THREE.MeshBasicMaterial({map,color:new THREE.Color(strength,strength,strength)}));return mesh;
}

// The bridge as its camera shows it, drawn from a small room of its own: two seats, nobody in them, a mug adrift.
const FEED={width:416,height:256,every:1/12};
function createFeed(){
  const scene=new THREE.Scene(),camera=new THREE.PerspectiveCamera(64,.8/.49,.05,400),target=new THREE.WebGLRenderTarget(FEED.width,FEED.height,{type:THREE.HalfFloatType,samples:4});
  scene.background=new THREE.Color('#010204');camera.position.set(.34,1.92,-1.95);camera.lookAt(-.10,1.18,1.2);
  const surface=createOwnPlateMaterial({key:'-bridge'}),put=(node,...p)=>{const part=cabinPlate('lobby',[node],undefined,{surface,castShadow:false});part.position.set(...p);scene.add(part);return part;};
  put('bridge',0,0,0);for(const x of [-.62,.62]){put('seatBase',x,0,0);put('pilotSeat',x,0,0);}
  const mug=put('bridgeMug',.10,1.42,-.35),book=put('bridgeBook',-1.02,1.60,-.30);
  const sun=new THREE.DirectionalLight('#dfe9ff',2.6);sun.position.set(3.2,3.0,6);scene.add(sun,new THREE.HemisphereLight('#8fa6b8','#2a2620',.9));
  for(const [x,y,z,colour,power]of [[0,1.25,.95,'#7fe0d2',1.1],[0,2.05,-.6,'#ffd9a6',1.6]]){const lamp=new THREE.PointLight(colour,power,4,2);lamp.position.set(x,y,z);scene.add(lamp);}
  // Ahead: the planet's edge, and stars.
  const planet=new THREE.Mesh(new THREE.SphereGeometry(60,64,40),new THREE.ShaderMaterial({
    vertexShader:'varying vec3 n;varying vec3 v;void main(){n=normalize(normalMatrix*normal);vec4 p=modelViewMatrix*vec4(position,1.);v=normalize(-p.xyz);gl_Position=projectionMatrix*p;}',
    fragmentShader:'varying vec3 n;varying vec3 v;void main(){float day=smoothstep(-.1,.8,dot(n,normalize(vec3(-.55,.62,.35))));float edge=pow(1.-max(0.,dot(n,v)),3.);gl_FragColor=vec4(vec3(.20,.12,.075)*day+vec3(.25,.45,.7)*edge*day,1.);}'}));
  planet.position.set(34,-46,120);scene.add(planet);
  let seed=41;const random=()=>(seed=(seed*16807)%2147483647)/2147483647,places=[];
  for(let i=0;i<420;i++)places.push((random()-.5)*330,(random()-.3)*190,170+random()*40);
  const stars=new THREE.Points(new THREE.BufferGeometry().setAttribute('position',new THREE.Float32BufferAttribute(places,3)),new THREE.PointsMaterial({color:'#cfdcf0',size:1.5,sizeAttenuation:false}));scene.add(stars);
  const caption=picture(832,512,(c,w,h)=>{
    c.fillStyle='#d9efe6';c.font='700 27px "Courier New",monospace';c.textBaseline='top';c.fillText('CAM 02  BRIDGE',26,22);c.textAlign='right';c.fillText('0.00 G',w-26,22);c.fillText('UNATTENDED',w-26,h-50);c.textAlign='left';c.fillText('AUTO HOLD',26,h-50);
    c.strokeStyle='#d9efe690';c.lineWidth=2;for(const [x,y,a,b]of [[14,14,1,1],[w-14,14,-1,1],[14,h-14,1,-1],[w-14,h-14,-1,-1]]){c.beginPath();c.moveTo(x+a*26,y);c.lineTo(x,y);c.lineTo(x,y+b*26);c.stroke();}
  });
  const uniforms={feed:{value:target.texture},caption:{value:caption},time:{value:0}};
  const screen=new THREE.Mesh(new THREE.PlaneGeometry(.800,.490),new THREE.ShaderMaterial({uniforms,vertexShader:'varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',fragmentShader:`
    uniform sampler2D feed;uniform sampler2D caption;uniform float time;varying vec2 vUv;
    void main(){
      vec2 p=vUv-.5;vec2 q=.5+p*(1.+.10*dot(p,p));vec3 seen=texture2D(feed,q).rgb;float grey=dot(seen,vec3(.3,.6,.1));
      seen=mix(vec3(grey),seen,.62)*vec3(.92,1.06,1.02)*1.75+vec3(.006,.012,.012);
      // The lines of the tube, a slow bar of brightness, darker corners.
      seen*=.90+.10*sin(vUv.y*620.);seen*=1.+.035*smoothstep(.12,0.,abs(fract(vUv.y+time*.07)-.5));seen*=1.-1.3*dot(p,p);
      vec4 words=texture2D(caption,vUv);gl_FragColor=vec4(mix(seen,words.rgb*.95,words.a*.9),1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`}));
  screen.name='Spoke lobby / bridge feed';
  let time=0,wait=0;
  function update(dt,renderer){
    time+=dt;uniforms.time.value=time;if((wait-=dt)>0)return;wait=FEED.every;
    mug.position.set(.12+.10*Math.sin(time*.11),1.40+.06*Math.sin(time*.17+1),-.32+.05*Math.sin(time*.13));mug.rotation.set(time*.11,time*.07,.5+time*.05);
    book.position.set(-1.00+.07*Math.sin(time*.09+2),1.62+.05*Math.sin(time*.12),-.25);book.rotation.set(.9+.3*Math.sin(time*.08),time*.05,.4);
    const was=renderer.getRenderTarget(),shadows=renderer.shadowMap.autoUpdate;renderer.shadowMap.autoUpdate=false;
    renderer.setRenderTarget(target);renderer.render(scene,camera);renderer.setRenderTarget(was);renderer.shadowMap.autoUpdate=shadows;
  }
  function dispose(){target.dispose();caption?.dispose();surface.dispose();screen.material.dispose();planet.geometry.dispose();planet.material.dispose();stars.geometry.dispose();stars.material.dispose();}
  return {screen,update,dispose};
}

export const loadSpokeLobby=options=>loadCabinPlate('lobby',options);
export function createSpokeLobby(){
  const root=new THREE.Group(),room=new THREE.Group(),turn={value:new THREE.Vector2(1,0)},origin={value:V()};
  root.name='Spoke lobby';room.name='Spoke lobby / room';root.add(room);
  const surface=createOwnPlateMaterial({also:lampLight(turn,origin),key:'-lobby-1'});surface.name='Cabin plate / spoke lobby';
  const part=(node,parent)=>{const group=cabinPlate('lobby',[node],undefined,{surface,castShadow:false});parent.add(group);return group;};
  part('lobby',room);room.add(lettering());
  const floor=part('lobbyDial',root),table=part('lobbyTable',room),top=part('tableDial',root);
  table.traverse(o=>{if(o.isMesh)o.castShadow=true;});
  // Lamps as one sees them: lenses overhead and on the ribs, the lit sign over the doorway.
  const lens=new THREE.MeshBasicMaterial({color:new THREE.Color(1.9,1.72,1.38)}),glass=new THREE.CapsuleGeometry(.036,.175,6,16);
  for(const [x,y,z]of CEILING){const pane=new THREE.Mesh(new THREE.PlaneGeometry(.74,.35),lens);pane.rotation.x=Math.PI/2;pane.position.set(x,y+.004,z);room.add(pane);}
  for(const [x,y]of RIBS){const bulb=new THREE.Mesh(glass,lens);bulb.position.set(x,y,LOBBY.wall+.188);room.add(bulb);}
  const over=lit(sign(),1.27,.1786,.92);over.position.set(LOBBY.ladder,2.400,LOBBY.wall+.0795);room.add(over);
  const [tx,ty,tz]=LOBBY.terminal;
  for(const [map,dy]of [[sections(),.345],[weights(),.110]]){const pane=lit(map,.185,.140,1.1);pane.position.set(tx+.500,ty+dy,tz+.0615);room.add(pane);}
  const feed=createFeed();feed.screen.position.set(tx-.170,ty+.235,tz+.1265);room.add(feed.screen);
  // Dust in the light that comes down the spoke.
  const shaft=new THREE.Mesh(new THREE.PlaneGeometry(1.18,2.12),new THREE.ShaderMaterial({transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,
    vertexShader:'varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:'varying vec2 vUv;void main(){float x=abs(vUv.x-.5)*2.;float a=pow(vUv.y,1.7)*(1.-smoothstep(.25,1.,x));gl_FragColor=vec4(vec3(.62,.80,.90)*a*.42,1.);}'}));
  shaft.position.set(LOBBY.ladder,1.06,LOBBY.wall-.16);shaft.renderOrder=3;room.add(shaft);
  let height=0;
  // `small`: whoever is on show stands on the table, not on the floor. Their feet are always at y = 0.
  function stand(small){height=small?LOBBY.table:0;room.position.y=floor.position.y=-height;table.visible=top.visible=small;origin.value.set(0,-height,0);}
  // `angle`: where the camera has gone to, round the turntable.
  function face(angle){room.rotation.y=angle;turn.value.set(Math.cos(angle),Math.sin(angle));}
  function dispose(){
    feed.dispose();surface.dispose();
    root.traverse(o=>{if(!o.isMesh)return;o.geometry.dispose();if(o.material!==surface){o.material.map?.dispose();o.material.dispose();}});
  }
  stand(false);face(0);
  return {root,room,floor,stand,face,update:feed.update,dispose,get ceiling(){return LOBBY.ceiling-height;}};
}
