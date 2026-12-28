"""Let the shirts down on to the shoulders.

  Blender -b --factory-startup --python studies/clothes/shoulders.py -- public/assets/obs/milo/clothes.bin

Blender's cloth lay on a cushion: everywhere on top of the shoulders the shirts kept 18 to 20 mm off the skin, which
looked like football pads (seen by the user, 2026-12-28, who drew the line of the bare shoulder and asked for cloth that
falls by its weight and rests there). Here the cushion is taken away: in each stored pose (arms down, forward, out) the
cloth over the shoulders, the upper arms and the top of chest and back sinks until the shoulders carry it, and the open
shirt until it lies on the T-shirt; lower down it hangs from there with the room it had. Collar, hems, armpits, flanks and
the line of the back below the shoulder blades (waist.py) stay. The file remembers that it was done (`shoulders` in the
garment's head), so running it twice changes nothing.
"""
import json,os,struct,sys
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree
HERE=os.path.dirname(os.path.abspath(__file__));sys.path.insert(0,HERE)
from cuffs import views,held,carry,undo,unit,ramp
SHELL=0
LIES=dict(tee=.0035,jacket=.0085)   # so far off the skin: the cloth, and for the open shirt the T-shirt under it
OVER=.0045                          # and the open shirt over the T-shirt
ROUNDS,WEIGHT,TAUT,GRIP=200,.0004,.30,.5 # metres it sinks in a round; how strongly each point is drawn between its neighbours; friction

def let_down(head,data,under=None):
    """head: a shirt's entry in the file, data: its bytes; under: what let_down gave for the shirt beneath.
    Gives both back, changed, and the surfaces of the shirt in every pose."""
    data=bytearray(data);view=views(head,data);tri=view['index'].astype(int);x=view['rest']/16000.;pattern=view['pattern']/16000.;part=view['part'];jacket=head['name']=='jacket'
    # the pieces share their points along the seams
    _,to=np.unique(np.concatenate([np.round(pattern*16000),part[:,None]],1).astype(int),axis=0,return_inverse=True);to=to.ravel();size=to.max()+1
    many=np.bincount(to,minlength=size);mean=lambda a:np.stack([np.bincount(to,a[:,k],size)/many for k in range(a.shape[1])],1)
    P=mean(pattern);kind=np.zeros(size,int);kind[to]=part;rim=np.full(size,255);np.minimum.at(rim,to,view['rim']);arm=mean(view['region'][:,None]/255.)[:,0]
    faces=to[tri];cloth=faces[(kind[faces]==SHELL).all(1)];pairs=np.unique(np.sort(np.concatenate([cloth[:,[0,1]],cloth[:,[1,2]],cloth[:,[2,0]]]),1),axis=0)
    a,b=np.r_[pairs[:,0],pairs[:,1]],np.r_[pairs[:,1],pairs[:,0]];n=np.maximum(np.bincount(a,minlength=size),1)
    # edges of the cloth: links that belong to one triangle only
    e,c=np.unique(np.sort(np.concatenate([cloth[:,[0,1]],cloth[:,[1,2]],cloth[:,[2,0]]]),1),axis=0,return_counts=True);edge=np.zeros(size,bool);edge[e[c==1].ravel()]=True
    # How freely each point may go: all of it on top, nothing at collar and hem, under the arm and down the trunk.
    X_,y,z=np.abs(P[:,0]),P[:,1],P[:,2]
    trunk=np.where(z>-.02,ramp((y-1.30)/.14),ramp((y-1.395)/.065))*ramp(1-(X_-.150)/.03*ramp((1.45-y)/.04))
    sleeve=ramp((y-1.315)/.09)*np.maximum(ramp((X_-.190)/.035),ramp((y-1.425)/.035))
    free=trunk*(1-arm)+sleeve*arm;free[kind!=SHELL]=0
    # (the open shirt is held all along its fronts as well, or they would slide apart)
    held_by=edge&(arm<.5)&(y>1.20);far=np.min(np.linalg.norm(P[:,None]-P[held_by][None],axis=2),axis=1);free*=np.clip(far/.065,0,1) if not jacket else ramp(far/.030);free[edge]=0 # (from the collar of the T-shirt it runs down in a line)
    go=np.flatnonzero(free>.001)
    body=json.load(open(os.path.join(HERE,'../../public/assets/obs/milo/body.json')));skin=np.array(body['positions']).reshape(-1,3);skin_faces=np.array(body['indices']).reshape(-1,3).tolist()
    if jacket:skin=skin+np.array(body['lean']).reshape(-1,3)*1e-5 # (the open shirt is Curtis', the slighter of the two)
    J,W=np.array(body['joints']).reshape(-1,4),np.array(body['weights']).reshape(-1,4);W=W/W.sum(1,keepdims=True);names=[q['name'] for q in body['bones']]
    w=view['weights']/255.;w=w/w.sum(1,keepdims=True);out={};shells={}
    one=np.zeros(size,int);one[to]=np.arange(len(to))
    def normals(p):
        f=np.cross(p[cloth[:,1]]-p[cloth[:,0]],p[cloth[:,2]]-p[cloth[:,0]]);s=np.zeros((size,3))
        for k in range(3):np.add.at(s,cloth[:,k],f)
        return unit(s)
    for k in ['rest']+head['poses']:
        M=held(k,head['bones'],view['joints'],w);p=carry(M,x if k=='rest' else x+view[k]/16000.);X=mean(p);long=np.linalg.norm(X[a]-X[b],axis=1)
        under_him=[(BVHTree.FromPolygons(carry(held(k,names,J,W),skin).tolist(),skin_faces),LIES[head['name']])]
        if under:under_him.append((BVHTree.FromPolygons(under[k][0].tolist(),under[k][1].tolist()),OVER))
        def meet(Y):
            """For each layer under the cloth: how far off it each point lies, and which way is out."""
            for tree,by in under_him:
                gap,way=np.full(size,np.nan),np.zeros((size,3))
                for i in go:
                    q,m,_,d=tree.find_nearest(Vector(Y[i]),.06)
                    if q is not None:gap[i]=(Vector(Y[i])-q).dot(m);way[i]=m
                yield gap,way,by
        # Where it comes to rest: on the man over the shoulders, and from there down hanging free by more and more, until
        # it has the room it had. (Where it was nearer from the start, or lay in the fold of an armpit, it is left at that.)
        rest=[np.where(was>by,was+(by-was)*free,was) for was,_,by in meet(X)];Y=X.copy();held_at=X.copy()
        for r in range(ROUNDS):
            # its weight, borne by the shoulders, draws it down on top and against him on the steep sides
            if r%5==0:met=[(g-f,m) for (g,m,_),f in zip(meet(Y),rest)];over=np.nanmin([np.where(np.isnan(g),9,g) for g,_ in met],axis=0);way=met[0][1]
            sink=np.clip(over,0,WEIGHT);Y[go]-=(way*sink[:,None])[go];over=over-sink
            m=np.stack([np.bincount(a,Y[b,j],size) for j in range(3)],1)/n[:,None];Y[go]+=((m-Y)*(TAUT*free)[:,None])[go]
            # no thread is drawn out by more than a few per cent, nor crowded much
            d=Y[a]-Y[b];l=np.linalg.norm(d,axis=1);wrong=(np.maximum(0,l-long*1.04)+np.minimum(0,l-long*.80))/np.maximum(l,1e-9);Y[go]+=(np.stack([np.bincount(a,-d[:,j]*wrong,size) for j in range(3)],1)/n[:,None]*(free>0)[:,None])[go]
            if r%5==4 or r>ROUNDS-4:
                for (g,m,_),f in zip(list(meet(Y)),rest):
                    on=np.flatnonzero(g<f);Y[on]+=m[on]*(f-g)[on,None]
                    # What lies on him stays there: the cloth sinks, it does not slide off.
                    v=Y[on]-held_at[on];Y[on]-=(v-m[on]*(v*m[on]).sum(1,keepdims=True))*GRIP
                held_at[go]=Y[go]
        d=Y-X;tree=BVHTree.FromPolygons(X.tolist(),cloth.tolist());d_all=d.copy()
        # What is sewn on it (the open collar) goes with the cloth it lies on.
        for i in np.flatnonzero(kind!=SHELL):
            q,m,f,_=tree.find_nearest(Vector(X[i]));t=cloth[f];A=np.stack([X[t[0]],X[t[1]],X[t[2]]],1);s=np.linalg.lstsq(np.r_[A,np.ones((1,3))],np.r_[np.array(q),1],rcond=None)[0];d_all[i]=d[t].T@s
        stretch=np.linalg.norm(Y[a]-Y[b],axis=1)/long;moved=np.linalg.norm(d,axis=1)
        print('  %s %-8s %d points moved, by up to %.1f cm; threads %.2f .. %.2f of what they were'%(head['name'],k,(moved>2e-4).sum(),moved.max()*100,np.percentile(stretch,.5),np.percentile(stretch,99.5)))
        turned=normals(Y)-normals(X);turn=turned.copy()
        for i in np.flatnonzero(kind!=SHELL):turn[i]=0
        out[k]=(undo(M,p+d_all[to]),np.einsum('nba,nb->na',M[:,:3,:3],turn[to]));shells[k]=(Y,cloth)
    rest,turn=out['rest'];normal=unit(view['normal']/127.+turn);result={'rest':rest*16000,'normal':normal*127}
    for k in head['poses']:
        q,t=out[k];result[k]=(q-rest)*16000;result[k+' normal']=np.clip(view[k+' normal']+(t-(normal-view['normal']/127.))*63,-127,127)
    base=np.frombuffer(data,'u1').__array_interface__['data'][0];starts={k:v.__array_interface__['data'][0]-base for k,v in view.items()};kinds={k:v.dtype for k,v in view.items()};view.clear();done=bytearray(bytes(data))
    for k,v in result.items():raw=np.round(v).astype(kinds[k]).tobytes();done[starts[k]:starts[k]+len(raw)]=raw
    return dict(head,shoulders=1),bytes(done),shells

def on_shoulders(garments):
    """garments: name -> (head, bytes), as in the file."""
    if all(h.get('shoulders') for name,(h,_) in garments.items() if name!='trousers'):return garments
    head,data,tee=let_down(*garments['tee']);out=dict(garments,tee=(head,data))
    if 'jacket' in garments:head,data,_=let_down(*garments['jacket'],under=tee);out['jacket']=(head,data)
    return out

if __name__=='__main__':
    path=sys.argv[sys.argv.index('--')+1];raw=open(path,'rb').read();n=struct.unpack('<I',raw[4:8])[0];heads=json.loads(raw[8:8+n]);ends=[h['bytes'] for h in heads[1:]]+[len(raw)-8-n]
    done=on_shoulders({h['name']:(h,raw[8+n+h['bytes']:8+n+e]) for h,e in zip(heads,ends)});new=[];blob=b''
    for h in heads:
        h,part=done[h['name']];new.append(dict(h,bytes=len(blob)));blob+=part
    head=json.dumps(new).encode();head+=b' '*(-len(head)%4);open(path,'wb').write(b'CLTH'+struct.pack('<I',len(head))+head+blob);print('written',path,os.path.getsize(path))
