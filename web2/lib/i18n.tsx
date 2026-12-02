import React, { createContext, useContext, useEffect, useState } from "react";
import enDict from "../locales/en.json";
import zhCNDict from "../locales/zh-CN.json";

export type LocaleCode = "en" | "zh-CN";

interface LocaleFile {
  _meta: { language: string; code: string; direction?: string };
  exact: Record<string, string>;
  patterns?: string[][];
}

const DICTS: Record<LocaleCode, LocaleFile> = {
  en: enDict as LocaleFile,
  "zh-CN": zhCNDict as LocaleFile,
};

const STORAGE_KEY = "mlrs_ui_lang_v1";
const normKey = (s: string) => s.replace(/\uFE0F/g, "").replace(/\s+/g, " ").trim();

const NORM_EXACT: Record<string, Record<string, string>> = {};
const COMPILED_PATTERNS: Record<string, Array<[RegExp, string]>> = {};

(Object.keys(DICTS) as LocaleCode[]).forEach((code) => {
  const map: Record<string, string> = {};
  Object.entries(DICTS[code].exact || {}).forEach(([k, v]) => {
    map[normKey(k)] = v;
  });
  NORM_EXACT[code] = map;
  COMPILED_PATTERNS[code] = (DICTS[code].patterns || []).map(([rx, rep]) => [
    new RegExp(rx),
    rep,
  ]);
});

export function translateText(raw: string, lang: LocaleCode): string {
  if (!raw || lang === "en" || !DICTS[lang]) return raw;
  const lead = (raw.match(/^\s*/) || [""])[0];
  const trail = (raw.match(/\s*$/) || [""])[0];
  const core = raw.slice(lead.length, raw.length - trail.length);
  if (!core) return raw;

  const exactMap = DICTS[lang].exact;
  if (exactMap && Object.prototype.hasOwnProperty.call(exactMap, core)) {
    return lead + exactMap[core] + trail;
  }
  const nk = normKey(core);
  if (NORM_EXACT[lang] && Object.prototype.hasOwnProperty.call(NORM_EXACT[lang], nk)) {
    return lead + NORM_EXACT[lang][nk] + trail;
  }
  for (const [rx, rep] of COMPILED_PATTERNS[lang] || []) {
    if (rx.test(core)) {
      return lead + core.replace(rx, rep) + trail;
    }
  }
  return raw;
}

interface I18nContextValue {
  lang: LocaleCode;
  setLang: (lang: LocaleCode) => void;
  t: (text: string) => string;
}

const I18nContext = createContext<I18nContextValue>({
  lang: "en",
  setLang: () => {},
  t: (s) => s,
});

const origTextMap = new WeakMap<Node, string>();
const origAttrMap = new WeakMap<Element, Record<string, string>>();

function applyDomTranslations(rootNode: Node, lang: LocaleCode) {
  const walker = document.createTreeWalker(rootNode, NodeFilter.SHOW_TEXT);
  let node: Node | null;
  while ((node = walker.nextNode())) {
    const parent = node.parentElement;
    if (!parent) continue;
    const tag = parent.tagName;
    if (tag === "SCRIPT" || tag === "STYLE" || tag === "CODE" || tag === "PRE" || tag === "TEXTAREA") continue;
    if (parent.closest("[data-no-i18n='1']") || parent.closest("svg")) continue;

    const val = node.nodeValue || "";
    if (!val.trim()) continue;

    if (!origTextMap.has(node)) {
      origTextMap.set(node, val);
    } else if (lang !== "en") {
      const prevOrig = origTextMap.get(node)!;
      const expected = translateText(prevOrig, lang);
      if (val !== expected && val !== prevOrig) {
        origTextMap.set(node, val);
      }
    } else {
      origTextMap.set(node, val);
    }

    const base = origTextMap.get(node)!;
    const nextVal = lang === "en" ? base : translateText(base, lang);
    if (node.nodeValue !== nextVal) {
      node.nodeValue = nextVal;
    }
  }

  if (rootNode instanceof Element || rootNode instanceof Document) {
    rootNode.querySelectorAll("[placeholder],[title],[aria-label]").forEach((el) => {
      if (el.closest("[data-no-i18n='1']")) return;
      let rec = origAttrMap.get(el);
      if (!rec) {
        rec = {};
        origAttrMap.set(el, rec);
      }
      ["placeholder", "title", "aria-label"].forEach((attr) => {
        if (!el.hasAttribute(attr)) return;
        const cur = el.getAttribute(attr) || "";
        if (rec![attr] === undefined) rec![attr] = cur;
        const target = lang === "en" ? rec![attr] : translateText(rec![attr], lang);
        if (cur !== target) el.setAttribute(attr, target);
      });
    });
  }
}

export function I18nProvider({ children }: { children: React.ReactNode }) {
  const [lang, setLangState] = useState<LocaleCode>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY) as LocaleCode | null;
      if (saved && DICTS[saved]) return saved;
    } catch {}
    return "en";
  });

  const setLang = (next: LocaleCode) => {
    const valid: LocaleCode = DICTS[next] ? next : "en";
    setLangState(valid);
    try {
      localStorage.setItem(STORAGE_KEY, valid);
      if ((window as any).MLRS_I18N?.setLanguage) {
        (window as any).MLRS_I18N.setLanguage(valid);
      }
    } catch {}
  };

  useEffect(() => {
    document.documentElement.lang = lang;
    let applying = false;
    let scheduled = false;

    const runPass = () => {
      if (applying || !document.body) return;
      applying = true;
      try {
        applyDomTranslations(document.body, lang);
      } finally {
        applying = false;
      }
    };

    runPass();

    const obs = new MutationObserver(() => {
      if (applying || scheduled) return;
      scheduled = true;
      Promise.resolve().then(() => {
        scheduled = false;
        runPass();
      });
    });

    if (document.body) {
      obs.observe(document.body, { childList: true, subtree: true, characterData: true });
    }

    const onStorage = (ev: StorageEvent) => {
      if (ev.key === STORAGE_KEY && ev.newValue && DICTS[ev.newValue as LocaleCode]) {
        setLangState(ev.newValue as LocaleCode);
      }
    };
    const onCustom = (ev: Event) => {
      const detailLang = (ev as CustomEvent)?.detail?.lang as LocaleCode | undefined;
      if (detailLang && DICTS[detailLang] && detailLang !== lang) {
        setLangState(detailLang);
      }
    };

    window.addEventListener("storage", onStorage);
    window.addEventListener("mlrs-lang-changed", onCustom);
    return () => {
      obs.disconnect();
      window.removeEventListener("storage", onStorage);
      window.removeEventListener("mlrs-lang-changed", onCustom);
    };
  }, [lang]);

  return (
    <I18nContext.Provider value={{ lang, setLang, t: (s) => translateText(s, lang) }}>
      {children}
    </I18nContext.Provider>
  );
}

export function useI18n() {
  return useContext(I18nContext);
}

export function LanguageSwitcher() {
  const { lang, setLang } = useI18n();
  return (
    <div
      data-no-i18n="1"
      className="inline-flex items-center rounded-full border border-slate-300 dark:border-slate-700 overflow-hidden text-xs font-semibold"
    >
      <button
        type="button"
        onClick={() => setLang("en")}
        className={
          lang === "en"
            ? "px-2.5 py-1 bg-sky-600 text-white"
            : "px-2.5 py-1 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
        }
      >
        {"\uD83C\uDF10 EN"}
      </button>
      <button
        type="button"
        onClick={() => setLang("zh-CN")}
        className={
          lang === "zh-CN"
            ? "px-2.5 py-1 bg-sky-600 text-white"
            : "px-2.5 py-1 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
        }
      >
        {"\u7B80\u4F53\u4E2D\u6587"}
      </button>
    </div>
  );
}
