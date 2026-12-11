import {
  createContext,
  useContext,
  useLayoutEffect,
  useMemo,
  useState,
} from "react";
import { messages } from "./messages";

export const languages = [
  ["zh-CN", "简体中文"],
  ["en", "English"],
  ["ja", "日本語"],
];
const storageKey = "spectral-press.language";
const LocaleContext = createContext(null);

function initialLanguage() {
  try {
    const saved = localStorage.getItem(storageKey);
    if (languages.some(([code]) => code === saved)) return saved;
  } catch {
    /* Keep the current session usable without storage. */
  }
  return "zh-CN";
}

function translate(language, key, values) {
  const translations = Object.hasOwn(messages, key) && messages[key];
  const column = language === "en" ? 0 : 1;
  const text =
    language === "zh-CN" || !translations ? key : translations[column];
  return values
    ? text.replace(/\{(\w+)\}/g, (token, name) => values[name] ?? token)
    : text;
}

export function LocaleProvider({ children }) {
  const [language, setLanguage] = useState(initialLanguage);
  const value = useMemo(() => {
    const t = (key, values) => translate(language, key, values);
    return {
      language,
      t,
      setLanguage,
      errorText(message) {
        const code = /^接口错误（HTTP (\d+)）$/.exec(message);
        return code ? t("接口错误（HTTP {n}）", { n: code[1] }) : t(message);
      },
    };
  }, [language]);

  useLayoutEffect(() => {
    document.documentElement.lang = language;
    document.title = "Spectral Press · " + value.t("频谱工作台");
    document.querySelector('meta[name="description"]').content = value.t(
      "用自己的 API Key 创作图像，把频谱还原为声音。",
    );
    try {
      localStorage.setItem(storageKey, language);
    } catch {
      /* Session preference still applies. */
    }
  }, [language, value]);
  return (
    <LocaleContext.Provider value={value}>{children}</LocaleContext.Provider>
  );
}

export function useLocale() {
  return useContext(LocaleContext);
}
