import { apiBase, canvasFor, imgLoad } from "./lib.js";
import { bananaConfig, isBanana, loadGeneration } from "./generation.js";
import { wideHeight, wideWidth } from "./wideSpectrum.js";

function statusError(status) {
  return (
    {
      400: "请求被拒绝，请检查模型和输入",
      401: "API Key 无效",
      403: "密钥无权限或余额不足",
      404: "找不到接口或模型，请检查 Base URL 和模型名",
      429: "请求过于频繁或额度已用尽",
    }[status] || "接口错误（HTTP " + status + "）"
  );
}

async function callGemini({ api, prompt, imageDataUrl, imageDataUrls, signal, textOnly = false, settings = loadGeneration() }) {
  const root = apiBase(api.base, api.protocol);
  const endpoint =
    "/models/" +
    encodeURIComponent(api.model.replace(/^models\//, "")) +
    ":generateContent";
  const parts = [{ text: prompt }];
  const imgs = imageDataUrls || (imageDataUrl ? [imageDataUrl] : []);
  for (const url of imgs) {
    const [, meta, b64] = url.match(/^data:([^;]+);base64,(.+)$/) || [];
    if (!b64) throw Error("参考图读取失败");
    parts.push({ inlineData: { mimeType: meta || "image/png", data: b64 } });
  }
  const banana = isBanana(api);
  const cfg = textOnly
    ? { generationConfig: { responseModalities: ["TEXT"] } }
    : banana
      ? bananaConfig(settings, imgs.length > 0)
      : { generationConfig: { responseModalities: ["TEXT", "IMAGE"] } };

  let response;
  try {
    response = await fetch(root + endpoint, {
      method: "POST",
      signal,
      credentials: "omit",
      referrerPolicy: "no-referrer",
      redirect: "error",
      headers: {
        "x-goog-api-key": api.key,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        contents: [{ role: "user", parts }],
        ...cfg,
      }),
    });
  } catch (err) {
    if (signal?.aborted) throw err;
    throw Error("无法连接接口，请检查 Base URL 和服务的跨域设置");
  }
  if (!response.ok) throw Error(statusError(response.status));
  const data = await response.json();
  let image = "";
  const texts = [];
  for (const candidate of data.candidates || []) {
    for (const part of candidate.content?.parts || []) {
      if (part.thought) continue;
      if (typeof part.text === "string" && part.text.trim()) texts.push(part.text.trim());
      const img = part.inlineData || part.inline_data;
      const type = img?.mimeType || img?.mime_type;
      if (img?.data && /^image\/(png|jpeg|webp)$/.test(type)) {
        image = "data:" + type + ";base64," + img.data;
      }
    }
  }
  return { image, text: texts.join("\n") };
}

export function parseLegend(text) {
  if (!text) return [];
  const candidates = [];
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenced) candidates.push(fenced[1]);
  const arr = text.match(/\[[\s\S]*\]/);
  if (arr) candidates.push(arr[0]);
  candidates.push(text);
  for (const raw of candidates) {
    try {
      const parsed = JSON.parse(raw.trim());
      if (!Array.isArray(parsed)) continue;
      const seen = new Set();
      const items = [];
      for (const entry of parsed) {
        const color = String(entry?.color || "").trim();
        const label = String(entry?.label || entry?.name || entry?.source || "").trim();
        if (!color || !label) continue;
        const key = label.toLowerCase();
        if (seen.has(key)) continue;
        seen.add(key);
        items.push({ color, label });
        if (items.length >= 8) break;
      }
      if (items.length) return items;
    } catch {}
  }
  return [];
}

async function cropLegendCorner(dataUrl) {
  const im = await imgLoad(dataUrl);
  const w = Math.max(1, Math.round(im.naturalWidth * 0.45));
  const h = Math.max(1, Math.round(im.naturalHeight * 0.45));
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  c.getContext("2d").drawImage(im, im.naturalWidth - w, 0, w, h, 0, 0, w, h);
  return c.toDataURL("image/png");
}

async function toPngDataUrl(src, maxW, maxH) {
  const c = await canvasFor(src, maxW, maxH);
  return c.toDataURL("image/png");
}

export async function runStage1ColorMap({ api, track, signal, onProgress }) {
  const src =
    track.audition === "before" && track.previous ? track.previous : track.image;
  if (!src) throw Error("当前轨道没有频谱图，无法分轨");
  const durStr = Number(track.opts.dur).toFixed(2);
  const freqStr = Math.round(track.opts.freq);

  onProgress?.("正在分轨 · 1/2 识别声部并标色…");
  const banana = isBanana(api);
  const inputPng = await toPngDataUrl(src, banana ? wideWidth : 2048, banana ? wideHeight : 2048);

  const stage1Prompt =
    `This is a ${durStr}-second music spectrogram. Time runs left to right, ` +
    `frequency from 0 Hz at the bottom to ${freqStr} Hz at the top. ` +
    `Identify the instruments and any vocals present by sound source, not pitch range. ` +
    `Assign each source a distinct translucent color and trace all its visible patterns ` +
    `on the original spectrogram, including harmonics, attacks and tails. ` +
    `Preserve positions, brightness and black background. ` +
    `Add a small English color legend at the upper right. ` +
    `In your text response, also output a JSON array listing each legend item as [{"color":"...","label":"..."}].`;

  const stage1 = await callGemini({
    api,
    prompt: stage1Prompt,
    imageDataUrl: inputPng,
    signal,
  });
  if (!stage1.image) throw Error("一阶段未返回总分色图，请重试");
  await imgLoad(stage1.image);
  if (signal?.aborted) throw new DOMException("已取消", "AbortError");

  let legend = parseLegend(stage1.text);
  if (!legend.length) {
    onProgress?.("正在分轨 · 1/2 读取图例声部…");
    const corner = await cropLegendCorner(stage1.image);
    const readRes = await callGemini({
      api,
      prompt:
        'Read the color legend in this spectrogram image. Return ONLY a valid JSON array like [{"color":"cyan","label":"Vocals"}] with the exact English color name and exact label for every entry. No markdown or commentary.',
      imageDataUrl: corner,
      signal,
      textOnly: true,
    });
    legend = parseLegend(readRes.text);
  }
  if (!legend.length) throw Error("未从总分色图识别到有效声部图例，请重试");

  const sourcesPng = await toPngDataUrl(
    stage1.image,
    banana ? wideWidth : 2048,
    banana ? wideHeight : 2048,
  );
  const scale = track.opts.scale === "log" ? "logarithmic" : "linear";
  return { sourcesImage: stage1.image, sourcesPng, inputPng, durStr, freqStr, scale, legend };
}

export async function extractSingleStem({ api, inputPng, sourcesPng, item, legend = [], durStr = "12.00", freqStr = 5502, scale = "linear", signal }) {
  const others = legend
    .filter((x) => x.label.toLowerCase() !== item.label.toLowerCase())
    .map((x) => `${x.label} (${x.color} in Image 2)`)
    .join(", ");
  const exclusion = others
    ? `This recording also contains ${others}; strictly exclude and erase all patterns belonging to those other sources, preserving only ${item.label} where patterns cross. `
    : `Strictly exclude and erase all patterns belonging to any other sound sources. `;
  const stage2Prompt =
    `Image 1 is the original clean ${durStr}-second grayscale music spectrogram (0 Hz at bottom to ${freqStr} Hz at top, ${scale}). ` +
    `Image 2 is a color-annotated reference of the exact same spectrogram with an upper-right legend. ` +
    `Using Image 2's ${item.color} "${item.label}" annotation as a location guide—not a rigid mask—` +
    `extract the complete ${item.label} spectrogram directly from Image 1's original pixels on a black background. ` +
    `Autonomously recover all derived ${item.label} spectral features even where Image 2 left them uncolored or faint: ` +
    `weak upper harmonics, transients/attacks, resonance, breath/texture, and natural decay tails. ` +
    exclusion +
    `Output only the extracted grayscale ${item.label} spectrogram with exact original coordinates and brightness. ` +
    `No legend, no text.`;
  const res = await callGemini({
    api,
    prompt: stage2Prompt,
    imageDataUrls: inputPng ? [inputPng, sourcesPng] : [sourcesPng],
    signal,
  });
  if (!res.image) throw Error(`未返回「${item.label}」分轨频谱`);
  await imgLoad(res.image);
  return res.image;
}

/**
 * Pure pixel-domain Generalized Wiener Mask DSP (p = 2, energy-capped so silent regions stay silent).
 * mixLuma and stemLumas are Uint8Arrays of equal length (w * h), values 0..255.
 * Returns an array of cleaned Uint8Array luma planes (0..255).
 */
export function wienerCleanLumas(mixLuma, stemLumas, db = 67, p = 2) {
  const nStems = stemLumas.length;
  const len = mixLuma.length;
  const out = stemLumas.map(() => new Uint8Array(len));
  if (nStems < 2) {
    if (nStems === 1) out[0].set(stemLumas[0]);
    return out;
  }
  const dbOver20 = db / 20;
  const invDb20 = 20 / db;
  const g = new Float64Array(nStems);
  const gp = new Float64Array(nStems);
  for (let idx = 0; idx < len; idx++) {
    const vm = mixLuma[idx] / 255;
    if (vm <= 2 / 255) continue;
    let sumG = 0;
    let sumGp = 0;
    for (let s = 0; s < nStems; s++) {
      const vi = stemLumas[s][idx] / 255;
      if (vi <= 2 / 255) {
        g[s] = 0;
        gp[s] = 0;
        continue;
      }
      const gi = Math.min(1.5, Math.pow(10, (vi - vm) * dbOver20));
      const gpi = p === 2 ? gi * gi : Math.pow(gi, p);
      g[s] = gi;
      gp[s] = gpi;
      sumG += gi;
      sumGp += gpi;
    }
    if (sumGp <= 1e-12 || sumG <= 1e-6) continue;
    const cap = sumG < 1 ? sumG : 1;
    for (let s = 0; s < nStems; s++) {
      if (gp[s] <= 0) continue;
      const ratio = (gp[s] / sumGp) * cap;
      const vClean = vm + invDb20 * Math.log10(Math.max(ratio, 1e-12));
      if (vClean > 1 / 255) {
        out[s][idx] = Math.min(255, Math.max(0, Math.round(vClean * 255)));
      }
    }
  }
  return out;
}

/**
 * Apply browser-side Generalized Wiener Mask (p = 2) across all extracted stem spectrograms
 * relative to the original mix spectrogram, returning DSP-cleaned grayscale PNG data URLs.
 */
export async function applyWienerDspToStems({ mixSrc, stemSrcs, db = 67, p = 2 }) {
  if (!mixSrc || !stemSrcs || stemSrcs.length < 2) return stemSrcs;
  const mixImg = await imgLoad(mixSrc);
  const w = Math.min(2048, mixImg.naturalWidth || 1440);
  const h = Math.min(1024, mixImg.naturalHeight || 512);

  const readGray = async (src) => {
    const im = await imgLoad(src);
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    const cx = c.getContext("2d", { willReadFrequently: true });
    cx.fillStyle = "#000";
    cx.fillRect(0, 0, w, h);
    cx.drawImage(im, 0, 0, w, h);
    const rgba = cx.getImageData(0, 0, w, h).data;
    const gray = new Uint8Array(w * h);
    for (let i = 0, j = 0; i < gray.length; i++, j += 4) {
      gray[i] = Math.round(0.2126 * rgba[j] + 0.7152 * rgba[j + 1] + 0.0722 * rgba[j + 2]);
    }
    return gray;
  };

  const [mixLuma, ...stemLumas] = await Promise.all([
    readGray(mixSrc),
    ...stemSrcs.map(readGray),
  ]);
  const cleaned = wienerCleanLumas(mixLuma, stemLumas, db, p);
  return cleaned.map((plane) => {
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    const cx = c.getContext("2d");
    const imgData = cx.createImageData(w, h);
    const d = imgData.data;
    for (let i = 0, j = 0; i < plane.length; i++, j += 4) {
      const v = plane[i];
      d[j] = v;
      d[j + 1] = v;
      d[j + 2] = v;
      d[j + 3] = 255;
    }
    cx.putImageData(imgData, 0, 0);
    return c.toDataURL("image/png");
  });
}
