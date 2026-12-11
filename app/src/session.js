import { wideProfile } from "./wideSpectrum.js";
import { calibrateSavedImage } from "./spectrumProfile";
import { defaults, presets } from "./lib";

export function newTrack(preset, name = "空白轨道") {
  const profile = preset ? preset.profile : wideProfile;
  const freq = preset?.freq ?? profile?.freq ?? defaults.freq;
  return {
    id: crypto.randomUUID(),
    name: preset?.name ?? name,
    ...(preset?.sample && { defaultName: true }),
    image: preset?.img ?? "",
    ...(preset?.recording && { recording: preset.recording }),
    previous: "",
    split: 50,
    audition: "after",
    prompt: "",
    muted: false,
    useRef: true,
    opts: { ...defaults, ...profile, dur: preset?.dur ?? 8, freq },
    band: [0, freq],
  };
}
const defaultPiano = presets.find(preset => preset.id === "osiris-do-re-mi");

function withDefaultPiano(project) {
  if (!Array.isArray(project?.tracks) || project.defaultPianoAdded) return project;
  return {
    ...project,
    defaultPianoAdded: true,
    tracks: [...project.tracks, newTrack(defaultPiano)],
  };
}

export function initialProject() {
  return withDefaultPiano({
    name: "未命名工程",
    defaultName: true,
    tracks: [newTrack(presets[0]), newTrack(presets[2])],
  });
}
const openDatabase = () =>
  new Promise((resolve, reject) => {
    const req = indexedDB.open("spectral-press-studio", 1);
    req.onupgradeneeded = () => req.result.createObjectStore("session");
    req.onerror = () => reject(req.error);
    req.onsuccess = () => resolve(req.result);
  });
export async function loadProject() {
  const db = await openDatabase();
  const project = await new Promise((resolve, reject) => {
    const req = db.transaction("session").objectStore("session").get("current");
    req.onsuccess = () => resolve(withDefaultPiano(req.result));
    req.onerror = () => reject(req.error);
    req.transaction.oncomplete = () => db.close();
  });
  if (!Array.isArray(project?.tracks)) return project;
  const tracks = await Promise.all(project.tracks.map(calibrateSavedImage));
  return { ...project, tracks };
}
export async function saveProject(project) {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction("session", "readwrite");
    tx.objectStore("session").put(project, "current");
    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error);
    };
  });
}
export function frequencyAt(fraction, opts) {
  return opts.scale === "log"
    ? 30 * Math.expm1(fraction * Math.log1p(opts.freq / 30))
    : fraction * opts.freq;
}
export function heightOf(hz, opts) {
  return opts.scale === "log"
    ? Math.log1p(hz / 30) / Math.log1p(opts.freq / 30)
    : hz / opts.freq;
}
export const hzLabel = (hz) =>
  hz >= 1000 ? Number((hz / 1000).toFixed(2)) + "k" : String(Math.round(hz));
