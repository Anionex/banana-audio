import { useLocale } from "./Locale";
import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import { ParticleTide } from "./ParticleTide";
import { RegionSelect } from "./RegionSelect";
import { Slider, Tooltip } from "radix-ui";
import {
  EditPencil,
  SoundHigh,
  SoundOff,
  MoreHoriz,
  FrameMinusIn,
  MediaImage,
  Square,
  Refresh,
  Xmark,
  Plus,
  Minus,
  ArrowUp,
  GitFork,
  Trash,
} from "iconoir-react";
import { frequencyAt, heightOf, hzLabel } from "./session";
import { clock } from "./lib";

export function IconButton({ icon: Icon, label, ...props }) {
  return (
    <button type="button" aria-label={label} title={label} {...props}>
      <Icon aria-hidden="true" />
    </button>
  );
}
export function TrackAction({
  icon: Icon,
  label,
  tip = label,
  unavailable = false,
  portalContainer,
  type = "button",
  onClick,
  ...props
}) {
  return (
    <Tooltip.Root>
      <Tooltip.Trigger asChild>
        <button
          {...props}
          type={type}
          aria-label={label}
          aria-disabled={unavailable || undefined}
          onClick={(e) => {
            if (unavailable) {
              e.preventDefault();
              return;
            }
            onClick?.(e);
          }}
        >
          <Icon aria-hidden="true" />
        </button>
      </Tooltip.Trigger>
      <Tooltip.Portal container={portalContainer}>
        <Tooltip.Content
          className="track-tip"
          side="top"
          sideOffset={6}
          collisionPadding={8}
        >
          {tip}
        </Tooltip.Content>
      </Tooltip.Portal>
    </Tooltip.Root>
  );
}
const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));

function DragHandle({
  kind,
  ratio,
  onStart,
  onMove,
  onFinish,
  label,
  valueText,
}) {
  const initial = useRef(null);
  function pointerValue(e) {
    const r = e.currentTarget.parentElement.getBoundingClientRect();
    return clamp((e.clientX - r.left) / r.width, 0, 1);
  }
  function key(e) {
    const steps = { ArrowLeft: -0.01, ArrowRight: 0.01, Home: -1, End: 1 };
    if (!(e.key in steps)) return;
    e.preventDefault();
    e.stopPropagation();
    onStart?.();
    const next = clamp(ratio + steps[e.key], 0, 1);
    onMove(next);
    onFinish?.(next);
  }
  return (
    <button
      className={"grab " + kind}
      role="slider"
      title={label}
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(100 * ratio)}
      aria-valuetext={valueText}
      style={{ left: ratio * 100 + "%" }}
      onKeyDown={key}
      onPointerDown={(e) => {
        if (!e.isPrimary || e.button !== 0) return;
        e.stopPropagation();
        e.currentTarget.setPointerCapture(e.pointerId);
        initial.current = ratio;
        onStart?.();
      }}
      onPointerMove={(e) => {
        if (e.currentTarget.hasPointerCapture(e.pointerId))
          onMove(pointerValue(e));
      }}
      onPointerUp={(e) => {
        if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
        const next = pointerValue(e);
        e.currentTarget.releasePointerCapture(e.pointerId);
        onMove(next);
        onFinish?.(next);
        initial.current = null;
      }}
      onPointerCancel={() => {
        if (initial.current !== null) {
          onMove(initial.current);
          onFinish?.(initial.current);
          initial.current = null;
        }
      }}
    >
      <i aria-hidden="true">
        {kind === "wipe" && (
          <svg viewBox="0 0 16 12" fill="none" stroke="currentColor"
            strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
            <path d="M2 6h12M5 3 2 6l3 3m6-6 3 3-3 3" />
          </svg>
        )}
      </i>
    </button>
  );
}

export function TrackLane({
  track,
  active,
  projectDuration,
  transport,
  editing,
  working,
  statusText,
  failure,
  onDismissFailure,
  onSelect,
  onOpenEditor,
  onUpdate,
  onSettings,
  onSeparate,
  onRemove,
  onResize,
  onGenerate,
  onRetry,
  canRetry,
  onCancel,
  onBand,
  onBandStart,
  onScrubStart,
  onScrubEnd,
  onHear,
  onMute,
  onVersion,
}) {
  const { t, errorText } = useLocale();
  const trackName = track.defaultName ? t(track.name) : track.name;
  const visualMap = Boolean(track.isSourceMap || /·\s*(总分色图|Color Map|カラーマップ)$/.test(track.name || ""));
  const { opts } = track;
  const plot = useRef(null);
  const prompt = useRef(null);
  const pencil = useRef(null);
  const versions = useRef(null);
  const [pointerMotion, setPointerMotion] = useState(false);
  const regionView = editing && Boolean(track.image);
  function toggleEditor(event) {
    setPointerMotion(event.detail > 0);
    onOpenEditor();
  }
  function closeEditor() {
    setPointerMotion(false);
    pencil.current?.focus({ preventScroll: true });
    onOpenEditor();
  }
  useEffect(() => {
    if (editing && !window.matchMedia("(pointer: coarse)").matches)
      prompt.current?.focus({ preventScroll: true });
  }, [editing]);
  const reference =
    track.audition === "before" && track.previous
      ? track.previous
      : track.image;
  const [bounds, setBounds] = useState(track.band);
  const draftBand = useRef(track.band);
  const [dragSplit, setDragSplit] = useState(null);
  const split = dragSplit ?? track.split ?? 50;
  useEffect(() => {
    draftBand.current = track.band;
    setBounds(track.band);
  }, [track.band]);
  const handles = bounds.map((hz) => Math.round(heightOf(hz, opts) * 1000));
  const time = transport.position;
  const ratio = clamp(time / opts.dur, 0, 1);
  const hasComparison = Boolean(track.previous);
  const comparing = hasComparison && !track.comparisonClosed && !regionView && !working;
  const before = track.audition === "before";
  const visibleSplit = hasComparison ? (comparing ? split / 100 : Number(before)) : null;
  const { setVisibleSplit } = transport;
  useLayoutEffect(() => {
    setVisibleSplit(track.id, visibleSplit);
    return () => setVisibleSplit(track.id, null);
  }, [setVisibleSplit, track.id, visibleSplit]);
  function finishReview(action) {
    const reopening = action === "undo";
    const current = track.audition || "after";
    let audition = current;
    if (action === "discard") audition = "before";
    if (reopening && track.discardedFrom) audition = track.discardedFrom;
    onVersion(audition, {
      comparisonClosed: !reopening,
      discardedFrom: action === "discard" ? current : null,
    });
    requestAnimationFrame(() => {
      const target = reopening ? versions.current?.querySelector('[aria-pressed="true"]') : plot.current?.querySelector(".surface");
      target?.focus({ preventScroll: true });
    });
  }
  function pointerTime(e) {
    const r = e.currentTarget.getBoundingClientRect();
    return clamp((e.clientX - r.left) / r.width, 0, 1) * opts.dur;
  }
  function seekKey(e) {
    if (e.target !== e.currentTarget) return;
    const delta =
      e.key === "ArrowLeft" ? -0.25 : e.key === "ArrowRight" ? 0.25 : 0;
    if (delta || e.key === "Enter") {
      e.preventDefault();
      onHear(clamp(time + delta, 0, opts.dur - 0.01));
    }
  }
  return (
    <article
      className={
        "lane " + (active ? "active " : "") + (track.muted ? "muted-track" : "")
      }
      aria-label={trackName}
      onFocus={onSelect}
      onKeyDownCapture={(e) => {
        if (!working || e.key !== "Escape" || e.nativeEvent.isComposing) return;
        e.preventDefault();
        e.stopPropagation();
        onCancel();
      }}
      onKeyDown={(e) => {
        if (editing || working || !track.comparisonClosed || !hasComparison ||
          e.shiftKey || !(e.metaKey || e.ctrlKey) || e.key.toLowerCase() !== "z" ||
          e.target.closest("textarea,input,[contenteditable=true]")) return;
        e.preventDefault();
        finishReview("undo");
      }}
    >
      <div className="track-meta" onClick={onSelect}>
        <button className="track-name" title={t("轨道设置")} onClick={onSettings}>
          {trackName}
        </button>
        <div className="lane-actions">
          <TrackAction
            icon={track.muted || visualMap ? SoundOff : SoundHigh}
            label={visualMap ? t("总分色图已静音") : track.muted ? t("取消静音") : t("静音轨道")}
            tip={visualMap ? t("总分色图仅作视觉参考（已静音）") : undefined}
            aria-pressed={Boolean(track.muted || visualMap)}
            unavailable={visualMap}
            onClick={onMute}
          />
          <TrackAction
            icon={GitFork}
            className="separate-icon"
            label={t("分轨 {name}", { name: trackName })}
            tip={track.image ? t("自动分轨（两阶段）") : t("先导入或生成频谱图后再分轨")}
            unavailable={!track.image || working}
            onClick={onSeparate}
          />
          <TrackAction
            ref={pencil}
            icon={EditPencil}
            className="edit-icon"
            label={t("编辑 {name}", { name: trackName })}
            aria-keyshortcuts="E"
            tip={editing ? t("收起编辑") : t("编辑轨道 · E")}
            aria-expanded={editing}
            aria-controls={"editor-" + track.id}
            onClick={toggleEditor}
          />
          <TrackAction
            icon={MoreHoriz}
            label={t("设置 {name}", { name: trackName })}
            tip={t("轨道设置")}
            onClick={onSettings}
          />
          <TrackAction
            icon={Trash}
            className="delete-icon"
            label={t("删除 {name}", { name: trackName })}
            tip={t("删除轨道")}
            onClick={onRemove}
          />
        </div>
        <form
          id={"editor-" + track.id}
          className="edit-box"
          hidden={!editing}
          inert={!editing}
          data-motion={pointerMotion}
          onSubmit={(e) => {
            e.preventDefault();
            onGenerate();
          }}
          onKeyDown={(e) => {
            if (!e.nativeEvent.isComposing && e.key === "Escape") {
              e.preventDefault();
              closeEditor();
            }
          }}
        >
          <textarea
            id={"prompt-" + track.id}
            ref={prompt}
            aria-label={t("编辑要求")}
            rows={2}
            placeholder={t("输入编辑要求…")}
            value={track.prompt}
            readOnly={working}
            maxLength={6000}
            onChange={(e) => onUpdate({ prompt: e.target.value })}
            onKeyDown={(e) => {
              if (
                !e.nativeEvent.isComposing &&
                e.key === "Enter" &&
                (e.metaKey || e.ctrlKey)
              ) {
                e.preventDefault();
                onGenerate();
              }
            }}
          />
          <div className="edit-foot">
            {track.image && (
              <TrackAction
                icon={MediaImage}
                label={t("引用当前图")}
                unavailable={working}
                tip={track.useRef ? t("取消引用当前图") : t("引用当前图")}
                aria-pressed={track.useRef}
                onClick={() =>
                  onUpdate({ useRef: !track.useRef, selection: null })
                }
              />
            )}
            {track.selection && (
              <TrackAction
                icon={FrameMinusIn}
                label={t("清除选区")}
                unavailable={working}
                onClick={() => onUpdate({ selection: null })}
              />
            )}
            {!working && (
              <TrackAction
                icon={ArrowUp}
                className="black"
                type="submit"
                label={t("生成")}
                aria-keyshortcuts="Control+Enter Meta+Enter"
                tip={track.prompt.trim() ? t("生成 · Ctrl / ⌘ Enter") : t("输入编辑要求后生成")}
                unavailable={!track.prompt.trim()}
              />
            )}
          </div>
        </form>
      </div>
      <div className={"track-space" + (regionView ? " region-view" : "")}>
        <div
          className="clip"
          style={{ width: (100 * opts.dur) / projectDuration + "%" }}
          ref={plot}
        >
          <div
            className="surface"
            hidden={working}
            role="slider"
            tabIndex={regionView || working ? -1 : 0}
            aria-hidden={regionView || working || undefined}
            aria-label={t("{name} 点击试听", { name: trackName })}
            aria-valuemin={0}
            aria-valuemax={opts.dur}
            aria-valuenow={Math.min(opts.dur, time)}
            onKeyDown={seekKey}
            onPointerUp={(e) => {
              if (!working && e.isPrimary && e.button === 0 && track.image) {
                onSelect();
                onHear(pointerTime(e));
              }
            }}
          >
            {track.image && (
              <img
                draggable="false"
                src={comparing ? track.image : reference}
                alt={t("{name}频谱", { name: trackName })}
              />
            )}
            {comparing && (
              <img
                className="prior"
                draggable="false"
                src={track.previous}
                alt={t("编辑前频谱")}
                style={{ clipPath: "inset(0 " + (100 - split) + "% 0 0)" }}
              />
            )}
            <div className="graph-grid" style={{ backgroundSize:
              (12.5 * projectDuration / opts.dur) + "% 100%, 100% 25%" }} />
            <div
              className="band-shade top"
              style={{ height: 100 - handles[1] / 10 + "%" }}
            />
            <div
              className="band-shade bottom"
              style={{ height: handles[0] / 10 + "%" }}
            />
          </div>
          {regionView && !working && (
            <RegionSelect
              previous={track.selection}
              commit={(selection) => {
                onUpdate({ selection, useRef: true });
              }}
              cancel={closeEditor}
            />
          )}
          {track.image && !working && !regionView && time <= opts.dur && (
            <DragHandle
              kind="time-grab"
              label={t("{name} 时间拖杆", { name: trackName })}
              ratio={ratio}
              valueText={clock(time)}
              onStart={onScrubStart}
              onMove={(v) => transport.seek(v * opts.dur)}
              onFinish={(v) => onScrubEnd(v * opts.dur)}
            />
          )}
          {comparing && (
            <DragHandle
              kind="wipe"
              label={t("{name} 前后对照", { name: trackName })}
              ratio={split / 100}
              valueText={Math.round(split) + "%"}
              onMove={(v) => setDragSplit(v * 100)}
              onFinish={(v) => { onUpdate({ split: v * 100 }); setDragSplit(null); }}
            />
          )}
          {!track.image && !editing && !working && (
            <button className="empty-clip" onClick={toggleEditor}>
              <Plus />
              {t("输入提示词")}
            </button>
          )}
          {working && <ParticleTide />}
          {!editing && !working && (
            <div className="duration-tools" role="group" aria-label={t("调整轨道末尾")}>
              <TrackAction icon={Plus} className="extend-track"
                label={t("延长 {name}", { name: trackName })} unavailable={opts.dur >= 60}
                tip={opts.dur >= 60 ? t("已达 60 秒") : t("末尾补 {n} 秒静音", { n: Number(Math.min(2, 60 - opts.dur).toFixed(2)) })}
                onClick={() => onResize(2)} />
              <TrackAction icon={Minus} className="shorten-track"
                label={t("缩短 {name}", { name: trackName })} unavailable={opts.dur <= 0.25}
                tip={opts.dur <= 0.25 ? t("最短 0.25 秒") : t("裁掉末尾 {n} 秒", { n: Number(Math.min(2, opts.dur - 0.25).toFixed(2)) })}
                onClick={() => onResize(-2)} />
            </div>
          )}
        </div>
        {comparing && (
          <div className="clip-tools" ref={versions}>
            <div className="ab" role="group" aria-label={t("选择版本")}
              onKeyDown={(e) => {
                if (!["ArrowLeft", "ArrowRight"].includes(e.key)) return;
                e.preventDefault();
                const before = e.key === "ArrowLeft";
                e.currentTarget.children[before ? 0 : 1].focus();
                onVersion(before ? "before" : "after");
              }}>
              {["before", "after"].map((v, i) => (
                <button
                  aria-pressed={track.audition === v}
                  key={v}
                  title={t(i ? "试听编辑后" : "试听编辑前")}
                  onClick={() => onVersion(v)}
                >
                  {i ? t("编辑后") : t("编辑前")}
                </button>
              ))}
            </div>
            <div className="review-decisions">
              <button type="button" className="version-action"
                aria-label={t(before ? "采用编辑前版本" : "采用编辑后版本")}
                onClick={() => finishReview("accept")}>
                {t("采用")}
              </button>
              <button type="button" className="version-action"
                aria-label={t("放弃本次编辑")} onClick={() => finishReview("discard")}>
                {t("放弃")}
              </button>
            </div>
          </div>
        )}
        {working && (
          <div className="generation-status">
            <span role="status">{statusText || t("正在生成频谱…")}</span>
            <TrackAction icon={Square} label={t("取消生成")} tip={t("取消生成 · Esc")} aria-keyshortcuts="Escape" onClick={onCancel} />
          </div>
        )}
        {failure && (
          <div className="generation-status generation-error">
            <span role="alert" title={errorText(failure)}>{errorText(failure)}</span>
            <TrackAction icon={Refresh} label={t("重新生成")} unavailable={canRetry === false} onClick={onRetry || onGenerate} />
            <TrackAction icon={Xmark} label={t("关闭生成提示")} onClick={onDismissFailure} />
          </div>
        )}
      </div>
      <div className="band-column">
        <span>{hzLabel(bounds[1])}</span>
        <Slider.Root
          className="band-control"
          orientation="vertical"
          min={0}
          max={1000}
          step={1}
          minStepsBetweenThumbs={2}
          preserveThumbOrder
          value={handles}
          onPointerDownCapture={onBandStart}
          onPointerUp={() => onBand(draftBand.current)}
          onPointerCancel={() => {
            setBounds(track.band);
            onBand(track.band);
          }}
          onKeyDownCapture={(e) => {
            if (/^(Arrow|Home|End|Page)/.test(e.key)) onBandStart();
          }}
          onKeyUp={(e) => {
            if (/^(Arrow|Home|End|Page)/.test(e.key)) onBand(draftBand.current);
          }}
          onValueChange={(values) => {
            draftBand.current = values.map((v) => frequencyAt(v / 1000, opts));
            setBounds(draftBand.current);
          }}
        >
          <Slider.Track className="band-rail">
            <Slider.Range className="band-selection" />
          </Slider.Track>
          {["低频边界", "高频边界"].map((name, i) => (
            <Slider.Thumb
              key={name}
              className="band-thumb"
              aria-label={trackName + " " + t(name)}
              aria-valuetext={Math.round(bounds[i]) + " Hz"}
              title={t(name) + " · " + Math.round(bounds[i]) + " Hz"}
            />
          ))}
        </Slider.Root>
        <span>{hzLabel(bounds[0])}</span>
      </div>
    </article>
  );
}
