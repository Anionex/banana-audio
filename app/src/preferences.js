import { apiBase, apiDefaults } from "./lib";

const apiStorage = "banana-audio.local-api";
const legacyApiStorage = "spectral-press.local-api";
const themeStorage = "spectral-press.theme";
export const localPreview = true;

export function loadApi() {
  const initial = {
    protocol: "gemini",
    ...apiDefaults.gemini,
    key: "",
    remember: true,
  };
  try {
    const raw =
      localStorage.getItem(apiStorage) ?? localStorage.getItem(legacyApiStorage);
    const saved = JSON.parse(raw);
    if (saved?.remember === false) return { ...initial, remember: false };
    if (
      !saved ||
      (saved.protocol !== "gemini" && saved.protocol !== "openai") ||
      typeof saved.model !== "string" ||
      !saved.model.trim() ||
      typeof saved.key !== "string" ||
      !saved.key.trim()
    )
      return initial;
    const base = apiBase(saved.base, saved.protocol);
    return {
      protocol: saved.protocol,
      base,
      model: saved.model,
      key: saved.key,
      remember: true,
    };
  } catch {
    return initial;
  }
}

export function storeApi(api, wasRemembered) {
  try {
    if (api.remember && api.key) {
      const { protocol, base, model, key } = api;
      localStorage.setItem(
        apiStorage,
        JSON.stringify({ protocol, base, model, key, explicitEndpoint: true }),
      );
    } else if (api.remember) {
      localStorage.removeItem(apiStorage);
      localStorage.removeItem(legacyApiStorage);
    } else {
      localStorage.setItem(apiStorage, JSON.stringify({ remember: false }));
      localStorage.removeItem(legacyApiStorage);
    }
  } catch {
    // A browser that disables persistent storage can still use an in-memory key.
    if (api.remember || wasRemembered)
      throw Error("浏览器未能更改本机密钥存储");
  }
}
export function initialTheme() {
  try {
    return localStorage.getItem(themeStorage) === "dark" ? "dark" : "light";
  } catch {
    return "light";
  }
}
export function applyTheme(theme) {
  document.documentElement.dataset.theme = theme;
  document.querySelector('meta[name="theme-color"]').content =
    theme === "dark" ? "#171717" : "#f5f5f5";
}
export function rememberTheme(theme) {
  applyTheme(theme);
  try {
    localStorage.setItem(themeStorage, theme);
  } catch {
    /* The current page keeps the chosen theme. */
  }
}
