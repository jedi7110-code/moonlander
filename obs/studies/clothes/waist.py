"""Take the T-shirt in at the small of the back.

  python3 studies/clothes/waist.py public/assets/obs/milo/clothes.bin

As draped, the back of the shirt hung straight down from the shoulder blades, up to nine centimetres off the hollow of
the back, and stood out over the belt like a shelf. The line it follows now was drawn by the user on a picture from the
side (2026-12-27): from the blades in a nearly straight line to the small of the back, upright for a hand's breadth, and
into the belt with only a slight fullness. Its folds are let out a little there; front, sides, sleeves and collar stay as they
were. The file remembers that it was done (`waist` in the shirt's head), so running it twice changes nothing.
"""
import json,os,struct,sys
import numpy as np
HERE=os.path.dirname(os.path.abspath(__file__))
# height, and how far behind the middle of the body (metres) the shirt stands out there, seen from the side
LINE=np.array([[1.400,.1835],[1.380,.1825],[1.340,.1765],[1.300,.1690],[1.260,.1615],[1.225,.1575],[1.190,.1545],[1.160,.1535],[1.135,.1505],[1.112,.1400],[1.090,.1215]])
CLEAR=.008                   # nowhere nearer to the skin than this, unless it was before
ramp=lambda v:(lambda c:c*c*(3-2*c))(np.clip(v,0,1))
unit=lambda v:v/np.maximum(np.linalg.norm(v,axis=-1,keepdims=True),1e-9)
def smooth_line(y):
    """LINE without its corners."""
    at=np.linspace(LINE[-1,0],LINE[0,0],200);z=np.interp(at,LINE[::-1,0],LINE[::-1,1])
    for _ in range(60):z[1:-1]=.5*z[1:-1]+.25*(z[2:]+z[:-2])
    return np.interp(y,at,z)
def normals(p,t):
    n=np.cross(p[t[:,1]]-p[t[:,0]],p[t[:,2]]-p[t[:,0]]);_,to=np.unique(np.round(p*16000).astype(int),axis=0,return_inverse=True);to=to.ravel();s=np.zeros((to.max()+1,3))
    for k in range(3):np.add.at(s,to[t[:,k]],n)
    return unit(s)[to]

def take_in(head,data):
    """head: the shirt's entry in the file, data: its bytes. Gives both back, changed."""
    if head.get('waist'):return head,data
    data=bytearray(data);c,t=head['count'],head['triangles'];at=0;view={}
    for name,kind,shape in [('index','<u2',(t,3)),('joints','u1',(c,4)),('weights','u1',(c,4)),('pattern','<i2',(c,3)),('rim','u1',(c,)),('part','u1',(c,)),('region','u1',(c,)),('flat','<i2',(c,2)),('seam','u1',(c,)),('rest','<i2',(c,3)),('normal','i1',(c,3))]+[
            e for k in head['poses'] for e in ((k,'<i2',(c,3)),(k+' normal','i1',(c,3)))]:
        a=np.frombuffer(data,kind,int(np.prod(shape)),at).reshape(shape);view[name]=a;at+=(a.nbytes+3)//4*4
    x=view['rest']/16000.;y=x[:,1];trunk=1-view['region']/255.
    body=json.load(open(os.path.join(HERE,'../../public/assets/obs/milo/body.json')));skin=np.array(body['positions']).reshape(-1,3);skin=skin[(np.array(body['armRegions'])<.5)&(skin[:,1]>1.0)&(skin[:,1]<1.5)]
    # how far out the back stands now
    levels=np.arange(1.06,1.44,.01);middle=np.array([-x[(np.abs(y-h)<.010)&(np.abs(x[:,0])<.10)&(trunk>.9)][:,2].min() for h in levels])
    for _ in range(3):middle[1:-1]=.5*middle[1:-1]+.25*(middle[2:]+middle[:-2])
    less=np.maximum(0,np.interp(y,levels,middle)-smooth_line(y))*ramp((y-1.083)/.014)*ramp((1.402-y)/.02)
    # all of it across the back, none at the sides
    angle=np.abs(np.arctan2(x[:,0],-(x[:,2]+.015)));less*=ramp((1.62-angle)/.95)*ramp(trunk*2-1)
    # the skin behind each point, so that no one shape of the shirt sinks into it
    near=np.argsort(((x[:,None,[0,1]]-skin[None][:,:,[0,1]])**2).sum(-1)+1e3*(skin[None][:,:,2]>-.02),axis=1)[:,:4]
    back=skin[near][:,:,2].min(1)
    out=x.copy();moves={}
    for k in head['poses']:
        d=view[k]/16000.;own=np.where((x[:,2]+d[:,2])<-.02,np.maximum(0,(back-(x[:,2]+d[:,2]))-CLEAR),0);moves[k]=(d,own)
    out[:,2]+=less
    # Drawn in, the cloth would crowd its folds into sharp ridges: let them out where it was taken in most.
    tri=view['index'].astype(int);_,to=np.unique(np.round(x*16000).astype(int),axis=0,return_inverse=True);to=to.ravel();size=to.max()+1;z=np.zeros(size);z[to]=out[:,2];soft=np.zeros(size);np.maximum.at(soft,to,ramp(less/.022))
    a=to[tri].ravel();b=to[np.roll(tri,1,1)].ravel();a,b=np.r_[a,b],np.r_[b,a];many=np.bincount(a,minlength=size)
    for _ in range(14):z+=(np.bincount(a,z[b],size)/many-z)*soft*.5
    out[:,2]=np.where(view['part']==0,z[to],out[:,2])
    # (skin and all)
    room=np.maximum(0,(back-x[:,2])-CLEAR);out[:,2]=np.where(out[:,2]>x[:,2],np.minimum(out[:,2],x[:,2]+room),out[:,2]);went=out[:,2]-x[:,2]
    turned=normals(out,tri)-normals(x,tri);n=unit(view['normal']/127.+turned)
    new={'rest':np.round(out*16000),'normal':np.round(n*127)}
    for k,(d,own) in moves.items():
        # (a pose that already draws the shirt to the back goes no further than the skin lets it)
        e=d.copy();e[:,2]-=np.maximum(0,went-own);new[k]=np.round(e*16000)
    starts={k:v.__array_interface__['data'][0]-np.frombuffer(data,'u1').__array_interface__['data'][0] for k,v in view.items()};kinds={k:v.dtype for k,v in view.items()};view.clear();result=bytearray(bytes(data))
    for k,a in new.items():raw=a.astype(kinds[k]).tobytes();result[starts[k]:starts[k]+len(raw)]=raw
    print('  the back taken in by up to %.1f cm'%(went.max()*100),'points',int((went>1e-4).sum()));return dict(head,waist=1),bytes(result)

if __name__=='__main__':
    path=sys.argv[1];raw=open(path,'rb').read();n=struct.unpack('<I',raw[4:8])[0];heads=json.loads(raw[8:8+n]);ends=[h['bytes'] for h in heads[1:]]+[len(raw)-8-n];new=[];blob=b''
    for h,e in zip(heads,ends):
        part=raw[8+n+h['bytes']:8+n+e]
        if h['name']=='tee':h,part=take_in(h,part)
        new.append(dict(h,bytes=len(blob)));blob+=part
    head=json.dumps(new).encode();head+=b' '*(-len(head)%4);open(path,'wb').write(b'CLTH'+struct.pack('<I',len(head))+head+blob);print('written',path,os.path.getsize(path))
