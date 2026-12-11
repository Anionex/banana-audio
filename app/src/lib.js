import { bananaConfig, isBanana, loadGeneration } from "./generation.js";
import { wideWidth, wideHeight } from "./wideSpectrum.js";
import { prepareMask } from "./mask.js";
export const presets=[
 {id:'aviary',name:'晨间鸟鸣',en:'Morning aviary',dur:8,freq:8000},
 {id:'glass',name:'玻璃钟声',en:'Glass bells',dur:6,freq:8000},
 {id:'pulse',name:'低音脉冲',en:'Bass pulse',dur:8,freq:2000},
 {id:'osiris-do-re-mi',name:'Osiris Piano',en:'Osiris Piano',dur:4.5,freq:11025,audio:'/samples/osiris-do-re-mi.wav'}
].map(x=>({...x,img:'/samples/'+x.id+'.png',sample:true,spec:true}));
export const defaults={dur:8,freq:8000,db:72,iter:16,scale:'linear',invert:false};
export function wav(samples){
 const buf=new ArrayBuffer(44+samples.length*2),v=new DataView(buf),str=(i,s)=>[...s].forEach((c,j)=>v.setUint8(i+j,c.charCodeAt(0)));
 str(0,'RIFF');v.setUint32(4,36+samples.length*2,true);str(8,'WAVEfmt ');v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,1,true);v.setUint32(24,22050,true);v.setUint32(28,44100,true);v.setUint16(32,2,true);v.setUint16(34,16,true);str(36,'data');v.setUint32(40,samples.length*2,true);for(let i=0;i<samples.length;i++)v.setInt16(44+i*2,Math.round(Math.max(-1,Math.min(1,samples[i]))*32767),true);
 return new Blob([buf],{type:'audio/wav'});
}
export function imgLoad(src){return new Promise((ok,no)=>{const im=new Image();im.onload=()=>ok(im);im.onerror=()=>no(Error('图片无法解码，请使用 PNG、JPEG 或 WebP。'));im.src=src})}
export async function canvasFor(src,maxW=2048,maxH=1024,background='#000'){const im=await imgLoad(src),c=document.createElement('canvas'),k=Math.min(1,maxW/im.width,maxH/im.height);c.width=Math.max(1,Math.round(k*im.width));c.height=Math.max(1,Math.round(k*im.height));const cx=c.getContext('2d',{willReadFrequently:true});if(background!==null){cx.fillStyle=background;cx.fillRect(0,0,c.width,c.height)}cx.drawImage(im,0,0,c.width,c.height);return c}
export const clock=t=>String(Math.floor(t/60)).padStart(2,'0')+':'+(t%60).toFixed(2).padStart(5,'0');
export const apiDefaults = {
  gemini: {
    base: "https://generativelanguage.googleapis.com/v1beta",
    model: "gemini-nano-banana-3",
  },
  openai: { base: "https://api.openai.com/v1", model: "gpt-image-1" },
};
export function apiBase(value, protocol) {
  let url;
  try {
    url = new URL(value.trim());
  } catch {
    throw Error("请填写完整的 Base URL");
  }
  const local = ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
  if (
    (url.protocol !== "https:" && !(local && url.protocol === "http:")) ||
    url.username ||
    url.password ||
    url.search ||
    url.hash
  )
    throw Error("请填写 HTTPS 接口根地址，本机服务也可用 HTTP");
  const path = url.pathname.replace(/\/+$/, "");
  if (!path) return url.origin + (protocol === "gemini" ? "/v1beta" : "/v1");
  if (protocol === "gemini" && path === "/gemini") return url.origin + "/gemini/v1beta";
  return url.origin + path;
}
async function imageData(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(Error("图片读取失败"));
    reader.readAsDataURL(blob);
  });
}
export async function generate(
  { protocol, base, model, key },
  prompt,
  ref,
  signal,
  selection,
  settings = loadGeneration(),
) {
  const root = apiBase(base, protocol);
  const options = {
    signal,
    credentials: "omit",
    referrerPolicy: "no-referrer",
    redirect: "error",
  };
  if (selection && !ref) throw Error("框选编辑需要参考图");
  const banana = isBanana({ protocol, model });
  const source = ref ? await canvasFor(ref, banana ? wideWidth : 2048, 2048) : null;
  const wide = banana && source?.width === wideWidth && source.height === wideHeight;
  const region = selection ? prepareMask(source,selection,protocol,wide) : null;
  const canvas = region?.base || source;
  async function finish(data) {
    if (!region) return data;
    const [original,edited]=await Promise.all([imgLoad(ref),imgLoad(data)]);
    return region.merge(original,edited);
  }
  const headers = {};
  let endpoint, body;
  if (protocol === "gemini") {
    endpoint =
      "/models/" +
      encodeURIComponent(model.replace(/^models\//, "")) +
      ":generateContent";
    headers["x-goog-api-key"] = key;
    headers["Content-Type"] = "application/json";
    const imagePart = (c,tag) => ({
      inlineData:{mimeType:"image/png",data:c.toDataURL("image/png").split(",")[1]},
      ...(tag ? { imageMetadata:{referenceType:tag} } : {})
    });
    const parts = region
      ? [imagePart(canvas,"BASE_IMAGE"),imagePart(region.mask,"MASK"),{text:prompt}]
      : [{text:prompt},...(canvas ? [imagePart(canvas)] : [])];
    body = JSON.stringify({
      contents: [{ role: "user", parts }],
      ...(banana ? bananaConfig(settings, Boolean(canvas)) :
        { generationConfig: { responseModalities: ["TEXT", "IMAGE"] } }),
    });
  } else {
    headers.Authorization = "Bearer " + key;
    if (canvas) {
      endpoint = "/images/edits";
      body = new FormData();
      body.append("model", model);
      body.append("prompt", prompt);
      const blob = await new Promise((resolve) =>
        canvas.toBlob(resolve, "image/png"),
      );
      if (!blob) throw Error("参考图读取失败");
      body.append("image", blob, "spectrogram.png");
      if (region) {
        const mask=await new Promise(resolve=>region.mask.toBlob(resolve,"image/png"));
        if (!mask) throw Error("蒙版读取失败");
        body.append("mask",mask,"mask.png");
      }
    } else {
      endpoint = "/images/generations";
      headers["Content-Type"] = "application/json";
      body = JSON.stringify({ model, prompt });
    }
  }
  let response;
  try {
    response = await fetch(root + endpoint, {
      ...options,
      method: "POST",
      headers,
      body,
    });
  } catch (err) {
    if (signal.aborted) throw err;
    throw Error("无法连接接口，请检查 Base URL 和服务的跨域设置");
  }
  if (!response.ok)
    throw Error(
      {
        400: region ? "接口未接受蒙版，请检查模型是否支持局部编辑" : "请求被拒绝，请检查模型和输入",
        401: "API Key 无效",
        403: "密钥无权限或余额不足",
        404: "找不到接口或模型，请检查 Base URL 和模型名",
        429: "请求过于频繁或额度已用尽",
      }[response.status] || "接口错误（HTTP " + response.status + "）",
    );
  const data = await response.json();
  if (protocol === "gemini") {
    for (const candidate of data.candidates || [])
      for (const part of candidate.content?.parts || []) {
        const img = part.inlineData || part.inline_data;
        const type = img?.mimeType || img?.mime_type;
        if (!part.thought && img?.data && /^image\/(png|jpeg|webp)$/.test(type))
          return finish("data:" + type + ";base64," + img.data);
      }
  } else {
    const img = data.data?.[0];
    if (img?.b64_json) return finish("data:image/png;base64," + img.b64_json);
    if (img?.url) {
      const url = new URL(img.url, root + "/");
      if (!["http:", "https:"].includes(url.protocol))
        throw Error("图片地址无效");
      const result = await fetch(url, {
        signal,
        credentials: "omit",
        referrerPolicy: "no-referrer",
      });
      if (!result.ok) throw Error("生成成功，但图片下载失败");
      return finish(await imageData(await result.blob()));
    }
  }
  throw Error("接口没有返回图片，请确认模型支持生图");
}
