/*
==========================================================
 utils/homeHelpers.js
 Shared helpers for the home routes.

 If your /app-home-page file already defines normalizeLang, L and
 NOT_WISHLIST, move YOUR versions here instead of using these, so both
 home routes behave the same. These are working defaults.
==========================================================
*/

// Languages the app supports. Edit this list to match your app.
const SUPPORTED_LANGS = ["en", "ta", "hi", "te", "ml", "kn"];
const DEFAULT_LANG = "en";

/**
 * Turns anything into a supported language code.
 *   "ta"                       -> "ta"
 *   "ta-IN"                    -> "ta"
 *   "ta-IN,ta;q=0.9,en;q=0.8"  -> "ta"   (Accept-Language header)
 *   "fr" / "" / undefined      -> "en"
 */
function normalizeLang(value) {
  if (!value) return DEFAULT_LANG;

  const candidates = String(value)
    .split(",")
    .map((part) => part.split(";")[0].trim().toLowerCase())
    .filter(Boolean);

  for (const c of candidates) {
    const base = c.split("-")[0].split("_")[0];
    if (SUPPORTED_LANGS.includes(base)) return base;
  }
  return DEFAULT_LANG;
}
const tOr = (key, lang, fallback) => fallback;
/**
 * Picks the text for a language from a value that can be:
 *   "Plain text"                      -> returned as is
 *   { en: "Rings", ta: "மோதிரங்கள்" } -> the language, then English, then the first filled value
 *   '{"en":"Rings","ta":"..."}'       -> a JSON string of the object above
 *   null / undefined                  -> ""
 */
function L(value, language = DEFAULT_LANG) {
  if (value === undefined || value === null) return "";

  let v = value;

  if (typeof v === "string") {
    const trimmed = v.trim();
    if (trimmed.startsWith("{") && trimmed.endsWith("}")) {
      try {
        v = JSON.parse(trimmed);
      } catch {
        return v;
      }
    } else {
      return v;
    }
  }

  if (typeof v === "number" || typeof v === "boolean") return String(v);

  if (typeof v === "object") {
    const picked =
      v[language] ||
      v[DEFAULT_LANG] ||
      Object.values(v).find((x) => typeof x === "string" && x.trim());
    return picked ? String(picked) : "";
  }

  return "";
}

/**
 * Prisma where-fragment for cart_count: cart rows that are NOT wishlist rows.
 * Wishlist rows are the ones with cartType "2" (the same value the wishlist
 * count uses). Rows with no cartType count as cart items.
 * Used like:  where: { userId, ...NOT_WISHLIST }
 */
const NOT_WISHLIST = {
  OR: [{ cartType: null }, { cartType: { not: "2" } }],
};

module.exports = { SUPPORTED_LANGS,tOr, DEFAULT_LANG, normalizeLang, L, NOT_WISHLIST };