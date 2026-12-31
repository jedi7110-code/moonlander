import {Color,DataTexture,FloatType,FramebufferTexture,HalfFloatType,LinearFilter,Matrix4,Mesh,NearestFilter,NoBlending,OrthographicCamera,PlaneGeometry,RGBAFormat,Scene,ShaderMaterial,Vector2,Vector3,WebGLRenderTarget} from 'three';

// What moves faster than the eye can follow is drawn out along its way, as film does it: a jerk that is over in two or three
// pictures no longer stutters (the user, 2026-12-31). Only one skinned body is drawn out; the cabin behind it stays sharp, and the
// camera's own movement does not count. The picture is not rendered twice: the finished one is copied, the body drawn once
// more, small and without light, to say where each part of it was a moment ago, and the copy laid back along that. When it
// hardly moves, nothing of all this is done.
const SHUTTER=1/40;   // s that a picture is open
const FARTHEST=.05;   // the longest trace, in heights of the picture
const LEAST=1.2;      // pixels: less is not to be seen
const MARGIN=.016;    // m round the hide: his hair and his shirt go with it
const HEIGHT=360,TILE=12,TAPS=16;

const FULL='varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}';
const screen=options=>new ShaderMaterial({vertexShader:FULL,depthTest:false,depthWrite:false,blending:NoBlending,toneMapped:false,...options});

export class MotionSmear {
  constructor(body,shutter=SHUTTER){
    this.body=body;this.shutter=shutter;this.length=0;this.stats={drawn:0,left:0};this.size=new Vector2();this.corner=new Vector2();this.colour=new Color();this.m=new Matrix4();this.rest();
    const values=this.values={now:{value:null},before:{value:null},bind:{value:body.bindMatrix},grow:{value:MARGIN},open:{value:0}};
    const way=new ShaderMaterial({uniforms:values,blending:NoBlending,toneMapped:false,vertexShader:`
      uniform highp sampler2D now,before;uniform mat4 bind;uniform float grow,open;attribute vec4 skinIndex,skinWeight;varying vec3 vNow,vBefore;
      mat4 bone(highp sampler2D bones,float i){int size=textureSize(bones,0).x,j=int(i)*4,x=j%size,y=j/size;
        return mat4(texelFetch(bones,ivec2(x,y),0),texelFetch(bones,ivec2(x+1,y),0),texelFetch(bones,ivec2(x+2,y),0),texelFetch(bones,ivec2(x+3,y),0));}
      mat4 skin(highp sampler2D bones){return (skinWeight.x*bone(bones,skinIndex.x)+skinWeight.y*bone(bones,skinIndex.y)+skinWeight.z*bone(bones,skinIndex.z)+skinWeight.w*bone(bones,skinIndex.w))*bind;}
      void main(){
        mat4 a=skin(now),b=skin(before),see=projectionMatrix*viewMatrix;
        vec4 p=a*vec4(position,1.),q=b*vec4(position,1.);p.xyz+=normalize(mat3(a)*normal)*grow;q.xyz+=normalize(mat3(b)*normal)*grow;
        gl_Position=see*p;vNow=gl_Position.xyw;vBefore=(see*q).xyw;
      }`,fragmentShader:`
      uniform float open;varying vec3 vNow,vBefore;
      void main(){gl_FragColor=vec4(.5*(vNow.xy/vNow.z-vBefore.xy/vBefore.z)*open,1.,1.);}`});
    this.mesh=new Mesh(body.geometry,way);this.mesh.frustumCulled=false;this.mesh.matrixAutoUpdate=false;
    this.traced=new Scene().add(this.mesh);
    const target=options=>new WebGLRenderTarget(1,1,{type:HalfFloatType,format:RGBAFormat,...options});
    this.ways=target({minFilter:LinearFilter,magFilter:LinearFilter});this.tiles=target({minFilter:NearestFilter,magFilter:NearestFilter,depthBuffer:false});
    // The longest way in each small field of the picture ...
    this.longest=screen({uniforms:{ways:{value:this.ways.texture}},fragmentShader:`
      uniform sampler2D ways;varying vec2 vUv;
      void main(){ivec2 from=ivec2(gl_FragCoord.xy)*${TILE},most=textureSize(ways,0)-1;vec2 way=vec2(0.);
        for(int y=0;y<${TILE};y+=2)for(int x=0;x<${TILE};x+=2){vec2 v=texelFetch(ways,min(from+ivec2(x,y),most),0).xy;if(dot(v,v)>dot(way,way))way=v;}
        gl_FragColor=vec4(way,0.,1.);}`});
    // ... and along the longest one near by the picture is gathered: from the body wherever it has passed over this place, and
    // from what is slower only as far as that has come itself: the cabin is what stands here. (In light, not in the screen's
    // numbers: a bright tooth leaves a bright trace. Each place begins its steps a little elsewhere, so that none are seen.)
    this.gather=screen({uniforms:{picture:{value:null},ways:{value:this.ways.texture},tiles:{value:this.tiles.texture},aspect:{value:1}},fragmentShader:`
      uniform sampler2D picture,ways,tiles;uniform float aspect;varying vec2 vUv;
      vec3 light(vec2 at){vec3 c=texture2D(picture,at).rgb;return c*c;}
      float reach(vec2 v){return length(v*vec2(aspect,1.));}
      void main(){
        vec2 way=vec2(0.),field=1./vec2(textureSize(tiles,0));
        for(int y=-1;y<2;y++)for(int x=-1;x<2;x++){vec2 v=texture2D(tiles,vUv+vec2(x,y)*field).xy;if(dot(v,v)>dot(way,way))way=v;}
        float far=reach(way);if(far<.0008){gl_FragColor=texture2D(picture,vUv);return;}
        way*=min(1.,${FARTHEST}/far);far=min(far,${FARTHEST});
        vec3 here=light(vUv),sum=here;float mine=.5*reach(texture2D(ways,vUv).xy),start=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
        for(int i=0;i<${TAPS};i++){
          float u=(float(i)+start)/${TAPS}.-.5,gone=abs(u)*far;vec2 at=vUv+way*u;vec4 there=texture2D(ways,at);
          sum+=mix(here,light(at),smoothstep(-.0012,.0012,max(mine,.5*reach(there.xy))-gone));
        }
        gl_FragColor=vec4(sqrt(sum/${TAPS+1}.),1.);
      }`});
    this.sheet=new Mesh(new PlaneGeometry(2,2),this.gather);this.sheet.frustumCulled=false;this.page=new Scene().add(this.sheet);this.flat=new OrthographicCamera(-1,1,1,-1,0,1);
  }
  // How far the farthest-moving of these joints goes while the picture is open, in heights of the picture.
  farthest(camera,ratio){
    const {bones,boneInverses}=this.body.skeleton,a=new Vector3(),b=new Vector3();let most=0;
    for(const [i,bone]of bones.entries()){
      if(!/^(head|jaw|chest|[RL]_wrist|[RL]_elbow)$/.test(bone.name))continue;
      // (a hand's breadth before the joint: a head that turns hardly moves its own)
      for(const [x,y,z]of [[0,.1,.3],[.2,0,0]]){
        b.set(x,y,z).applyMatrix4(this.m.copy(boneInverses[i]).invert()).applyMatrix4(this.m.fromArray(this.was,i*16)).project(camera);
        a.set(x,y,z).applyMatrix4(bone.matrixWorld).project(camera);
        most=Math.max(most,.5*ratio*Math.hypot((a.x-b.x)*camera.aspect,a.y-b.y));
      }
    }
    return most;
  }
  // Once the picture is on the canvas. time: the clock he moves by (s).
  draw(renderer,camera,time){
    const {body,values}=this,{skeleton}=body;if(!skeleton.boneTexture||renderer.xr.isPresenting)return;
    // Where he was in the last picture. (Not across a gap; and while the clock stands still, the picture stays as it is.)
    if(time!==this.time){
      const {data}=skeleton.boneTexture.image,step=time-this.time;
      [this.was,this.latest]=[this.latest,this.was??new Float32Array(data.length)];this.latest.set(data);this.time=time;this.ratio=this.was&&step>0&&step<.1?this.shutter/step:0;
    }
    this.length=this.ratio?this.farthest(camera,this.ratio):0;
    const {x:width,y:height}=renderer.getDrawingBufferSize(this.size);
    if(this.length*height<LEAST){this.stats.left++;return;}
    if(!this.before){this.before=new DataTexture(new Float32Array(this.was.length),skeleton.boneTexture.image.width,skeleton.boneTexture.image.height,RGBAFormat,FloatType);}
    this.before.image.data.set(this.was);this.before.needsUpdate=true;
    if(this.picture?.image.width!==width||this.picture?.image.height!==height){this.picture?.dispose();this.picture=new FramebufferTexture(width,height);this.picture.minFilter=this.picture.magFilter=LinearFilter;}
    const h=Math.min(HEIGHT,height),w=Math.round(h*width/height);this.ways.setSize(w,h);this.tiles.setSize(Math.ceil(w/TILE),Math.ceil(h/TILE));
    values.now.value=skeleton.boneTexture;values.before.value=this.before;values.open.value=this.ratio;
    this.mesh.geometry=body.geometry;this.gather.uniforms.picture.value=this.picture;this.gather.uniforms.aspect.value=width/height;
    const {autoClear}=renderer,target=renderer.getRenderTarget(),colour=renderer.getClearColor(this.colour),alpha=renderer.getClearAlpha();
    renderer.copyFramebufferToTexture(this.corner,this.picture);
    try{
      renderer.autoClear=true;renderer.setClearColor(0,0);
      renderer.setRenderTarget(this.ways);renderer.render(this.traced,camera);
      this.sheet.material=this.longest;renderer.setRenderTarget(this.tiles);renderer.render(this.page,this.flat);
      renderer.autoClear=false;this.sheet.material=this.gather;renderer.setRenderTarget(target);renderer.render(this.page,this.flat);
    }finally{renderer.autoClear=autoClear;renderer.setClearColor(colour,alpha);renderer.setRenderTarget(target);}
    this.stats.drawn++;
  }
  rest(){this.time=NaN;this.was=this.latest=null;this.ratio=0;}
  dispose(){for(const thing of [this.ways,this.tiles,this.before,this.picture,this.longest,this.gather,this.mesh.material,this.sheet.geometry])thing?.dispose();}
}
