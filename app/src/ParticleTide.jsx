import { useEffect, useRef } from "react";

const tau = 2 * Math.PI;
const tideSpeed = 5.2;
const tones = ["#444444", "#6b6b6b", "#999999", "#cccccc", "#eeeeee"];

export function ParticleTide() {
  const ref = useRef(null);
  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas.getContext("2d", { alpha: false });
    if (!ctx) return;
    const motion = matchMedia("(prefers-reduced-motion: reduce)");
    const phase = Math.random() * tau;
    const particles = [];
    let pointer = null;
    let width, height, frame, lastTime, elapsed = 0;

    function follow(event) {
      if (event.pointerType !== "mouse" || motion.matches) return;
      const rect = canvas.getBoundingClientRect();
      pointer = { x: event.clientX - rect.left, y: event.clientY - rect.top };
    }
    function release() {
      pointer = null;
    }
    function paint(delta = 0) {
      ctx.fillStyle = "#0a0a0a";
      ctx.fillRect(0, 0, width, height);
      const radius = Math.min(105, height * 0.6);
      const push = 1 - Math.exp(-delta * 30);
      const settle = 1 - Math.exp(-delta * 10);
      for (const p of particles) {
        const x = (p.x + elapsed * p.speed) % 1;
        const swell = x * tau + phase - elapsed * 0.48;
        const crest = 0.53 + 0.15 * Math.sin(swell + p.depth)
          + 0.10 * Math.sin(1.9 * x * tau + elapsed * 0.31 + p.depth * 1.7);
        const spread = 0.08 + 0.09 * (1 + Math.sin(swell + p.depth));
        const y = crest + p.offset * spread + 0.026 * Math.sin(p.phase + elapsed * 0.7);
        const baseX = x * width;
        const baseY = y * height;
        let targetX = 0, targetY = 0;
        if (pointer) {
          const dx = baseX - pointer.x, dy = baseY - pointer.y;
          const distance = Math.hypot(dx, dy);
          if (distance < radius) {
            const force = 0.59 * radius * (1 - distance / radius) ** 2;
            const direction = distance ? Math.atan2(dy, dx) : p.phase;
            targetX = Math.cos(direction) * force;
            targetY = Math.sin(direction) * force;
          }
        }
        const ease = targetX || targetY ? push : settle;
        p.shiftX += (targetX - p.shiftX) * ease;
        p.shiftY += (targetY - p.shiftY) * ease;
        ctx.fillStyle = p.tone;
        ctx.fillRect(Math.round(baseX + p.shiftX), Math.round(baseY + p.shiftY), p.size, p.size);
      }
    }

    function tick(now) {
      const delta = lastTime === undefined ? 0 : Math.min(now - lastTime, 64) / 1000;
      elapsed += delta * tideSpeed;
      lastTime = now;
      paint(delta);
      frame = requestAnimationFrame(tick);
    }
    function updateMotion() {
      cancelAnimationFrame(frame);
      lastTime = undefined;
      release();
      for (const p of particles) p.shiftX = p.shiftY = 0;
      paint();
      if (!motion.matches && !document.hidden) frame = requestAnimationFrame(tick);
    }
    function resize() {
      width = canvas.clientWidth;
      height = canvas.clientHeight;
      const dpi = Math.min(devicePixelRatio || 1, 2);
      canvas.width = Math.max(1, Math.round(width * dpi));
      canvas.height = Math.max(1, Math.round(height * dpi));
      ctx.setTransform(dpi, 0, 0, dpi, 0, 0);
      const count = Math.min(2400, Math.ceil(width * height / 95));
      while (particles.length < count) {
        const depth = Math.random();
        particles.push({
          x: Math.random(), depth, phase: Math.random() * tau, shiftX: 0, shiftY: 0,
          offset: Math.random() + Math.random() - 1,
          speed: 0.018 + depth * 0.023,
          size: depth > 0.84 ? 2 : 1,
          tone: tones[Math.min(tones.length - 1, Math.floor((0.7 * depth + 0.3 * Math.random()) * tones.length))],
        });
      }
      particles.length = count;
      paint();
    }

    resize();
    updateMotion();
    const observer = new ResizeObserver(resize);
    observer.observe(canvas);
    canvas.addEventListener("pointermove", follow);
    canvas.addEventListener("pointerleave", release);
    canvas.addEventListener("pointercancel", release);
    motion.addEventListener("change", updateMotion);
    document.addEventListener("visibilitychange", updateMotion);
    return () => {
      observer.disconnect();
      canvas.removeEventListener("pointermove", follow);
      canvas.removeEventListener("pointerleave", release);
      canvas.removeEventListener("pointercancel", release);
      cancelAnimationFrame(frame);
      motion.removeEventListener("change", updateMotion);
      document.removeEventListener("visibilitychange", updateMotion);
    };
  }, []);
  return <canvas ref={ref} className="generation-skeleton" aria-hidden="true" />;
}
