import { ISO3_TO_ISO2 } from "./iso3-to-iso2";
import { ar } from "./locales/ar";
import { de } from "./locales/de";
import { en } from "./locales/en";
import { es } from "./locales/es";
import { fr } from "./locales/fr";
import { pt } from "./locales/pt";
import { tr } from "./locales/tr";
import { LOCALES, type LocaleMeta, type Messages, type SupportedLocale } from "./types";

export { LOCALES, type LocaleMeta, type Messages, type SupportedLocale };

const STORAGE_KEY = "biruni.lang";

const DICTIONARIES: Readonly<Record<SupportedLocale, Messages>> = {
  en,
  de,
  fr,
  es,
  ar,
  pt,
  tr,
};

function findMeta(code: SupportedLocale): LocaleMeta {
  const found = LOCALES.find((entry) => entry.code === code);
  if (!found) throw new Error(`Missing LocaleMeta for ${code}`);
  return found;
}

const META_BY_LOCALE: Readonly<Record<SupportedLocale, LocaleMeta>> = {
  en: findMeta("en"),
  de: findMeta("de"),
  fr: findMeta("fr"),
  es: findMeta("es"),
  ar: findMeta("ar"),
  pt: findMeta("pt"),
  tr: findMeta("tr"),
};

export function normalizeLocale(raw: string | null | undefined): SupportedLocale | null {
  if (!raw) return null;
  const base = raw.trim().toLowerCase().split(/[-_]/)[0] ?? "";
  for (const entry of LOCALES) {
    if (entry.code === base) return entry.code;
  }
  return null;
}

function detectInitialLocale(): SupportedLocale {
  if (typeof window === "undefined") return "en";

  const urlLang = normalizeLocale(new URLSearchParams(window.location.search).get("lang"));
  if (urlLang) return urlLang;

  try {
    const saved = normalizeLocale(window.localStorage.getItem(STORAGE_KEY));
    if (saved) return saved;
  } catch {
    // Ignore storage access errors in private browsing contexts
  }

  const browserLangs =
    Array.isArray(navigator.languages) && navigator.languages.length > 0
      ? navigator.languages
      : [navigator.language];
  for (const candidate of browserLangs) {
    const match = normalizeLocale(candidate);
    if (match) return match;
  }

  return "en";
}

function applyDocumentLocale(meta: LocaleMeta, messages: Messages): void {
  if (typeof document === "undefined") return;
  document.documentElement.lang = meta.code;
  document.documentElement.dir = meta.dir;
  document.title = messages.app.pageTitle;
}

const displayNamesCache = new Map<SupportedLocale, Intl.DisplayNames | null>();

function getRegionDisplayNames(locale: SupportedLocale): Intl.DisplayNames | null {
  if (displayNamesCache.has(locale)) {
    return displayNamesCache.get(locale) ?? null;
  }
  if (typeof Intl === "undefined" || typeof Intl.DisplayNames === "undefined") {
    displayNamesCache.set(locale, null);
    return null;
  }
  try {
    const instance = new Intl.DisplayNames([locale], { type: "region" });
    displayNamesCache.set(locale, instance);
    return instance;
  } catch {
    displayNamesCache.set(locale, null);
    return null;
  }
}

const initialLocale: SupportedLocale = detectInitialLocale();
let currentLocale = $state<SupportedLocale>(initialLocale);

const activeMeta = $derived<LocaleMeta>(META_BY_LOCALE[currentLocale]);

const activeMessages = $derived<Messages>(DICTIONARIES[currentLocale]);

// Sync initial document metadata immediately on module load in browser
if (typeof document !== "undefined") {
  applyDocumentLocale(META_BY_LOCALE[initialLocale], DICTIONARIES[initialLocale]);
}

export const i18n = {
  get locale(): SupportedLocale {
    return currentLocale;
  },
  get meta(): LocaleMeta {
    return activeMeta;
  },
  get m(): Messages {
    return activeMessages;
  },
  get locales(): readonly LocaleMeta[] {
    return LOCALES;
  },
  setLocale(next: SupportedLocale, persist = true): void {
    currentLocale = next;
    applyDocumentLocale(META_BY_LOCALE[next], DICTIONARIES[next]);
    if (persist && typeof window !== "undefined") {
      try {
        window.localStorage.setItem(STORAGE_KEY, next);
      } catch {
        // Non-fatal
      }
    }
  },
  syncFromSearch(search: string): void {
    const fromUrl = normalizeLocale(new URLSearchParams(search).get("lang"));
    if (fromUrl && fromUrl !== currentLocale) {
      this.setLocale(fromUrl, false);
    }
  },
  countryName(iso3: string, fallbackEnglish: string): string {
    const iso2 = ISO3_TO_ISO2[iso3.toUpperCase()];
    if (!iso2) return fallbackEnglish;
    const dn = getRegionDisplayNames(currentLocale);
    if (!dn) return fallbackEnglish;
    try {
      const translated = dn.of(iso2);
      if (translated && translated !== iso2) {
        return translated;
      }
    } catch {
      // Fallback
    }
    return fallbackEnglish;
  },
  regionName(region: string): string {
    return activeMessages.regions[region] ?? region;
  },
  governmentForm(raw: string | null | undefined): string {
    const trimmed = raw?.trim() ?? "";
    if (!trimmed) return activeMessages.policy.systemFallback;
    return activeMessages.governmentForms[trimmed.toLowerCase()] ?? trimmed;
  },
  indicatorLabel(indicatorId: string, fallbackLabel: string): string {
    return activeMessages.indicators[indicatorId] ?? fallbackLabel;
  },
  indicatorUnit(unit: string): string {
    return activeMessages.units[unit] ?? unit;
  },
  presetTitle(presetId: string): string {
    return (
      activeMessages.presets[presetId] ??
      presetId
        .split("_")
        .map((part) => (part.length > 0 ? part.charAt(0).toUpperCase() + part.slice(1) : part))
        .join(" ")
    );
  },
  formatNumber(value: number, maxFractionDigits = 2): string {
    return value.toLocaleString(activeMeta.intlLocale, {
      maximumFractionDigits: maxFractionDigits,
    });
  },
};
