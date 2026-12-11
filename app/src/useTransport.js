import { useCallback, useEffect, useRef, useState } from "react";
import { renderTrack } from "./audio";

// Both sources use the same transport clock. Only one version is audible at each sample.
function scheduleWipe(pair, fraction, now, start, offset) {
  const boundary = start + fraction * pair.duration - offset;
  const before = fraction === 1 || (fraction > 0 && boundary > now);
  for (const [version, gain] of Object.entries(pair.gains)) {
    const left = version === "before";
    gain.cancelScheduledValues(now);
    gain.setValueAtTime(left === before ? pair.level : 0, now);
    if (before && fraction < 1) gain.setValueAtTime(left ? 0 : pair.level, boundary);
  }
}

export function useTransport(report) {
  const [position, setPosition] = useState(0);
  const [state, setState] = useState("idle");
  const [audible, setAudible] = useState([]);
  const engine = useRef({
    ctx: null,
    controller: null,
    sources: [],
    comparisons: new Map(),
    frame: 0,
    start: 0,
    offset: 0,
    end: 0,
    running: false,
  });
  const positionRef = useRef(0);
  const visibleSplits = useRef(new Map());
  const setVisibleSplit = useCallback((id, fraction) => {
    if (fraction == null) {
      visibleSplits.current.delete(id);
      return;
    }
    visibleSplits.current.set(id, fraction);
    const e = engine.current;
    const pair = e.comparisons.get(id);
    if (pair) scheduleWipe(pair, fraction, Math.max(e.ctx.currentTime, e.start), e.start, e.offset);
  }, []);
  function seek(seconds) {
    positionRef.current = seconds;
    setPosition(seconds);
  }
  function stop() {
    const e = engine.current;
    if (e.running)
      seek(
        Math.min(e.end, e.offset + Math.max(0, e.ctx.currentTime - e.start)),
      );
    e.running = false;
    e.controller?.abort();
    e.controller = null;
    cancelAnimationFrame(e.frame);
    for (const src of e.sources) {
      try {
        src.stop();
        src.disconnect();
      } catch {}
    }
    e.sources = [];
    e.comparisons.clear();
    setState("idle");
    setAudible([]);
  }
  async function play(tracks, seconds = positionRef.current) {
    stop();
    const available = tracks.filter((t) => t.image);
    if (!available.length) return;
    const end = Math.max(...available.map((t) => t.opts.dur));
    const offset = seconds >= end - 0.005 ? 0 : Math.max(0, seconds);
    const e = engine.current,
      request = new AbortController();
    e.controller = request;
    seek(offset);
    setState("loading");
    setAudible(available.map((t) => t.id));
    try {
      const ctx = (e.ctx ??= new AudioContext());
      await ctx.resume();
      const buffers = [];
      for (const track of available) {
        if (track.opts.dur <= offset) continue;
        const versions = track.previous ? ["before", "after"] : ["after"];
        const layers = await Promise.all(versions.map(async audition => {
          const pcm = await renderTrack({ ...track, audition }, request.signal);
          const buffer = ctx.createBuffer(1, pcm.length, 22050);
          buffer.copyToChannel(pcm, 0);
          return { audition, buffer };
        }));
        buffers.push({ track, layers });
      }
      if (request.signal.aborted) return;
      const start = ctx.currentTime + 0.02;
      const level = 1 / available.length;
      for (const { track, layers } of buffers) {
        const gains = {};
        for (const { audition, buffer } of layers) {
          const source = ctx.createBufferSource(), gain = ctx.createGain();
          source.buffer = buffer;
          gain.gain.value = level;
          gains[audition] = gain.gain;
          source.connect(gain);
          gain.connect(ctx.destination);
          source.onended = () => gain.disconnect();
          source.start(start, offset);
          e.sources.push(source);
        }
        if (layers.length === 2) {
          const pair = { gains, duration: track.opts.dur, level };
          e.comparisons.set(track.id, pair);
          const fraction = visibleSplits.current.get(track.id) ?? (track.audition === "before" ? 1 : 0);
          scheduleWipe(pair, fraction, start, start, offset);
        }
      }
      Object.assign(e, { start, offset, end, running: true });
      setState("playing");
      function tick() {
        if (request.signal.aborted) return;
        const time = offset + Math.max(0, ctx.currentTime - start);
        if (time >= end) {
          stop();
          seek(end);
          return;
        }
        seek(time);
        e.frame = requestAnimationFrame(tick);
      }
      tick();
    } catch (err) {
      if (!request.signal.aborted) {
        stop();
        report(err.message);
      }
    }
  }
  useEffect(
    () => () => {
      stop();
      engine.current.ctx?.close();
    },
    [],
  );
  return { position, positionRef, state, audible, play, stop, seek, setVisibleSplit };
}
