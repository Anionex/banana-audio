const storageKey = "spectral-press.banana-settings";
const sizes = { "1K": "IMAGE_SIZE_ONE_K", "2K": "IMAGE_SIZE_TWO_K", "4K": "IMAGE_SIZE_FOUR_K" };
export const generationDefaults = {
  thinking: "auto", size: "2K", format: "auto", resolution: "auto", code: true,
};

export function isBanana({protocol, model}) {
  return protocol === "gemini" && model.trim().replace(/^models\//, "") === "gemini-nano-banana-3";
}

export function loadGeneration() {
  try {
    const v = JSON.parse(localStorage.getItem(storageKey));
    if (!v) return generationDefaults;
    return {
      thinking: ["MINIMAL", "MEDIUM", "HIGH"].includes(v.thinking) ? v.thinking : "auto",
      size: Object.hasOwn(sizes, v.size) ? v.size : "2K",
      format: ["JPEG", "PNG"].includes(v.format) ? v.format : "auto",
      resolution: ["LOW", "MEDIUM", "HIGH"].includes(v.resolution) ? v.resolution : "auto",
      code: v.code !== false,
    };
  } catch { return generationDefaults; }
}

export function saveGeneration(value) {
  localStorage.setItem(storageKey, JSON.stringify(value));
}

export function bananaConfig({ thinking, size, format, resolution, code }, hasImage) {
  // The API exposes two mutually exclusive ways to configure image output.
  const generationConfig = format === "auto"
    ? { responseModalities: ["TEXT", "IMAGE"], imageConfig: { imageSize: size } }
    : { responseFormat: { image: { imageSize: sizes[size], mimeType: "IMAGE_" + format } } };
  if (thinking !== "auto") generationConfig.thinkingConfig = { thinkingLevel: thinking };
  if (hasImage && resolution !== "auto") generationConfig.mediaResolution = "MEDIA_RESOLUTION_" + resolution;
  return { ...(code && { tools: [{ codeExecution: {} }] }), generationConfig };
}
