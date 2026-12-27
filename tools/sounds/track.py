"""Step 2. Finds the engine speed (firings a second) through a recording and saves it: python track.py nivadrive 25 160; uaz 36 125; truck 60 200; v8start 38 110"""
import sys, struct; import numpy as np
SR=44100
def rd(n): return np.frombuffer(open(n+'.s16','rb').read(),'<i2').astype(np.float64)/32768
def dec(x,D):
    n=len(x)//D*D; k=np.hanning(4*D+1); k/=k.sum(); return np.convolve(x,k,'same')[:n:D]
# better tracking: the first line counts most, jumps cost more
def track(x,lo,hi,pen=.35,w1=2.2,D=20,win=.14,hop=.01):
    y=dec(x,D); fs=SR/D; N=int(win*fs); H=max(1,int(hop*fs)); Z=8192; idx=np.arange(0,len(y)-N,H); w=np.hanning(N)
    S=np.abs(np.fft.rfft(np.stack([y[j:j+N]*w for j in idx]),Z,axis=1)); S=np.log(S/(np.median(S,axis=1,keepdims=True)+1e-9)+1)
    f=np.exp(np.arange(np.log(lo),np.log(hi),.01)); b=lambda h: np.clip((f*h*Z/fs).round().astype(int),0,Z//2)
    sc=w1*S[:,b(1)]+.8*S[:,b(2)]+.5*S[:,b(3)]; m=7; cost=sc[0].copy(); back=[]
    for t in range(1,len(idx)):
        best=np.full(len(f),-1e9); arg=np.zeros(len(f),int)
        for d in range(-m,m+1):
            c=np.full(len(f),-1e9); e=len(f)
            if d>=0: c[d:]=cost[:e-d]-abs(d)*pen
            else: c[:d]=cost[-d:]-abs(d)*pen
            k=c>best; best[k]=c[k]; arg[k]=np.arange(e)[k]-d
        back.append(arg); cost=best+sc[t]
    p=[int(cost.argmax())]
    for a in back[::-1]: p.append(int(a[p[-1]]))
    f=f[np.array(p[::-1])]; k=np.hanning(9);k/=k.sum(); f=np.convolve(np.pad(f,4,'edge'),k,'valid'); return (idx+N/2)/fs,f
if __name__=='__main__':
    n,lo,hi=sys.argv[1],float(sys.argv[2]),float(sys.argv[3]); t,f=track(rd(n),lo,hi); np.save(n+'.npy',np.stack([t,f])); s=max(1,int(.5/(t[1]-t[0]))); print(n,' '.join('%.1f:%.0f'%(a,b) for a,b in zip(t[::s],f[::s])))
