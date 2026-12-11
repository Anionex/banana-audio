import { wideRaster } from "./wideSpectrum.js";
import FFT from 'fft.js';
const rate=22050;
const which=(r,opt)=>opt.scale==='log'?Math.log1p(r/30)/Math.log1p(opt.freq/30):r/opt.freq;
self.onmessage=({data:d})=>{try{
 const native = d.opts?.fftSize===2048 && d.opts.hop===204;
 const N=native?2048:1024,H=native?204:256,B=N/2+1,fft=new FFT(N);
 const win=Float64Array.from({length:N},(_,i)=>.5-.5*Math.cos(2*Math.PI*i/N));
 if(d.op==='band'){
  const pcm = new Float32Array(d.pcm.length);
  const norm = new Float32Array(pcm.length);
  const frame = new Float64Array(N), bins = fft.createComplexArray(), time = fft.createComplexArray();
  for(let start=-N/2;start<pcm.length;start+=H){
   for(let n=0;n<N;n++)frame[n]=(d.pcm[start+n]||0)*win[n];
   fft.realTransform(bins,frame);
   for(let k=0;k<B;k++){
    const hz=k*rate/N;
    if(hz<d.low || hz>d.high){bins[2*k]=0;bins[2*k+1]=0}
   }
   fft.completeSpectrum(bins);fft.inverseTransform(time,bins);
   for(let n=Math.max(0,-start);n<N && start+n<pcm.length;n++){
    pcm[start+n]+=time[2*n]*win[n];norm[start+n]+=win[n]*win[n];
   }
  }
  for(let i=0;i<pcm.length;i++)pcm[i]/=Math.max(norm[i],1e-9);
  self.postMessage({pcm},[pcm.buffer]);return;
 }
 const {opts:o}=d, len=Math.round(o.dur*rate),F=Math.ceil(len/H)+1;
 if(d.op==='encode'){
  const raster = wideRaster(d.channels, F, fft, win);
  self.postMessage(raster, [raster.im.buffer]);return;
 }
 if(d.op==='phaseMask'){
  const {pixels:p,w,h,phasePcm}=d;
  const bins=Math.min(512,B), floor=Math.pow(10,-88/20);
  const frame=new Float64Array(N), z=fft.createComplexArray(), inv=fft.createComplexArray();
  const out=new Float64Array((F-1)*H+N), norm=new Float64Array(out.length);
  for(let f=0;f<F;f++){
   const start=f*H-N/2;
   for(let n=0;n<N;n++){const s=phasePcm[start+n]||0;frame[n]=s*win[n];norm[f*H+n]+=win[n]*win[n]}
   fft.realTransform(z,frame);
   const x=Math.min(w-1,f*H*w/len), a=Math.floor(x), bIdx=Math.min(w-1,a+1), mix=x-a;
   for(let k=0;k<B;k++){
    if(k>=bins){z[2*k]=0;z[2*k+1]=0;continue}
    const y=(1-k/(bins-1))*(h-1), j0=Math.floor(y), j1=Math.min(h-1,j0+1), fy=y-j0;
    const v0=p[j0*w+a]*(1-mix)+p[j0*w+bIdx]*mix, v1=p[j1*w+a]*(1-mix)+p[j1*w+bIdx]*mix;
    const v=(v0*(1-fy)+v1*fy)/255;
    const targetMag=Math.pow(10,(v*o.db-88)/20);
    const mixMag=Math.hypot(z[2*k],z[2*k+1])/(N/2);
    const g=Math.max(0,Math.min(1,Math.max(targetMag-floor,0)/Math.max(mixMag,floor)));
    z[2*k]*=g;z[2*k+1]*=g;
   }
   fft.completeSpectrum(z);fft.inverseTransform(inv,z);
   for(let n=0;n<N;n++)out[f*H+n]+=inv[2*n]*win[n];
  }
  const pcm=new Float32Array(len);
  for(let i=0;i<len;i++)pcm[i]=out[i+N/2]/Math.max(1e-7,norm[i+N/2]);
  self.postMessage({pcm},[pcm.buffer]);return;
 }
 const {pixels:p,w,h}=d, mag=new Float32Array(B*F),re=new Float32Array(B*F),ii=new Float32Array(B*F);
 let random=314159;const rand=()=>((random=(Math.imul(random,1664525)+1013904223)>>>0)/4294967296);
 for(let f=0;f<F;f++){const x=native?Math.min(w-1,f*H*w/len):f/(F-1)*(w-1),a=Math.floor(x),b=Math.min(w-1,a+1),mix=x-a;for(let k=1;k<B;k++){let fr=k*rate/N;if(fr>o.freq)continue;
 let y=(1-which(fr,o))*(h-1),j=Math.min(h-1,Math.max(0,Math.round(y))),v=(p[j*w+a]*(1-mix)+p[j*w+b]*mix)/255;if(o.invert)v=1-v;
 let i=f*B+k,m=v<=1/255?0:Math.pow(10,(v-1)*o.db/20);mag[i]=m;let ph=rand()*Math.PI*2;re[i]=m*Math.cos(ph);ii[i]=m*Math.sin(ph)}}
 const out=new Float64Array((F-1)*H+N),norm=new Float64Array(out.length),z=fft.createComplexArray(),inv=fft.createComplexArray(),frame=new Float64Array(N);
 for(let f=0;f<F;f++){for(let n=0;n<N;n++)norm[f*H+n]+=win[n]*win[n]}
 for(let it=0;it<=o.iter;it++){
  out.fill(0);
  for(let f=0;f<F;f++){let off=f*B;for(let k=0;k<B;k++){z[k*2]=re[off+k];z[k*2+1]=(k===N/2?0:ii[off+k])}fft.completeSpectrum(z);fft.inverseTransform(inv,z);for(let n=0;n<N;n++)out[f*H+n]+=inv[n*2]*win[n]}
  for(let n=0;n<out.length;n++)out[n]/=Math.max(1e-7,norm[n]);
  self.postMessage({progress:Math.round((it+1)/(o.iter+1)*100)});if(it===o.iter)break;
  for(let f=0;f<F;f++){for(let n=0;n<N;n++)frame[n]=out[f*H+n]*win[n];fft.realTransform(z,frame);let off=f*B;for(let k=0;k<B;k++){let g=mag[off+k]/Math.max(1e-14,Math.hypot(z[k*2],z[k*2+1]));re[off+k]=z[k*2]*g;ii[off+k]=z[k*2+1]*g}}
 }
 const pcm=new Float32Array(len);let pk=0;for(let i=0;i<len;i++){pcm[i]=out[i+N/2]*Math.min(1,i/90,(len-1-i)/90);pk=Math.max(pk,Math.abs(pcm[i]))}if(pk>1e-10)for(let i=0;i<len;i++)pcm[i]=pcm[i]/pk*.88;
 self.postMessage({pcm},[pcm.buffer]);
}catch(e){self.postMessage({error:e.message})}};
