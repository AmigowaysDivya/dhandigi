const express = require('express')
const prisma = require('../prisma')
const router = express.Router()
const translate = require('@iamtraction/google-translate')
const { requireAdminAuth } = require("../middleware/adminAuth");
const { upload, getImageUrl } = require("../middleware/upload");
// In-memory cache
let cachedLanguages = []
let lastFetchedAt = null

function normalizeLang(lang) {
  const lower = lang.toLowerCase().trim()
  return {
    name: lang.charAt(0).toUpperCase() + lang.slice(1).toLowerCase(),
    lang_code: lower.slice(0, 2),  // "english" → "en", "tamil" → "ta"
  }
}
const path = require("path");
const fs = require("fs");
async function fetchLanguagesFromAPI() {
  const url = 'https://dhanbill.dhandigigold.com/api/?url=get-general-settings'
  const body = JSON.stringify({})

  let response = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Accept': 'application/json',
    },
    body,
    redirect: 'manual',
  })

  if (response.status >= 300 && response.status < 400) {
    const location = response.headers.get('location')
    if (!location) throw new Error('Redirected without location')

    response = await fetch(new URL(location, url).toString(), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Accept': 'application/json',
      },
      body,
    })
  }

  const json = await response.json()
  const settings = json?.data

  if (!settings) throw new Error('Settings not available')

  const preferenceLanguages = settings?.preferenceLanguages
  const defaultLanguage = settings?.defaultLanguage || ''

  if (!Array.isArray(preferenceLanguages) || preferenceLanguages.length === 0) {
    throw new Error('Languages not available')
  }

  return preferenceLanguages.map((lang) => {
    const { name, lang_code } = normalizeLang(lang)
    return {
      name,
      lang_code,
      default_language: lang.toLowerCase() === defaultLanguage.toLowerCase() ? 'Yes' : 'No',
      status: 'Active',
    }
  })
}

async function syncLanguages() {
  try {
    const languages = await fetchLanguagesFromAPI()

    const incoming = JSON.stringify(languages)
    const existing = JSON.stringify(cachedLanguages)

    if (incoming !== existing) {
      cachedLanguages = languages
      lastFetchedAt = new Date()
      console.log('[LANG SYNC] Cache updated at', lastFetchedAt.toISOString())
    } else {
      console.log('[LANG SYNC] No changes detected')
    }
  } catch (err) {
    console.error('[LANG SYNC] Failed:', err.message)
    // Keep old cache on error — don't wipe it
  }
}

// Run once on startup, then every 10 minutes
syncLanguages()
setInterval(syncLanguages, 10 * 60 * 1000)

const LANGUAGE_TEXTS = {
  en: {
    tittle: 'Choose the app language you prefer',
    subtitle: 'You can change the language later in settings',
    button_text: 'Continue',
  },
  ta: {
    tittle: 'நீங்கள் விரும்பும் ஆப் மொழியைத் தேர்ந்தெடுக்கவும்',
    subtitle: 'அமைப்புகளில் பின்னர் மொழியை மாற்றலாம்',
    button_text: 'தொடரவும்',
  },
  hi: {
    tittle: 'अपनी पसंदीदा ऐप भाषा चुनें',
    subtitle: 'आप बाद में सेटिंग्स में भाषा बदल सकते हैं',
    button_text: 'जारी रखें',
  },
  te: {
    tittle: 'మీకు నచ్చిన యాప్ భాషను ఎంచుకోండి',
    subtitle: 'మీరు తర్వాత సెట్టింగ్స్‌లో భాషను మార్చుకోవచ్చు',
    button_text: 'కొనసాగించండి',
  },
  kn: {
    tittle: 'ನಿಮ್ಮ ಆದ್ಯತೆಯ ಆ್ಯಪ್ ಭಾಷೆಯನ್ನು ಆರಿಸಿ',
    subtitle: 'ನೀವು ನಂತರ ಸೆಟ್ಟಿಂಗ್‌ಗಳಲ್ಲಿ ಭಾಷೆಯನ್ನು ಬದಲಾಯಿಸಬಹುದು',
    button_text: 'ಮುಂದುವರಿಸಿ',
  },
  ml: {
    tittle: 'നിങ്ങൾ ഇഷ്ടപ്പെടുന്ന ആപ്പ് ഭാഷ തിരഞ്ഞെടുക്കുക',
    subtitle: 'ഭാഷ പിന്നീട് സെറ്റിംഗ്സിൽ മാറ്റാവുന്നതാണ്',
    button_text: 'തുടരുക',
  },
  bn: {
    tittle: 'আপনার পছন্দের অ্যাপ ভাষা বেছে নিন',
    subtitle: 'আপনি পরে সেটিংসে ভাষা পরিবর্তন করতে পারবেন',
    button_text: 'চালিয়ে যান',
  },
  mr: {
    tittle: 'तुमची पसंतीची ॲप भाषा निवडा',
    subtitle: 'तुम्ही नंतर सेटिंग्जमध्ये भाषा बदलू शकता',
    button_text: 'सुरू ठेवा',
  },
  gu: {
    tittle: 'તમારી પસંદગીની એપ ભાષા પસંદ કરો',
    subtitle: 'તમે પછીથી સેટિંગ્સમાં ભાષા બદલી શકો છો',
    button_text: 'ચાલુ રાખો',
  },
}

// Source API sends non-standard codes for some languages
const CODE_ALIASES = { ka: 'kn', ma: 'ml' }

router.post('/app-languages-list', async (req, res) => {
  try {
    if (!cachedLanguages || cachedLanguages.length === 0) {
      cachedLanguages = await fetchLanguagesFromAPI()
      lastFetchedAt = new Date()
    }

    const data = cachedLanguages
      .filter((lang) => lang.status === 'Active')
      .map((lang) => {
        const texts =
          LANGUAGE_TEXTS[lang.lang_code] ||
          LANGUAGE_TEXTS[CODE_ALIASES[lang.lang_code]] ||
          LANGUAGE_TEXTS.en

        return {
          ...lang,
          tittle: texts.tittle,
          subtitle: texts.subtitle,
          button_text: texts.button_text,
        }
      })

    return res.json({
      data,
      last_synced: lastFetchedAt,
      maintenance: false,
    })
  } catch (err) {
    console.error('LANGUAGES ERROR:', err)
    return res.status(500).json({
      message: 'Failed to fetch languages',
      error: err.message,
      maintenance: false,
    })
  }
})


const NO_TRANSLATE_VALUES = new Set([
  'Sona Dhan',
  'join_chit_title',
  'facebook', 'twitter', 'instagram', 'linkedin',
  'youtube', 'pinterest', 'snapchat', 'tiktok',
  'whatsapp',
])

// ─── In-memory translation cache  { lang_code → { data, cached_at } } ───────


// ─── Anthropic client ─────────────────────────────────────────────────────────

// ─── Language code → full name map for better prompting ──────────────────────
const LANG_NAMES = {
  hi: 'Hindi',
  ar: 'Arabic',
  ta: 'Tamil',
  te: 'Telugu',
  kn: 'Kannada',
  ml: 'Malayalam',
  mr: 'Marathi',
  bn: 'Bengali',
  gu: 'Gujarati',
  pa: 'Punjabi',
  ur: 'Urdu',
  fr: 'French',
  de: 'German',
  es: 'Spanish',
  zh: 'Chinese (Simplified)',
  ja: 'Japanese',
  ko: 'Korean',
}

// ─── Split a large object into chunks of N keys ──────────────────────────────
function chunkObject(obj, size = 80) {
  const keys = Object.keys(obj)
  const chunks = []
  for (let i = 0; i < keys.length; i += size) {
    const slice = {}
    keys.slice(i, i + size).forEach(k => { slice[k] = obj[k] })
    chunks.push(slice)
  }
  return chunks
}

async function translateChunk(chunk, targetLang) {
  const keys = Object.keys(chunk)
  const values = Object.values(chunk)

  try {
    const result = await translate(values.join('\n'), { to: targetLang })
    const translatedLines = result.text.split('\n')

    const translated = {}
    keys.forEach((key, i) => {
      translated[key] = translatedLines[i]?.trim() || values[i]
    })
    return translated
  } catch (err) {
    console.error(`Chunk failed:`, err.message)
    // fallback to English
    const fallback = {}
    keys.forEach((key, i) => { fallback[key] = values[i] })
    return fallback
  }
}

async function translateContent(langCode) {
  const toTranslate = {}
  const fixed = {}

  for (const [k, v] of Object.entries(ENGLISH_CONTENT)) {
    if (NO_TRANSLATE_VALUES.has(k)) {
      fixed[k] = v
    } else {
      toTranslate[k] = v
    }
  }

  const chunks = chunkObject(toTranslate, 50)
  const translated = {}

  for (let i = 0; i < chunks.length; i++) {
    console.log(`[LANG] Translating chunk ${i + 1}/${chunks.length}...`)
    const result = await translateChunk(chunks[i], langCode)
    Object.assign(translated, result)

    // 2 second delay between chunks
    if (i < chunks.length - 1) {
      await new Promise(r => setTimeout(r, 2000))
    }
  }

  return { ...translated, ...fixed }
}


// ── Cache (in-memory, resets on server restart) ──────────────
const translationCache = new Map();

// ── Load English base from your existing JSON file ───────────
const ENGLISH_CONTENT = JSON.parse(
  fs.readFileSync(
    path.join(__dirname, "../lang/translation/en.json"),
    "utf-8",
  ),
);

// ── Supported languages ──────────────────────────────────────
const SUPPORTED_LANGS = ["en", "ta", "hi", "ma", "ka", "te", "ar"];

// ── Load from static JSON file (ta, hi, ml, kn, te, ar) ──────
function loadStaticTranslation(code) {
  const filePath = path.join(
    __dirname,
    "../lang/translation",
    `${code}.json`,
  );
  try {
    return JSON.parse(fs.readFileSync(filePath, "utf-8"));
  } catch {
    return null;
  }
}

// ── Merge: static file fills known keys,
//    any key missing in static falls back to English ──────────
function mergeWithEnglish(translated) {
  const merged = { ...ENGLISH_CONTENT };
  for (const key of Object.keys(ENGLISH_CONTENT)) {
    if (translated[key] !== undefined && translated[key] !== "") {
      merged[key] = translated[key];
    }
    // else keep English fallback
  }
  return merged;
}

// ── translateContent: static file only (no AI needed) ────────
async function translateContent(code) {
  // 1. Check if we have a static file for this language
  if (SUPPORTED_LANGS.includes(code)) {
    const staticData = loadStaticTranslation(code);
    if (staticData) {
      return mergeWithEnglish(staticData);
    }
  }

  // 2. Unsupported language → return English
  console.warn(`[LANG] No translation file for "${code}", returning English`);
  return ENGLISH_CONTENT;
}

router.post("/app-language-content", async (req, res) => {
  try {
    const { lang } = req.body || {};

    const code =
      typeof lang === "string" && lang.trim()
        ? lang.toLowerCase().trim()
        : "en";

    // English → return immediately
    if (code === "en") {
      return res.status(200).json({
        text: "Language content fetched successfully",
        lang: "en",
        source: "base",
        cached_at: null,
        data: ENGLISH_CONTENT,
      });
    }

    // Cache hit
    if (translationCache.has(code)) {
      const cached = translationCache.get(code);
      return res.status(200).json({
        text: "Language content fetched successfully",
        lang: code,
        source: "cache",
        cached_at: cached.cached_at,
        data: cached.data,
      });
    }

    // Fresh load
    console.log(`[LANG] Loading translation for ${code}...`);
    const startMs = Date.now();
    const data = await translateContent(code);
    console.log(`[LANG] Done in ${Date.now() - startMs}ms`);

    const cached_at = new Date().toISOString();
    translationCache.set(code, { data, cached_at });

    return res.status(200).json({
      text: "Language content fetched successfully",
      lang: code,
      source: "translated",
      cached_at,
      data,
    });
  } catch (err) {
    console.error("[LANG CONTENT ERROR]", err);
    return res.status(500).json({
      message: "Failed to fetch language content",
      error: err.message,
    });
  }
})
// ─── List cached languages ────────────────────────────────────────────────────
// GET /app-language-content/cached
router.get('/app-language-content/cached', (req, res) => {
  const list = []
  for (const [code, val] of translationCache.entries()) {
    list.push({ lang_code: code, cached_at: val.cached_at })
  }
  res.json({ cached_languages: list })
})

// router.post('/app-welcome', async (req, res) => {
//   try {
//     const { lang } = req.body || {};

//     return res.status(200).json({
//       text: "Success",
//       message: "Welcome Page fetched successfully",
//       data: {
//         welcome_data: [
//           {
//             title: "Welcome to Paari Sivan Jewellers!",
//             subtitle: "Save Smart, Shine Forever!",
//             image:
//               "https://www.paarisivanjewellers.com/assets/images/app/welcome01.png?v=1787062268"
//           },
//           {
//             title: "Start your Gold & Silver savings from 500",
//             subtitle: "Small Savings, Big Treasures!",
//             image:
//               "https://www.paarisivanjewellers.com/assets/images/app/welcome02.png?v=1787062268"
//           },
//           {
//             title: "Automate your Gold & Silver Savings",
//             subtitle: "Invest Smart, Grow Effortlessy!",
//             image:
//               "https://www.paarisivanjewellers.com/assets/images/app/welcome03.png?v=1787062268"
//           }
//         ],

//         lang_data: {
//           skip: "Skip",
//           next: "Next",
//           get_started: "Get Started"
//         }
//       }
//     });

//   } catch (error) {
//     console.error("Welcome Page API Error:", error);

//     return res.status(500).json({
//       text: "Error",
//       message: "Failed to fetch Welcome Page",
//       data: {}
//     });
//   }
// });




const MAX_WELCOME_SCREENS = 20;

const detectMediaType = (file) =>
  file && String(file.mimetype || "").startsWith("video/") ? "video" : "image";

const formatWelcomeApp = (item) => ({
  id: item.id,
  title: item.title,
  subtitle: item.subTitle,
  type: item.mediaType || "image",
  image: getImageUrl(item.image),
  sortOrder: item.sortOrder,
});

router.post('/app-welcome', async (req, res) => {
  try {
    const response = await prisma.amigoAppWelcome.findMany({
      orderBy: [{ sortOrder: "asc" }, { id: "asc" }],
      take: MAX_WELCOME_SCREENS,
    });

    const welcomeData = response.map(formatWelcomeApp);

    // "sliders" when there are multiple screens, else the single item's media type
    const welcomeType =
      welcomeData.length > 1 ? "sliders" : welcomeData[0]?.type ?? "image";

    const videoUrls =
      welcomeType === "sliders"
        ? welcomeData
          .filter((w) => w.image)
          .map((w) => ({
            media: {
              url: w.image,
              type: w.type, // "video" or "image"
            },
          }))
        : [];

    return res.status(200).json({
      text: "Success",
      message: "Welcome Page fetched successfully",
      data: {
        welcome_type: welcomeType,
        type: welcomeType,
        video_urls: videoUrls,
        welcome_data: welcomeData,
        lang_data: { skip: "Skip", next: "Next", get_started: "Get Started" },
      },
      maintenance: false,
    });
  } catch (error) {
    console.error("Welcome Page API Error:", error);
    return res.status(500).json({ text: "Error", message: error.message, data: {} });
  }
});

router.post("/app-welcome-list", requireAdminAuth, async (req, res) => {
  try {
    const {
      page = 1,
      limit = 10,
      search = "",
      fromDate = null,
      toDate = null,
      sortField = "",
      sortOrder = "",
    } = req.body;

    // ----------------------------------------
    // Pagination
    // ----------------------------------------

    const cleanPage = Math.max(Number(page) || 1, 1);
    const cleanLimit = Math.max(Number(limit) || 10, 1);

    const skip = (cleanPage - 1) * cleanLimit;

    // ----------------------------------------
    // Where condition
    // ----------------------------------------

    const where = {};

    // ----------------------------------------
    // Search
    // ----------------------------------------

    if (search && search.trim()) {
      where.OR = [
        {
          title: {
            contains: search.trim(),
            mode: "insensitive",
          },
        },
        {
          subTitle: {
            contains: search.trim(),
            mode: "insensitive",
          },
        },
      ];
    }

    // ----------------------------------------
    // Date filter
    // ----------------------------------------

    if (fromDate || toDate) {
      where.createdAt = {};

      if (fromDate) {
        where.createdAt.gte = new Date(fromDate);
      }

      if (toDate) {
        const endDate = new Date(toDate);

        // Include the entire selected date
        endDate.setHours(23, 59, 59, 999);

        where.createdAt.lte = endDate;
      }
    }

    // ----------------------------------------
    // Sorting
    // ----------------------------------------

    const allowedSortFields = [
      "id",
      "title",
      "subTitle",
      "sortOrder",
      "createdAt",
      "updatedAt",
    ];

    let orderBy = [
      {
        sortOrder: "asc",
      },
      {
        id: "asc",
      },
    ];

    if (
      sortField &&
      allowedSortFields.includes(sortField) &&
      ["asc", "desc"].includes(sortOrder)
    ) {
      orderBy = [
        {
          [sortField]: sortOrder,
        },
      ];
    }

    // ----------------------------------------
    // Total count
    // ----------------------------------------

    const totalCount =
      await prisma.amigoAppWelcome.count({
        where,
      });

    // ----------------------------------------
    // Fetch data
    // ----------------------------------------

    const welcomeScreens =
      await prisma.amigoAppWelcome.findMany({
        where,
        skip,
        take: cleanLimit,
        orderBy,
      });

    // ----------------------------------------
    // Format response
    // ----------------------------------------

    const data = welcomeScreens.map((item) => ({
      id: item.id,
      title: item.title,
      subTitle: item.subTitle,
      type: item.mediaType || "image",
      url: getImageUrl(item.image),
      image: getImageUrl(item.image),
      sortOrder: item.sortOrder,
      createdAt: item.createdAt,
      updatedAt: item.updatedAt,
    }));

    // ----------------------------------------
    // Pagination
    // ----------------------------------------

    const totalPages =
      Math.ceil(totalCount / cleanLimit);

    return res.status(200).json({
      success: true,
      message:
        "Welcome screen list fetched successfully",

      data,

      pagination: {
        page: cleanPage,
        limit: cleanLimit,
        totalCount,
        totalPages,
      },
    });

  } catch (err) {
    console.error(
      "Welcome screen list error:",
      err
    );

    return res.status(500).json({
      success: false,
      message:
        "Failed to fetch welcome screen list",
    });
  }
});


// router.post("/app-welcome-save", requireAdminAuth, upload.single("image"), async (req, res) => {
//   try {
//     const { id, title, subTitle, sortOrder } = req.body;

//     // if (!title || !String(title).trim()) {
//     //   return res.status(400).json({ success: false, message: "Title is required" });
//     // }

//     let cleanSortOrder = null;
//     if (sortOrder !== undefined && sortOrder !== null && sortOrder !== "") {
//       cleanSortOrder = Number(sortOrder);
//       if (!Number.isInteger(cleanSortOrder)) {
//         return res.status(400).json({ success: false, message: "Sort order must be a valid integer" });
//       }
//     }

//     // ---------- UPDATE ----------
//     if (id) {
//       const cleanId = Number(id);
//       if (isNaN(cleanId)) {
//         return res.status(400).json({ success: false, message: "Invalid welcome screen ID" });
//       }

//       const existing = await prisma.amigoAppWelcome.findUnique({ where: { id: cleanId } });
//       if (!existing) {
//         return res.status(404).json({ success: false, message: "Welcome screen not found" });
//       }

//       const updateData = {
//         title: String(title).trim(),
//         subTitle: subTitle !== undefined ? subTitle : existing.subTitle,
//         sortOrder: cleanSortOrder !== null ? cleanSortOrder : existing.sortOrder,
//       };

//       if (req.file) {
//         updateData.image = req.file.filename;
//         updateData.mediaType = detectMediaType(req.file);

//         // remove the old file so uploads don't pile up
//         if (existing.image) {
//           const oldPath = path.join(__dirname, "../uploads", existing.image);
//           fs.promises.unlink(oldPath).catch(() => {});
//         }
//       }

//       const updated = await prisma.amigoAppWelcome.update({
//         where: { id: cleanId },
//         data: updateData,
//       });

//       return res.status(200).json({
//         success: true,
//         message: "Welcome screen updated successfully",
//         data: { ...formatWelcomeApp(updated), createdAt: updated.createdAt, updatedAt: updated.updatedAt },
//       });
//     }

//     // ---------- CREATE ----------
//     const count = await prisma.amigoAppWelcome.count();
//     if (count >= MAX_WELCOME_SCREENS) {
//       return res.status(400).json({
//         success: false,
//         message: `You can add a maximum of ${MAX_WELCOME_SCREENS} welcome screens`,
//       });
//     }

//     if (!req.file) {
//       return res.status(400).json({ success: false, message: "Image or video is required" });
//     }

//     const created = await prisma.amigoAppWelcome.create({
//       data: {
//         title: String(title).trim(),
//         subTitle: subTitle || null,
//         image: req.file.filename,
//         mediaType: detectMediaType(req.file),
//         sortOrder: cleanSortOrder,
//       },
//     });

//     return res.status(201).json({
//       success: true,
//       message: "Welcome screen created successfully",
//       data: { ...formatWelcomeApp(created), createdAt: created.createdAt, updatedAt: created.updatedAt },
//     });
//   } catch (err) {
//     console.error("Welcome screen create/update error:", err);
//     return res.status(500).json({ success: false, message: err.message });
//   }
// });


const ALLOWED_MEDIA_TYPES = ["image", "sliders"];

// "  hello " -> "hello", "" / "   " / undefined -> null
const cleanText = (value) => {
  if (value === undefined || value === null) return null;
  const trimmed = String(value).trim();
  return trimmed === "" ? null : trimmed;
};

router.post("/app-welcome-save", requireAdminAuth, upload.single("image"), async (req, res) => {
  try {
    const { id, title, subTitle, sortOrder, mediaType } = req.body;

    // ---------- SORT ORDER (optional) ----------
    let cleanSortOrder = null;
    if (sortOrder !== undefined && sortOrder !== null && sortOrder !== "") {
      cleanSortOrder = Number(sortOrder);
      if (!Number.isInteger(cleanSortOrder)) {
        return res.status(400).json({ success: false, message: "Sort order must be a valid integer" });
      }
    }

    // ---------- MEDIA TYPE (optional) ----------
    let cleanMediaType = null;
    if (mediaType !== undefined && mediaType !== null && mediaType !== "") {
      cleanMediaType = String(mediaType).trim().toLowerCase();
      if (!ALLOWED_MEDIA_TYPES.includes(cleanMediaType)) {
        return res.status(400).json({
          success: false,
          message: `Media type must be one of: ${ALLOWED_MEDIA_TYPES.join(", ")}`,
        });
      }
    }

    // ---------- UPDATE ----------
    if (id) {
      const cleanId = Number(id);
      if (isNaN(cleanId)) {
        return res.status(400).json({ success: false, message: "Invalid welcome screen ID" });
      }

      const existing = await prisma.amigoAppWelcome.findUnique({ where: { id: cleanId } });
      if (!existing) {
        return res.status(404).json({ success: false, message: "Welcome screen not found" });
      }

      const updateData = {
        // undefined = not sent (keep old value), "" = user cleared it (save null)
        title: title !== undefined ? cleanText(title) : existing.title,
        subTitle: subTitle !== undefined ? cleanText(subTitle) : existing.subTitle,
        sortOrder: cleanSortOrder !== null ? cleanSortOrder : existing.sortOrder,
        // dropdown value wins, then file detection, then keep the old value
        mediaType:
          cleanMediaType ||
          (req.file ? detectMediaType(req.file) : existing.mediaType),
      };

      if (req.file) {
        updateData.image = req.file.filename;

        // remove the old file so uploads don't pile up
        if (existing.image) {
          const oldPath = path.join(__dirname, "../uploads", existing.image);
          fs.promises.unlink(oldPath).catch(() => { });
        }
      }

      const updated = await prisma.amigoAppWelcome.update({
        where: { id: cleanId },
        data: updateData,
      });

      return res.status(200).json({
        success: true,
        message: "Welcome screen updated successfully",
        data: { ...formatWelcomeApp(updated), createdAt: updated.createdAt, updatedAt: updated.updatedAt },
      });
    }

    // ---------- CREATE ----------
    const count = await prisma.amigoAppWelcome.count();
    if (count >= MAX_WELCOME_SCREENS) {
      return res.status(400).json({
        success: false,
        message: `You can add a maximum of ${MAX_WELCOME_SCREENS} welcome screens`,
      });
    }

    const created = await prisma.amigoAppWelcome.create({
      data: {
        title: cleanText(title),
        subTitle: cleanText(subTitle),
        image: req.file ? req.file.filename : null,
        mediaType:
          cleanMediaType ||
          (req.file ? detectMediaType(req.file) : "image"),
        sortOrder: cleanSortOrder,
      },
    });

    return res.status(201).json({
      success: true,
      message: "Welcome screen created successfully",
      data: { ...formatWelcomeApp(created), createdAt: created.createdAt, updatedAt: created.updatedAt },
    });
  } catch (err) {
    console.error("Welcome screen create/update error:", err);
    return res.status(500).json({ success: false, message: err.message });
  }
});

router.post("/app-welcome-delete", requireAdminAuth, async (req, res) => {
  try {
    const { id } = req.body;

    // ----------------------------------------
    // Validate ID
    // ----------------------------------------

    if (!id) {
      return res.status(400).json({
        success: false,
        message: "Welcome screen ID is required",
      });
    }

    const cleanId = Number(id);

    if (isNaN(cleanId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid welcome screen ID",
      });
    }

    // ----------------------------------------
    // Find existing record
    // ----------------------------------------

    const existingWelcome =
      await prisma.amigoAppWelcome.findUnique({
        where: {
          id: cleanId,
        },
      });

    if (!existingWelcome) {
      return res.status(404).json({
        success: false,
        message: "Welcome screen not found",
      });
    }

    // ----------------------------------------
    // Delete database record
    // ----------------------------------------

    const deletedWelcome =
      await prisma.amigoAppWelcome.delete({
        where: {
          id: cleanId,
        },
      });

    // ----------------------------------------
    // Delete physical image
    // ----------------------------------------

    if (deletedWelcome.image) {
      const fs = require("fs");
      const path = require("path");

      const imagePath = path.join(
        __dirname,
        "../uploads",
        deletedWelcome.image
      );

      if (fs.existsSync(imagePath)) {
        fs.unlinkSync(imagePath);
      }
    }

    return res.status(200).json({
      success: true,
      message: "Welcome screen deleted successfully",
    });
  } catch (err) {
    console.error(
      "Welcome screen delete error:",
      err
    );

    return res.status(500).json({
      success: false,
      message: "Failed to delete welcome screen",
    });
  }
}
);


module.exports = router