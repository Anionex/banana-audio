// This historical PNG predates embedded calibration. Its source STFT is documented
// in the 11road reproduction notes. A renamed or unrelated image must not inherit it.
const roadSize = 1300159;
const roadDigest = "9e00271e3ba87bf56127f3a3e46d5540386c9f43ee1ca04794664362391a882b";
export async function legacyProfile(blob) {
  if (blob.size !== roadSize) return null;
  const digest = await crypto.subtle.digest("SHA-256", await blob.arrayBuffer());
  const hex = Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, "0")).join("");
  return hex === roadDigest ? {
    dur: 3072 * 204 / 22050, freq: 5502, db: 67, fftSize: 2048, hop: 204, iter: 40,
  } : null;
}

// Preserve the user's timing, frequency band and deliberate overrides in older sessions.
export async function calibrateSavedImage(track) {
  if (track.opts?.fftSize || track.previous || track.importType === "audio") return track;
  const source = track.segments?.[0]?.image ?? track.image;
  if (!source?.startsWith("data:image/png;base64,") ||
      source.length !== 22 + 4 * Math.ceil(roadSize / 3)) return track;
  const profile = await legacyProfile(await (await fetch(source)).blob());
  if (!profile) return track;
  const opts = { ...profile, ...track.opts };
  if (opts.freq === 8000) opts.freq = profile.freq;
  if (opts.db === 72) opts.db = profile.db;
  if (opts.iter === 16) opts.iter = profile.iter;
  const band = track.band.map(hz => Math.min(hz, opts.freq));
  return { ...track, opts, band };
}

const keyword = "SpectralPress";
const text = new TextDecoder();
function crc32(bytes) {
  let crc = -1;
  for (const byte of bytes) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ ((crc & 1) ? 0xedb88320 : 0);
  }
  return (crc ^ -1) >>> 0;
}

function validProfile(value) {
  if (!value || !Number.isFinite(value.dur) || value.dur < .25 || value.dur > 60 ||
      !Number.isFinite(value.freq) || value.freq < 100 || value.freq > 11025 ||
      ![48, 67, 72, 88].includes(value.db) || ![8, 16, 40].includes(value.iter) ||
      !["linear", "log"].includes(value.scale) || typeof value.invert !== "boolean") return null;
  const { dur, freq, db, iter, scale, invert } = value;
  const native = value.fftSize === 2048 && value.hop === 204;
  return { dur, freq, db, iter, scale, invert, ...(native && { fftSize: 2048, hop: 204 }) };
}

export async function readSpectrumProfile(file) {
  if (file.type !== "image/png") return null;
  const bytes = new Uint8Array(await file.arrayBuffer());
  const view = new DataView(bytes.buffer);
  if (bytes.length < 20 || view.getUint32(0) !== 0x89504e47) return null;
  for (let pos = 8; pos + 12 <= bytes.length;) {
    const size = view.getUint32(pos), end = pos + 8 + size;
    if (end + 4 > bytes.length) break;
    if (size < 1024 && view.getUint32(pos + 4) === 0x74455874) {
      const data = text.decode(bytes.subarray(pos + 8, end));
      if (data.startsWith(keyword + "\0") && crc32(bytes.subarray(pos + 4, end)) === view.getUint32(end)) {
        try {
          const profile = validProfile(JSON.parse(data.slice(keyword.length + 1)));
          if (profile) return profile;
        } catch { /* Ignore malformed ancillary text and continue reading the image. */ }
      }
    }
    pos = end + 4;
  }
  return legacyProfile(file);
}

// A canvas export is a fresh PNG. Insert one standard text chunk before IEND.
export function calibratedPng(png, opts) {
  const profile = validProfile(opts);
  if (!profile) return png;
  const payload = new TextEncoder().encode(keyword + "\0" + JSON.stringify(profile));
  const chunk = new Uint8Array(payload.length + 12), view = new DataView(chunk.buffer);
  view.setUint32(0, payload.length);
  view.setUint32(4, 0x74455874);
  chunk.set(payload, 8);
  view.setUint32(chunk.length - 4, crc32(chunk.subarray(4, -4)));
  return new Blob([png.slice(0, -12), chunk, png.slice(-12)], { type: "image/png" });
}
