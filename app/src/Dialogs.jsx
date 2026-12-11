import { generationDefaults, loadGeneration, saveGeneration, isBanana } from "./generation";
import { useLocale, languages } from "./Locale";
import React, { useEffect, useRef, useState } from "react";
import {
  Xmark,
  Eye,
  EyeClosed,
  Trash,
  NavArrowDown,
  Check,
  SunLight,
  HalfMoon,
} from "iconoir-react";
import { apiBase } from "./lib";
import { Select } from "radix-ui";
import { hasImageTiming, spectrumDuration, filenameDuration } from "./trackDuration";
import { localPreview, storeApi } from "./preferences";
import { defaultPrefix, savePrefix } from "./promptPrefix";
import { IconButton, TrackAction } from "./TrackLane";

export function Dialog({ title, close, children, className, headerAction }) {
  const { t } = useLocale();
  const element = useRef(null);
  const [openedWith] = useState(() => document.documentElement.dataset.input);
  useEffect(() => {
    element.current.showModal();
    element.current
      .querySelector("[data-initial-focus], h2[tabindex]")
      ?.focus({ preventScroll: true });
  }, []);
  return (
    <dialog
      className={className}
      data-opened-with={openedWith}
      ref={element}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      onClick={(e) => {
        if (e.target === element.current) close();
      }}
    >
      <div className="dialog-body">
        <header>
          <h2 tabIndex={headerAction ? -1 : undefined}>{title}</h2>
          {headerAction}
          <IconButton icon={Xmark} label={t("关闭")} onClick={close} />
        </header>
        {children}
      </div>
    </dialog>
  );
}
export function Settings({
  api,
  setApi,
  prefix,
  setPrefix,
  theme,
  toggleTheme,
  close,
  version,
  projectName,
  storage,
  rename,
}) {
  const { t, language, setLanguage, errorText } = useLocale();
  const [tab, setTab] = useState("api"),
    [draft, setDraft] = useState(api),
    [visible, setVisible] = useState(false),
    [error, setError] = useState("");
  const [tipHost, setTipHost] = useState(null);
  const [prefixError, setPrefixError] = useState("");
  function changePrefix(value) {
    setPrefix(value);
    try {
      savePrefix(value);
      setPrefixError("");
    } catch {
      setPrefixError("浏览器无法保存前缀，本次会话仍可使用。");
    }
  }
  function saveApi(next) {
    storeApi(next, Boolean(api.remember && api.key));
    setApi(next);
    close();
  }
  return (
    <Dialog
      className="settings-sheet"
      title={t("工作台设置")}
      close={close}
      headerAction={
        <>
        <div className="language-choice"><ChoiceField label={t("语言")} value={language} choices={languages} onChange={setLanguage} /></div>
        <span className="theme-action" ref={setTipHost}>
          <TrackAction
            icon={theme === "dark" ? SunLight : HalfMoon}
            label={theme === "dark" ? t("切换到浅色主题") : t("切换到暗色主题")}
            portalContainer={tipHost}
            onClick={toggleTheme}
          />
        </span>
        </>
      }
    >
      <div className="tabs" data-tab={tab}>
        {["api", "generation", "project", "about"].map((key, i) => (
          <button key={key} aria-pressed={tab === key} onClick={() => setTab(key)}>
            {["API", t("生图"), t("工程"), language === "ja" ? "情報" : t("关于")][i]}
          </button>
        ))}
      </div>
      {tab === "api" ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            try {
              const base = apiBase(draft.base, draft.protocol);
              saveApi({
                ...draft,
                base,
                model: draft.model.trim(),
                key: draft.key.trim(),
              });
            } catch (err) {
              setError(err.message);
            }
          }}
        >
          <label className="form-field">
            Base URL
            <input
              required
              type="url"
              spellCheck={false}
              value={draft.base}
              onChange={(e) => {
                setDraft({ ...draft, base: e.target.value, key: "" });
                setError("");
              }}
            />
          </label>
          <label className="form-field">
            {t("模型")}
            <input
              required
              spellCheck={false}
              value={draft.model}
              onChange={(e) => setDraft({ ...draft, model: e.target.value })}
            />
          </label>
          <label className="form-field">
            API Key
            <div className="secret">
              <input
                aria-label="API Key"
                type={visible ? "text" : "password"}
                autoComplete="off"
                value={draft.key}
                onChange={(e) => setDraft({ ...draft, key: e.target.value })}
                placeholder={t("输入密钥")}
              />
              <IconButton
                icon={visible ? EyeClosed : Eye}
                label={t("显示或隐藏密钥")}
                onClick={() => setVisible(!visible)}
              />
            </div>
          </label>
          {localPreview ? (
            <label className="remember-key">
              <input
                type="checkbox"
                checked={Boolean(draft.remember)}
                onChange={(e) =>
                  setDraft({ ...draft, remember: e.target.checked })
                }
              />{t("在本机记住密钥")}</label>
          ) : (
            <p>{t("密钥仅在当前页面使用，刷新后清除。")}</p>
          )}
          {error && <p role="alert">{errorText(error)}</p>}
          <footer>
            {api.key && (
              <button
                type="button"
                onClick={() => {
                  try {
                    saveApi({ ...api, key: "", remember: draft.remember });
                  } catch (err) {
                    setError(err.message);
                  }
                }}
              >
                {t("清除密钥")}
              </button>
            )}
            <button
              className="black"
              disabled={
                !draft.key.trim() || !draft.model.trim() || !draft.base.trim()
              }
            >
              {t("保存")}
            </button>
          </footer>
        </form>
      ) : tab === "generation" ? (
        <GenerationSettings api={api} />
      ) : tab === "project" ? (
        <>
          <label className="form-field">
            {t("工程名称")}
            <input
              maxLength={50}
              value={projectName}
              onChange={(e) => rename(e.target.value)}
              onBlur={() => {
                if (!projectName.trim()) rename(t("未命名工程"));
              }}
            />
          </label>
          <p role="status">{t(storage)}</p>
          <label className="form-field">{t("生图前缀")}<textarea rows={4} value={prefix} spellCheck={false}
              placeholder={t("留空可直接发送轨道提示词")}
              aria-describedby="prefix-hint"
              onChange={e => changePrefix(e.target.value)} />
          </label>
          <p id="prefix-hint">{t("花括号变量随轨道替换。前缀在本机自动保存。")}</p>
          {prefixError && <p role="alert">{t(prefixError)}</p>}
          {prefix !== defaultPrefix && (
            <footer><button type="button" onClick={() => changePrefix(defaultPrefix)}>
              {t("恢复默认前缀")}
            </button></footer>
          )}
        </>
      ) : (
        <>
          <dl>
            <dt>{t("作品")}</dt>
            <dd>Spectral Press</dd>
            <dt>{t("作者")}</dt>
            <dd>Anionex · Spectral Press</dd>
            <dt>{t("版本")}</dt>
            <dd>{version}</dd>
          </dl>
          <p>{t("时间杆定位播放。分屏试听时，虚线左边播放编辑前，右边播放编辑后。右侧手柄选择播放频段。音频由频谱估计相位还原，导出为 22.05 kHz 单声道 WAV。")}</p>
        </>
      )}
    </Dialog>
  );
}
function GenerationSettings({ api }) {
  const { t } = useLocale();
  const [value, setValue] = useState(loadGeneration);
  const [error, setError] = useState(false);
  function update(changes) {
    const next = { ...value, ...changes };
    try {
      saveGeneration(next);
      setValue(next);
      setError(false);
    } catch { setError(true); }
  }
  const auto = ["auto", t("模型默认")];
  const fields = [
    ["thinking", t("思考强度"), [["auto", t("模型默认（Medium）")], ["MINIMAL", "Minimal"], ["MEDIUM", "Medium"], ["HIGH", "High"]]],
    ["size", t("输出分辨率"), ["1K", "2K", "4K"].map(x => [x, x])],
    ["format", t("输出格式"), [auto, ["JPEG", "JPEG"], ["PNG", "PNG"]]],
    ["resolution", t("参考图解析精度"), [auto, ["LOW", "Low"], ["MEDIUM", "Medium"], ["HIGH", "High"]]],
  ];
  const changed = Object.keys(generationDefaults).some(k => value[k] !== generationDefaults[k]);
  return (
    <section className="generation-settings" aria-label={t("生图")}>
      <p>{isBanana(api) ? t("Nano Banana 3 · 自动保存，下次生成生效。") : t("仅使用 Nano Banana 3 时生效。")}</p>
      {fields.map(([key, label, choices]) => (
        <ChoiceField key={key} label={label} value={value[key]} choices={choices}
          onChange={v => update({ [key]: v })} />
      ))}
      <label className="remember-key">
        <input type="checkbox" checked={value.code} onChange={e => update({ code: e.target.checked })} />
        {t("允许代码执行")}
      </label>
      {value.size !== "2K" && <p>{t("参考图仍为原尺寸，返回图尺寸可能不同。")}</p>}
      {error && <p role="alert">{t("无法保存生图参数。")}</p>}
      <footer><button type="button" disabled={!changed} onClick={() => update(generationDefaults)}>
        {t("恢复默认参数")}
      </button></footer>
    </section>
  );
}

function ChoiceField({ label, value, onChange, choices }) {
  const id = React.useId();
  return (
    <div className="choice-field">
      <label htmlFor={id}>{label}</label>
      <Select.Root value={String(value)} onValueChange={onChange}>
        <Select.Trigger id={id} className="choice-trigger">
          <Select.Value />
          <Select.Icon asChild>
            <NavArrowDown />
          </Select.Icon>
        </Select.Trigger>
        <Select.Content
          className="choice-menu"
          position="popper"
          sideOffset={4}
          collisionPadding={8}
        >
          <Select.Viewport>
            {choices.map(([key, text]) => (
              <Select.Item
                className="choice-option"
                key={key}
                value={String(key)}
              >
                <Select.ItemText>{text}</Select.ItemText>
                <Select.ItemIndicator>
                  <Check />
                </Select.ItemIndicator>
              </Select.Item>
            ))}
          </Select.Viewport>
        </Select.Content>
      </Select.Root>
    </div>
  );
}

function DurationField({ value, change, image = true, className, initialFocus = false }) {
  const { t } = useLocale();
  return <label className={className}>
    {t(image ? "频谱时长 · 秒" : "轨道时长 · 秒")}
    <input required type="number" min=".25" max="60" step="any" value={value}
      data-initial-focus={initialFocus || undefined} placeholder="0.25–60"
      onChange={event => change(event.target.value)} />
  </label>;
}

export function ImportSpectrum({ filename, duration, finish }) {
  const { t } = useLocale();
  const [seconds, setSeconds] = useState(() => duration == null ? filenameDuration(filename) : Number(duration.toFixed(3)));
  return <Dialog title={t("导入频谱")} close={() => finish(null)}>
    <form onSubmit={event => { event.preventDefault(); finish(duration != null && Number(seconds) === Number(duration.toFixed(3)) ? duration : Number(seconds)); }}>
      <p className="import-filename">{filename}</p>
      <DurationField className="form-field" initialFocus value={seconds} change={setSeconds} />
      <footer><button className="black" disabled={seconds === "" || Number(seconds) < .25 || Number(seconds) > 60}>
        {t("导入")}
      </button></footer>
    </form>
  </Dialog>;
}

export function TrackSettings({ track, save, remove, close }) {
  const { t, errorText } = useLocale();
  const originalName = track.defaultName ? t(track.name) : track.name;
  const [name, setName] = useState(originalName),
    [opts, setOpts] = useState(() => ({ ...track.opts,
      dur: hasImageTiming(track) ? spectrumDuration(track) : track.opts.dur })),
    [saving, setSaving] = useState(false),
    [error, setError] = useState("");
  function field(k, v) {
    setOpts((prev) => ({ ...prev, [k]: v }));
  }
  return (
    <Dialog title={t("轨道设置")} close={() => !saving && close()}>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          if (saving) return;
          setSaving(true);
          try {
            await save(name.trim() === originalName ? track.name : name.trim() || track.name, {
              ...opts, dur: Number(opts.dur), freq: Number(opts.freq),
            });
            close();
          } catch (err) {
            setError(err.message);
            setSaving(false);
          }
        }}
      >
        <label className="form-field">
          {t("名称")}
          <input
            value={name}
            maxLength={64}
            onChange={(e) => setName(e.target.value)}
          />
        </label>
        <div className="fields">
          <DurationField value={opts.dur} change={v => field("dur", v)} image={hasImageTiming(track)} />
          <label>
            {t("频率上限 · Hz")}
            <input
              required
              type="number"
              min="100"
              max="11025"
              value={opts.freq}
              onChange={(e) => field("freq", e.target.value)}
            />
          </label>
        </div>
        <div className="fields">
          <ChoiceField
            label={t("频率轴")}
            value={opts.scale}
            onChange={(v) => field("scale", v)}
            choices={[
              ["linear", t("线性")],
              ["log", t("对数")],
            ]}
          />
          <ChoiceField
            label={t("动态范围")}
            value={opts.db}
            onChange={(v) => field("db", Number(v))}
            choices={[...new Set([48, 72, 88, opts.db])].sort((a, b) => a - b).map((v) => [v, v + " dB"])}
          />
        </div>
        <div className="fields">
          <ChoiceField
            label={t("相位迭代")}
            value={opts.iter}
            onChange={(v) => field("iter", Number(v))}
            choices={[8, 16, 40].map((v) => [v, t("{n} 轮", { n: v })])}
          />
          <label className="check">
            <input
              type="checkbox"
              checked={opts.invert}
              onChange={(e) => field("invert", e.target.checked)}
            />{t("白底频谱")}</label>
        </div>
        <footer>
          <button
            type="button"
            disabled={saving}
            onClick={remove}
          >
            <Trash />
            {t("删除轨道")}
          </button>
          <button className="black" disabled={saving}>{t("保存")}</button>
        </footer>
        {error && <p role="alert">{errorText(error)}</p>}
      </form>
    </Dialog>
  );
}
