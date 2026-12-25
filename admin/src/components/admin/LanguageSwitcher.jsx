import { Check, ChevronDown, Globe, Loader2 } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";

/* ------------------------------------------------------------------ */
/* 1. Fetch enabled languages from the API                             */
/* ------------------------------------------------------------------ */

const SETTINGS_URL = "https://dhandigi.dhandigigold.com/api/?url=get-general-settings";
const CACHE_KEY = "app_languages_cache";

// Google Translate language codes for names the API may return.
// Add more here if your API sends other languages.
const NAME_TO_CODE = {
  english: "en",
  tamil: "ta",
  hindi: "hi",
  telugu: "te",
  kannada: "kn",
  malayalam: "ml",
  bengali: "bn",
  marathi: "mr",
  gujarati: "gu",
  punjabi: "pa",
  urdu: "ur",
  odia: "or",
  assamese: "as",
  nepali: "ne",
  sinhala: "si",
  arabic: "ar",
  french: "fr",
  spanish: "es",
  german: "de",
  portuguese: "pt",
  russian: "ru",
  japanese: "ja",
  korean: "ko",
  chinese: "zh-CN",
  indonesian: "id",
  malay: "ms",
  thai: "th",
  turkish: "tr",
};

// Accepts "Tamil", "Tamil (ta)", "ta", or { name, lang_code }
function normalizeLang(lang) {
  if (lang && typeof lang === "object") {
    const name = lang.name || lang.lang_name || String(lang.lang_code || "");
    const code =
      lang.lang_code || NAME_TO_CODE[String(name).trim().toLowerCase()] || "";
    return { name, lang_code: code };
  }

  const raw = String(lang || "").trim();
  const match = raw.match(/^(.*?)\s*\(([\w-]+)\)\s*$/); // "Tamil (ta)"
  if (match) return { name: match[1].trim(), lang_code: match[2] };

  const byName = NAME_TO_CODE[raw.toLowerCase()];
  if (byName) return { name: raw, lang_code: byName };

  // looks like a bare code ("ta")
  if (/^[a-z]{2,3}(-[A-Za-z]{2,4})?$/.test(raw)) {
    const found = Object.entries(NAME_TO_CODE).find(([, c]) => c === raw);
    const name = found ? found[0].charAt(0).toUpperCase() + found[0].slice(1) : raw;
    return { name, lang_code: raw };
  }

  return { name: raw, lang_code: "" };
}

async function fetchLanguagesFromAPI() {
  const response = await fetch(SETTINGS_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    body: JSON.stringify({}),
  });

  const json = await response.json();
  const settings = json?.data;
  if (!settings) throw new Error("Settings not available");

  const preferenceLanguages = settings.preferenceLanguages;
  const defaultLanguage = String(settings.defaultLanguage || "").toLowerCase();

  if (!Array.isArray(preferenceLanguages) || preferenceLanguages.length === 0) {
    throw new Error("Languages not available");
  }

  return preferenceLanguages
    .map((lang) => {
      const { name, lang_code } = normalizeLang(lang);
      const raw = typeof lang === "string" ? lang : name;
      return {
        name,
        lang_code,
        default_language:
          String(raw).toLowerCase() === defaultLanguage ||
          name.toLowerCase() === defaultLanguage
            ? "Yes"
            : "No",
        status: "Active",
      };
    })
    .filter((l) => l.lang_code); // can't translate without a code
}

/* ------------------------------------------------------------------ */
/* 2. Google Translate helpers                                         */
/* ------------------------------------------------------------------ */

const PAGE_LANGUAGE = "en"; // language the admin panel is written in

// Google Translate rewrites text nodes, which makes React crash on
// removeChild / insertBefore. This patch (applied once) prevents that.
function patchDomForTranslate() {
  if (window.__translatePatched) return;
  window.__translatePatched = true;

  const originalRemoveChild = Node.prototype.removeChild;
  Node.prototype.removeChild = function (child) {
    if (child.parentNode !== this) return child;
    return originalRemoveChild.apply(this, arguments);
  };

  const originalInsertBefore = Node.prototype.insertBefore;
  Node.prototype.insertBefore = function (newNode, referenceNode) {
    if (referenceNode && referenceNode.parentNode !== this) return newNode;
    return originalInsertBefore.apply(this, arguments);
  };
}

// Hide Google's top banner / tooltips and stop it pushing the page down.
function injectTranslateStyles() {
  if (document.getElementById("gt-hide-style")) return;
  const style = document.createElement("style");
  style.id = "gt-hide-style";
  style.textContent = `
    .goog-te-banner-frame, .goog-te-banner-frame.skiptranslate,
    iframe.skiptranslate, #goog-gt-tt, .goog-te-balloon-frame,
    .goog-tooltip, .goog-tooltip:hover { display: none !important; }
    body { top: 0 !important; position: static !important; }
    .goog-text-highlight { background: none !important; box-shadow: none !important; }
    #google_translate_element { display: none; }
  `;
  document.head.appendChild(style);
}

function loadGoogleTranslate(codes) {
  return new Promise((resolve, reject) => {
    if (window.google?.translate?.TranslateElement && document.querySelector("select.goog-te-combo")) {
      resolve();
      return;
    }

    window.googleTranslateElementInit = () => {
      try {
        new window.google.translate.TranslateElement(
          {
            pageLanguage: PAGE_LANGUAGE,
            includedLanguages: codes.join(","),
            autoDisplay: false,
          },
          "google_translate_element",
        );
        resolve();
      } catch (e) {
        reject(e);
      }
    };

    if (document.getElementById("gt-script")) return;
    const script = document.createElement("script");
    script.id = "gt-script";
    script.src =
      "https://translate.google.com/translate_a/element.js?cb=googleTranslateElementInit";
    script.async = true;
    script.onerror = () => reject(new Error("Google Translate failed to load"));
    document.body.appendChild(script);
  });
}

const USER_CHOICE_KEY = "app_lang_chosen";

function getCurrentCode() {
  const match = document.cookie.match(/(?:^|;\s*)googtrans=\/[^/]*\/([^;]+)/);
  return match ? decodeURIComponent(match[1]) : PAGE_LANGUAGE;
}
function cookieDomains() {
  const host = window.location.hostname;
  if (host === "localhost" || /^[\d.]+$/.test(host)) return [""];
  const parts = host.split(".");
  const list = ["", host, `.${host}`];
  if (parts.length > 2) list.push(`.${parts.slice(-2).join(".")}`); // .dhandigigold.com
  return list;
}

function setTranslateCookie(code) {
  const value = `/${PAGE_LANGUAGE}/${code}`;

  // 1. wipe every stale variant
  cookieDomains().forEach((d) => {
    document.cookie = `googtrans=; expires=Thu, 01 Jan 1970 00:00:00 UTC; path=/;${d ? ` domain=${d};` : ""}`;
  });
  // 2. write the new value everywhere
  cookieDomains().forEach((d) => {
    document.cookie = `googtrans=${value}; path=/;${d ? ` domain=${d};` : ""}`;
  });

  localStorage.setItem(USER_CHOICE_KEY, code);
}

/* ------------------------------------------------------------------ */
/* 3. The component                                                    */
/* ------------------------------------------------------------------ */

export default function LanguageSwitcher() {
  const [languages, setLanguages] = useState([]);
  const [current, setCurrent] = useState(getCurrentCode());
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const ref = useRef(null);

  // outside click
  useEffect(() => {
    const handler = (e) => {
      if (ref.current && !ref.current.contains(e.target)) setOpen(false);
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  // fetch languages + boot Google Translate
  useEffect(() => {
    let active = true;

    (async () => {
      let list = [];
      try {
        list = await fetchLanguagesFromAPI();
        localStorage.setItem(CACHE_KEY, JSON.stringify(list));
      } catch (error) {
        console.error("Language fetch error:", error);
        try {
          list = JSON.parse(localStorage.getItem(CACHE_KEY) || "[]");
        } catch {
          list = [];
        }
      }

      if (!active) return;
      setLanguages(list);
      setLoading(false);

          if (list.length === 0) return;

      const def = list.find((l) => l.default_language === "Yes");
      const lastDefault = localStorage.getItem("app_lang_default_applied");

      if (def && lastDefault !== def.lang_code) {
        localStorage.setItem("app_lang_default_applied", def.lang_code);
        if (def.lang_code !== getCurrentCode()) {
          setTranslateCookie(def.lang_code);
          window.location.reload();
          return;
        }
      }

      patchDomForTranslate();
      injectTranslateStyles();
      try {
        await loadGoogleTranslate(list.map((l) => l.lang_code));
      } catch (error) {
        console.error("Google Translate error:", error);
      }
    })();

    return () => {
      active = false;
    };
  }, []);

const changeLanguage = useCallback(
  (code) => {
    setOpen(false);
    if (code === current) return;

    setTranslateCookie(code);

    // Small delay to ensure cookie is written before reload
    setTimeout(() => {
      window.location.reload();
    }, 50);
  },
  [current],
);
  if (!loading && languages.length === 0) return null;

 const active =
  languages.find((l) => l.lang_code === current) ||
  (current === PAGE_LANGUAGE ? { name: "English" } : null);

  return (
    <div className="relative shrink-0 notranslate" translate="no" ref={ref}>
      {/* Google's hidden widget lives here */}
      <div id="google_translate_element" />

      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        disabled={loading}
        aria-label="Change language"
        aria-haspopup="listbox"
        aria-expanded={open}
        title="Change language"
        className="flex items-center gap-2 h-9 px-3 whitespace-nowrap rounded-lg bg-secondary/60 border border-border text-muted-foreground hover:text-foreground transition-colors disabled:opacity-60"
      >
        {loading ? (
          <Loader2 className="w-4 h-4 animate-spin" />
        ) : (
          <Globe className="w-4 h-4" />
        )}
        <span className="text-sm font-medium hidden lg:block max-w-[90px] truncate">
          {active?.name ? active.name.charAt(0).toUpperCase() + active.name.slice(1) : "Language"}
        </span>
        <ChevronDown
          className={`w-3 h-3 transition-transform ${open ? "rotate-180" : ""}`}
        />
      </button>

      {open && (
        <ul
          role="listbox"
          className="absolute left-0 right-auto mt-2 w-48 max-w-[calc(100vw-1rem)] max-h-72 overflow-y-auto rounded-lg border border-border bg-card shadow-lg z-50 py-1 lg:left-auto lg:right-0"
        >
          {languages.map((lang) => {
            const selected = lang.lang_code === current;
            return (
              <li key={lang.lang_code} role="option" aria-selected={selected}>
                <button
                  type="button"
                  onClick={() => changeLanguage(lang.lang_code)}
                  className="w-full flex items-center justify-between gap-2 px-4 py-2 text-sm text-foreground hover:bg-secondary transition-colors"
                >
                  <span className="truncate">
                    {lang.name.charAt(0).toUpperCase() + lang.name.slice(1)}
                    {lang.default_language === "Yes" && (
                      <span className="ml-1 text-xs text-muted-foreground">
                        (Default)
                      </span>
                    )}
                  </span>
                  {selected && <Check className="w-4 h-4 text-primary shrink-0" />}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}