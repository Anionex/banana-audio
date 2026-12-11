import { LocaleProvider, useLocale } from "./Locale";
import React, { useEffect, useRef, useState } from "react";
import { Tooltip } from "radix-ui";
import { createRoot } from "react-dom/client";
import {
  Settings as Gear,
  PlaySolid,
  PauseSolid,
  SkipPrev,
  Download,
  Upload,
  Plus,
  SineWave,
  MusicNote,
  MediaImage,
  Xmark,
  Headset,
  SoundHigh,
} from "iconoir-react";
import { clock, generate, imgLoad } from "./lib";
import { applyWienerDspToStems, extractSingleStem, runStage1ColorMap } from "./separate";
import { calibratedPng, readSpectrumProfile } from "./spectrumProfile";
import { grayscaleSpectrumPng } from "./spectrumRaster";
import { initialProject, newTrack, loadProject, saveProject } from "./session";
import {
  audioImage,
  downloadFile,
  downloadWav,
  forgetTrack,
  mixSamples,
  renderTrack,
} from "./audio";
import { useTransport } from "./useTransport";
import { resizeTrack, editedSegments, hasImageTiming, retimeSpectrum, spectrumDuration } from "./trackDuration";
import { IconButton, TrackLane } from "./TrackLane";
import { generationPrompt, loadPrefix } from "./promptPrefix";
import { Dialog, Settings, TrackSettings, ImportSpectrum } from "./Dialogs";
import "@fontsource-variable/noto-sans-sc/wght.css";
import "@fontsource-variable/noto-sans-jp/wght.css";
import "@fontsource-variable/manrope/wght.css";
import "@fontsource/ibm-plex-mono/latin-400.css";
import "./style.css";

import {
  loadApi,
  initialTheme,
  applyTheme,
  rememberTheme,
} from "./preferences";

applyTheme(initialTheme());
const VERSION = "2.0.0";
const shortTime = (seconds) => Number(seconds.toFixed(2)) + "s";
const isVisualMap = (t) =>
  Boolean(t?.isSourceMap || /·\s*(总分色图|Color Map|カラーマップ)$/.test(t?.name || ""));
function App() {
  const { t, errorText } = useLocale();
  const [project, setProject] = useState(initialProject);
  const [ready, setReady] = useState(false),
    [storage, setStorage] = useState("正在打开");
  const [selected, select] = useState(""),
    [editor, setEditor] = useState(""),
    [dialog, setDialog] = useState("");
  const [theme, setTheme] = useState(
    () => document.documentElement.dataset.theme,
  );
  const [api, setApi] = useState(loadApi),
    [message, report] = useState(""),
    [solo, setSolo] = useState(false);
  const [prefix, setPrefix] = useState(loadPrefix);
  const [jobs, setJobs] = useState({}),
    [jobStatus, setJobStatus] = useState({}),
    [jobKind, setJobKind] = useState({}),
    [exporting, setExporting] = useState(false),
    [importing, setImporting] = useState(false);
  const [pendingImage, setPendingImage] = useState(null);
  const importLock = useRef(false);
  const [dropping, setDropping] = useState(false);
  const [removedTracks, setRemovedTracks] = useState([]);
  const undoRemovalButton = useRef(null);
  const generation = useRef(new Map()),
    resizing = useRef(new Set()),
    fileInput = useRef(),
    wasPlaying = useRef(null),
    interaction = useRef(false);
  const saveQueue = useRef(Promise.resolve()),
    revision = useRef(0),
    canStore = useRef(true);
  const { tracks } = project,
    active = tracks.find((t) => t.id === selected) || tracks[0];
  const duration = tracks.length
    ? Math.max(...tracks.map((t) => t.opts.dur))
    : 8;
  const transport = useTransport(report);
  useEffect(() => {
    const root = document.documentElement;
    function trackInput(event) {
      if (event.type === "pointermove" && !event.movementX && !event.movementY) return;
      const input = event.type === "keydown" ? "keyboard" : "pointer";
      if (root.dataset.input !== input) root.dataset.input = input;
    }
    const events = ["pointerdown", "pointermove", "keydown"];
    for (const name of events) document.addEventListener(name, trackInput, true);
    return () => {
      for (const name of events) document.removeEventListener(name, trackInput, true);
    };
  }, []);
  useEffect(() => {
    if (transport.positionRef.current > duration) transport.seek(duration);
  }, [duration]);
  useEffect(() => {
    let disposed = false;
    loadProject()
      .then((saved) => {
        if (!disposed && saved && Array.isArray(saved.tracks))
          setProject(saved);
      })
      .catch(() => {
        canStore.current = false;
      })
      .finally(() => {
        if (!disposed) setReady(true);
      });
    return () => {
      disposed = true;
    };
  }, []);
  useEffect(() => {
    if (!ready) return;
    if (!canStore.current) {
      setStorage("仅此会话");
      return;
    }
    const stamp = ++revision.current;
    setStorage("保存中");
    const timer = setTimeout(() => {
      saveQueue.current = saveQueue.current
        .catch(() => {})
        .then(() => saveProject(project))
        .then(() => {
          if (stamp === revision.current) setStorage("已存本机");
        })
        .catch(() => {
          if (stamp === revision.current) setStorage("保存失败，请导出");
        });
    }, 220);
    return () => clearTimeout(timer);
  }, [project, ready]);
  function update(id, changes) {
    setProject((prev) => ({
      ...prev,
      tracks: prev.tracks.map((t) => (t.id === id ? { ...t, ...changes } : t)),
    }));
  }
  function append(track, open = false) {
    transport.stop();
    setProject((prev) => ({ ...prev, tracks: [...prev.tracks, track] }));
    select(track.id);
    setEditor(open ? track.id : "");
    setDialog("");
    requestAnimationFrame(() =>
      document
        .getElementById("wrap-" + track.id)
        ?.scrollIntoView({ block: "nearest" }),
    );
  }
  function playList(list = tracks, selectedId = active?.id, soloState = solo) {
    return list.filter(
      (t) => t.image && !isVisualMap(t) && (soloState ? t.id === selectedId : !t.muted),
    );
  }
  function togglePlay() {
    if (transport.state !== "idle") {
      transport.stop();
      return;
    }
    const audible = playList();
    if (!audible.length) {
      report("请先导入或生成一张频谱图，并开启轨道声音");
      return;
    }
    report("");
    transport.play(audible);
  }
  useEffect(() => {
    function shortcut(e) {
      if (!e.defaultPrevented && removedTracks.length && !e.shiftKey &&
          (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z" &&
          !document.querySelector("dialog[open]") &&
          !e.target.closest("textarea,input,select,[contenteditable=true]")) {
        e.preventDefault();
        restoreTrack();
        return;
      }
      if (e.key === "Escape" && e.target === document.body && active &&
          generation.current.has(active.id) && !document.querySelector("dialog[open]")) {
        generation.current.get(active.id).abort();
        return;
      }
      if (e.key.toLowerCase() === "e" && active && !e.repeat &&
          !e.ctrlKey && !e.metaKey && !e.altKey && !e.isComposing &&
          !document.querySelector("dialog[open]") &&
          !e.target.closest('textarea,input,select,[contenteditable=true]')) {
        e.preventDefault();
        setEditor(active.id);
        document.getElementById("prompt-" + active.id)?.focus({ preventScroll: true });
        return;
      }
      if (
        (e.code !== "Space" && e.key !== " ") ||
        !ready || e.defaultPrevented || e.isComposing || e.keyCode === 229 ||
        e.ctrlKey || e.metaKey || e.altKey || e.shiftKey ||
        document.querySelector("dialog[open]") ||
        e.target.isContentEditable ||
        e.target.closest?.("input,textarea,select,[role=textbox],[role=combobox]")
      )
        return;
      e.preventDefault();
      if (!e.repeat) togglePlay();
    }
    window.addEventListener("keydown", shortcut);
    return () => window.removeEventListener("keydown", shortcut);
  });
  function interruptAudio() {
    if (interaction.current) return;
    interaction.current = true;
    wasPlaying.current = transport.state === "idle" ? null : transport.audible;
    transport.stop();
  }
  function resume(list, seconds) {
    const ids = wasPlaying.current;
    wasPlaying.current = null;
    interaction.current = false;
    if (ids?.length)
      transport.play(
        list.filter((t) => ids.includes(t.id)),
        seconds,
      );
  }
  function commitBand(track, band) {
    const list = tracks.map((t) => (t.id === track.id ? { ...t, band } : t));
    update(track.id, { band });
    resume(list, transport.positionRef.current);
  }
  function changePlayback(track, patch) {
    const list = tracks.map((t) =>
      t.id === track.id ? { ...t, ...patch } : t,
    );
    const ongoing = transport.state !== "idle";
    const current = transport.positionRef.current;
    transport.stop();
    update(track.id, patch);
    if (ongoing) transport.play(playList(list, track.id, solo), current);
  }
  function markJob(id, state, text = "", kind) {
    setJobs((prev) => ({ ...prev, [id]: state }));
    setJobStatus((prev) => ({ ...prev, [id]: text }));
    if (kind !== undefined) setJobKind((prev) => ({ ...prev, [id]: kind }));
  }
  function insertAfter(anchorId, newTracks) {
    if (!newTracks.length) return;
    setProject((prev) => {
      const idx = prev.tracks.findIndex((t) => t.id === anchorId);
      const list = [...prev.tracks];
      const pos = idx >= 0 ? idx + 1 : list.length;
      list.splice(pos, 0, ...newTracks);
      return { ...prev, tracks: list };
    });
  }
  async function extractStemTrack(trackId, spec) {
    if (generation.current.has(trackId)) return "";
    const controller = new AbortController();
    generation.current.set(trackId, controller);
    markJob(trackId, true, t("正在提取 {label}…", { label: spec.item.label }), "extract");
    let failure = "";
    let image = "";
    const timer = setTimeout(() => controller.abort("timeout"), 240000);
    try {
      image = await extractSingleStem({ api, ...spec, signal: controller.signal });
      if (controller.signal.aborted) return "";
      update(trackId, { image });
    } catch (err) {
      if (!controller.signal.aborted || controller.signal.reason === "timeout")
        failure = controller.signal.aborted ? "生成超时" : err.message || "分轨失败";
    } finally {
      clearTimeout(timer);
      generation.current.delete(trackId);
      markJob(trackId, failure, "");
    }
    return image;
  }
  async function separate(track) {
    if (!track.image || generation.current.has(track.id) || resizing.current.has(track.id)) return;
    if (!api.key) {
      setDialog("settings");
      return;
    }
    const controller = new AbortController();
    generation.current.set(track.id, controller);
    markJob(track.id, true, t("正在分轨 · 1/2 识别声部并标色…"), "separate");
    report("");
    let failure = "";
    const timer = setTimeout(() => controller.abort("timeout"), 180000);
    const parentName = track.defaultName ? t(track.name) : track.name;
    let stage1Result = null;
    try {
      stage1Result = await runStage1ColorMap({
        api,
        track,
        signal: controller.signal,
        onProgress: (text) => {
          if (!controller.signal.aborted) markJob(track.id, true, text);
        },
      });
    } catch (err) {
      if (!controller.signal.aborted || controller.signal.reason === "timeout")
        failure = controller.signal.aborted ? "生成超时" : err.message || "分轨失败";
    } finally {
      clearTimeout(timer);
      generation.current.delete(track.id);
      markJob(track.id, failure, "");
    }
    if (!stage1Result || controller.signal.aborted) return;

    const { sourcesImage, sourcesPng, inputPng, durStr, freqStr, scale, legend } = stage1Result;
    const phasePcm = track.recording?.pcm || track.phasePcm;
    const mapTrack = {
      ...newTrack(
        { img: sourcesImage, dur: track.opts.dur, freq: track.opts.freq, profile: track.opts },
        `${parentName} · ${t("总分色图")}`,
      ),
      opts: { ...track.opts },
      band: [...track.band],
      muted: true,
      isSourceMap: true,
    };
    const stemTracks = legend.map((item) => {
      const extractSpec = { inputPng, sourcesPng, item, legend, durStr, freqStr, scale };
      return {
        ...newTrack(
          { img: "", dur: track.opts.dur, freq: track.opts.freq, profile: track.opts },
          `${parentName} · ${item.label}`,
        ),
        opts: { ...track.opts },
        band: [...track.band],
        extractSpec,
        ...(phasePcm ? { phasePcm } : {}),
      };
    });

    transport.stop();
    insertAfter(track.id, [mapTrack, ...stemTracks]);
    if (stemTracks[0]) {
      select(stemTracks[0].id);
      requestAnimationFrame(() =>
        document.getElementById("wrap-" + stemTracks[0].id)?.scrollIntoView({ block: "nearest" }),
      );
    }

    // Fire ALL Stage 2 stem extractions concurrently; each stem updates its own track as soon as it arrives!
    const rawImages = await Promise.all(
      stemTracks.map((st) => extractStemTrack(st.id, st.extractSpec)),
    );

    // Once >= 2 stems have arrived, automatically run browser-side Wiener (p=2) cross-stem DSP
    // so the final spectrogram images on every stem track are already DSP-cleaned (raw saved in previous for A/B wipe).
    const okIndices = rawImages.map((img, i) => (img ? i : -1)).filter((i) => i >= 0);
    if (okIndices.length >= 2) {
      try {
        const dspImages = await applyWienerDspToStems({
          mixSrc: inputPng,
          stemSrcs: okIndices.map((i) => rawImages[i]),
          db: track.opts.db || 67,
          p: 2,
        });
        okIndices.forEach((stemIdx, k) => {
          update(stemTracks[stemIdx].id, {
            previous: rawImages[stemIdx],
            image: dspImages[k],
            audition: "after",
            split: 0,
          });
        });
      } catch {
        // Keep raw extracted stems if browser canvas DSP fails for any reason.
      }
    }
  }
  async function submit(track) {
    if (!track.prompt.trim() || generation.current.has(track.id) || resizing.current.has(track.id)) return;
    if (!api.key) {
      setDialog("settings");
      return;
    }
    const controller = new AbortController();
    generation.current.set(track.id, controller);
    markJob(track.id, true, "", "generate");
    report("");
    let failure = "";
    const timer = setTimeout(() => controller.abort("timeout"), 180000);
    try {
      const source =
        track.audition === "before" && track.previous
          ? track.previous
          : track.image;
      const result = await generate(
        api,
        generationPrompt(prefix, track, api),
        track.useRef ? source : null,
        controller.signal,
        track.useRef ? track.selection : null,
      );
      await imgLoad(result);
      const previousSegments = track.audition === "before" && track.previous
        ? track.previousSegments : track.segments;
      const segments = await editedSegments(previousSegments, track.useRef && track.selection, result, track.opts.dur);
      if (controller.signal.aborted) return;
      transport.stop();
      update(track.id, {
        image: result,
        selection: null,
        previous: source,
        comparisonClosed: false,
        discardedFrom: null,
        previousSegments,
        segments,
        split: 50,
        audition: "after",
        useRef: true,
      });
      setEditor((open) => (open === track.id ? "" : open));
    } catch (err) {
      if (!controller.signal.aborted || controller.signal.reason === "timeout")
        failure = controller.signal.aborted ? "生成超时" : err.message || "生成失败";
    } finally {
      clearTimeout(timer);
      generation.current.delete(track.id);
      markJob(track.id, failure);
    }
  }
  async function saveTrackSettings(track, name, opts, timing = "tail") {
    if (resizing.current.has(track.id)) throw Error("正在调整时长");
    if (generation.current.has(track.id)) throw Error("请等待生成完成后再调整轨道");
    resizing.current.add(track.id);
    try {
      const retime = timing === "spectrum";
      const resized = retime ? retimeSpectrum(track, opts.dur) : await resizeTrack(track, opts);
      // An untouched source-duration field must preserve any intentional trailing silence.
      if (retime && opts.dur === spectrumDuration(track)) opts = { ...opts, dur: track.opts.dur };
      transport.stop();
      update(track.id, {
        ...resized, name, opts, defaultName: track.defaultName && name === track.name,
        band: opts.freq === track.opts.freq ? track.band : [0, opts.freq],
      });
    } finally {
      resizing.current.delete(track.id);
    }
  }
  async function importFiles(files) {
    if (!files?.length || importLock.current) return;
    importLock.current = true;
    setImporting(true);
    report("");
    const errors = [];
    for (const file of Array.from(files)) {
      try {
        if (file.size > 32 * 1024 * 1024) throw Error("文件超过 32 MB");
        const name = file.name.replace(/\.[^.]+$/, "") || t("新素材");
        let preset;
        if (
          file.type.startsWith("audio/") ||
          /\.(m4a|flac|wav|mp3|ogg)$/i.test(file.name)
        ) {
          preset = { ...await audioImage(file), importType: "audio" };
        } else {
          if (!/^image\/(png|jpeg|webp)$/.test(file.type))
            throw Error("支持 PNG、JPEG、WebP 和音频");
          const img = await new Promise((ok, no) => {
            const r = new FileReader();
            r.onload = () => ok(r.result);
            r.onerror = () => no(Error("读取失败"));
            r.readAsDataURL(file);
          });
          await imgLoad(img);
          const profile = await readSpectrumProfile(file);
          const dur = await new Promise(resolve => setPendingImage({ filename: file.name, duration: profile?.dur, resolve }));
          if (dur == null) continue;
          preset = { img, dur, freq: profile?.freq, profile, importType: "image" };
        }
        append({ ...newTrack({ ...preset, name }), importType: preset.importType });
      } catch (err) {
        errors.push({ file: file.name, error: err.message });
      }
    }
    importLock.current = false;
    setImporting(false);
    if (errors.length) report(errors);
  }
  async function exportAsset(kind) {
    if (exporting) return;
    setExporting(true);
    report("");
    try {
      if (kind === "png" || kind === "gray-png") {
        const src = active.audition === "before" && active.previous ? active.previous : active.image;
        let blob;
        if (kind === "gray-png") {
          blob = await grayscaleSpectrumPng(src, active.opts);
        } else {
          const image = await imgLoad(src), canvas = document.createElement("canvas");
          canvas.width = image.naturalWidth;
          canvas.height = image.naturalHeight;
          canvas.getContext("2d").drawImage(image, 0, 0);
          blob = await new Promise(resolve => canvas.toBlob(resolve));
        }
        if (!blob) throw Error("导出失败");
        const url = URL.createObjectURL(calibratedPng(blob, active.opts));
        downloadFile(url, active.name + (kind === "gray-png" ? "-luma.png" : ".png"));
        setTimeout(() => URL.revokeObjectURL(url), 30000);
      } else {
        const list =
          kind === "mix" ? tracks.filter((t) => t.image && !t.muted && !isVisualMap(t)) : [active];
        const audio = [];
        for (const t of list) audio.push(await renderTrack(t));
        downloadWav(
          kind === "mix" ? mixSamples(audio) : audio[0],
          kind === "mix" ? project.name : active.name,
        );
      }
      setDialog("");
    } catch (err) {
      report(err.message);
      setDialog("");
    } finally {
      setExporting(false);
    }
  }
  function removeTrack(track) {
    setRemovedTracks(items => [...items, { track, index: tracks.findIndex(t => t.id === track.id) }]);
    generation.current.get(track.id)?.abort();
    forgetTrack(track.id);
    transport.stop();
    setProject((prev) => ({
      ...prev,
      tracks: prev.tracks.filter((t) => t.id !== track.id),
    }));
    setDialog("");
    requestAnimationFrame(() => undoRemovalButton.current?.focus({ preventScroll: true }));
  }
  function restoreTrack() {
    const item = removedTracks.at(-1);
    if (!item) return;
    setRemovedTracks(items => items.slice(0, -1));
    setProject(prev => {
      const tracks = [...prev.tracks];
      tracks.splice(Math.min(item.index, tracks.length), 0, item.track);
      return { ...prev, tracks };
    });
    select(item.track.id);
    requestAnimationFrame(() => document.getElementById("wrap-" + item.track.id)?.querySelector(".track-name")?.focus({ preventScroll: true }));
  }
  const lastRemoved = removedTracks.at(-1)?.track;
  const digits = clock(transport.position).split(".");
  return (
    <main
      className="studio"
      data-storage={storage}
      onDragOver={(e) => {
        if (e.dataTransfer.types.includes("Files")) {
          e.preventDefault();
          setDropping(true);
        }
      }}
      onDragLeave={(e) => {
        if (!e.relatedTarget) setDropping(false);
      }}
      onDrop={(e) => {
        e.preventDefault();
        setDropping(false);
        importFiles(e.dataTransfer.files);
      }}
    >
      <div className="desk">
        <div className="toolbar">
          <div className="gear-cell">
            <a
              className="gear gh-link"
              href="https://github.com/Anionex/banana-audio"
              target="_blank"
              rel="noopener noreferrer"
              aria-label="GitHub Repository"
              title="GitHub · Anionex/banana-audio"
            >
              <svg viewBox="0 0 24 24" aria-hidden="true" fill="currentColor">
                <path d="M12 .5C5.65.5.5 5.65.5 12c0 5.08 3.29 9.39 7.86 10.91.58.11.79-.25.79-.56 0-.28-.01-1.02-.02-2-3.2.7-3.88-1.54-3.88-1.54-.52-1.33-1.28-1.69-1.28-1.69-1.05-.72.08-.7.08-.7 1.16.08 1.77 1.19 1.77 1.19 1.03 1.77 2.71 1.26 3.37.96.1-.75.4-1.26.73-1.55-2.55-.29-5.24-1.28-5.24-5.68 0-1.25.45-2.28 1.18-3.08-.12-.29-.51-1.46.11-3.04 0 0 .97-.31 3.16 1.18a10.9 10.9 0 0 1 5.76 0c2.19-1.49 3.16-1.18 3.16-1.18.62 1.58.23 2.75.11 3.04.74.8 1.18 1.83 1.18 3.08 0 4.41-2.69 5.39-5.26 5.67.42.36.79 1.07.79 2.16 0 1.56-.01 2.82-.01 3.2 0 .31.21.68.8.56A11.51 11.51 0 0 0 23.5 12C23.5 5.65 18.35.5 12 .5Z" />
              </svg>
            </a>
            <IconButton
              icon={Gear}
              label={t("工作台设置")}
              className="gear"
              onClick={() => setDialog("settings")}
            />
          </div>
          <div className="tools">
            <div className="play-tools">
              <IconButton
                icon={SkipPrev}
                label={t("回到开头")}
                onClick={() => {
                  transport.stop();
                  transport.seek(0);
                }}
              />
              <IconButton
                icon={transport.state === "idle" ? PlaySolid : PauseSolid}
                className="play"
                aria-keyshortcuts="Space"
                label={transport.state === "idle" ? t("播放") : t("暂停")}
                disabled={!ready}
                onClick={togglePlay}
              />
              <div className="clock" aria-label={t("播放时间")}>
                {digits[0]}
                <span>.{digits[1]}</span>
              </div>
            </div>
            <button
              className={"listen-mode " + (solo ? "on" : "")}
              aria-pressed={solo}
              title={t("切换混音与选中轨道独听")}
              onClick={() => {
                transport.stop();
                setSolo(!solo);
              }}
            >
              {solo ? <Headset /> : <SoundHigh />}
              {solo ? t("独听") : t("混音")}
            </button>
            <div className="tool-end">
              <button
                disabled={!ready || importing}
                onClick={() => fileInput.current.click()}
              >
                <Upload />
                {importing ? t("导入中") : t("导入")}
              </button>
              <button
                className="export-btn"
                onClick={() => setDialog("export")}
              >
                <Download />
                {t("导出")}
              </button>
            </div>
          </div>
        </div>
        <div className="ruler-row">
          <div
            className="ruler"
            title={t("定位时间")}
            onPointerUp={(e) => {
              let rect = e.currentTarget.getBoundingClientRect();
              let time = Math.max(
                0,
                Math.min(
                  duration,
                  ((e.clientX - rect.left) / rect.width) * duration,
                ),
              );
              if (transport.state === "idle") transport.seek(time);
              else transport.play(playList(), time);
            }}
          >
            {Array.from({ length: 9 }, (_, i) => (
              <span key={i} style={{ left: i * 12.5 + "%" }}>
                {shortTime((i * duration) / 8)}
              </span>
            ))}
          </div>
          <span className="hz-unit">Hz</span>
        </div>
        <section className="lanes" aria-label={t("频谱轨道")}>
          {tracks.map((track) => (
            <div id={"wrap-" + track.id} key={track.id}>
              <TrackLane
                {...{ track, projectDuration: duration, transport }}
                active={active?.id === track.id}
                editing={editor === track.id}
                working={jobs[track.id] === true}
                statusText={jobStatus[track.id] || ""}
                failure={typeof jobs[track.id] === "string" ? jobs[track.id] : ""}
                onDismissFailure={() => markJob(track.id, "")}
                onSelect={() => select(track.id)}
                onUpdate={(patch) => update(track.id, patch)}
                onOpenEditor={() => {
                  select(track.id);
                  setEditor((id) => (id === track.id ? "" : track.id));
                }}
                onSettings={() => {
                  select(track.id);
                  setDialog("track");
                }}
                onSeparate={() => {
                  select(track.id);
                  separate(track);
                }}
                onRemove={() => removeTrack(track)}
                onGenerate={() => submit(track)}
                onRetry={
                  jobKind[track.id] === "extract" && track.extractSpec
                    ? () => extractStemTrack(track.id, track.extractSpec)
                    : jobKind[track.id] === "separate"
                      ? () => separate(track)
                      : () => submit(track)
                }
                canRetry={
                  jobKind[track.id] === "extract"
                    ? Boolean(track.extractSpec)
                    : jobKind[track.id] === "separate"
                      ? Boolean(track.image)
                      : Boolean(track.prompt.trim())
                }
                onResize={(seconds) => saveTrackSettings(track, track.name, {
                  ...track.opts, dur: Math.max(0.25, Math.min(60, track.opts.dur + seconds)),
                }).catch(err => report(err.message))}
                onCancel={() => generation.current.get(track.id)?.abort()}
                onScrubStart={interruptAudio}
                onScrubEnd={(time) => resume(tracks, time)}
                onBandStart={interruptAudio}
                onBand={(band) => commitBand(track, band)}
                onHear={(time) => {
                  if (isVisualMap(track)) {
                    transport.seek(time);
                    return;
                  }
                  setSolo(true);
                  transport.play([track], time);
                }}
                onMute={() => {
                  if (isVisualMap(track)) return;
                  changePlayback(track, { muted: !track.muted });
                }}
                onVersion={(audition, changes = { split: audition === "before" ? 100 : 0 }) => {
                  update(track.id, { ...changes, audition });
                }}
              />
            </div>
          ))}
        </section>
        <button
          className="add-track"
          disabled={!ready}
          onClick={() =>
            append(newTrack(undefined, t("轨道 {n}", { n: tracks.length + 1 })))
          }
        >
          <Plus />
          {t("新增轨道")}
        </button>
        {removedTracks.length > 0 && (
          <div className="status removal-status" role="status">
            <span>{t("已删除「{name}」", { name: lastRemoved.defaultName ? t(lastRemoved.name) : lastRemoved.name })}</span>
            <button type="button" ref={undoRemovalButton} aria-label={t("撤销删除轨道")}
              aria-keyshortcuts="Control+Z Meta+Z" onClick={restoreTrack}>
                {t("撤销")}
              </button>
          </div>
        )}
        <div className="status" role="status">
          {message ? (
            <>
              <span>{Array.isArray(message) ? message.map(({ file, error }) => file + " · " + errorText(error)).join(" / ") : errorText(message)}</span>
              <IconButton
                icon={Xmark}
                label={t("关闭提示")}
                onClick={() => report("")}
              />
            </>
          ) : transport.state === "loading" ? (
            t("正在还原音频…")
          ) : storage.startsWith("保存失败") ? (
            t(storage)
          ) : (
            ""
          )}
        </div>
      </div>
      <input
        ref={fileInput}
        type="file"
        multiple
        hidden
        accept="image/png,image/jpeg,image/webp,audio/*,.flac,.m4a"
        onChange={(e) => {
          importFiles(Array.from(e.target.files));
          e.target.value = "";
        }}
      />
      {dropping && (
        <div className="drop">
          <Upload />{t("松开以新建轨道")}</div>
      )}
      {pendingImage && <ImportSpectrum key={pendingImage.filename} filename={pendingImage.filename} duration={pendingImage.duration}
        finish={duration => { setPendingImage(null); pendingImage.resolve(duration); }} />}
      {dialog === "settings" && (
        <Settings
          {...{
            api,
            setApi,
            prefix,
            setPrefix,
            theme,
            toggleTheme: () => {
              const next = theme === "dark" ? "light" : "dark";
              rememberTheme(next);
              setTheme(next);
            },
            version: VERSION,
            projectName: project.defaultName ? t(project.name) : project.name,
            storage,
            rename: (name) => setProject((prev) => ({ ...prev, name, defaultName: false })),
          }}
          close={() => setDialog("")}
        />
      )}
      {dialog === "track" && active && (
        <TrackSettings
          key={active.id}
          track={active}
          close={() => setDialog("")}
          remove={() => removeTrack(active)}
          save={(name, opts) => saveTrackSettings(active, name, opts, hasImageTiming(active) ? "spectrum" : "tail")}
        />
      )}
      {dialog === "export" && (
        <Dialog
          title={t("导出")}
          close={() => {
            if (!exporting) setDialog("");
          }}
        >
          <div className="export-list">
            {[
              [
                MusicNote,
                t("混音 WAV"),
                "mix",
                tracks.some((t) => t.image && !t.muted),
              ],
              [SineWave, t("选中轨 WAV"), "track", active?.image],
              [MediaImage, t("选中轨原色 PNG"), "png", active?.image],
              [MediaImage, t("选中轨灰度 PNG"), "gray-png", active?.image],
            ].map(([Icon, label, kind, enabled]) => (
              <button
                key={kind}
                disabled={!enabled || exporting}
                onClick={() => exportAsset(kind)}
              >
                <Icon />
                {label}
                <Download />
              </button>
            ))}
          </div>
          <p>{exporting ? t("正在导出…") : t("WAV 使用当前频段和试听版本。")}</p>
        </Dialog>
      )}
    </main>
  );
}
createRoot(document.getElementById("root")).render(
  <LocaleProvider>
  <Tooltip.Provider delayDuration={350} skipDelayDuration={250}>
    <App />
  </Tooltip.Provider>
  </LocaleProvider>,
);
