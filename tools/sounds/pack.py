"""Step 4. Lines the loops up and packs everything: python pack.py ../../src/sound/cars.bin"""
from track import *; import json
B=dict(np.load('bank.npz')); E=json.load(open('bank.json')); OUT=22050
STEP=[7,8,9,10,11,12,13,14,16,17,19,21,23,25,28,31,34,37,41,45,50,55,60,66,73,80,88,97,107,118,130,143,157,173,190,209,230,253,279,307,337,371,408,449,494,544,598,658,724,796,876,963,1060,1166,1282,1411,1552,1707,1878,2066,2272,2499,2749,3024,3327,3660,4026,4428,4871,5358,5894,6484,7132,7845,8630,9493,10442,11487,12635,13899,15289,16818,18500,20350,22385,24623,27086,29794,32767]
IDX=[-1,-1,-1,-1,2,4,6,8]
# firings of all loops of a car fall together: turn each loop until its average cycle fits the first one
cyl={'uaz':4,'niva':4,'gaz66':8}
def mean(y,f,c,K=512):
    Lc=OUT*c/f; M=int(round(len(y)/Lc)); p=(np.arange(K*M)/K)*len(y)/M; z=np.interp(p,np.arange(len(y)+1),np.append(y,y[0])).reshape(M,K).mean(0); S=np.fft.rfft(z); S[3*c+1:]=0; S[0]=0; z=np.fft.irfft(S,K); return z/ (np.sqrt((z**2).mean())+1e-9),M
for car,L in E.items():
    L.sort(key=lambda q:q[2]); ref=None
    for q in sorted(L,key=lambda q:(q[1]!='pull',abs(q[2]-80*(cyl[car]/4)))):
        n,k,f=q; z,M=mean(B[n],f,cyl[car]); 
        if ref is None: ref=z; continue
        cc=np.fft.irfft(np.fft.rfft(z)*np.conj(np.fft.rfft(ref)),512); s=int(cc.argmax()); B[n]=np.roll(B[n],-int(round(s/512*len(B[n])/M))); print(car,n,'turned',round(s/512,2),'fits',round(cc.max()/512,2))
def adpcm(x):
    out=bytearray(); pred=int(x[0]); d0=max(abs(int(x[i+1])-int(x[i])) for i in range(min(60,len(x)-1))); idx=0
    while idx<88 and STEP[idx]<d0*.6: idx+=1
    i0=idx; first=pred; rec=np.empty(len(x)); nib=[]
    for k,s in enumerate(x):
        st=STEP[idx]; d=int(s)-pred; sg=8 if d<0 else 0; d=abs(d); c=0
        if d>=st: c=4; d-=st
        if d>=st>>1: c|=2; d-=st>>1
        if d>=st>>2: c|=1
        v=(st>>3)+(st if c&4 else 0)+(st>>1 if c&2 else 0)+(st>>2 if c&1 else 0); pred=max(-32768,min(32767,pred-v if sg else pred+v)); idx=max(0,min(88,idx+IDX[c])); nib.append(c|sg); rec[k]=pred
    if len(nib)&1: nib.append(0)
    return bytes(nib[i]|nib[i+1]<<4 for i in range(0,len(nib),2)),first,i0,rec
items={}; data=bytearray(); worst=[]
for n,y in B.items():
    pk=np.abs(y).max(); x=np.round(y/pk*32000).astype(int); b,first,i0,r=adpcm(x.tolist()); items[n]=[len(data),len(x),round(float(pk/32000),9),first,i0]; data+=b; worst.append((round(10*np.log10((x**2.).mean()/((x-r)**2).mean()),1),n))
head=json.dumps({'rate':OUT,'items':items,'cars':E},separators=(',',':')).encode(); head+=b' '*(-len(head)%4); open(sys.argv[1],'wb').write(struct.pack('<I',len(head))+head+data); print(len(head)+4+len(data),'bytes; cleanest/worst copy in dB',max(worst),sorted(worst)[:5])
