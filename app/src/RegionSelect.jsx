import { useLocale } from "./Locale";
import React, { useRef, useState } from "react";

const bounded = (n) => Math.max(0, Math.min(1, n));
const rectangle = (a, b) => ({
  x: Math.min(a.x, b.x),
  y: Math.min(a.y, b.y),
  right: Math.max(a.x, b.x),
  bottom: Math.max(a.y, b.y),
});
export function RegionBox({ rect }) {
  if (!rect) return null;
  return (
    <span
      className="region-box"
      aria-hidden="true"
      style={{
        left: rect.x * 100 + "%",
        top: rect.y * 100 + "%",
        width: (rect.right - rect.x) * 100 + "%",
        height: (rect.bottom - rect.y) * 100 + "%",
      }}
    />
  );
}
export function RegionSelect({ previous, commit, cancel }) {
  const { t } = useLocale();
  const layer = useRef(),
    anchor = useRef(null);
  const [cursor, setCursor] = useState({ x: 0.5, y: 0.5 }),
    [draft, setDraft] = useState(null),
    [keyboard, setKeyboard] = useState(false);
  function point(e) {
    const r = layer.current.getBoundingClientRect();
    return {
      x: bounded((e.clientX - r.left) / r.width),
      y: bounded((e.clientY - r.top) / r.height),
    };
  }
  function end(p) {
    if (!anchor.current) return;
    const rect = rectangle(anchor.current, p),
      bounds = layer.current.getBoundingClientRect();
    anchor.current = null;
    setDraft(null);
    if (
      (rect.right - rect.x) * bounds.width >= 1 &&
      (rect.bottom - rect.y) * bounds.height >= 1
    )
      commit(rect);
  }
  function key(e) {
    if (e.key === "Escape") {
      e.preventDefault();
      if (anchor.current) {
        anchor.current = null;
        setDraft(null);
      } else cancel();
      return;
    }
    if (e.key === "Enter") {
      e.preventDefault();
      e.stopPropagation();
      setKeyboard(true);
      if (anchor.current) end(cursor);
      else {
        anchor.current = cursor;
        setDraft(rectangle(cursor, cursor));
      }
      return;
    }
    const delta = {
      ArrowLeft: [-1, 0],
      ArrowRight: [1, 0],
      ArrowUp: [0, -1],
      ArrowDown: [0, 1],
    }[e.key];
    if (!delta) return;
    e.preventDefault();
    const step = e.shiftKey ? 0.1 : 0.01;
    const next = {
      x: bounded(cursor.x + delta[0] * step),
      y: bounded(cursor.y + delta[1] * step),
    };
    setKeyboard(true);
    setCursor(next);
    if (anchor.current) setDraft(rectangle(anchor.current, next));
  }
  return (
    <div
      className="region-draw"
      ref={layer}
      role="group"
      tabIndex={0}
      aria-label={t("框选频谱。拖动框选，或用方向键定位，回车确定两个角，Escape 取消。")}
      onKeyDown={key}
      onPointerDown={(e) => {
        if (!e.isPrimary || e.button !== 0) return;
        e.preventDefault();
        e.currentTarget.focus({ preventScroll: true });
        e.currentTarget.setPointerCapture(e.pointerId);
        setKeyboard(false);
        const p = point(e);
        anchor.current = p;
        setDraft(rectangle(p, p));
      }}
      onPointerMove={(e) => {
        if (anchor.current && e.currentTarget.hasPointerCapture(e.pointerId))
          setDraft(rectangle(anchor.current, point(e)));
      }}
      onPointerUp={(e) => {
        if (e.currentTarget.hasPointerCapture(e.pointerId)) end(point(e));
      }}
      onPointerCancel={() => {
        anchor.current = null;
        setDraft(null);
      }}
    >
      <RegionBox rect={draft || previous} />
      {keyboard && (
        <span
          className="region-cursor"
          style={{ left: cursor.x * 100 + "%", top: cursor.y * 100 + "%" }}
        />
      )}
    </div>
  );
}
