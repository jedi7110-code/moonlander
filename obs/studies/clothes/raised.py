"""Give the T-shirt its shapes for arms raised higher than the shoulder, from the moments draped by drape_raised.py.

  Blender -b --factory-startup --python studies/clothes/raised.py -- WORK public/assets/obs/milo/clothes.bin

The shirt was draped with the arms down, straight ahead and out, no higher. Above that it was only turned with the bones: cloth
sank into arm and ribs, and was crushed at shoulder and armpit (seen by the user, 2026-12-28). drape_raised.py drapes it over the
raised arm in the moments of raised.json; here three shapes are made of them, raised ahead (`up`), out at the side (`upAside`)
and out and back (`upBack`): what the shirt must add so that all those moments come as near to the draped cloth as three shapes
can, lie outside the skin, and are smooth. Needs sleeves.py and finer.py before. The file remembers it by the names of
the shapes; run again, it makes them anew.

Needs WORK/watch.json as well (node studies/clothes/export-raised.mjs --watch WORK/watch.json): the sleeve is then taken out
of the skin of the raised arm that is drawn, in all the moments of that file: see the end of `change`. (Without that, skin
showed through the sleeve of the arm thrown back: the grooming at 15.2 s, seen 2026-12-29.)
"""
import json,os,sys
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from mathutils.kdtree import KDTree
HERE=os.path.dirname(os.path.abspath(__file__));sys.path.insert(0,HERE)
from cuffs import views,unit,ramp
from finer import rewrite
from drape_raised import Shirt,Man,calm,arm_only,half_,SHELL
from sleeves import sleeve_bones,PLACE
NEW=('up','upAside','upBack','rise','riseAside')
OFF,ROUNDS,EVEN=.0025,3,.25    # off the skin at least; how many times it is moved out of it; how strongly neighbours go together
HIGH,LOW,DEEP,WIDE,LIMIT,PASSES=.7,.25,.010,.012,.014,10 # for the skin that is drawn (watch.json): from how far up the three shapes take the sleeve out of it, and taken by how
                                                 # much the two of the way up do; how deep cloth may lie under it and still be pushed out; how far round a point the cloth
                                                 # goes with it; the most a point is moved; how many times
TALLY=os.environ.get('TALLY')                    # a path: what was counted in each moment is written there, before and after
SLEEVES,PAST,LIFTED=2,174,80                     # the rule the sleeve's bones are posed by now (milo-clothes.js): past so many degrees a raised arm takes its sleeve along
SPIKE,EVENLY=.005,10                             # so far a point of a shape may stand off the middle of its neighbours; how often, each pass, the two shapes of the way up are made even

def without(head,data):
    old=[k for k in head['poses'] if k in NEW];c=head['count'];return dict(head,poses=[k for k in head['poses'] if k not in NEW]),data[:len(data)-len(old)*((c*6+3)//4*4+(c*3+3)//4*4)]
def raised(work):
    def change(head,data):
        head,data=without(head,data);shirt=Shirt(head,data);moments=json.load(open(work+'/raised.json'));man=Man(moments);size=shirt.size;P=shirt.P;cloth=shirt.cloth
        a,b=np.r_[shirt.pairs[:,0],shirt.pairs[:,1]],np.r_[shirt.pairs[:,1],shirt.pairs[:,0]];n=np.maximum(np.bincount(a,minlength=size),1);near=lambda v:np.stack([np.bincount(a,v[b,j],size) for j in range(v.shape[1])],1)/n[:,None]
        hem=shirt.hem;ring=shirt.edge[a]&shirt.edge[b];few=np.maximum(np.bincount(a[ring],minlength=size),1);along=lambda v:np.stack([np.bincount(a[ring],v[b[ring],j],size) for j in range(v.shape[1])],1)/few[:,None]
        free=ramp((P[:,1]-1.15)/.10);free[shirt.kind!=SHELL]=0;free*=np.maximum(ramp((shirt.arm-.02)/.25),ramp((np.abs(P[:,0])-.06)/.14)) # (the middle of chest and back stays: moved along, it drew out the print)
        slim=man.slim();scenes=[];arm=arm_only(man.F,man.skin,man.region).tolist() # (of the skin only the arm is drawn: chest and shoulders are left out under the shirt)
        def turned(S,side):
            """By how many degrees the arm is turned about its own length, the way it turns when he reaches for the back of his head
            (-90 to 270, as sleeveTurn in milo-clothes.js reads it), and by how many it is raised from hanging."""
            R=S[man.at['Milo skin %s_arm'%('L' if side<0 else 'R')]][:3,:3];down=np.array([0,-1.,0]);way=unit(R@down);axis=np.cross(down,way);s=np.linalg.norm(axis);swing=np.eye(3)
            if s>1e-9:axis/=s;K=np.array([[0,-axis[2],axis[1]],[axis[2],0,-axis[0]],[-axis[1],axis[0],0]]);swing=np.eye(3)+s*K+(1-down@way)*K@K
            T=swing.T@R;return (np.degrees(np.arctan2(T[0,2],T[0,0]))*side+90)%360-90,np.degrees(np.arccos(np.clip(-way[1],-1,1)))
        # Since 2026-12-29 the sleeve turns with a raised arm that is turned past half a turn (sleeveTurn). A raised.json from
        # before that has the old places of the sleeve's bones in such moments: each is taken as watch.json has it, which
        # must be of the rule of today, or left out if it is not there. (none of them is draped: the cloth went through the arm)
        path=work+'/watch.json';assert os.path.exists(path),'make it first: node studies/clothes/export-raised.mjs --watch '+path
        seen=json.load(open(path));assert seen['bones']==moments['bones'],'watch.json is of another skeleton than raised.json'
        assert seen.get('sleeves')==SLEEVES,'watch.json is from before the sleeve was posed as it is now: write it again'
        old=moments.get('sleeves',1)<SLEEVES;today={(m['motion'],m['t'],m['side']):m for m in seen['moments']};stale=[]
        for k,m in enumerate(moments['moments']):
            S=man.bones(m);turn,lift=turned(S,m['side']);path=f'{work}/raise-{k}.npz';want=None
            if old and turn>PAST and lift>LIFTED:
                again=today.get((m['motion'],m['t'],m['side']));stale.append('%s %.1f s (%s)'%(m['motion'],m['t'],'as it is today' if again else 'left out'));assert not os.path.exists(path)
                if not again:continue
                m=again;S=man.bones(m)
            u=np.array([m['ahead'],m['out'],m['back']]);place,M=man.cloth(shirt,S,man.shares(S),True);R=M[:,:3,:3];back=np.linalg.inv(R)
            if os.path.exists(path):want=np.einsum('nab,nb->na',back,np.load(path)['Y']-place) # what it has to add, in the bind pose
            scenes.append(dict(k=k,m=m,u=u,place=place,R=R,back=back,want=want,own=P[:,0]*m['side']>0,all=BVHTree.FromPolygons(man.body(S,slim).tolist(),man.F.tolist()),tree=BVHTree.FromPolygons(man.body(S,slim).tolist(),arm)))
        draped=[s for s in scenes if s['want'] is not None]
        if stale:print('  the sleeve is posed otherwise now in:',', '.join(stale))
        # The shirt is cut alike on both sides: what one sleeve does the other does in the mirror.
        flip=np.array([-1,1,1]);tree=BVHTree.FromPolygons(P.tolist(),cloth.tolist());at=np.zeros((size,3),int);by=np.zeros((size,3))
        bent=lambda s,turn:shirt.X+sum(shirt.shape[k]*(w*half_(P,side*turn))[:,None] for k,side,w in man.shares(man.bones(s['m'])) if k in shirt.shape)
        for s in draped:s['base'],s['mirrored']=bent(s,1),bent(s,-1) # (its finished form, not how far it moved: the two sleeves do not hang quite alike)
        for i in np.flatnonzero(shirt.kind==SHELL):
            q,_,f,_=tree.find_nearest(Vector(P[i]*flip));t=cloth[f];A=np.stack([P[t[0]],P[t[1]],P[t[2]]],1);b_=np.clip(np.linalg.lstsq(np.r_[A,np.ones((1,3))*.1],np.r_[np.array(q),.1],rcond=None)[0],0,1);at[i]=t;by[i]=b_/b_.sum()
        # each point by itself: the three shapes that come nearest to all the moments, the less the less a shape is used
        def solve():
            A=np.zeros((size,3,3));B=np.zeros((size,3,3));I=np.eye(3)*.04
            for s in draped:s['other']=((s['want']+s['base'])[at]*by[:,:,None]).sum(1)*flip-s['mirrored'];A+=np.outer(s['u'],s['u'])[None]*s['own'][:,None,None];B+=np.einsum('k,nj->nkj',s['u'],s['want']*(s['own']*free)[:,None]);own=~s['own']&(np.abs(P[:,0])>1e-4);A+=np.outer(s['u'],s['u'])[None]*own[:,None,None];B+=np.einsum('k,nj->nkj',s['u'],s['other']*(own*free)[:,None])
            D=np.linalg.solve(A+I,B).transpose(1,0,2)
            for k in range(3):
                for _ in range(2):D[k]+=(near(D[k])-D[k])*(EVEN*(free>0))[:,None]
            level(D);return D
        def level(D,since=None):
            """No point of a shape stands alone: one that is off the middle of its neighbours by more than SPIKE is put there, and
            so is what then stands off. Each point is solved by itself, and where the folds of calm() meet the hem a single
            point took what its neighbours did not: under the arm one stood 4 cm out of the hem of the right sleeve, a tooth
            in it seen from below with the arm a little above level (2026-12-29), and some fifty more by over 5 mm."""
            count=0
            for k in range(len(D)):
                for _ in range(6):
                    bad=(np.linalg.norm(D[k]-near(D[k]),axis=1)>SPIKE)&(free>0)
                    if not bad.any():break
                    count+=bad.sum()
                    for _ in range(8):D[k][bad]=near(D[k])[bad]
                # (the hem of a sleeve is a line, and seen as one against the arm: what the shapes do to it runs evenly along it;
                # `since`: only what was added to that, or done again and again it would wear down what was there)
                for _ in range(4):
                    d=D[k] if since is None else D[k]-since[k];d[hem]+=.5*(along(d)-d)[hem]
                    if since is not None:D[k]=since[k]+d
            return count
        now=lambda s:s['place']+np.einsum('nab,nb->na',s['R'],np.einsum('s,snk->nk',s['u'],D[:len(s['u'])]))
        # What the shapes make of the moments has lumps where the folds of one moment meet those of another: it is calmed, and
        # the shapes are found again for that.
        # From here on the moments that were not draped count as well, each with what the shapes make of it.
        D=solve();print('  draped:',len(draped),'of',len(scenes),'moments')
        for s in scenes:
            if s['want'] is None and s['u'].sum()>.28:s['want']=np.einsum('nab,nb->na',s['back'],now(s)-s['place']);s['base'],s['mirrored']=bent(s,1),bent(s,-1);draped.append(s)
        for _ in range(3):
            for s in draped:s['want']=np.einsum('nab,nb->na',s['back'],calm(now(s),shirt,s['all'],rounds=44,off=.0070,most=.0105)-s['place'])
            D=solve()
        def normals(p):
            f=np.cross(p[cloth[:,1]]-p[cloth[:,0]],p[cloth[:,2]]-p[cloth[:,0]]);z=np.zeros((size,3))
            for k in range(3):np.add.at(z,cloth[:,k],f)
            return unit(z)
        def skin(s,Y,by):
            out=np.zeros((size,3));deep=np.zeros(size);face=normals(Y)
            for i in np.flatnonzero(s['own']&(free>.02)&(P[:,1]>1.2)&(shirt.arm>.4)):
                q,m,_,_=s['tree'].find_nearest(Vector(Y[i]),.02)
                if q is None or np.dot(m,face[i])<.35:continue # (in the armpit the skin itself is folded: only skin that faces the way the cloth does counts)
                e=(Vector(Y[i])-q).dot(m)
                if e<by:out[i]=np.array(m)*(by-e);deep[i]=max(0,-e)
            return out,deep
        def report(label):
            print('  '+label)
            for s in scenes:
                Y=now(s);deep=skin(s,Y,0)[1];d=np.linalg.norm(Y-(s['place']+np.einsum('nab,nb->na',s['R'],s['want'])),axis=1)[s['own']&(free>.5)] if s['want'] is not None else None
                print('    %2d %-26s %5.1f s u %s in the skin %3d, deepest %4.1f mm; from the draped cloth %s'%(s['k'],s['m']['motion'],s['m']['t'],' '.join('%.2f'%v for v in s['u']),(deep>.002).sum(),deep.max()*1000,'-' if d is None else 'median %.1f mm, 95%% %.1f'%(np.median(d)*1000,np.percentile(d,95)*1000)))
        report('fitted')
        for r in range(ROUNDS):
            total=np.zeros((3,size,3));share=np.full((3,size),.15)
            for s in scenes:
                if s['want'] is None and s['u'].sum()<.2:continue
                if r%3==0 or r>ROUNDS-4:s['push']=skin(s,now(s),OFF)[0]
                else:s['push']=s['push']*.6
                go=np.einsum('nab,nb->na',s['back'],s['push'])*free[:,None];hit=(np.abs(s['push']).max(1)>1e-5)*3+s['own']*.3
                for k in range(3):total[k]+=go*s['u'][k]*3;share[k]+=s['u'][k]*s['u'].sum()*hit
            move=total/share[:,:,None]*.6
            for k in range(3):
                # what moves takes its neighbours along
                for _ in range(3):move[k]=np.where(np.linalg.norm(move[k],axis=1,keepdims=True)>1e-6,.7*move[k]+.3*near(move[k]),.6*near(move[k]))
                D[k]+=move[k]*(free>0)[:,None]
        print('  points that stood alone, put back among their neighbours:',level(D));report('moved out of the skin')
        # The arm that is drawn stays inside its sleeve. Thrown up and back the arm is turned about its own length by half a
        # turn and the sleeve is not: the shapes above are right for the cloth of the draped moments, and still skin stood
        # out of the sleeve beside its hem, 1 to 7 mm (the user, 2026-12-29: "mend the armpit of the sleeve"). watch.json has
        # many more moments than were draped, and of each the skin that is drawn then (export-raised.mjs --watch): where
        # that skin has cloth under it, or nearer over it than OFF, the cloth goes out the way the skin faces.
        sleeve=cloth[((P[cloth][:,:,1]>1.24)&(np.abs(P[cloth][:,:,0])>.13)).all(1)];looks=[];rest=man.skin
        # Between level and HIGH the three shapes are hardly taken yet: there two more are, `rise` and `riseAside` (raisedArm
        # in milo-clothes.js takes them by `low` and `lowOut` and lets them go again by HIGH). They begin as nothing.
        D=np.concatenate([D,np.zeros((2,size,3))])
        apart=0
        for m in seen['moments']:
            S=man.bones(m);place,M=man.cloth(shirt,S,man.shares(S),True);R=M[:,:3,:3];u=np.array([m['ahead'],m['out'],m['back'],m['low'],m['lowOut']])
            # (how far sleeve_bones in sleeves.py, which drape_raised.py goes by on the way to a moment, is from the bones of
            # the sleeve as the game made them)
            l='L' if m['side']<0 else 'R';mine=sleeve_bones(S[man.at['Milo skin %s_arm'%l]],PLACE(m['side']))[0][:3,:3];game=unit(S[man.at['Milo skin %s_arm_sleeve'%l]][:3,:3].T).T;apart=max(apart,np.degrees(np.arccos(np.clip((np.trace(mine.T@game)-1)/2,-1,1))))
            turn,lift=turned(S,m['side']);looks.append(dict(m=m,u=u,high=u[:3].sum()>=HIGH,past=turn>PAST and lift>LIFTED,own=P[:,0]*m['side']>0,place=place,R=R,back=np.linalg.inv(R),at=np.array(m['at']).reshape(-1,3),way=np.array(m['facing']).reshape(-1,3),counts=rest[m['drawn'],1]>1.33))
        print('  the sleeve as sleeves.py would pose it is turned from the game\'s by up to %.1f degrees in these moments'%apart)
        beyond={s['m']['side'] for s in looks if s['past']}
        for s in looks:s['past']=s['past'] or s['m']['side'] in beyond and s['u'][2]>.05 # (and the moments on the way there and back: see below)
        def probe(s,clear=0):
            """Of the drawn skin of a moment: the cloth under each point (as the test looks: inwards, any cloth within 2 cm
            that faces as the skin does), as point, triangle, how deep and how much it faces so; and the cloth over a point
            nearer than `clear`."""
            Y=now(s);tree=BVHTree.FromPolygons(Y.tolist(),sleeve.tolist());under=[];over=[]
            def faces(i,w):n=np.cross(Y[sleeve[i,1]]-Y[sleeve[i,0]],Y[sleeve[i,2]]-Y[sleeve[i,0]]);return np.dot(n,w)/(np.linalg.norm(n) or 1)
            for j,(p,w) in enumerate(zip(s['at'],s['way'])):
                at,to,gone,found=Vector(p),Vector(w),0.,False
                while gone<.02:
                    q,_,i,d=tree.ray_cast(at-to*gone,-to,.02-gone)
                    if q is None:break
                    c=faces(i,w)
                    if c>0:under.append((j,i,gone+d,c,q));found=True;break
                    gone+=d+1e-5
                if clear and not found:
                    q,_,i,d=tree.ray_cast(at,to,clear)
                    if q is not None and faces(i,w)>0:over.append((j,i,d,q))
            return under,over,Y
        def tally(label):
            rows=[]
            for s in looks:
                out=[d for j,i,d,c,q in probe(s)[0] if s['counts'][j]];m=s['m'];rows.append([m['motion'],m['t'],m['side'],len(out),round(max([0]+out)*1000,2),'past' if s['past'] else 'high' if s['high'] else 'low'])
            for name,part in(('the arm high',[r for r in rows if r[5]=='high']),('lower',[r for r in rows if r[5]=='low']),('turned past half a turn',[r for r in rows if r[5]=='past'])):
                print('  %s, %s: the drawn skin comes through the sleeve in %d of %d, %d points, deepest %.1f mm'%(label,name,sum(r[3]>0 for r in part),len(part),sum(r[3] for r in part),max([0]+[r[4] for r in part])))
            if TALLY:json.dump(rows,open(TALLY+'-'+label+'.json','w'))
        tally('before')
        # With the arm high (HIGH) the three shapes take the cloth out of the skin. Lower, between level and there, the
        # sleeve still has the shape of the arm held forward, and its inner side lies up to 2 cm inside the arm, where
        # the cloth was draped on an arm made thinner to leave room against the chest; that skin begins to be drawn
        # there. The three shapes cannot mend it from here (they are hardly taken yet, and what they did for it showed
        # tenfold with the arm high): the two shapes of the way up take the cloth out of that skin (LOW: where they are
        # taken by at least so much), and the three are only kept from making it worse.
        # His left arm behind his head, turned past half a turn (27.6 to 30 s of the grooming), is counted and left as it
        # is, and so are the moments in which that arm is on its way there and back, which take the same shape: its
        # sleeve turns with it now and lies well (the moments above, moved out of the skin by their mean), and pushed out
        # of the skin point by point, here, the hem came out in pleats each time it was tried.
        # Where, with the arm high, a pass brings cloth deep under skin that had none under it (it comes up from farther
        # inside the arm, on its way out, and gets no farther), the cloth is put back as it was and held there (`held`).
        # A fold of the hem that cuts deep into the arm (DEEP) is not cloth lying under the skin: pushed out the way
        # the skin faces it would go the wrong way.
        D0=D.copy()
        for s in looks:s['was']={j:d for j,i,d,c,q in probe(s)[0]}
        last=-1
        # Each time every point goes by what the moment asks that asks most of it. What one point of the skin asks, the
        # cloth round it does as well, the less the farther off (WIDE): moved a triangle at a time the sleeve came out
        # of the skin in ripples. (the mean of all the moments, as above, leaves the worst of them half done)
        own=np.unique(sleeve);held=np.zeros((len(NEW),size))
        for r in range(PASSES):
            if r:level(D,D0) # (before the cloth is looked at, not after: what the last pass takes out of the skin stays out of it)
            best=np.zeros((len(NEW),size,3));most=np.zeros((len(NEW),size));asked=0;back_=0
            for s in looks:
                if s['past']:continue
                out=s['high'] or s['u'][3:].sum()>=LOW;under,over,Y=probe(s,OFF if out else 0);ask=[]
                for j,i,d,c,q in under:
                    need=d+OFF if out else d-s['was'].get(j,0)-.0003
                    if need>0 and d<=DEEP and c>=.3:ask.append((j,q,need));asked+=1
                ask+=[(j,q,OFF-d) for j,i,d,q in over];new=[q for j,i,d,c,q in under if s['high'] and d>DEEP and j not in s['was']]
                if not ask and not new:continue
                far=np.zeros(size);push=np.zeros((size,3));face=normals(Y);tree=KDTree(len(own))
                for k,i in enumerate(own):tree.insert(Y[i],k)
                tree.balance();share=s['u']*np.r_[1,1,1,0,0] if s['high'] or not out else s['u']*np.r_[0,0,0,1,1];share=share/max((share**2).sum(),.5)
                for q in new:
                    back_+=1
                    for _,k,gap in tree.find_range(q,WIDE*2.5):
                        for h in np.flatnonzero(share):held[h][own[k]]=max(held[h][own[k]],np.exp(-.5*(gap/WIDE)**2))
                for j,q,need in ask:
                    w=s['way'][j]
                    for _,k,gap in tree.find_range(q,WIDE*2.5):
                        i=own[k];v=need*np.exp(-.5*(gap/WIDE)**2)
                        if v>far[i] and np.dot(face[i],w)>.3:far[i]=v;push[i]=w*v # (not the other side of a fold)
                go=np.einsum('nab,nb->na',s['back'],push)
                for k in np.flatnonzero(share):
                    g=go*share[k];l=np.linalg.norm(g,axis=1);take=l>most[k];best[k][take]=g[take];most[k][take]=l[take]
            print('    pass %d: %d points of the skin over cloth, %d brought deep under it and put back'%(r+1,asked,back_))
            if not most.any() and not back_ or r>1 and asked==last and not back_:break
            last=asked
            for k in range(len(NEW)):D[k]=D0[k]+(D[k]-D0[k]+best[k]*(free>0)[:,None])*(1-held[k])[:,None]
            gone=D-D0;long=np.linalg.norm(gone,axis=2,keepdims=True);D=D0+gone*np.minimum(1,LIMIT/np.maximum(long,1e-9)) # (never far: what asks for more is not mended by pushing)
            # (the two of the way up are nothing but what is pushed here, and where cloth that was pushed lay beside cloth too
            # deep to be pushed it stood up in a sharp fold: they are made even, so that the deep cloth comes along)
            for k in(3,4):
                for _ in range(EVENLY):D[k]+=(near(D[k])-D[k])*(.5*(free>0))[:,None]
        moved=np.linalg.norm(D-D0,axis=2);rough=np.linalg.norm((D-D0)-np.stack([near(d) for d in D-D0]),axis=2)
        print('  of %d moments %d with the arm high, %d lower, %d left as they are with the arm turned past half a turn; points that stand off their neighbours by more than %g mm: %d'%(len(looks),sum(s['high'] and not s['past'] for s in looks),sum(not s['high'] and not s['past'] for s in looks),sum(s['past'] for s in looks),SPIKE*1000,sum(((np.linalg.norm(d-near(d),axis=1)>SPIKE)&(free>0)).sum() for d in D)))
        print('  the shapes were changed by up to %.1f mm (%s), from point to point by up to %.2f mm'%(moved.max()*1000,', '.join('%s %.1f'%(n,v.max()*1000) for n,v in zip(NEW,moved)),rough.max()*1000))
        tally('after')
        # The turned-in hem goes with the cloth it is made of, the collar stays.
        kind=shirt.kind;shell=np.flatnonzero(kind==SHELL);lead=np.arange(size)
        for i in np.flatnonzero(kind!=SHELL):lead[i]=shell[((P[shell]-P[i])**2).sum(1).argmin()]
        # Which way each point faces in those moments, against what the stored directions make of it.
        v=shirt.view;plain=shirt.mean(v['normal']/127.);lean={k:shirt.mean(v[k+' normal']/63.) for k in head['poses']};left=np.zeros((size,3,3));right=np.zeros((size,3,3))
        for s in scenes:
            S=man.bones(s['m']);have=plain+sum(lean[k]*(w*half_(P,side))[:,None] for k,side,w in man.shares(S) if k in lean);want=unit(np.einsum('nba,nb->na',s['R'],normals(now(s))));long=np.clip(np.linalg.norm(have,axis=1),.6,1.2)[:,None]
            much=s['u'].sum()**4;left+=np.outer(s['u'],s['u'])[None]*(s['own']*much)[:,None,None];right+=np.einsum('k,nj->nkj',s['u'],(want*long-have)*(s['own']*np.minimum(1,free*4)*much)[:,None]) # (above all where the arm is highest: the folds are deepest there)
        N=np.linalg.solve(left+np.eye(3)*.03,right).transpose(1,0,2);left=np.zeros((size,2,2));right=np.zeros((size,2,3))
        for s in looks: # (the two shapes of the way up: in the moments that take them, with what the three already make of the facing)
            w=s['u'][3:]
            if w.sum()<.05:continue
            S=man.bones(s['m']);side=s['m']['side'];have=plain+sum(lean[k]*(v_*half_(P,sd))[:,None] for k,sd,v_ in man.shares(S) if k in lean)+np.einsum('s,snk->nk',s['u'][:3],N)*half_(P,side)[:,None];want=unit(np.einsum('nba,nb->na',s['R'],normals(now(s))));long=np.clip(np.linalg.norm(have,axis=1),.6,1.2)[:,None]
            left+=np.outer(w,w)[None]*s['own'][:,None,None];right+=np.einsum('k,nj->nkj',w,(want*long-have)*(s['own']*np.minimum(1,free*4))[:,None])
        N=np.concatenate([N,np.linalg.solve(left+np.eye(2)*.03,right).transpose(1,0,2)]);to=shirt.to;facing=normals(shirt.X);inner=np.where((v['part']!=SHELL)&(((v['normal']/127.)*facing[lead[to]]).sum(1)<0),-1,1);keep=(v['part']==SHELL)|(P[to][:,1]<1.45);blob=bytes(data)
        for k in range(len(NEW)):
            d=np.clip(np.round(D[k][lead[to]]*keep[:,None]*16000),-32767,32767).astype('<i2').tobytes();m=np.clip(np.round(N[k][lead[to]]*(inner*keep)[:,None]*63),-127,127).astype('i1').tobytes();blob+=d+b'\0'*(-len(d)%4)+m+b'\0'*(-len(m)%4)
        print('  the farthest a point goes: %.1f cm'%(np.linalg.norm(D,axis=2).max()*100));return dict(head,poses=head['poses']+list(NEW)),blob
    return change
if __name__=='__main__':
    work,path=sys.argv[sys.argv.index('--')+1:][:2]
    rewrite(path,'tee',raised(work)) # (Curtis raises his arms on the ladder only: his open shirt needs no such shapes)
