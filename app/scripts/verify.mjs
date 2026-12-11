import assert from 'node:assert/strict';
import {wav,defaults} from '../src/lib.js';
import {lumaPlane} from '../src/spectrumRaster.js';
let result;globalThis.self={postMessage(m){if(m.pcm)result=m.pcm;if(m.error)throw Error(m.error)}};
await import('../src/dsp.worker.js');
const w=30,h=513,o={...defaults,dur:.75,freq:11025,iter:8},pixels=new Uint8Array(w*h);
function decode(){self.onmessage({data:{pixels,w,h,opts:o}});return result}
assert(decode().every(x=>x===0));
const bin=20;pixels.fill(255,(h-1-bin)*w,(h-bin)*w);
const signal=decode();assert.equal(signal.length,Math.round(o.dur*22050));
let changes=0;for(let i=2206;i<signal.length-2205;i++)if(signal[i]>0&&signal[i-1]<=0)changes++;
const hz=changes/((signal.length-4410)/22050);assert(Math.abs(hz-bin*22050/1024)<12);
const b=await wav(signal).arrayBuffer();assert.equal(b.byteLength,44+2*signal.length);assert.equal(new DataView(b).getUint32(24,true),22050);console.log('Verified silence, pitch, length and PCM header.');

const toneRate=22050;
const tonePair = Float32Array.from({length:toneRate},(_,index)=>
  .3*Math.sin(2*Math.PI*430*index/toneRate)+.3*Math.sin(2*Math.PI*3445*index/toneRate));
self.onmessage({data:{op:'band',pcm:tonePair,low:300,high:600}});
function toneAmplitude(buffer,frequency) {
  let real=0,imag=0;
  for(let i=2205;i<19845;i++){
    const angle=2*Math.PI*frequency*i/toneRate;
    real+=buffer[i]*Math.cos(angle);
    imag+=buffer[i]*Math.sin(angle);
  }
  return 2*Math.hypot(real,imag)/17640;
}
assert(toneAmplitude(result,430)>.28);
assert(toneAmplitude(result,3445)<.0001);
console.log('Verified frequency selection with independent 430 Hz and 3445 Hz tones.');

// Grayscale midtones keep their original byte values. Saturated colors follow
// display-space Rec. 709 luma; transparent pixels represent silence.
const allGray = Uint8Array.from({length:256*4}, (_,n)=>n%4===3?255:n>>2);
assert.deepEqual([...lumaPlane(allGray)],[...Array(256).keys()]);
const rgba = new Uint8ClampedArray([255,0,0,255,0,255,0,255,0,0,255,255,55,255,99,0,255,255,255,128]);
assert.deepEqual([...lumaPlane(rgba)],[54,182,18,0,128]);
assert.deepEqual([...lumaPlane(rgba,true)],[54,182,18,255,255]);
const colorTone = new Uint8Array(4*w*h);
for(let t=0;t<w;t++)colorTone.set([0,255,0,255],4*((h-1-bin)*w+t));
self.onmessage({data:{pixels:lumaPlane(colorTone),w,h,opts:o}});
const fromColor=result;
const grayPixels=new Uint8Array(w*h);grayPixels.fill(182,(h-1-bin)*w,(h-bin)*w);
self.onmessage({data:{pixels:grayPixels,w,h,opts:o}});
assert.deepEqual(result,fromColor);
console.log('Verified grayscale compatibility, color, alpha and identical PCM for equal luma.');

// Opposite-polarity channels cancel in mono but must remain visible in the spectrum.
const { wideProfile } = await import('../src/wideSpectrum.js');
const left = Float32Array.from({length: 11025}, (_, i) => .02 * Math.cos(2 * Math.PI * 128 * i / 2048));
let raster;
self.postMessage = m => { if (m.error) throw Error(m.error); raster = m; };
self.onmessage({data:{op:'encode', channels:[left, left.map(v => -v)], opts:{...wideProfile, dur:.5}}});
assert.deepEqual([raster.w, raster.h], [3456,1152]);
const atRow = row => raster.im[4*(row*raster.w+1728)];
assert.equal(atRow(0), 0);
// Row 862 interpolates the -40 dB center bin and the Hann window's -46 dB neighbor.
const peakGray = Math.floor(48 * 255 / 67);
const neighborGray = Math.floor((48 - 20 * Math.log10(2)) * 255 / 67);
assert.equal(atRow(862), Math.round((5 * peakGray + neighborGray) / 6));
console.log('Verified wide stereo spectrum, fixed dB calibration and frequency orientation.');

const { bananaConfig, generationDefaults } = await import('../src/generation.js');
assert.deepEqual(bananaConfig(generationDefaults, true), {
  tools: [{codeExecution:{}}],
  generationConfig: {responseModalities:['TEXT','IMAGE'], imageConfig:{imageSize:'2K'}},
});
const custom = {thinking:'MINIMAL', resolution:'MEDIUM', format:'JPEG', size:'1K', code:false};
assert.deepEqual(bananaConfig(custom, true), {generationConfig:{
  responseFormat:{image:{imageSize:'IMAGE_SIZE_ONE_K',mimeType:'IMAGE_JPEG'}},
  thinkingConfig:{thinkingLevel:'MINIMAL'},mediaResolution:'MEDIA_RESOLUTION_MEDIUM',
}});
assert.equal(bananaConfig(custom, false).generationConfig.mediaResolution, undefined);
console.log('Verified Banana defaults, explicit JPEG, thinking and reference-only resolution.');


const { wienerCleanLumas } = await import('../src/separate.js');
// Pixel 0: solo stem 0; Pixel 1: stem 0 strong + stem 1 weak bleed; Pixel 2: duplicate overlap; Pixel 3: both silent
const mixP = new Uint8Array([200, 200, 200, 200]);
const s0 = new Uint8Array([200, 195, 200, 0]);
const s1 = new Uint8Array([0, 120, 200, 0]);
const [c0, c1] = wienerCleanLumas(mixP, [s0, s1], 67, 2);
assert.equal(c0[0], 200);
assert.equal(c1[0], 0);
assert(c0[1] >= 190 && c1[1] < 60, `Expected bleed suppression, got ${c0[1]} vs ${c1[1]}`);
assert(c0[2] < 200 && c0[2] === c1[2], `Expected equal split on duplicate overlap, got ${c0[2]} vs ${c1[2]}`);
assert.equal(c0[3], 0);
assert.equal(c1[3], 0);
console.log('Verified browser-side Wiener (p=2) cross-stem pixel DSP.');
