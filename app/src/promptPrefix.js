import { isBanana, loadGeneration } from "./generation";
import { wideWidth, wideHeight } from "./wideSpectrum.js";
import { frequencyAt } from "./session";

const storageKey = "spectral-press.prompt-prefix";
const previousDefault = "输出可还原为音频的灰度频谱图。轨道「{轨道名}」，从左到右为 0–{时长} 秒，从下到上为 0–{频率上限} Hz（{频率刻度}）。{明暗}。{选区}";
const grayHeader = "只输出用于还原音频的原始灰度频谱。每个像素都表示声音能量，";
const imageHeader = "只输出用于还原音频的频谱。默认灰度；要求上色时可用彩色，按像素亮度还原声音。";
const spectrumInstructions = `${imageHeader}{明暗}。频谱铺满画布直到四边，不留白。禁止绘制标题、文字、数字、坐标轴、刻度、网格、图例或边框。
以下参数只用于定位，不画在图中：从左到右 0–{时长} 秒，从下到上 0–{频率上限} Hz（{频率刻度}）。{选区}
有参考图时原位编辑，保持时间和频率对齐。`;
export const defaultPrefix = spectrumInstructions + "\n\n用户的需求是：{user input}";

export function loadPrefix() {
  try {
    const saved = localStorage.getItem(storageKey);
    const oldInstructions = spectrumInstructions.replace(imageHeader, grayHeader);
    if ([previousDefault, spectrumInstructions, oldInstructions, oldInstructions + "\n\n用户的需求是：{user input}"].includes(saved)) return defaultPrefix;
    return saved ?? defaultPrefix;
  } catch {
    return defaultPrefix;
  }
}

export function savePrefix(value) {
  if (value === defaultPrefix) localStorage.removeItem(storageKey);
  else localStorage.setItem(storageKey, value);
}

export function generationPrompt(template, track, api) {
  const { opts } = track;
  if (template === defaultPrefix && opts.fftSize === 2048 && opts.hop === 204 &&
      (!track.useRef || !track.image)) {
    const factor = api && isBanana(api) ? { "1K": .5, "2K": 1, "4K": 2 }[loadGeneration().size] : 1;
    template = `画布尺寸 ${wideWidth * factor}×${wideHeight * factor}（3:1）。` + template;
  }
  const rect = track.useRef && track.selection;
  const seconds = fraction => Number((fraction * opts.dur).toFixed(3));
  const hz = y => Math.round(frequencyAt(1 - y, opts));
  const values = {
    "user input": track.prompt.trim(),
    轨道名: track.name,
    时长: opts.dur,
    频率上限: opts.freq,
    频率刻度: opts.scale === "log" ? "对数" : "线性",
    明暗: opts.invert ? "越暗表示能量越强" : "越亮表示能量越强",
    选区: rect ? `选区：${seconds(rect.x)}–${seconds(rect.right)} 秒，${hz(rect.bottom)}–${hz(rect.y)} Hz。` : "",
  };
  const prefix = template.replace(/\{([^{}]+)\}/g, (token, name) =>
    Object.hasOwn(values, name) ? values[name] : token,
  );
  if (template.includes("{user input}")) return prefix.trim();
  return [prefix.trim(), values["user input"]].filter(Boolean).join("\n\n");
}
