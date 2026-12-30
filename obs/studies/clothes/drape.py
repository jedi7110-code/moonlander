"""Milo's and Curtis' clothes, sewn from flat pieces (tailor.py) and draped over the bare body.

  node studies/clothes/export-body.mjs WORK/body.json
  Blender -b --factory-startup --python studies/clothes/drape.py -- WORK [--only tee,trousers,jacket]

The pieces are held round him, their seams are closed, and the cloth is let fall on the body (Blender's
cloth). The shirts are put on with the arms held out; then the arms come down, go forward and out to
the side. The trousers are put on standing, then hips and knees bend. The folds of each of those poses
are kept. pack.py turns them into the file the cabin loads. Y is up, as in the cabin.
"""
import bpy,json,os,struct,sys,time
import numpy as np
from mathutils.bvhtree import BVHTree
from mathutils import Vector

argv=sys.argv[sys.argv.index('--')+1:];WORK=argv[0];HERE=os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0,HERE);import tailor
only=argv[argv.index('--only')+1].split(',') if '--only' in argv else ['trousers','tee','jacket']
data=json.load(open(WORK+'/body.json'))
BARE=np.array(data['positions']).reshape(-1,3);N=len(BARE)
def smooth_(x,a,b):
    t=np.clip((x-a)/(b-a),0,1);return t*t*(3-2*t)
TRIS=np.array(data['index']).reshape(-1,3);ARM=np.array(data['armRegion'])
J=np.array(data['skinIndex']).reshape(-1,4);W=np.array(data['skinWeight']).reshape(-1,4);W=W/W.sum(1,keepdims=True)
mats=lambda flat:np.array(flat).reshape(-1,4,4).transpose(0,2,1)
REST=mats(data['rest']);POSES={k:[mats(f) for f in v] for k,v in data['poses'].items()}
def blend(m,j=J,w=W):return np.einsum('nk,nkab->nab',w,m[j])
def carry(M,p):return np.einsum('nab,nb->na',M[:,:3,:3],p)+M[:,:3,3]
def vertex_normals(p,t):
    n=np.cross(p[t[:,1]]-p[t[:,0]],p[t[:,2]]-p[t[:,0]]);out=np.zeros_like(p)
    for k in range(3):np.add.at(out,t[:,k],n)
    return out/np.maximum(np.linalg.norm(out,axis=1,keepdims=True),1e-9)
def coords(ob):
    me=ob.evaluated_get(bpy.context.evaluated_depsgraph_get()).data;a=np.empty(len(me.vertices)*3,np.float32);me.vertices.foreach_get('co',a);return a.reshape(-1,3).astype(float)

# ---- the body as a moving obstacle
def animated(name,verts,tris,frames,thickness=.004):
    me=bpy.data.meshes.new(name);me.from_pydata(frames[0].tolist(),[],[tuple(t) for t in tris]);ob=bpy.data.objects.new(name,me);bpy.context.collection.objects.link(ob)
    path=f'{WORK}/{name}.pc2'
    with open(path,'wb') as f:
        f.write(struct.pack('<12siiffi',b'POINTCACHE2\0',1,len(frames[0]),1.,1.,len(frames)))
        for p in frames:f.write(p.astype('<f4').tobytes())
    m=ob.modifiers.new('cache','MESH_CACHE');m.cache_format='PC2';m.filepath=path;m.frame_start=1
    c=ob.modifiers.new('solid','COLLISION');s=ob.collision;s.thickness_outer=thickness;s.thickness_inner=.03;s.cloth_friction=12;s.use_culling=True;s.use_normal=False
    return ob
HOLD_ON=float(os.environ.get('SLEEVE_HOLD','.8'))
def cloth(ob,pins,*,ease,mass=.22,bend=.6,stretch=18,friction=8,distance=.003,own=True,start=None,stiff=None,stiffest=14,quality=7):
    if start is not None:
        # it is sewn to one shape and put on in another
        ob.shape_key_add(name='sewn');on=ob.shape_key_add(name='put on');on.data.foreach_set('co',start.astype(np.float32).ravel());on.value=1
    group=ob.vertex_groups.new(name='pin')
    for i,w in pins.items():group.add([int(i)],float(w),'REPLACE')
    m=ob.modifiers.new('cloth','CLOTH');s=m.settings;s.quality=quality;s.mass=mass;s.air_damping=1.6
    s.tension_stiffness=s.compression_stiffness=stretch;s.shear_stiffness=stretch*.35;s.bending_stiffness=bend
    if stiff:
        # 1 where the cloth is stiffest: a turned-up hem holds its line
        g=ob.vertex_groups.new(name='stiff')
        for i,w in stiff.items():g.add([int(i)],float(min(1,max(0,w))),'REPLACE')
        s.vertex_group_bending='stiff';s.bending_stiffness_max=stiffest
    s.tension_damping=s.compression_damping=8;s.shear_damping=8;s.bending_damping=.6
    s.rest_shape_key=ob.data.shape_keys.key_blocks['sewn'] if start is not None else None;s.vertex_group_mass='pin';s.pin_stiffness=1;s.shrink_min=-ease
    c=m.collision_settings;c.use_collision=True;c.collision_quality=3;c.distance_min=distance;c.friction=friction
    c.use_self_collision=own;c.self_distance_min=.0025;c.self_friction=4
    m.point_cache.frame_start=1;return m
def run(ob,frames,keep,label):
    scene=bpy.context.scene;scene.frame_start=1;scene.frame_end=frames;ob.modifiers['cloth'].point_cache.frame_end=frames;t=time.time();out={}
    for f in range(1,frames+1):
        scene.frame_set(f)
        if f in keep:out[keep[f]]=coords(ob)
    print(label,frames,'frames','%.0fs'%(time.time()-t));return out

def setup():
    bpy.ops.wm.read_factory_settings(use_empty=True);s=bpy.context.scene;s.gravity=(0,-9.81,0);s.render.fps=30
HOLD=np.array
half=25                       # the frame of 'aside' in which the clothes are cut and first settle
def timeline(parts):
    """parts: [(matrices of a frame, how many frames to stay)] -> one body pose per frame"""
    out=[]
    for m,stay in parts:out+= [m]*stay
    return out
def aside_down():return [(POSES['aside'][i],1) for i in range(half,-1,-1)]+[(REST,1)]
# The boots as smooth lasts, with room for the laces: height, half width, heel, toe.
LAST=[(.020,.056,-.089,.197),(.035,.054,-.085,.193),(.050,.053,-.083,.189),(.060,.052,-.083,.180),(.066,.051,-.083,.165),(.070,.050,-.083,.150),(.075,.049,-.082,.132),(.082,.047,-.082,.114),(.092,.045,-.080,.095),(.105,.042,-.078,.077),(.119,.040,-.076,.064),(.133,.040,-.075,.0545),(.147,.042,-.074,.0475),(.161,.0465,-.076,.0425),(.168,.046,-.077,.0395),(.1735,.043,-.071,.032),(.176,.025,-.045,.0)]
def last(side,n=40):
    p=[];t=[]
    for y,w,heel,toe in LAST:
        for a in np.linspace(0,2*np.pi,n,endpoint=False):
            u,v=np.sin(a),np.cos(a);k=(abs(u)**2.6+abs(v)**2.6)**(-1/2.6);p.append((side*.1015+w*u*k,y,(heel+toe)/2+(toe-heel)/2*v*k))
    for r in range(len(LAST)-1):
        for i in range(n):
            a,b=r*n+i,r*n+(i+1)%n;t+=[(a,b,b+n),(a,b+n,a+n)]
    return np.array(p),np.array(t)
BOOTS=[last(-1),last(1)]
def boots(frame):
    """The boots go with the shins (their own joint stays level with them)."""
    out=[]
    for k,(p,t) in enumerate(BOOTS):
        name='Milo skin '+('L' if p[:,0].mean()<0 else 'R')+'_boot';j=data['bones'].index(name);m=frame[j]@np.linalg.inv(REST[j]);out.append(p@m[:3,:3].T+m[:3,3])
    return out
def slim():
    """Between the upper arm and the ribs two layers of cloth have to find room: there he is taken in a little
    (all of it lies inside the shirt)."""
    x,y=np.abs(BARE[:,0]),BARE[:,1];arm=smooth_(ARM,.5,.9)*smooth_(y,1.215,1.27)*smooth_(y,1.47,1.40);flank=(1-smooth_(ARM,.2,.5))*smooth_(x,.10,.15)*smooth_(y,1.16,1.24)*smooth_(y,1.44,1.38)
    # (more on the inside of the arm than outside, where the sleeve shows its shape)
    return -(.013+.010*smooth_(x,.235,.200))*arm-.020*flank
def body_frames(frames,feet=False,grow=0.,room=False):
    base=BARE+vertex_normals(BARE,TRIS)*(grow+(slim() if room else 0))[:,None] if room else BARE+vertex_normals(BARE,TRIS)*grow if grow else BARE;res=[];memo={}
    for m in frames:
        if id(m) not in memo:memo[id(m)]=np.concatenate([carry(blend(m),base)]+(boots(m) if feet else []))
        res.append(memo[id(m)])
    tris=[TRIS];n=N
    if feet:
        for p,t in BOOTS:tris.append(t+n);n+=len(p)
    return res,np.concatenate(tris)
# ---- the garments
def arms_round(pose):
    """Arms out while the cloth settles, down, straight ahead, round to the side."""
    parts=[(pose,28)]+aside_down()+[(REST,30)];rest=sum(n for _,n in parts)
    parts+=[(m,1) for m in POSES['forward']]+[(POSES['forward'][-1],16)];ahead=sum(n for _,n in parts)
    parts+=[(m,1) for m in POSES['over']]+[(POSES['over'][-1],16)];frames=timeline(parts);return frames,{rest:'rest',ahead:'forward',len(frames):'aside'}
AXIS=-.037                    # the middle of the neck, front to back
HEAD=np.array(data['head']['positions']).reshape(-1,3);HEAD_TRIS=np.array(data['head']['index']).reshape(-1,3)
def bone(name):return data['bones'].index('Milo skin '+name)
def ring(tree,height,angles,centre,gap):
    """Where a band lies on the body: at each angle (0 in front, to his left) the skin at the height the band has there."""
    out=[]
    for a in angles:
        way=np.array([np.sin(a),0,np.cos(a)]);at=np.array([0,1.55,centre])+way*.09
        for _ in range(8):
            y=height(at);hit=tree.ray_cast(Vector((way[0]*.30,y,centre+way[2]*.30)),Vector(-way))[0]
            if hit is None:break
            at=np.array(hit)
        out.append(at+way*gap)
    return np.array(out)
def along(tree,height,first,last,n,centre,gap):
    """The same, n points evenly spaced from one angle to another."""
    q=ring(tree,height,np.linspace(first,last,90),centre,gap)
    for _ in range(30):q[1:-1]=.5*q[1:-1]+.25*(q[2:]+q[:-2])
    s=np.r_[0,np.cumsum(np.linalg.norm(np.diff(q,axis=0),axis=1))];t=np.linspace(0,s[-1],n)
    return np.stack([np.interp(t,s,q[:,k]) for k in range(3)],1)
def neckline(at):
    """A T-shirt's: low over the breastbone, high at the nape, and up on the roots of the neck at the sides."""
    return 1.546-.30*at[2]+.020*smooth_(abs(at[0]),.02,.085)
def hold_up(cut,skin,pose,wide,top):
    """The pieces round the body before they are sewn: front and back as two half tubes, the sleeves as tubes round the arms."""
    p=np.zeros((len(cut.flat),3));tree=BVHTree.FromPolygons(skin.tolist(),TRIS.tolist());quarter=wide
    a,b=wide*.72,wide*.56
    for name in cut.names:
        k=cut.of(name);x,v=cut.flat[k].T
        if name.startswith('sleeve'):
            side=1 if name.endswith('L') else -1;j=bone('R_arm' if side>0 else 'L_arm');under=cut.flat[cut.edge[name,'underF']];half_=np.interp(-v,-under[::-1,1],under[::-1,0]);r=half_/np.pi;t=x/r # (the seam under the arm is closed from the start)
            # (the middle line of the arm, in the bind pose)
            q=np.stack([side*(.215+(r+.012*smooth_(v,-.12,0))*np.cos(t)),1.545+v,-.050+r*np.sin(t)],1);m=pose[j];p[k]=q@m[:3,:3].T+m[:3,3]
        else:
            behind=name in('back','yoke');t=x/quarter*np.pi/2;in_=1-.72*smooth_(v,-.25,-.01);way=-1 if behind else 1
            p[k]=np.stack([a*np.sin(t)*(1-.0*in_),top+v,-.045+way*(b*np.cos(t)*in_+.012)],1)
    # never inside him
    for i,q in enumerate(p):
        at,n,_,d=tree.find_nearest(Vector(q))
        if d<.05 and (Vector(q)-at).dot(n)<.009:p[i]=np.array(at+n*.009)
    return p
def moving(ob,name,frames):
    """The places held by hand, frame by frame (only the pinned points take notice)."""
    path=f'{WORK}/{ob.name}-{name}.pc2'
    with open(path,'wb') as f:
        f.write(struct.pack('<12siiffi',b'POINTCACHE2\0',1,len(frames[0]),1.,1.,len(frames)))
        for x in frames:f.write(x.astype('<f4').tobytes())
    m=ob.modifiers.new(name,'MESH_CACHE');m.cache_format='PC2';m.filepath=path;m.frame_start=1
def threads(x,pairs,rest,rounds,*,smooth,goal=None,skin=None,gap=.006):
    """Bring every thread to the length it was cut with, from a smooth shape towards one with soft folds.
    With a skin the cloth stays outside it; goal: point -> where it is drawn to."""
    n=len(x);x=x.copy();share=np.bincount(pairs.ravel(),minlength=n)[:,None];tree=skin and BVHTree.FromPolygons(*skin);first=x.copy()
    if goal:at=np.array(list(goal));to=np.array(list(goal.values()))
    for k in range(rounds):
        u=k/rounds
        if u<smooth[1]:
            m=np.stack([np.bincount(pairs.ravel(),x[pairs[:,::-1].ravel(),c],n) for c in range(3)],1)/share;x+=(m-x)*smooth[0]*(1-u/smooth[1])
        for _ in range(4):
            d=x[pairs[:,1]]-x[pairs[:,0]];l=np.linalg.norm(d,axis=1);d*=((l-rest)/np.maximum(l,1e-9)*.5)[:,None]
            x+=np.stack([np.bincount(pairs[:,0],d[:,c],n)-np.bincount(pairs[:,1],d[:,c],n) for c in range(3)],1)/share*1.6
        if tree:
            for i,q in enumerate(x.tolist()):
                c,m,_,_=tree.find_nearest(q,.06)
                if c is not None and (Vector(q)-c).dot(m)<gap:x[i]=c+m*gap
        if goal:x[at]=first[at]+(to-first[at])*smooth_(u,0,.35)
    d=np.linalg.norm(x[pairs[:,1]]-x[pairs[:,0]],axis=1)/rest;print('  threads true to %.1f%% (worst %.0f%%)'%(np.abs(d-1).mean()*100,np.abs(d-1).max()*100));return x
class Sewn:
    """The pieces of a cut as one cloth: the points of a seam are one point, and every thread knows the length it was cut with."""
    def __init__(self,cut):
        self.cut=cut;self.root,self.to=cut.welded();self.count=np.bincount(self.to);self.tris=self.to[cut.tris];length={}
        for f,t in zip(cut.tris,self.tris):
            for k in range(3):length.setdefault((min(t[k],t[k-1]),max(t[k],t[k-1])),[]).append(np.linalg.norm(cut.flat[f[k]]-cut.flat[f[k-1]]))
        self.pairs=np.array(list(length));self.rest=np.array([np.mean(v) for v in length.values()])
    def mean(self,a):return np.stack([np.bincount(self.to,a[:,k])/self.count for k in range(a.shape[1])],1)
    def edge(self,*names):return sorted({int(self.to[i]) for n in names for i in self.cut.edge[n]})
    def close(self,start,goal,skin):
        """Close the seams round him: self.x lies smoothly over the skin, self.true is the shape the cloth is measured by."""
        self.x=threads(self.mean(start),self.pairs,self.rest,260,smooth=(.5,.8),goal=goal,skin=skin);self.true=threads(self.x,self.pairs,self.rest,400,smooth=(.12,.5))
    def on_skin(self,groups,skin,pose):
        """The bones each point goes with, from the skin under it. groups: [(points, faces of the skin they may lie on)]"""
        full=np.zeros((len(self.x),len(data['bones'])));times=sum(np.asarray(own,int) for own,_ in groups)
        for own,faces in groups:
            t=TRIS[faces];tree=BVHTree.FromPolygons(skin.tolist(),t.tolist())
            for i in np.flatnonzero(own):
                at,_,f,_=tree.find_nearest(Vector(self.x[i]));c=skin[t[f]];w=1/np.maximum(np.linalg.norm(c-np.array(at),axis=1),1e-4);w/=w.sum()*times[i]
                for k,s in zip(t[f],w):np.add.at(full[i],J[k],W[k]*s)
        inv=np.linalg.inv(np.einsum('nj,jab->nab',full,pose));self.full=full;self.bound=np.einsum('nab,nb->na',inv[:,:3,:3],self.x)+inv[:,:3,3]
    def dress(self,name,frames,keep,obstacle,pins,places,**kind):
        """Let it move with him through the frames. places: a body pose -> where the pinned points are then."""
        setup();me=bpy.data.meshes.new(name);me.from_pydata(self.true.tolist(),[],self.tris.tolist());ob=bpy.data.objects.new(name,me);bpy.context.collection.objects.link(ob)
        animated('body',obstacle[0][0],obstacle[1],obstacle[0]).collision.cloth_friction=kind.pop('skin',2) # (cotton slides on skin)
        memo={}
        for m in frames:
            if id(m) not in memo:memo[id(m)]=places(m)
        cloth(ob,pins,start=self.x,**kind);moving(ob,'ride',[memo[id(m)] for m in frames])
        # (the modifier that moves the held points has to come before the cloth)
        bpy.context.view_layer.objects.active=ob;ob.modifiers.move(len(ob.modifiers)-1,0);self.shapes=run(ob,len(frames),keep,name);self.shapes.update(sewn=self.x,true=self.true)
    def rims(self):
        edges={};link={}
        for a in self.tris:
            for k in range(3):e=(min(a[k],a[k-1]),max(a[k],a[k-1]));edges[e]=edges.get(e,0)+1
        for (a,b),c in edges.items():
            if c==1:link.setdefault(a,[]).append(b);link.setdefault(b,[]).append(a)
        rings=[];left=set(link)
        while left:
            now=left.pop();r=[now]
            while True:
                step=[v for v in link[now] if v in left]
                if not step:break
                now=step[0];left.discard(now);r.append(now)
            rings.append(r)
        return rings
    def save(self,name,region):
        cut,rings=self.cut,self.rims()
        out=dict(tris=self.tris,rings=np.array(rings,dtype=object),weights=self.full,bind=np.c_[self.bound,region],to=self.to,cut=cut.tris,flat=cut.laid_out(tailor.BOLT),seam=cut.seam_distance(),piece=cut.piece,names=np.array(cut.names))
        np.savez(f'{WORK}/{name}.npz',**out,**{'pose_'+k:v for k,v in self.shapes.items()},**{'edge_'+a+'_'+e:self.to[i] for (a,e),i in cut.edge.items()},**{'cut_edge_'+a+'_'+e:np.array(i) for (a,e),i in cut.edge.items()})
        print('saved',name,'points',len(self.root),'cut points',len(self.to),'rims',[len(r) for r in rings])
def wear(name,cut,held,*,wide,top,grow,worn,**kind):
    """A shirt: sewn on him with his arms held out, then he lowers and raises them. held: point -> the place it is held at."""
    pose=POSES['aside'][half];skin=carry(blend(pose),BARE+vertex_normals(BARE,TRIS)*grow);start=hold_up(cut,skin,pose,wide,top);one=Sewn(cut)
    # Neck and waist are drawn to their places; the cuffs stay where they are on the arms.
    cuffs=one.edge(('sleeveL','hem'),('sleeveR','hem'));first=one.mean(start);held={int(one.to[i]):q for i,q in held.items()};one.close(start,{**{i:first[i] for i in cuffs},**held},(skin.tolist(),TRIS.tolist()))
    # A sleeve goes with the arm, the rest with trunk and shoulders.
    sleeve=one.mean(np.array([[float(cut.names[k].startswith('sleeve'))] for k in cut.piece]))[:,0];at_arm=ARM[TRIS].mean(1);one.on_skin([(sleeve>0,at_arm>.25),(sleeve<1,at_arm<.80)],skin,pose)
    # The cuff rides with the outside of the arm; under the arm it is free.
    low=np.bincount(one.to,np.abs(cut.flat[:,0]))/one.count;end=low[cuffs].max();pins={i:1. for i in held};pins.update({i:HOLD_ON*(1-.95*float(smooth_(low[i]/end,.50,.85))) for i in cuffs})
    def places(m):y=one.x.copy();y[cuffs]=carry(np.einsum('nj,jab->nab',one.full[cuffs],m),one.bound[cuffs]);return y
    frames,keep=arms_round(pose);one.dress(name,frames,keep,worn(frames),pins,places,**kind);one.save(name,sleeve)
def around(pose,grow=0.):
    skin=carry(blend(pose),BARE+vertex_normals(BARE,TRIS)*grow);head=HEAD
    return BVHTree.FromPolygons(np.concatenate([skin,head]).tolist(),np.concatenate([TRIS,HEAD_TRIS+len(skin)]).tolist())
SEAM=np.radians(101)           # where the shoulder seam meets the neck, round from the front
def tee():
    cut=tailor.Cut(*tailor.tee(),.0145);both=around(POSES['aside'][half]);held={}
    for name,a,b in (('front',SEAM,-SEAM),('back',SEAM,2*np.pi-SEAM)):
        e=cut.edge[name,'neck'];held.update(zip(e,along(both,neckline,a,b,len(e),AXIS,.0035)))
    # Tucked in behind the belt, gathered evenly.
    for name,a,b in (('front',-np.pi/2,np.pi/2),('back',-np.pi/2,-1.5*np.pi)):
        e=cut.edge[name,'hem'];e=e if cut.flat[e[0],0]<0 else e[::-1];held.update(zip(e,along(both,lambda at:1.030,a,b,len(e),.0,.004)))
    wear('tee',cut,held,wide=.288,top=1.592,grow=0.,worn=lambda frames:body_frames(frames,room=True),ease=0.,mass=.18,bend=2.5,stretch=16,friction=1.5)
def jacket():
    cut=tailor.Cut(*tailor.jacket(),.0155);both=around(POSES['aside'][half],.008);held={}
    line=lambda at:neckline(at)+.004;e=cut.edge['yoke','neck'];held.update(zip(e,along(both,line,SEAM,2*np.pi-SEAM,len(e),AXIS,.005)))
    # The fronts are held for a hand's breadth from the shoulder seam and hang free from there.
    for name,s in (('left',1),('right',-1)):
        e=cut.edge[name,'neck'];e=e if cut.flat[e[0],1]>cut.flat[e[-1],1] else e[::-1];q=along(both,line,s*SEAM,s*.35,60,AXIS,.005);d=np.r_[0,np.cumsum(np.linalg.norm(np.diff(q,axis=0),axis=1))];f=np.r_[0,np.cumsum(np.linalg.norm(np.diff(cut.flat[e],axis=0),axis=1))]
        held.update({i:np.array([np.interp(t,d,q[:,k]) for k in range(3)]) for i,t in zip(e,f) if t<.045})
    def dressed(frames):return body_frames(frames,grow=.012,room=True)
    wear('jacket',cut,held,wide=.318,top=1.604,grow=.012,worn=dressed,ease=0.,mass=.22,bend=3.5,stretch=18,distance=.004,friction=1.5)
WAIST=1.040                   # the seam under the waistband
def step_in(cut):
    """The trousers round him before they are sewn: a tube round each leg, which opens into one round the hips."""
    line=lambda name,e:cut.flat[cut.edge[name,e]];p=np.zeros((len(cut.flat),3))
    def across(name,y):
        # the piece at this height, from its inner to its outer edge (for the left leg)
        s=1 if name.endswith('L') else -1;inner=np.concatenate([line(name,'inseam'),line(name,'rise')])*[s,1];inner=inner[np.argsort(inner[:,1],kind='stable')];outer=line(name,'side')*[s,1];outer=outer[np.argsort(outer[:,1])]
        return np.interp(y,inner[:,1],inner[:,0]),np.interp(y,outer[:,1],outer[:,0])
    for name in ('frontL','frontR','seatL','seatR'):
        k=cut.of(name);s=1 if name.endswith('L') else -1;x,y=cut.flat[k].T*np.array([[s],[1]]);fi,fo=across('front'+name[-1],y);bi,bo=across('seat'+name[-1],y);f,b=fo-fi,bo-bi;behind=name.startswith('seat');height=WAIST+y
        share=f/(f+b)*np.pi;turn=(x-(fi+fo)/2)/f*2*share if not behind else np.pi-(x-(bi+bo)/2)/b*2*(np.pi-share)
        r_=(f+b)/(2*np.pi);lx=np.interp(height,[.60,.89],[.1015,.120]);lz=np.interp(height,[.10,.20,.30,.45,.535,.72,.88],[.030,.005,-.025,-.028,-.004,.013,.002]);u,v=np.sin(turn),np.cos(turn);leg=np.stack([lx+r_*u,height,lz+r_*v],1)
        # round the boot where that is wider
        T=np.array(LAST);w,heel,toe=(np.interp(height,T[:,0],T[:,j]) for j in (1,2,3));e=(np.abs(u)**2.6+np.abs(v)**2.6)**(-1/2.6);boot=np.stack([.1015+(w+.010)*u*e,height,(heel+toe)/2+((toe-heel)/2+.010)*v*e],1)
        c=np.stack([np.full(len(x),.1015),height,(heel+toe)/2],1);wider=(height<.215)&(np.linalg.norm(boot-c,axis=1)>np.linalg.norm(leg-c,axis=1));leg[wider]=boot[wider]
        # round the hips: fronts meet in the middle in front, seats behind
        F=fo;B_=bo-np.clip(bi,0,None);beta=np.pi*F/(F+B_);turn=x/F*beta if not behind else np.pi-(x-np.clip(bi,0,None))/B_*(np.pi-beta);hips=np.stack([.205*np.sin(turn),height,-.006+.152*np.cos(turn)],1)
        m=smooth_(y,-.187,-.085)[:,None];q=leg*(1-m)+hips*m;p[k]=q*[s,1,1]
    return p
# The folds the trousers have kept from being worn (the user, 2026-12-30: the slack hangs at even distances, it wants chance in it). Left to itself the simulated cloth
# lies in soft waves of one breadth from hip to hem, the same on both legs. Real ones are flat, with a few folds of any length and slant, and no leg like the other. So the
# cloth remembers these, and is stiff enough not to wave in between: piece, from here to there on the pattern (out from the middle seam, down from the waistband),
# breadth, height, how far it bows. Steep on one side, gentle on the other. All are low, and all lie above the knee, where fork and seat draw the cloth. From there down it
# hangs smooth, all round (KNEE, below): on a straight leg the cloth's own weight draws it flat, and nothing holds a fold up, neither at the knee ("standing upright there are
# no creases at the knee", the user, the same day, of folds that stood out there) nor above a hem that ends over the ankle. What the knee gathers, it gathers bent: that is
# in the shape of him sitting.
FOLDS=[
    ('frontL',.01,-.19,.16,-.31,.016,.0095,.012),('frontL',.03,-.27,.10,-.36,.012,.0047,0),('frontR',.02,-.215,.13,-.375,.0176,.0076,.012),
    ('seatL',.0,-.265,.18,-.225,.017,.009,.010),('seatL',.03,-.345,.16,-.375,.015,.004,.006),('seatR',.05,-.345,.24,-.215,.018,.009,-.012)]
KNEE=(-.37,-.43)               # from the first height on the pattern to the second the cloth goes over into smooth
def remembered(one):
    cut=one.cut;high=np.zeros(len(cut.flat))
    for piece,u0,y0,u1,y1,wide,deep,bow in FOLDS:
        k=cut.of(piece);p=np.stack([np.abs(cut.flat[k,0])*np.sign(cut.flat[k,0]*(1 if piece.endswith('L') else -1)),cut.flat[k,1]],1);a,b=np.array([u0,y0]),np.array([u1,y1]);d=b-a;long=np.hypot(*d);d/=long;t=((p-a)@d)/long;off=(p-a)@np.array([-d[1],d[0]])-bow*4*t*(1-t)
        # (its breadth and height go up and down along it, and it runs out at both ends)
        w=wide*(.75+.5*t);end=smooth_(t,-.12,.30)*smooth_(t,1.15,.62);q=off/w;high[k]+=deep*end*np.where(q>0,np.exp(-(q/.75)**2),np.exp(-(q/1.7)**2)-.35*np.exp(-((q+2.6)/1.1)**2))
    return np.bincount(one.to,high)/one.count
def calmed(one,x,keep,turns=12,back=.6):
    """The cloth without its small ripples (under about 5 cm from one to the next: they come as far apart as the points are): the folds themselves and all larger shape stay.
    (back: how far each turn lets out again what it drew in. With .6 it takes few turns, but many of them blow the leg up; .52 can go on for long.)"""
    a=np.r_[one.pairs[:,0],one.pairs[:,1]];b=np.r_[one.pairs[:,1],one.pairs[:,0]];n=len(x);deg=np.bincount(a,minlength=n)[:,None];q=x.copy()
    for _ in range(turns):
        for step in (.5,-back):q=q+(np.stack([np.bincount(a,q[b,k],n) for k in range(3)],1)/deg-q)*step
    # (in and out only: moved along itself, the cloth would draw its seams into waves)
    m=vertex_normals(q,one.tris);return x+m*(((q-x)*m).sum(1)*(1-keep))[:,None]
def lying(x,here,body,air):
    """The cloth let down on the skin under it: what stands off by more than `air` comes four fifths of the rest nearer."""
    tree=BVHTree.FromPolygons(body[0][0].tolist(),body[1].tolist());x=x.copy();far=[]
    for i in np.flatnonzero(here>0):
        at,m,_,d=tree.find_nearest(Vector(x[i]));out=(Vector(x[i])-at).dot(m);far.append((d if out>0 else 0,here[i]))
        if out>0 and d>air:x[i]+=(np.array(at)-x[i])*(.8*(d-air)/d*here[i])
    far=np.array(far);print('  on the lap the cloth stood off %.1f mm, at most %.1f'%(np.average(far[:,0],weights=far[:,1])*1000,far[far[:,1]>.9,0].max()*1000));return x
def bent(l,r):
    """His left leg as far down as in one frame of sitting down, his right as far as in another."""
    key=(l,r)
    if key not in bent.made:
        m=POSES['sit'][l].copy() if l>=0 else REST.copy();other=POSES['sit'][r] if r>=0 else REST
        for i,b in enumerate(data['bones']):
            if ' R_' in b:m[i]=other[i]
        bent.made[key]=m
    return bent.made[key]
bent.made={}
def trousers():
    cut=tailor.Cut(*tailor.trousers(),.015);one=Sewn(cut)
    # (his arms hang beside the hips: they are no part of what the trousers lie on)
    def legs(frames):q,t=body_frames(frames,True);return q,t[~(np.r_[ARM,np.zeros(len(q[0])-N)][t].max(1)>.3)]
    skin,faces=legs([REST]);skin=skin[0];tree=BVHTree.FromPolygons(skin.tolist(),faces.tolist());start=step_in(cut)
    # The waistband lies round the hips, a little off the skin: the T-shirt goes in behind it.
    k=np.flatnonzero(cut.of('band'));x,y=cut.flat[k].T;part=(x/tailor.BAND[0])%1;rows=[]
    for h in (0,1):
        q=ring(tree,lambda at:WAIST+h*tailor.BAND[1],np.linspace(0,2*np.pi,181),0,.009);s=np.r_[0,np.cumsum(np.linalg.norm(np.diff(q,axis=0),axis=1))];print('  waist at %.3f: %.3f round, the band is cut %.3f'%(WAIST+h*tailor.BAND[1],s[-1],tailor.BAND[0]));rows.append(np.stack([np.interp(part*s[-1],s,q[:,j]) for j in range(3)],1))
    t=(y/tailor.BAND[1])[:,None];start[k]=rows[0]*(1-t)+rows[1]*t;held={int(one.to[i]):q for i,q in zip(k,start[k])}
    one.close(start,held,(skin.tolist(),faces.tolist()))
    # Each leg goes with its own half of him.
    own=lambda s:one.mean(np.array([[float(cut.names[j].endswith(s) or cut.names[j]=='band')] for j in cut.piece]))[:,0]>0
    middle=BARE[TRIS].mean(1)[:,0];trunk=ARM[TRIS].mean(1)<.3;band=one.mean(cut.of('band')[:,None].astype(float))[:,0]>0
    one.on_skin([(own('L')&~band,trunk&(middle>-.012)),(own('R')&~band,trunk&(middle<.012)),(band,trunk)],skin[:N],REST)
    foot=np.bincount(one.to,cut.flat[:,1])/one.count+tailor.LENGTH
    # When he sits, the band is drawn down a little behind.
    lean={id(m):(j+1)/len(POSES['sit']) for j,m in enumerate(POSES['sit'])};fixed=np.array(list(held));down=.024*smooth_(-one.x[fixed][:,2],0,.09)
    def places(m):q=one.x.copy();q[fixed,1]-=down*lean.get(id(m),0);return q
    # He puts them on, bends the right knee and then the left, each as far as it likes, and stands: the cloth settles otherwise on either leg. The hems hang free, turned up
    # above the ankle: nothing holds the leg up in folds. Then he sits.
    steps=[];now=(-1,-1)
    for l,r,n,stay in ((-1,24,20,4),(-1,5,14,0),(17,2,15,5),(-1,-1,16,0)):
        for k in range(1,n+1):u=k/n;u=u*u*(3-2*u);steps.append((bent(round(now[0]+(l-now[0])*u),round(now[1]+(r-now[1])*u)),1))
        now=(l,r);steps.append((bent(l,r),stay))
    frames=timeline([(REST,26)]+steps+[(REST,46)]);stood=len(frames);frames+=timeline([(m,2) for m in POSES['sit']]+[(POSES['sit'][-1],35)])
    rng=np.random.default_rng(11);chance=lambda n,lo,hi:sum(np.sin(one.x@(lambda v:v/np.linalg.norm(v))(rng.normal(0,1,3))*2*np.pi/rng.uniform(lo,hi)+rng.uniform(0,6.3)) for _ in range(n))
    kept=remembered(one);kept[list(held)]=0
    for name in ('x','true'):p=getattr(one,name);setattr(one,name,p+vertex_normals(p,one.tris)*kept[:,None])
    # Washed and worn, the cloth is not equally stiff all over. Along the seams it lies fourfold.
    hard=smooth_(chance(6,.13,.34)/1.7,-.6,.9);seam=np.zeros(len(one.x));seam[one.edge(*[(n,k) for n in ('frontL','frontR') for k in ('side','inseam')])]=.8;stiff=np.maximum(hard,seam);hem=foot<tailor.TURNUP;stiff[hem]=np.maximum(stiff[hem],.35)
    one.dress('trousers',frames,{stood:'rest',len(frames):'sit'},legs(frames),{i:1. for i in held},places,ease=0.,mass=.30,bend=28,stretch=22,friction=14,skin=16,quality=11,stiff=dict(enumerate(stiff)),stiffest=85)
    # (hem, waistband and fork keep their own shape; the folds most of theirs, and where the cloth is soft some of the small ripples stay)
    p=one.shapes['rest'];rise=p[one.edge(*[(n,'rise') for n in ('frontL','frontR','seatL','seatR')])];near=np.array([np.linalg.norm(rise-q,axis=1).min() for q in p])
    keep=np.maximum.reduce([smooth_(-foot,-tailor.TURNUP-.035,-tailor.TURNUP-.010),1-smooth_(near,.02,.07),smooth_(foot,tailor.LENGTH-.05,tailor.LENGTH-.02),.9*smooth_(np.abs(kept),.0015,.004),.45*(1-hard)])
    front=one.mean(np.array([[float(cut.names[k].startswith('front'))] for k in cut.piece]))[:,0];y=foot-tailor.LENGTH;leg=smooth_(y,KNEE[0],KNEE[1])*smooth_(foot,tailor.TURNUP+.012,tailor.TURNUP+.045)
    one.shapes['rest']=calmed(one,calmed(one,p,keep*(1-leg)),1-leg,45,.52)
    # Sitting, the cloth lies on his thighs, where his hands rest, and the folds of standing are gone there. (Stiff as it is, it stood off in a bridge from knee to hip.)
    lap=smooth_(front,.3,.9)*smooth_(y,-.50,-.42)*smooth_(y,-.08,-.15)
    # (and the hem, four layers thick, does not fold: where it did, the leg came out through its own turn-up)
    low=smooth_(foot,tailor.TURNUP+.060,tailor.TURNUP+.020);one.shapes['sit']=calmed(one,one.shapes['sit'],1-low,30,.52)
    one.shapes['sit']=lying(calmed(one,one.shapes['sit'],1-lap,20),lap,legs([POSES['sit'][-1]]),.006)
    one.save('trousers',np.zeros(len(one.x)))
for g in ('trousers','tee','jacket'):
    if g in only:globals()[g]()
