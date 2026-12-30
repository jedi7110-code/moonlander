"""Drape the T-shirt anew over an arm that is raised high: Blender's cloth, from the hanging arm up to one moment.

  node studies/clothes/export-raised.mjs WORK/raised.json
  Blender -b --factory-startup --python studies/clothes/drape_raised.py -- WORK CLOTHES.bin 0,1,2      (moments of raised.json; run several side by side)

Writes WORK/raise-<moment>.npz: where every point of the cloth lies then. raised.py makes the shapes of the file from them.
Collar and belt hold the shirt, the outside of the cuff rides with the arm; all between moves as cloth does, with the length
it was cut with, over the body and over itself.
"""
import bpy,json,os,struct,sys,time
import numpy as np
from mathutils import Matrix,Quaternion,Vector
from mathutils.bvhtree import BVHTree
HERE=os.path.dirname(os.path.abspath(__file__));sys.path.insert(0,HERE)
from cuffs import views,unit,ramp
from sleeves import sleeve_bones,PLACE
SHELL=0
RAISE,REST=int(os.environ.get('RAISE','50')),int(os.environ.get('SETTLE','40')) # frames: the arm goes up, the cloth settles
mat=lambda v:np.array(v,float).reshape(4,4).T
def entry(path,name):
    raw=open(path,'rb').read();n=struct.unpack('<I',raw[4:8])[0];heads=json.loads(raw[8:8+n]);ends=[h['bytes'] for h in heads[1:]]+[len(raw)-8-n]
    for h,e in zip(heads,ends):
        if h['name']==name:return h,raw[8+n+h['bytes']:8+n+e]

class Shirt:
    """The T-shirt of the file with its seams closed: one point for each place."""
    def __init__(self,head,data):
        view=self.view=views(head,data);self.head=head;part=view['part'];key=np.concatenate([view['pattern'],part[:,None]],1).astype(int)
        _,to=np.unique(key,axis=0,return_inverse=True);self.to=to=to.ravel();size=self.size=to.max()+1;self.many=np.bincount(to,minlength=size)
        mean=self.mean;self.P=mean(view['pattern']/16000.);self.X=mean(view['rest']/16000.);self.kind=np.zeros(size,int);self.kind[to]=part
        self.shape={k:mean(view[k]/16000.) for k in head['poses'] if k in('forward','aside','half')};self.faces=to[view['index'].astype(int)];self.cloth=self.faces[(self.kind[self.faces]==SHELL).all(1)]
        self.cloth=self.cloth[(self.cloth[:,0]!=self.cloth[:,1])&(self.cloth[:,1]!=self.cloth[:,2])&(self.cloth[:,0]!=self.cloth[:,2])]
        w=view['weights']/255.;self.w=w/w.sum(1,keepdims=True);one=np.zeros(size,int);one[to]=np.arange(len(to));self.one=one
        full=np.zeros((size,len(head['bones'])));np.add.at(full,(to[:,None],view['joints']),self.w);self.full=full/self.many[:,None]
        self.arm=self.full[:,[i for i,b in enumerate(head['bones']) if b.endswith('_sleeve') or 'elbow' in b]].sum(1)+self.full[:,[i for i,b in enumerate(head['bones']) if b.endswith('_cap')]].sum(1)/2
        flat=view['flat']/16000.;long={}
        tri=view['index'].astype(int);wide=(part[tri]==SHELL).all(1)
        for f,g in zip(tri[wide],self.faces[wide]):
            for k in range(3):
                if g[k]!=g[k-1]:long.setdefault((min(g[k],g[k-1]),max(g[k],g[k-1])),[]).append(np.linalg.norm(flat[f[k]]-flat[f[k-1]]))
        self.pairs=np.array(list(long));self.cut=np.array([np.mean(v) for v in long.values()])
        rim=np.full(size,255);np.minimum.at(rim,to,view['rim']);e,c=np.unique(np.sort(np.concatenate([self.cloth[:,[0,1]],self.cloth[:,[1,2]],self.cloth[:,[2,0]]]),1),axis=0,return_counts=True);edge=np.zeros(size,bool);edge[e[c==1].ravel()]=True;self.edge=edge
        self.collar=edge&(self.arm<.5)&(self.P[:,1]>1.4);self.hem=edge&(self.arm>.5)
    def mean(self,a):return np.stack([np.bincount(self.to,a[:,k],self.size)/self.many for k in range(a.shape[1])],1)
half_=lambda P,side:ramp((P[:,0]*side+.05)/.10)

class Man:
    """The bare body in the frame of his chest, his bones between standing and one of the moments."""
    def __init__(self,moments):
        self.m=moments;self.names=moments['bones'];self.at={q:i for i,q in enumerate(self.names)};self.places=np.array(moments['places'])
        body=json.load(open(os.path.join(HERE,'../../public/assets/obs/milo/body.json')));self.skin=np.array(body['positions']).reshape(-1,3);self.normal=np.array(body['normals']).reshape(-1,3);self.region=np.array(body['armRegions'])
        self.J=np.array(moments['joints']).reshape(-1,4);W=np.array(moments['weights']).reshape(-1,4);self.W=W/W.sum(1,keepdims=True);F=np.array(body['indices']).reshape(-1,3);y=self.skin[F]
        self.F=F[(y[:,:,1]>1.15).all(1)&(np.abs(y[:,:,0])<.30).all(1)];self.stand=self.bones(moments['stand']) # (F: what the free part of the shirt can touch)
    def bones(self,m):
        left=mat(m['to'])@mat(m['world'])@mat(m['unbind']);right=mat(m['bind']);return np.array([left@mat(v)@right for v in m['matrices']])
    def between(self,end,t):
        """Bones t of the way from standing to `end`: every joint turns by the shortest way about its own place, the arm's with the chest, the forearm's with the arm."""
        out=end.copy();A=self.stand
        def part(a,b,c):
            q=Matrix((b[:3,:3]).tolist()).to_quaternion();p=Matrix((a[:3,:3]).tolist()).to_quaternion();R=np.array(p.slerp(q,t).to_matrix());at=(a@np.r_[c,1])[:3]*(1-t)+(b@np.r_[c,1])[:3]*t;M=np.eye(4);M[:3,:3]=R;M[:3,3]=at-R@c;return M
        for i,name in enumerate(self.names):
            s=name.split()[-1]
            if s[:2] in('L_','R_') and s not in('L_leg','R_leg','L_knee','R_knee','L_boot','R_boot') or ' held ' in name:continue
            out[i]=part(A[i],end[i],self.places[i])
        for l in 'LR':
            arm,elbow=self.at[f'Milo skin {l}_arm'],self.at[f'Milo skin {l}_elbow'];out[arm]=part(A[arm],end[arm],self.places[arm]);inv=np.linalg.inv
            low=part(inv(A[arm])@A[elbow],inv(end[arm])@end[elbow],self.places[elbow]);out[elbow]=out[arm]@low
            for i,name in enumerate(self.names):
                if i not in(arm,elbow) and name.startswith(f'Milo skin {l}') and not name.endswith(('_leg','_knee','_boot')):out[i]=out[elbow]@inv(end[elbow])@end[i]
        return out
    def body(self,S,slim=None):
        p=self.skin if slim is None else self.skin+self.normal*slim[:,None];M=np.einsum('nk,nkab->nab',self.W,S[self.J]);return np.einsum('nab,nb->na',M[:,:3,:3],p)+M[:,:3,3]
    def slim(self):
        """Between arm and ribs two layers of cloth need room."""
        x,y=np.abs(self.skin[:,0]),self.skin[:,1];s=lambda v,a,b:ramp((v-a)/(b-a));flank=(1-s(self.region,.2,.5))*s(x,.10,.15)*s(y,1.16,1.24)*s(y,1.44,1.38);return -.008*flank
    def cloth(self,shirt,S,shares,given=False):
        """The shirt as the cabin bends it: with the bones, and the shapes for arms forward and out.
        given: S has the bones of the sleeves as the game posed them in that moment (the bones of a moment as it was written
        out), and they are taken so. Else they are worked out from the arm, as on the way to a moment, which is close but
        not the same wherever the shoulder is shrugged: by up to 10 degrees with the cat teaser."""
        own=[]
        for b in shirt.head['bones']:
            l=b[len('Milo skin ')];part=b.split('_')[-1];own.append(sleeve_bones(S[self.at[f'Milo skin {l}_arm']],PLACE(-1 if l=='L' else 1))[part=='cap'] if part in('sleeve','cap') and not(given and b in self.at) else S[self.at[b]])
        M=np.einsum('nj,jab->nab',shirt.full,np.array(own));p=shirt.X+sum(shirt.shape[k]*(w*half_(shirt.P,s))[:,None] for k,s,w in shares if k in shirt.shape);return np.einsum('nab,nb->na',M[:,:3,:3],p)+M[:,:3,3],M
    def shares(self,S):
        """poseCloth in milo-clothes.js"""
        out=[]
        for l,side in(('L',-1),('R',1)):
            R=S[self.at[f'Milo skin {l}_arm']][:3,:3];way=R@np.array([0,-1,0]);lift=np.arccos(np.clip(-way[1],-1,1));flat=np.hypot(way[0],way[2]) or 1
            for k,v in(('forward',way[2]),('aside',way[0]*side)):p=max(0,v)/flat;p=min(1,p*1.8) if k=='forward' and way[0]*side<0 else p;out.append((k,side,min(1,lift/1.5)*p*p))
            u=min(1,lift/1.5);out.append(('half',side,(4*u*(1-u)*ramp(u/.25) if u<.5 else 1-.55*(2*u-1)**2)*out[-2][2]/max(u,1e-6)))
        return out
def true_shape(x,pairs,rest,rounds=400):
    """Every thread at its own length, from a smooth shape (threads in drape.py)."""
    n=len(x);x=x.copy();share=np.maximum(np.bincount(pairs.ravel(),minlength=n),1)[:,None]
    for k in range(rounds):
        u=k/rounds
        if u<.5:m=np.stack([np.bincount(pairs.ravel(),x[pairs[:,::-1].ravel(),c],n) for c in range(3)],1)/share;x+=(m-x)*.12*(1-u/.5)
        for _ in range(3):
            d=x[pairs[:,1]]-x[pairs[:,0]];l=np.linalg.norm(d,axis=1);d*=((l-rest)/np.maximum(l,1e-9)*.5)[:,None];x+=np.stack([np.bincount(pairs[:,0],d[:,c],n)-np.bincount(pairs[:,1],d[:,c],n) for c in range(3)],1)/share*1.6
    d=np.linalg.norm(x[pairs[:,1]]-x[pairs[:,0]],axis=1)/rest;print('  threads true to %.1f%%'%(np.abs(d-1).mean()*100));return x
def calm(Y,shirt,tree,rounds=36,off=.0045,most=.017):
    """Take the small crumples out: each point goes towards the middle of its neighbours and back by nearly as much, so that the
    large folds stay, and never into the skin. Collar and hem keep their lines. The sleeve keeps to the arm: hanging off it by
    more than `most`, it lets one look past the end of the arm that is drawn."""
    a,b=np.r_[shirt.pairs[:,0],shirt.pairs[:,1]],np.r_[shirt.pairs[:,1],shirt.pairs[:,0]];n=np.maximum(np.bincount(a,minlength=shirt.size),1)[:,None];near=lambda v:np.stack([np.bincount(a,v[b,j],shirt.size) for j in range(3)],1)/n
    # (between arm and chest the skin pushes from both sides: there the cloth keeps no distance of its own, or it runs in zigzags)
    keep=off*(.25+.75*np.maximum(ramp((shirt.arm-.60)/.30),1-ramp(shirt.arm/.15)))
    free=ramp((shirt.P[:,1]-1.15)/.10);free[shirt.kind!=SHELL]=0;free[shirt.edge]=0;free=free[:,None];Y=Y.copy();go=np.flatnonzero((shirt.kind==SHELL)&(shirt.P[:,1]>1.18))
    # (hem and collar are lines: smoothed along themselves only)
    ring=shirt.edge[a]&shirt.edge[b];m=np.maximum(np.bincount(a[ring],minlength=shirt.size),1)[:,None];along=lambda v:np.stack([np.bincount(a[ring],v[b[ring],j],shirt.size) for j in range(3)],1)/m
    top=free*(1-ramp((shirt.arm-.55)/.35))[:,None] # (the sleeve is a tube: it would shrink on to the arm)
    for r in range(rounds):
        Y+=(near(Y)-Y)*.55*free;Y+=(along(Y)-Y)*.5*shirt.hem[:,None];Y-=(near(Y)-Y)*(.57*free-(.13*top if r<rounds*.7 else .0));Y-=(along(Y)-Y)*.52*shirt.hem[:,None]
        if r%4==3:
            # (in the armpit the skin itself is folded: only skin that faces the way the cloth does counts)
            f=np.cross(Y[shirt.cloth[:,1]]-Y[shirt.cloth[:,0]],Y[shirt.cloth[:,2]]-Y[shirt.cloth[:,0]]);face=np.zeros_like(Y)
            for k in range(3):np.add.at(face,shirt.cloth[:,k],f)
            face=unit(face)
            for i in go:
                q,w,_,d=tree.find_nearest(Vector(Y[i]),.04 if shirt.arm[i]>.2 else .11)
                if q is not None and np.dot(w,face[i])>.35:
                    e=(Vector(Y[i])-q).dot(w)
                    if e<keep[i]:Y[i]+=np.array(w)*(keep[i]-e)*.8
                    elif e>most and shirt.arm[i]>.6:Y[i]-=np.array(w)*(e-most)*.3*ramp((shirt.arm[i]-.6)/.3)
    return Y
def arm_only(F,skin,region):
    """the faces of the upper arms"""
    return F[(region[F]>.5).all(1)&(skin[F][:,:,1]<1.44).all(1)]
def cached(path,frames):
    with open(path,'wb') as f:
        f.write(struct.pack('<12siiffi',b'POINTCACHE2\0',1,len(frames[0]),1.,1.,len(frames)))
        for p in frames:f.write(p.astype('<f4').tobytes())
def follows(ob,name,path):
    m=ob.modifiers.new(name,'MESH_CACHE');m.cache_format='PC2';m.filepath=path;m.frame_start=1;return m
def mesh(name,p,t):
    me=bpy.data.meshes.new(name);me.from_pydata(p.tolist(),[],[tuple(int(i) for i in f) for f in t]);ob=bpy.data.objects.new(name,me);bpy.context.collection.objects.link(ob);return ob
def drape(work,shirt,man,k):
    t0=time.time();m=man.m['moments'][k];end=man.bones(m);n=RAISE+REST;path=[man.between(end,float(ramp(min(1,f/RAISE)))) for f in range(RAISE+1)]+[end]*(n-RAISE-1)
    memo={};slim=man.slim();flesh=[];places=[]
    for S in path:
        if id(S) not in memo:memo[id(S)]=(man.body(S,slim),man.cloth(shirt,S,man.shares(S))[0])
        flesh.append(memo[id(S)][0]);places.append(memo[id(S)][1])
    own=np.flatnonzero(shirt.kind==SHELL);back=np.full(shirt.size,-1);back[own]=np.arange(len(own));tris=back[shirt.cloth];pairs=back[shirt.pairs]
    # No thread is longer than it was cut, nor longer than it ever was as he wore it (the shirt was taken in since).
    worn=np.max([np.linalg.norm((lambda q:q[shirt.pairs[:,0]]-q[shirt.pairs[:,1]])(shirt.X+shirt.shape[s] if s else shirt.X),axis=1) for s in(None,'forward','aside')],0);long=np.minimum(shirt.cut,worn*1.02)
    bpy.ops.wm.read_factory_settings(use_empty=True);s=bpy.context.scene;s.gravity=(0,-9.81,0);s.render.fps=30
    he=mesh('body',flesh[0],man.F);cached(f'{work}/body-{k}.pc2',flesh);follows(he,'cache',f'{work}/body-{k}.pc2');he.modifiers.new('solid','COLLISION');c=he.collision;c.thickness_outer=.003;c.thickness_inner=.02;c.cloth_friction=2;c.use_culling=True;c.use_normal=False
    start=places[0][own];ob=mesh('tee',true_shape(start,pairs,long),tris);ob.shape_key_add(name='sewn');on=ob.shape_key_add(name='put on');on.data.foreach_set('co',start.astype(np.float32).ravel());on.value=1
    # held: the collar, the shirt tucked into the belt, and the outside of the cuffs on the arm
    P=shirt.P[own];near=np.linalg.norm(P[:,None]-shirt.P[shirt.collar][None],axis=2).min(1);pin=np.maximum(1-ramp((near-.012)/.030),1-ramp((P[:,1]-1.13)/.10));pin=np.maximum(pin,shirt.hem[own]*.93)
    g=ob.vertex_groups.new(name='pin')
    for i,w in enumerate(pin):
        if w>.002:g.add([i],float(w),'REPLACE')
    follows(ob,'ride',f'{work}/tee-{k}.pc2');cached(f'{work}/tee-{k}.pc2',[p[own] for p in places])
    q=ob.modifiers.new('cloth','CLOTH');c=q.settings;c.quality=7;c.mass=.18;c.air_damping=1.6;c.tension_stiffness=12;c.compression_stiffness=float(os.environ.get('CRUSH','2'));c.shear_stiffness=3;c.bending_stiffness=float(os.environ.get('BEND','25'));c.tension_damping=c.compression_damping=8;c.shear_damping=8;c.bending_damping=.6
    c.rest_shape_key=ob.data.shape_keys.key_blocks['sewn'];c.vertex_group_mass='pin';c.pin_stiffness=1;h=q.collision_settings;h.use_collision=True;h.collision_quality=3;h.distance_min=.003;h.friction=1.5;h.use_self_collision=True;h.self_distance_min=.0025;h.self_friction=3
    q.point_cache.frame_start=1;q.point_cache.frame_end=n;s.frame_start=1;s.frame_end=n
    for f in range(1,n+1):
        s.frame_set(f)
    me=ob.evaluated_get(bpy.context.evaluated_depsgraph_get()).data;a=np.empty(len(me.vertices)*3,np.float32);me.vertices.foreach_get('co',a);Y=np.zeros((shirt.size,3));Y[own]=a.reshape(-1,3)
    raw=Y.copy();Y=calm(Y,shirt,BVHTree.FromPolygons(flesh[-1].tolist(),man.F.tolist()));d=np.linalg.norm(Y[shirt.pairs[:,0]]-Y[shirt.pairs[:,1]],axis=1)/long;np.savez(f'{work}/raise-{k}.npz',Y=Y,raw=raw,before=places[-1]);[os.remove(f'{work}/{b}-{k}.pc2') for b in('body','tee')]
    print('moment %d %s %.1f s side %d: threads %.2f .. %.2f, %.0f s'%(k,m['motion'],m['t'],m['side'],np.percentile(d,1),np.percentile(d,99),time.time()-t0),flush=True)
if __name__=='__main__':
    work,path,which=sys.argv[sys.argv.index('--')+1:][:3];moments=json.load(open(work+'/raised.json'));shirt=Shirt(*entry(path,'tee'));man=Man(moments)
    for k in which.split(','):drape(work,shirt,man,int(k))
