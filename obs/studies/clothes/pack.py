"""Finish the draped garments and write the file the cabin loads.

  Blender -b --factory-startup --python studies/clothes/pack.py -- WORK public/assets/obs/milo/clothes.bin

Turned hems, the collar, belt and pockets are laid on the cloth as points of its
surface (triangle, place in it, height above it, plus a fixed offset), so that they
follow it through every pose. Each pose is stored as the shape at rest and what the
cloth adds to plain skinning in that pose.
"""
import gzip,json,struct,sys,heapq
import numpy as np
from mathutils.bvhtree import BVHTree
from mathutils import Vector
argv=sys.argv[sys.argv.index('--')+1:];WORK,OUT=argv[:2]
data=json.load(open(WORK+'/body.json'));B=len(data['bones'])
mats=lambda flat:np.array(flat).reshape(-1,4,4).transpose(0,2,1)
FRAME={'rest':mats(data['rest']),**{k:mats(v[-1]) for k,v in data['poses'].items()}};FRAME['aside']=FRAME['over']
SHELL,INSIDE,RIB,POCKET,FLAP,BELT,BUCKLE,TURNED=range(8)
TURNUP=.046                  # as in tailor.py
unit=lambda v:v/np.maximum(np.linalg.norm(v,axis=-1,keepdims=True),1e-9)
def normals(p,t):
    n=np.cross(p[t[:,1]]-p[t[:,0]],p[t[:,2]]-p[t[:,0]]);out=np.zeros_like(p)
    for k in range(3):np.add.at(out,t[:,k],n)
    return unit(out)

class Garment:
    def fall_straight(self,x):
        """From the knee the cloth falls to the boot in a line. The cloth as it was draped clings to the shin on
        the way and comes out again over the instep, which makes the leg look bent halfway down. Round the
        middle of each leg it is let out to the line between its girth under the knee and at the hem."""
        x=x.copy();top,low=.500,.185;y=self.bind[:,1]
        for side in(-1,1):
            own=np.flatnonzero((self.bind[:,0]*side>0)&(y<top+.02));near=lambda h,w=.018:own[abs(y[own]-h)<w]
            mid=lambda i:(x[i][:,[0,2]].min(0)+x[i][:,[0,2]].max(0))/2
            c0,c1=mid(near(top)),mid(near(low));t=np.clip((top-y[own])/(top-low),0,1);c=c0+(c1-c0)*t[:,None]
            d=x[own][:,[0,2]]-c;r=np.linalg.norm(d,axis=1);angle=np.arctan2(d[:,1],d[:,0])
            def girth(h):
                i=near(h);e=x[i][:,[0,2]]-mid(i);at,ra=np.arctan2(e[:,1],e[:,0]),np.linalg.norm(e,axis=1)
                w=np.exp(-((angle[:,None]-at+np.pi)%(2*np.pi)-np.pi)**2/(2*.16**2));return (w*ra).sum(1)/w.sum(1)
            line=girth(top)*(1-t)+girth(low)*t;out=np.maximum(0,line-r)
            ease=np.clip((top-y[own])/.06,0,1)*np.clip((y[own]-low+.03)/.05,0,1);ease=ease*ease*(3-2*ease)
            x[np.ix_(own,[0,2])]+=d/np.maximum(r,1e-6)[:,None]*(out*ease)[:,None]
        return x
    def ease_fold(self,most=.018):
        """Sitting, the cloth gathers behind the knee. Just under it that must stay a fold: where it stands off the shin's
        own shape by more than `most`, only a third of the rest is kept, or the leg looks bent below its knee.
        (Sideways only: along the shin the whole leg of the trousers is drawn up, and that is right.)"""
        M=np.einsum('nk,kab->nab',self.weights,FRAME['sit']@np.linalg.inv(FRAME['rest']));x=self.shape['rest'];own=np.einsum('nab,nb->na',M[:,:3,:3],x)+M[:,:3,3]
        d=(self.shape['sit']-own)*[1,0,1];long=np.linalg.norm(d,axis=1);y=self.bind[:,1];ramp=lambda v:(lambda c:c*c*(3-2*c))(np.clip(v,0,1));here=ramp((y-.33)/.06)*ramp((.535-y)/.05)
        less=np.minimum(1,(most+(long-most)/3)/np.maximum(long,1e-9));self.shape['sit']=self.shape['sit']+d*((less-1)*here)[:,None]
    def __init__(self,name):
        z=np.load(f'{WORK}/{name}.npz',allow_pickle=True);self.name=name;self.tris=z['tris']
        # The clothes are sewn from pieces: their points along a seam belong to two of them, each with its own place in the cloth.
        self.cut,self.to,self.flat,self.seam=(z[k] for k in('cut','to','flat','seam'));self.piece=np.array(z['names'])[z['piece']];self.edge_cut={tuple(k[9:].split('_')):z[k] for k in z.files if k.startswith('cut_edge_')};self.named={k[5:]:list(map(int,z[k])) for k in z.files if k.startswith('edge_')}
        self.rings=[list(map(int,r)) for r in z['rings']]
        self.shape={k[5:]:z[k] for k in z.files if k.startswith('pose_') and k not in('pose_sewn','pose_true')};self.bind=z['bind'];P=len(self.bind);self.count=P
        link=[set() for _ in range(P)]
        for a,b,c in self.tris:link[a]|={b,c};link[b]|={a,c};link[c]|={a,b}
        self.link=[sorted(l) for l in link];w=z['weights']
        for _ in range(4):w=.5*w+.5*np.array([w[l].mean(0) if l else w[i] for i,l in enumerate(self.link)])
        if name=='trousers':
            # A leg bends at the knee and nowhere else: from the knee down the cloth hangs from the shin. The
            # crease behind the knee is short, the bend over the kneecap a little rounder. (The turn-up hangs
            # round the boot's shaft, which goes with the shin too.)
            ramp=lambda v:(lambda c:c*c*(3-2*c))(np.clip(v,0,1));y,z=self.bind[:,1],self.bind[:,2]
            front=ramp((z+.03)/.09);middle=.527+.016*front;half=.030+.012*front
            shin=ramp((middle+half-y)/(2*half))
            for side,letter in ((-1,'L'),(1,'R')):
                leg,knee,boot=(data['bones'].index(f'Milo skin {letter}_{n}') for n in('leg','knee','boot'))
                own=(self.bind[:,0]*side>0)&(y<.75);held=w[:,[leg,knee,boot]].sum(1)
                for bone,share in((leg,1-shin),(knee,shin),(boot,0*y)):w[own,bone]=(held*share)[own]
        self.weights=w
        if name=='trousers':self.shape={k:self.fall_straight(p) for k,p in self.shape.items()};self.ease_fold() # (sitting, the shins stand upright too)
        if name!='trousers':
            for k,p in self.shape.items():
                q=p.copy()
                for _ in range(12):
                    m=normals(q,self.tris);face=np.cross(q[self.tris[:,1]]-q[self.tris[:,0]],q[self.tris[:,2]]-q[self.tris[:,0]]);face=unit(face);sharp=np.zeros(P)
                    for c in range(3):np.maximum.at(sharp,self.tris[:,c],1-(face*m[self.tris[:,c]]).sum(1))
                    pull=np.clip((sharp-.12)/.4,0,1);pull=np.maximum(pull,np.array([pull[l].mean() if l else 0 for l in self.link]));pull[[v for r in self.rings for v in r]]=0
                    q+=(np.array([q[l].mean(0) if l else q[i] for i,l in enumerate(self.link)])-q)*pull[:,None]*.7
                self.shape[k]=q
        if name=='tee':self.tuck_in();self.even_rim(max(self.rings,key=lambda r:self.shape['rest'][r].mean(0)[1]))
        for e in('sleeveL_hem','sleeveR_hem'):
            if e in self.named:self.even_rim(self.named[e][:-1],out=0,steps=5)
        self.normal={k:normals(p,self.tris) for k,p in self.shape.items()}
        # every added point: triangle, place in it, height along the cloth's normal, fixed offset, part
        self.tri=[];self.bary=[];self.high=[];self.off=[];self.part=[];self.faces=[];self.edge={}
        self.home=np.zeros((P,2),int);corner=np.zeros((len(self.to),2),int);self.place=[];self.close=[]
        for f,(t,c) in enumerate(zip(self.tris,self.cut)):
            for k in range(3):self.home[t[k]]=corner[c[k]]=(f,k)
        x=self.shape['rest'];self.tree=BVHTree.FromPolygons([Vector(p) for p in x],[tuple(map(int,t)) for t in self.tris])
        for i,(f,k) in enumerate(corner):b=[0.,0.,0.];b[k]=1.;self.add(int(f),b)
        self.shell=len(self.to);self.faces=[tuple(map(int,t)) for t in self.cut]
    def tuck_in(self,top=1.0790):
        """The T-shirt goes in behind the waistband all round, and falls over it from just above the belt."""
        band=np.load(f'{WORK}/trousers.npz',allow_pickle=True)['pose_rest'];band=band[(band[:,1]>1.045)&(band[:,1]<1.085)];c=(band.max(0)+band.min(0))/2
        polar=lambda p:(np.arctan2(p[:,0]-c[0],p[:,2]-c[2]),np.hypot(p[:,0]-c[0],p[:,2]-c[2]));a,r=polar(band);bins=np.linspace(-np.pi,np.pi,73);k=np.clip(np.digitize(a,bins)-1,0,71)
        least=np.array([r[k==i].min() if (k==i).any() else np.nan for i in range(72)]);mid=(bins[1:]+bins[:-1])/2;ok=~np.isnan(least);least=np.interp(mid,mid[ok],least[ok],period=2*np.pi)
        for n,p in self.shape.items():
            q=p.copy();a,r=polar(q);room=np.interp(a,mid,least,period=2*np.pi)-.004+np.maximum(q[:,1]-top,0)*1.6;k=(q[:,1]<1.13)&(r>room);s=np.where(k,room/r,1)
            q[:,0]=c[0]+(q[:,0]-c[0])*s;q[:,2]=c[2]+(q[:,2]-c[2])*s;self.shape[n]=q
    def even_rim(self,ring,out=.0045,steps=14):
        """A knitted collar draws the neck into one smooth line; the cloth beside it follows."""
        for k,p in self.shape.items():
            line=p[ring].copy()
            for step in (.5,-.53)*steps:line=line+((np.roll(line,1,0)+np.roll(line,-1,0))/2-line)*step
            c=line.mean(0);away=line-c;away[:,1]=0;line+=(unit(away)+np.array([0,1/3,0]))*out
            move=np.zeros_like(p);move[ring]=line-p[ring];held=np.zeros(len(p),bool);held[ring]=True
            for _ in range(6):
                n=np.array([move[l].mean(0) if l else move[i] for i,l in enumerate(self.link)]);move=np.where(held[:,None],move,n*.9)
            self.shape[k]=p+move
    def add(self,tri,bary,high=0.,off=(0,0,0),part=SHELL):
        c=self.cut[tri];self.place.append(np.array(bary)@self.flat[c]);self.close.append(np.array(bary)@self.seam[c])
        self.tri.append(tri);self.bary.append(bary);self.high.append(high);self.off.append(off);self.part.append(part);return len(self.tri)-1
    def on(self,v,high=0.,off=(0,0,0),part=SHELL):
        f,k=self.home[v];b=[0.,0.,0.];b[k]=1.;return self.add(f,b,high,off,part)
    def at(self,point,high,part):
        q,_,f,_=self.tree.find_nearest(Vector(point));return self.add(f,self.inside(f,np.array(q)),high,(0,0,0),part)
    def ray(self,origin,way,high,part):
        q,_,f,_=self.tree.ray_cast(Vector(origin),Vector(way))
        if q is None:self.missed=getattr(self,'missed',0)+1;q,_,f,_=self.tree.find_nearest(Vector(np.array(origin)+np.array(way)*.33))
        return self.add(f,self.inside(f,np.array(q)),high,(0,0,0),part)
    def inside(self,f,q):
        a,b,c=self.shape['rest'][self.tris[f]];v0,v1,v2=b-a,c-a,q-a;d00,d01,d11,d20,d21=v0@v0,v0@v1,v1@v1,v2@v0,v2@v1;den=d00*d11-d01*d01 or 1e-12
        v=(d11*d20-d01*d21)/den;w=(d00*d21-d01*d20)/den;return [1-v-w,v,w]
    def strip(self,rows,closed=True,flip=False):
        for a,b in zip(rows,rows[1:]):
            n=len(a)
            for i in range(n if closed else n-1):
                j=(i+1)%n;q=[a[i],b[i],b[j],a[j]]
                if flip:q=q[::-1]
                self.faces+=[(q[0],q[1],q[2]),(q[0],q[2],q[3])]
    def far(self,ring):
        d=np.full(self.count,9.);heap=[(0.,v) for v in ring];x=self.bind[:,:3]
        for v in ring:d[v]=0
        while heap:
            s,v=heapq.heappop(heap)
            if s>d[v] or s>.06:continue
            for u in self.link[v]:
                t=s+np.linalg.norm(x[u]-x[v])
                if t<d[u]:d[u]=t;heapq.heappush(heap,(t,u))
        return d
    def orient(self,ring):
        """Run the ring so that the cloth lies on its left, seen from outside."""
        edges={(int(t[k]),int(t[(k+1)%3])) for t in self.tris for k in range(3)};return ring if (ring[0],ring[1]) in edges else ring[::-1]
    def hem(self,ring,deep=.026,thick=.0032):
        """Turn the cloth in at a rim: an edge as thick as two layers, and the inside of the hem."""
        ring=self.orient(ring);d=self.far(ring);x=self.shape['rest'];near=[np.nonzero((d<deep*1.5)&(d>=deep*k-.006))[0] for k in (0,.45,1.)]
        rows=[[self.on(v) for v in ring],[self.on(v,-thick,part=INSIDE) for v in ring]]
        for level,pick in ((.45,near[1]),(1.,near[2])):
            row=[]
            for v in ring:
                c=pick[np.argsort(((x[pick]-x[v])**2).sum(1)+400*(d[pick]-deep*level)**2)[0]];row.append(self.on(int(c),-thick,part=INSIDE))
            rows.append(row)
        self.strip(rows)
    def shape_of(self,k):
        x,n=self.shape[k],self.normal[k];t=self.tris[np.array(self.tri)];b=np.array(self.bary)[:,:,None]
        return (x[t]*b).sum(1)+unit((n[t]*b).sum(1))*np.array(self.high)[:,None]+np.array(self.off)
    def finish(self,poses,rim):
        faces=np.array(self.faces);t=self.tris[np.array(self.tri)];b=np.array(self.bary)[:,:,None]
        w=(self.weights[t]*b).sum(1);top=np.argsort(-w,1)[:,:4];tw=np.take_along_axis(w,top,1);tw/=tw.sum(1,keepdims=True)
        used=np.unique(top[tw>0]);bones=[data['bones'][i] for i in used];index=np.searchsorted(used,np.where(tw>0,top,used[0]))
        quant=np.round(tw*255).astype(int);quant[:,0]+=255-quant.sum(1);tw=quant/255.
        back={}
        for k in ['rest']+poses:
            M=np.einsum('nk,nkab->nab',tw,FRAME[k][used][index]);inv=np.linalg.inv(M);p=self.shape_of(k);n=normals(p,faces)
            # both sides of a seam are lit alike
            s=np.zeros((self.count,3));np.add.at(s,self.to,n[:self.shell]);n[:self.shell]=unit(s)[self.to]
            q=np.einsum('nab,nb->na',inv[:,:3,:3],p-M[:,:3,3]);m=unit(np.einsum('nba,nb->na',M[:,:3,:3],n));back[k]=(q,m)
        bind=(self.bind[t]*b).sum(1);edge=(rim[t]*b[:,:,0]).sum(1)
        for i,v in self.edge.items():edge[i]=v
        print(self.name,'missed',getattr(self,'missed',0),'points',len(w),'triangles',len(faces),'bones',len(bones),{k:'%.3f'%np.abs(back[k][0]-back['rest'][0]).max() for k in poses})
        return dict(name=self.name,bones=bones,poses=poses,count=len(w),triangles=len(faces)),[
            faces.astype('<u2'),index.astype('u1'),quant.astype('u1'),np.round(bind[:,:3]*16000).astype('<i2'),np.round(np.clip(edge,0,.0635)*4000).astype('u1'),np.array(self.part).astype('u1'),np.round(np.clip(bind[:,3],0,1)*255).astype('u1'),
            np.round(np.array(self.place)*16000).astype('<i2'),np.round(np.clip(self.close,0,.0635)*4000).astype('u1'),
            np.round(back['rest'][0]*16000).astype('<i2'),np.round(back['rest'][1]*127).astype('i1')]+sum([[
            np.round(np.clip(back[k][0]-back['rest'][0],-.2,.2)*16000).astype('<i2'),np.round((back[k][1]-back['rest'][1])*63).astype('i1')] for k in poses],[])
    def mid(self,ring):return self.shape['rest'][ring].mean(0)

def patch(g,side,outline,depth,part,rise):
    """A flat piece sewn on: a grid laid on the cloth, its rim down on it. outline(u,v) -> a point beside the cloth and the way to it."""
    U,V=rise;grid=[]
    for j in range(V+1):
        row=[]
        for i in range(U+1):
            # the outermost cells are the sewn edge: steep, close to the border
            e=lambda k,n:0 if k==0 else 1 if k==n else .035+(k-1)/(n-2)*.93
            origin,way=outline(e(i,U),e(j,V));rim=i in(0,U) or j in(0,V);h=.0006 if rim else depth(e(i,U),e(j,V));at=g.ray(origin,way,h,part);row.append(at)
            g.edge[at]=0. if rim else .006*min(i,U-i,j,V-j)
        grid.append(row)
    for a,b in zip(grid,grid[1:]):
        for i in range(U):
            q=[a[i],a[i+1],b[i+1],b[i]]
            if side<0:q=q[::-1]
            g.faces+=[(q[0],q[1],q[2]),(q[0],q[2],q[3])]

def turn_up(g,letter):
    """The hem turned up twice, as jeans are: a band of the cloth's other side round the leg, two layers more than
    the leg under it, rounded where it is folded at the bottom and at the top. Its points are found on the pattern."""
    pieces={n:np.flatnonzero(g.piece[g.cut[:,0]]==n) for n in ('front'+letter,'seat'+letter)};flat=g.flat
    def on_pattern(name,x,y):
        """The triangle of a piece at a place of the flat cloth, and the place in it (the nearest one at the border)."""
        f=pieces[name];a,b,c=(flat[g.cut[f,k]] for k in range(3));v0,v1,v2=b-a,c-a,np.array([x,y])-a;den=v0[:,0]*v1[:,1]-v1[:,0]*v0[:,1]
        v=(v2[:,0]*v1[:,1]-v1[:,0]*v2[:,1])/den;w=(v0[:,0]*v2[:,1]-v2[:,0]*v0[:,1])/den;q=np.stack([1-v-w,v,w],1);k=np.argmax(q.min(1));q=np.clip(q[k],0,None);return int(f[k]),(q/q.sum()).tolist()
    border={};columns=[]
    for name in pieces:
        for e in ('inseam','side'):
            i=g.edge_cut[name,e];o=np.argsort(flat[i,1]);border[name,e]=lambda y,i=i[o]:np.interp(y,flat[i,1],flat[i,0])
    foot=min(flat[g.edge_cut[n,'side'],1].min() for n in pieces)
    # once round: out over the front, back over the seat
    for name,ends in (('front'+letter,('inseam','side')),('seat'+letter,('side','inseam'))):columns+=[(name,ends,t) for t in np.linspace(0,1,30,endpoint=False)]
    rng=np.random.default_rng(3+(letter=='L'));waves=[(rng.uniform(0,6.3),rng.integers(1,6)) for _ in range(6)];n=len(columns)
    wave=lambda a,k:sum(np.sin(a*waves[j][1]+waves[j][0]) for j in (2*k,2*k+1))/2
    rows=[]
    # how far up the leg, how far off it, how much lower than the fold
    for up,off,down in ((0,.0004,0),(.0004,.0018,.0020),(.0010,.0040,.0026),(.0032,.0058,.0010),(.0090,.0064,0),(.0170,.0060,0),(.0260,.0058,0),(.0350,.0060,0),(.0415,.0064,0),(.0448,.0062,0),(.0460,.0046,0),(.0455,.0026,0),(.0420,.0008,0)):
        row=[]
        for k,(name,(a,b),t) in enumerate(columns):
            turn=2*np.pi*k/n;high=up*(1+.045*wave(turn,0)) if up>.004 else up;y=foot+high;x=(1-t)*border[name,a](y)+t*border[name,b](y)
            loose=1+.22*wave(turn,1)*min(1,up/.02) if off>.003 else 1.
            f,q=on_pattern(name,x,y);i=g.add(f,q,off*loose,(0,-down,0),TURNED);g.edge[i]=min(.06,max(0.,TURNUP-up)+.002);row.append(i)
        rows.append(row)
    p=g.shape['rest'];at=lambda i:(p[g.tris[g.tri[i]]]*np.array(g.bary[i])[:,None]).sum(0);c=np.mean([at(i) for i in rows[4]],0);u,v=at(rows[4][0])-c,at(rows[4][n//4])-c
    g.strip(rows,flip=bool(np.cross(u,v)[1]>0))

def trousers():
    g=Garment('trousers');x=g.shape['rest'];g.rings=[r for r in g.rings if len(r)>20];top=max(g.rings,key=lambda r:g.mid(r)[1]);legs=[r for r in g.rings if r is not top]
    rim=np.minimum(g.far(top),np.min([g.far(r) for r in legs],0));g.hem(top,.02);[g.hem(r,.03,.0025) for r in legs];[turn_up(g,letter) for letter in 'LR']
    for s in (-1,1):
        def cargo(y0,y1,z0,z1):return lambda u,v:((s*.40,y0+(y1-y0)*v,(z0+(z1-z0)*u)),(-s,0,0))
        patch(g,-s,cargo(.645,.822,-.070,.080),lambda u,v:.013-.005*v,POCKET,(8,9));patch(g,-s,cargo(.782,.842,-.076,.086),lambda u,v:.0165-.006*v,FLAP,(8,4))
        def rear(y0,y1,w):return lambda u,v:((s*.088+w*(u-.5),y0+(y1-y0)*v,-.40),(0,0,1))
        patch(g,-1,rear(.893,.995,.104),lambda u,v:.0035,POCKET,(7,7));patch(g,-1,rear(.972,1.016,.110),lambda u,v:.0065-.002*v,FLAP,(7,3))
    # the belt, through its loops, on the waistband
    centre=g.mid(top);Y=x[top][:,1].min()-1.0765;turns=np.linspace(0,2*np.pi,72,endpoint=False);rows=[]
    for y,h in ((1.0365,.0002),(1.0370,.0045),(1.0550,.0052),(1.0725,.0045),(1.0730,.0002)):
        rows.append([g.ray((np.sin(a)*.5,Y+y,centre[2]+np.cos(a)*.5),(-np.sin(a),0,-np.cos(a)),h,BELT) for a in turns])
    g.strip(rows,flip=True)
    def box(a0,a1,y0,y1,h,part):
        n=4;rows=[]
        for y,k in ((y0,0),(y0+.0008,1),(y1-.0008,1),(y1,0)):
            row=[]
            for i in range(n+1):
                a=a0+(a1-a0)*(0 if i==0 else 1 if i==n else .06+.88*(i-1)/(n-2));row.append(g.ray((np.sin(a)*.5,Y+y,centre[2]+np.cos(a)*.5),(-np.sin(a),0,-np.cos(a)),h if k and 0<i<n else .0008,part))
            rows.append(row)
        g.strip(rows,closed=False,flip=True)
    box(-.19,.19,1.0340,1.0755,.0095,BUCKLE)
    for a in (.52,1.22,2.25,np.pi,-2.25,-1.22,-.52):box(a-.050,a+.050,1.0280,1.0758,.0078,FLAP)
    return g.finish(['sit'],rim)

AXIS=-.037 # the middle of the neck, as in drape.py
def collar(g,ring,rows):
    ring=g.orient(ring);x=g.shape['rest'];out=[[g.on(v) for v in ring]]
    for up,into,part in rows:
        row=[]
        for v in ring:
            r=np.array([x[v][0],0,x[v][2]-AXIS]);r/=np.linalg.norm(r);row.append(g.on(v,0,tuple(np.array([0,up,0])-r*into),part))
        out.append(row)
    g.strip(out,flip=True)
def tee():
    g=Garment('tee');neck=max(g.rings,key=lambda r:g.mid(r)[1]);hem=min(g.rings,key=lambda r:g.mid(r)[1]);sleeves=[r for r in g.rings if r is not neck and r is not hem and len(r)>10]
    rim=np.min([g.far(r) for r in sleeves],0);[g.hem(r,.03) for r in sleeves];print('  cuffs at',np.round([[g.bind[r][:,1].min(),g.bind[r][:,1].max()] for r in sleeves],3).tolist())
    collar(g,neck,[(.0010,-.0022,RIB),(.0070,-.0012,RIB),(.0125,.0018,RIB),(.0150,.0045,RIB),(.0140,.0065,INSIDE),(.0060,.0060,INSIDE),(-.010,.0040,INSIDE)])
    return g.finish(['forward','aside'],rim)

def jacket():
    g=Garment('jacket');x=g.shape['rest'];edge=max(g.rings,key=len);sleeves=[r for r in g.rings if r is not edge and len(r)>10]
    rim=np.min([g.far(r) for r in [edge]+sleeves],0);[g.hem(r,.03) for r in sleeves];g.hem(edge,.03);print('  cuffs at',np.round([[g.bind[r][:,1].min(),g.bind[r][:,1].max()] for r in sleeves],3).tolist())
    # The open collar: up from the neck, over, and flat on the shoulders, longest at the points in front.
    left,back,right=(g.named[k+'_neck'] for k in('left','yoke','right'));run=left[::-1]+back[1:]+right[::-1][1:]
    run=[v for v in run if x[v][1]>1.478];ring=g.orient(edge);i=ring.index(run[5]);run=run if ring[(i+1)%len(ring)]==run[6] else run[::-1]
    print('  collar from',np.round(g.bind[run[0]][:3],3),'to',np.round(g.bind[run[-1]][:3],3),len(run))
    c=np.array([0,0,AXIS]);out=[]
    for i,v in enumerate(run):
        t=i/(len(run)-1);front=abs(2*t-1)**3;d=x[v]-c;d[1]=0;d/=np.linalg.norm(d)
        way=d*(1-.25*front)+np.array([np.sign(x[v][0])*.35*front,-.75*front,0]);m=g.normal['rest'][v];way-=m*(way@m)*.9;way/=np.linalg.norm(way);long=.046+.026*front
        end=min(1,min(i,len(run)-1-i)/4) # (the stand runs out at both ends)
        col=[g.on(v,.0005,part=RIB)]+[g.on(v,0,tuple((np.array([0,up,0])+d*into)*end+d*.001),RIB) for up,into in ((.010,-.003),(.0155,.002),(.0140,.009))]
        for k,h in ((.45,.0085),(.8,.0070),(1.,.0055),(1.,.0015),(.6,.0020)):col.append(g.at(x[v]+way*long*k,h*(.45+.55*end),RIB))
        for q,e in zip(col[4:],(.018,.008,0.,0.,.02)):g.edge[q]=e
        for q in col[:4]:g.edge[q]=.03
        out.append(col)
    g.strip([[col[k] for col in out] for k in range(len(out[0]))],closed=False,flip=True)
    return g.finish(['forward','aside'],rim)

if __name__=='__main__':
    import os
    sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)));import cuffs,shoulders,waist
    # A garment that was not draped anew in WORK stays as it is in the file.
    old={}
    if os.path.exists(OUT):
        raw=open(OUT,'rb').read();n=struct.unpack('<I',raw[4:8])[0];heads=json.loads(raw[8:8+n]);ends=[h['bytes'] for h in heads[1:]]+[len(raw)-8-n];old={h['name']:(h,raw[8+n+h['bytes']:8+n+e]) for h,e in zip(heads,ends)}
    done={}
    for n in ('tee','trousers','jacket'):
        if os.path.exists(f'{WORK}/{n}.npz'):head,arrays=globals()[n]();body=b''.join(a.tobytes()+b'\0'*(-a.nbytes%4) for a in arrays)
        elif n in old:head,body=dict(old[n][0]),old[n][1];print(n,'kept')
        else:continue
        if n=='tee':head,body=waist.take_in(head,body) # (the back, drawn in to the line the user drew)
        if n!='trousers':head,body=cuffs.even(head,body) # (the hems of the sleeves, crumpled between arm and ribs)
        done[n]=(head,body)
    done=shoulders.on_shoulders(done) # (both shirts, let down on to the shoulders)
    heads=[];blob=b''
    for head,body in done.values():heads.append(dict(head,bytes=len(blob)));blob+=body
    head=json.dumps(heads).encode();head+=b' '*(-len(head)%4);out=b'CLTH'+struct.pack('<I',len(head))+head+blob
    open(OUT,'wb').write(out);print('written',OUT,len(out),'gzipped',len(gzip.compress(out)))
