const express = require("express");
const router = express.Router();
const prisma = require("../prisma");
const { requireAdminAuth } = require("../middleware/adminAuth");

const SUPPORTED_LANGUAGES = ["en", "ta", "hi", "ml", "te", "kn", "gu", "mr"];

// Public: app fetches this on startup / language change (no login exists yet at that point)
router.get("/api/mobileapp/translations", async (req, res) => {
  try {
    const language = (req.query.language || "en").toLowerCase();
    if (!SUPPORTED_LANGUAGES.includes(language)) {
      return res.status(400).json({ message: "Unsupported language code" });
    }

    const rows = await prisma.amigoAppTranslation.findMany({
      select: { key: true, en: true, [language]: true },
    });

    const translations = {};
    rows.forEach((row) => {
      translations[row.key] = row[language] || row.en || "";
    });

    res.json({ language, updatedAt: new Date().toISOString(), translations });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Server error" });
  }
});

// Admin only: view every language side by side
router.get("/api/mobileapp/translations/all", requireAdminAuth, async (req, res) => {
  try {
    const rows = await prisma.amigoAppTranslation.findMany({ orderBy: { key: "asc" } });
    res.json({ translations: rows });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Server error" });
  }
});

// Admin only: create/update a single key across one or more languages
// body: { key: "welcome_title", en: "Welcome...", ta: "..." }
router.post("/api/mobileapp/translations", requireAdminAuth, async (req, res) => {
  try {
    const { key, ...langValues } = req.body;
    if (!key) return res.status(400).json({ message: "key is required" });

    const data = {};
    for (const lang of SUPPORTED_LANGUAGES) {
      if (langValues[lang] !== undefined) data[lang] = String(langValues[lang]);
    }
    if (Object.keys(data).length === 0) {
      return res.status(400).json({ message: "At least one language value is required" });
    }

    const row = await prisma.amigoAppTranslation.upsert({
      where: { key },
      update: data,
      create: { key, ...data },
    });

    res.json({ message: "Translation saved", translation: row });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Server error" });
  }
});

// Admin only: create/update many keys at once
// body: { rows: [ { key, en, ta, hi, ... }, ... ] }
router.post("/api/mobileapp/translations/bulk", requireAdminAuth, async (req, res) => {
  try {
    const { rows } = req.body;
    if (!Array.isArray(rows) || rows.length === 0) {
      return res.status(400).json({ message: "rows array is required" });
    }

    const ops = rows.map(({ key, ...langValues }) => {
      const data = {};
      for (const lang of SUPPORTED_LANGUAGES) {
        if (langValues[lang] !== undefined) data[lang] = String(langValues[lang]);
      }
      return prisma.amigoAppTranslation.upsert({
        where: { key },
        update: data,
        create: { key, ...data },
      });
    });

    await prisma.$transaction(ops);
    res.json({ message: "Translations saved", count: ops.length });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Server error" });
  }
});

module.exports = router;
