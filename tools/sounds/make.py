"""Step 3. Cuts the recordings into engine loops and short sounds: python make.py"""
from track import *; import json
OUT=22050; rng=np.random.default_rng(7); np.seterr(all='ignore')
def lp(x,fc,sr=SR,n=255):
    t=np.arange(n)-(n-1)/2; h=np.sinc(2*fc/sr*t)*np.hanning(n); h/=h.sum(); return np.convolve(x,h,'same')
def hp(x,fc,sr=SR,n=1501): return x-lp(x,fc,sr,n)
def rms(x): return float(np.sqrt(np.mean(x**2)+1e-15))
REC={}
def rec(n):
    if n not in REC:
        x=hp(lp(rd(n),10200),24); t,f=np.load(n+'.npy'); REC[n]=(x,t,f)
    return REC[n]
def grid(n,a,b,cyl):
    """sample positions of a stretch at an even count per engine cycle"""
    x,t,f=rec(n); s=np.arange(int(a*SR),int(b*SR)); ff=np.interp(s/SR,t,f); return s,np.cumsum(ff/SR/cyl),ff
def warp(n,a,b,cyl,Lc):
    s,ph,ff=grid(n,a,b,cyl); ph=ph-ph[0]; u=np.arange(0,ph[-1],1/Lc); pos=np.interp(u,ph,s); x=rec(n)[0]; i=np.clip(pos.astype(int),1,len(x)-3); d=pos-i
    y0,y1,y2,y3=x[i-1],x[i],x[i+1],x[i+2]; return y1+.5*d*(y2-y0+d*(2*y0-5*y1+4*y2-y3+d*(3*(y1-y2)+y3-y0)))
def cycles(n,segs,cyl,Lc):
    """grains two cycles long, each lined up with the ones before it"""
    G=[]; T=None
    for (a,b) in segs:
        w=warp(n,a,b,cyl,Lc); k=int(Lc*.75) if T is None else 0; last=None
        while k+2*Lc+Lc//2<len(w):
            if T is not None:
                r=(Lc//2 if last is None else Lc//14); ks=range(max(0,k-r),min(len(w)-2*Lc,k+r+1),2); tz=lpT(T); best=max(ks,key=lambda q: float(np.dot(tz,lpT(w[q:q+2*Lc]))/(rms(w[q:q+2*Lc])+1e-9))); k=best
            g=w[k:k+2*Lc].copy(); G.append((g,last is not None)); T=g if T is None else .8*T+.2*g*(rms(T)/(rms(g)+1e-9)); last=k; k+=Lc
    return G
def lpT(v): k=np.ones(9)/9; return np.convolve(v,k,'same')
def loop(n,segs,cyl,f,want=1.5,keep=1.0):
    Lc=int(round(OUT/f*cyl)); f=OUT*cyl/Lc; G=cycles(n,segs,cyl,Lc); M=max(5,int(round(want*OUT/Lc))); g=[q[0] for q in G]; lev=np.median([rms(q) for q in g]); g=[q*(lev/(rms(q)+1e-9))**.75 for q in g]
    # grains that are far from the usual level (a bump, a voice) stay out
    ok=[i for i,q in enumerate(G) if .5<rms(q[0])/lev<1.9]; order=[]; i=0
    while len(order)<M: order.append(ok[i%len(ok)]); i+=1
    W=.5-.5*np.cos(2*np.pi*(np.arange(2*Lc)+.5)/(2*Lc)); y=np.zeros(M*Lc)
    for j,o in enumerate(order): p=(np.arange(2*Lc)+j*Lc)%len(y); y[p]+=g[o]*W
    if keep<1:
        c=y.reshape(M,Lc); P=c.mean(0); y=(P[None]+(c-P)*keep).ravel()
    return y,f,len(ok),M
def idle(n,a,b,cyl,ff,f,want=2.2,keep=1.0):
    """slower idle: each firing keeps its own sound, only the gaps grow"""
    Lr=int(round(OUT/ff)); w=warp(n,a,b,1,Lr); Lt=int(round(OUT/f)); M=int(round(want*f/cyl))*cyl; y=np.zeros(M*Lt); L=2*Lr if Lt<=Lr*1.15 else int(2*Lr*1.0); W=np.hanning(L+1)[:L]; e=np.array([rms(w[i:i+Lr]) for i in range(0,Lr)]); start=int(e.argmax()); off=start; T=None
    env=lp(np.abs(w),60,OUT,601); 
    for j in range(M):
        k=off+j*Lr; k=min(k,len(w)-L-1); 
        g=w[k:k+L]; p=(np.arange(L)+j*Lt)%len(y); y[p]+=g*W
    return y,f,M,M
def level(y,to): return y*(to/rms(y))
def wrap(y,k):
    r=np.sqrt(np.linspace(0,1,k)); z=y[:len(y)-k].copy(); z[:k]=z[:k]*r+y[len(y)-k:]*r[::-1]; return z
def res(x): # 44100 -> 22050
    return lp(x,10200)[::2]
def cut(n,a,b,fi=.004,fo=.06,g=None):
    x=res(hp(rd(n),35))[int(a*OUT):int(b*OUT)].copy(); i=int(fi*OUT); o=int(fo*OUT); x[:i]*=np.linspace(0,1,i); x[-o:]*=np.linspace(1,0,o)**1.5; return x if g is None else x*(g/np.abs(x).max())
B={}; E={}
def add(car,kind,r,to=.12): y,f,n,M=r; name=f'{car}-{kind}-{round(f)}'; B[name]=level(y,to); E.setdefault(car,[]).append((name,kind,f)); print(name,'%.2fs'%(len(y)/OUT),'cycles found',n,'used',M)
def notched(n,new,base,wid,count):
    """the same recording without one steady whistle and its multiples"""
    x,t,f=rec(n); S=np.fft.rfft(x); fr=np.fft.rfftfreq(len(x),1/SR); G=np.ones(len(fr))
    for m in range(1,count+1): G*=1-.96*np.exp(-((fr-base*m)/(wid*(1+.35*m)))**4)
    REC[new]=(np.fft.irfft(S*G,len(x)),t,f)
notched('nivadrive','nivaidle',539,11,6)
add('niva','idle',loop('nivaidle',[(17.45,19.3),(29.4,30.9)],4,29.4,2.4))
add('niva','pull',loop('nivadrive',[(10.35,10.95),(20.05,20.5),(31.55,31.95),(0.05,.5)],4,50,1.4))
add('niva','pull',loop('nivadrive',[(1.6,2.5),(11.1,11.9),(20.9,21.7),(38.1,39.6)],4,80,1.6))
add('niva','pull',loop('nivadrive',[(3.7,8.2)],4,117,1.9)); add('niva','pull',loop('nivadrive',[(13.5,14.5),(24.8,25.2),(35.3,35.7),(42.8,43.4)],4,140,1.3))
add('niva','coast',loop('nivadrive',[(9.0,9.75),(15.7,16.4),(27.75,28.4),(36.7,37.1)],4,55,1.4)); add('niva','coast',loop('nivadrive',[(8.35,9.0),(15.0,15.6),(27.1,27.7),(35.95,36.5),(49.45,50.0)],4,95,1.5))
add('uaz','idle',idle('uaz',37,46.5,4,42.2,31,2.6))
add('uaz','pull',loop('uaz',[(4.95,6.4),(48.95,49.7),(16.3,19.8)],4,50,1.8,.62)); add('uaz','pull',loop('uaz',[(11.0,12.6),(50.0,50.6),(59.8,62.4)],4,68,1.7,.55)); add('uaz','pull',loop('uaz',[(7.6,8.85)],4,92,1.2,.6))
add('uaz','coast',loop('uaz',[(63.4,66.5),(28.4,30.6)],4,46,1.7,.6)); add('uaz','coast',loop('uaz',[(8.9,10.3)],4,74,1.2,.55))
add('gaz66','idle',idle('v8start',5.95,7.45,8,52,40,1.4)); add('gaz66','pull',loop('v8start',[(3.4,5.6)],8,58,1.6)); add('gaz66','pull',loop('v8start',[(8.7,10.9)],8,76,1.6)); add('gaz66','pull',loop('truck',[(1.2,1.95),(6.6,8.6),(13.6,14.4)],8,108,1.7)); add('gaz66','pull',loop('truck',[(2.65,4.1),(9.0,10.5),(15.0,16.3)],8,157,1.9))
add('gaz66','coast',loop('truck',[(4.9,6.2),(11.3,13.2)],8,82,1.6)); add('gaz66','coast',loop('truck',[(4.35,5.1),(10.7,11.4)],8,120,1.2))
# short sounds
B['start4']=cut('moskstart',.02,2.5,.01,.9,.8); B['start8']=cut('v8start',.32,3.5,.01,.9,.8)
B['shift1']=cut('shift',.5,1.02,.004,.08,.8); B['shift2']=cut('shift',3.62,4.3,.004,.08,.8)
B['door']=cut('door',3.12,4.15,.02,.3,.9); B['creak1']=cut('door',8.5,9.5,.1,.25,.6); B['creak2']=cut('door',14.3,15.7,.1,.3,.6); B['creak3']=cut('door',18.9,20.1,.1,.3,.6)
B['brakeOn']=cut('handbrake',.36,1.25,.01,.2,.8); B['brakeOff']=cut('handbrake',3.0,3.7,.01,.2,.8)
h=res(hp(rd('horn'),150)); B['horn']=level(wrap(h[int(3.9*OUT):int(4.17*OUT)],int(.05*OUT)),.2)
w=res(hp(rd('winch'),70)); B['winch']=level(wrap(w[int(3*OUT):int(5.8*OUT)],int(.35*OUT)),.14)
g=res(hp(rd('gravel'),60)); B['gravel']=level(wrap(g[int(1.7*OUT):int(6.2*OUT)],int(.5*OUT)),.12)
m=res(hp(rd('mud'),90)); hits=[(.24,.5),(1.9,2.2),(2.62,2.95),(3.34,3.62),(4.05,4.35),(5.43,5.75),(6.1,6.4),(7.72,8.0),(8.5,8.75),(9.05,9.3)]; hits=[m[int(a*OUT):int(b*OUT)] for a,b in hits]; hits=[q*np.hanning(len(q))**.35/ (np.abs(q).max()+1e-9) for q in hits]; y=np.zeros(int(3.2*OUT)); p=0; k=0
while p<len(y):
    q=hits[int(rng.integers(len(hits)))]; r=rng.uniform(.75,1.2); q=np.interp(np.arange(0,len(q)-1,r),np.arange(len(q)),q); i=(np.arange(len(q))+p)%len(y); y[i]+=q*rng.uniform(.35,1); p+=int(rng.uniform(.035,.085)*OUT)
B['mud']=level(y,.12)
np.savez('bank.npz',**B); json.dump(E,open('bank.json','w')); print('total %.1f s'%(sum(map(len,B.values()))/OUT), {k:round(len(v)/OUT,2) for k,v in B.items() if '-' not in k})
for k,v in B.items():
    d=np.abs(np.diff(np.concatenate([v[-40:],v[:40]]))).max()/ (np.abs(np.diff(v)).max()+1e-9)
    if '-' in k and d>.98: print('seam?',k,round(d,2))
