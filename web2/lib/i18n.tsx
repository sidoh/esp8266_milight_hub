import React, { createContext, useContext, useEffect, useRef, useState } from "react";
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
const REV_ZH_EXACT: Record<string, string> = {};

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

Object.entries(zhCNDict.exact || {}).forEach(([enStr, zhStr]) => {
  if (typeof zhStr === "string" && zhStr) {
    REV_ZH_EXACT[zhStr] = enStr;
    REV_ZH_EXACT[normKey(zhStr)] = enStr;
  }
});

const REV_PATTERNS: Array<{ rx: RegExp; buildEn: (m: RegExpMatchArray) => string }> = [
  { rx: /^MiLight 射频网关：(.+)$/, buildEn: (m) => `MiLight Hub: ${m[1]}` },
  { rx: /^已配置的遥控器与面板 \((\d+)\)$/, buildEn: (m) => `Configured Remotes & Wall Panels (${m[1]})` },
  { rx: /^3\. 射频与 MQTT 日志 \((\d+)\)$/, buildEn: (m) => `3. RF & MQTT Log (${m[1]})` },
  { rx: /^功能导览 第 (\d+) \/ (\d+) 步$/, buildEn: (m) => `GUIDED PATH ${m[1]} OF ${m[2]}` },
  { rx: /^贴膜透视度 \((\d+%)\)$/, buildEn: (m) => `Stencil On (${m[1]})` },
  { rx: /^已关联定制贴膜：(.+)$/, buildEn: (m) => `Linked Custom Stencil: ${m[1]}` },
  { rx: /^打开定制视图 \((.+)\) →$/, buildEn: (m) => `Open Custom View (${m[1]}) →` },
];

export function restoreEnglish(raw: string): string {
  if (!raw) return raw;
  const lead = (raw.match(/^\s*/) || [""])[0];
  const trail = (raw.match(/\s*$/) || [""])[0];
  const core = raw.slice(lead.length, raw.length - trail.length);
  if (!core) return raw;

  if (Object.prototype.hasOwnProperty.call(REV_ZH_EXACT, core)) {
    return lead + REV_ZH_EXACT[core] + trail;
  }
  const nk = normKey(core);
  if (Object.prototype.hasOwnProperty.call(REV_ZH_EXACT, nk)) {
    return lead + REV_ZH_EXACT[nk] + trail;
  }
  for (const item of REV_PATTERNS) {
    const match = core.match(item.rx);
    if (match) return lead + item.buildEn(match) + trail;
  }
  return raw;
}

export function translateText(raw: string, lang: LocaleCode): string {
  if (!raw) return raw;
  if (lang === "en") return restoreEnglish(raw);
  if (!DICTS[lang]) return raw;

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
let isApplyingDom = false;

export function applyDomTranslations(rootNode: Node, lang: LocaleCode) {
  if (!rootNode || isApplyingDom) return;
  isApplyingDom = true;
  try {
    const walker = document.createTreeWalker(rootNode, NodeFilter.SHOW_TEXT);
    let node: Node | null;
    while ((node = walker.nextNode())) {
      const parent = node.parentElement;
      if (!parent) continue;
      const tag = parent.tagName;
      if (tag === "SCRIPT" || tag === "STYLE" || tag === "CODE" || tag === "PRE" || tag === "TEXTAREA") continue;
      if (parent.closest("[data-no-i18n='1']") || parent.closest("svg")) continue;

      const curVal = node.nodeValue || "";
      if (!curVal.trim()) continue;

      if (lang === "en") {
        const restored = restoreEnglish(curVal);
        if (restored !== curVal) {
          origTextMap.set(node, restored);
          node.nodeValue = restored;
          continue;
        }
        const cached = origTextMap.get(node);
        if (cached && cached !== curVal) {
          const cleanCached = restoreEnglish(cached);
          origTextMap.set(node, cleanCached);
          node.nodeValue = cleanCached;
          continue;
        }
        origTextMap.set(node, curVal);
      } else {
        if (!origTextMap.has(node)) {
          origTextMap.set(node, curVal);
        } else {
          const prevOrig = origTextMap.get(node)!;
          const expected = translateText(prevOrig, lang);
          if (curVal !== expected && curVal !== prevOrig && restoreEnglish(curVal) === curVal) {
            origTextMap.set(node, curVal);
          }
        }
        const base = origTextMap.get(node)!;
        const nextVal = translateText(base, lang);
        if (node.nodeValue !== nextVal) {
          node.nodeValue = nextVal;
        }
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
        (["placeholder", "title", "aria-label"] as const).forEach((attr) => {
          if (!el.hasAttribute(attr)) return;
          const cur = el.getAttribute(attr) || "";
          if (lang === "en") {
            const restoredAttr = restoreEnglish(cur);
            if (restoredAttr !== cur) {
              rec![attr] = restoredAttr;
              el.setAttribute(attr, restoredAttr);
              return;
            }
            if (rec![attr] !== undefined) {
              const cleanAttr = restoreEnglish(rec![attr]);
              rec![attr] = cleanAttr;
              if (el.getAttribute(attr) !== cleanAttr) el.setAttribute(attr, cleanAttr);
            }
          } else {
            if (rec![attr] === undefined) rec![attr] = cur;
            const target = translateText(rec![attr], lang);
            if (cur !== target) el.setAttribute(attr, target);
          }
        });
      });
    }
  } finally {
    isApplyingDom = false;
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
  const [, setTick] = useState(0);

  const langRef = useRef<LocaleCode>(lang);
  langRef.current = lang;

  const flushNow = (targetLang: LocaleCode) => {
    document.documentElement.lang = targetLang;
    if (!document.body) return;
    applyDomTranslations(document.body, targetLang);
    requestAnimationFrame(() => {
      if (document.body) applyDomTranslations(document.body, langRef.current);
    });
  };

  const setLang = (next: LocaleCode) => {
    const valid: LocaleCode = DICTS[next] ? next : "en";
    langRef.current = valid;
    setLangState(valid);
    setTick((n) => n + 1);
    try {
      localStorage.setItem(STORAGE_KEY, valid);
      if ((window as any).MLRS_I18N?.setLanguage) {
        (window as any).MLRS_I18N.setLanguage(valid);
      }
    } catch {}
    flushNow(valid);
  };

  useEffect(() => {
    flushNow(lang);
    let scheduled = false;

    const obs = new MutationObserver(() => {
      if (isApplyingDom || scheduled) return;
      scheduled = true;
      Promise.resolve().then(() => {
        scheduled = false;
        if (document.body) applyDomTranslations(document.body, langRef.current);
      });
    });

    if (document.body) {
      obs.observe(document.body, { childList: true, subtree: true, characterData: true });
    }

    const onStorage = (ev: StorageEvent) => {
      if (ev.key === STORAGE_KEY && ev.newValue && DICTS[ev.newValue as LocaleCode]) {
        const nextVal = ev.newValue as LocaleCode;
        langRef.current = nextVal;
        setLangState(nextVal);
        setTick((n) => n + 1);
        flushNow(nextVal);
      }
    };
    const onCustom = (ev: Event) => {
      const detailLang = (ev as CustomEvent)?.detail?.lang as LocaleCode | undefined;
      if (detailLang && DICTS[detailLang] && detailLang !== langRef.current) {
        langRef.current = detailLang;
        setLangState(detailLang);
        setTick((n) => n + 1);
        flushNow(detailLang);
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
