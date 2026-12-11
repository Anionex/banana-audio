"""Create original synthetic listening examples and their continuous linear-frequency spectrograms."""
import numpy as np
from scipy import signal
from PIL import Image
from pathlib import Path
base=Path(__file__).resolve().parents[1]/'public/samples'
sr=22050; rng=np.random.default_rng(19)
for name,d,top in [('aviary',8,8000),('glass',6,8000),('pulse',8,2000)]:
 t=np.arange(sr*d)/sr; y=np.zeros_like(t)
 def note(a,length,f,amp):
  i=int(a*sr); n=min(int(length*sr),len(t)-i)
  if n<=0:return
  x=np.arange(n)/sr; u=x/length
  if name=='aviary':
   v=f*(1+.26*np.sin(u*np.pi*1.45)+.09*np.sin(2*np.pi*(3*u+1.6*u*u))+.02*np.sin(2*np.pi*37*x))
   ph=2*np.pi*np.cumsum(v)/sr
   z=(np.sin(ph)+.34*np.sin(2*ph)+.12*np.sin(3*ph))*np.sin(np.pi*u)**1.7
  else:
   z=sum(np.sin(2*np.pi*f*k*x)*w*np.exp(-x*b) for k,w,b in ([(1,1,2.8),(2.73,.45,3.7),(4.17,.3,5),(6.1,.18,5)] if name=='glass' else [(1,1,3),(2,.4,4),(3,.2,5),(4,.18,6),(6,.12,8),(8,.08,8)]))*np.minimum(1,x/.009)*np.minimum(1,(1-u)*40)
  y[i:i+n]+=amp*z
 if name=='aviary':
  for a in [.18,1.13,2.47,3.55,4.38,5.8,6.64,7.26]:
   for j in range(rng.integers(2,5)):note(a+j*.11,rng.uniform(.11,.29),rng.uniform(1750,3350),rng.uniform(.15,.5))
  noise=rng.normal(size=len(t)); y+=.042*signal.sosfilt(signal.butter(4,1200,fs=sr,output='sos'),noise)*(.6+.3*np.sin(t*3))+.001*noise
 elif name=='glass':
  for j,(a,f) in enumerate(zip([.12,1.08,2.08,3.12,4.06],[784,988,1175,988,784])):note(a,1.9,f,.5)
 else:
  for j,f in enumerate([87.3,87.3,116.5,98,87.3,130.8,116.5,98]*2):note(j*.5+.04,.47,f,.7)
 y=y/max(abs(y))*.8
 _,_,Z=signal.stft(y,fs=sr,nperseg=1024,noverlap=896)
 bins=round(top/(sr/1024))+1; m=abs(Z[:bins]); m/=m.max()
 pix=np.clip((20*np.log10(np.maximum(m,1e-9))+72)/72,0,1)
 Image.fromarray(np.uint8(pix[::-1]*255)).resize((1200,512),Image.Resampling.BILINEAR).save(base/(name+'.png'))
