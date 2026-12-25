const express = require("express");
const router = express.Router();

const path = require("path");
const fs = require("fs");

const prisma = require("../prisma"); // same shared client your other routes use
const { requireAdminAuth } = require("../middleware/adminAuth");
const { uploadFile } = require("../middleware/upload");

// =====================================================
// CONSTANTS + HELPERS
// =====================================================

const POPUP_TYPES = ["GENERAL", "CONTEST", "WELCOME"];
const PLACEMENTS = ["SPIN_HOME", "SAVINGS_ELIGIBLE", "PAYMENT_SUCCESS"]; // contest popups only
const APP_PLACEMENTS = [...PLACEMENTS, "WELCOME"]; // what the app may request
const TEN_MIN = 10 * 60 * 1000;

const getPopupImageUrl = (filename) => {
  if (!filename) return null;
  if (String(filename).startsWith("http")) return filename;

  const baseUrl = (
    process.env.BASE_URL || "https://www.dhandigigold.com"
  ).replace(/\/+$/, "");
  return `${baseUrl}/api/uploads/popup/${filename}`;
};

const removePopupImage = (filename) => {
  if (!filename || String(filename).startsWith("http")) return;
  const p = path.join(
    __dirname,
    "..",
    "uploads",
    "popup",
    path.basename(filename),
  );
  fs.unlink(p, () => {});
};

const cleanStr = (v) => (v && String(v).trim() ? String(v).trim() : null);

// =====================================================
// 1. CONTEST DROPDOWN (admin form)
// POST /popup/contest-options
// =====================================================

router.post("/popup/contest-options", requireAdminAuth, async (req, res) => {
  try {
    const data = await prisma.amigoContest.findMany({
      where: {
        status: "published",
        winnerAnnounced: false,
        endDate: { gte: new Date() },
      },
      orderBy: { id: "desc" },
      select: { id: true, title: true, minAmount: true, endDate: true },
    });

    res.json({ success: true, data });
  } catch (err) {
    console.error("Popup contest options error:", err);
    res.status(500).json({ success: false, message: err.message });
  }
});

// =====================================================
// 2. CREATE / UPDATE POPUP
// POST /popup/save   (multipart: image, remove_image=true to clear)
// =====================================================

router.post(
  "/popup/save",
  requireAdminAuth,
  uploadFile("popup", "image").single("image"),
  async (req, res) => {
    const uploaded = req.file ? req.file.filename : null;

    const fail = (code, message) => {
      removePopupImage(uploaded);
      return res.status(code).json({ success: false, message });
    };

    try {
      const {
        id,
        title,
        description,
        navigation,
        background,
        text_color,
        button_bg,
        button_text,
        button_value,
        status,
        popup_type,
        placement,
        contest_id,
      } = req.body;

      // ---------- status validation ----------
      if (status !== undefined && !["0", "1", "2"].includes(String(status))) {
        return fail(400, "Invalid status. Status must be 0, 1 or 2");
      }

      // ---------- popup type ----------
      const popupType = String(popup_type || "GENERAL").toUpperCase();
      if (!POPUP_TYPES.includes(popupType))
        return fail(400, "Invalid popup type");

      let placementVal = null;
      let contestId = null;

      if (popupType === "CONTEST") {
        placementVal = placement ? String(placement).toUpperCase() : null;
        if (placementVal && !PLACEMENTS.includes(placementVal)) {
          return fail(400, "Invalid placement value");
        }

        contestId = contest_id ? Number(contest_id) : null;

        if (contestId) {
          const contest = await prisma.amigoContest.findUnique({
            where: { id: contestId },
          });
          if (!contest) return fail(400, "Selected contest does not exist");
          if (
            contest.winnerAnnounced ||
            new Date(contest.endDate) < new Date()
          ) {
            return fail(400, "Selected contest has already ended");
          }

          // one active popup per contest + placement
          const willBeActive = String(status ?? "1") === "1";
          if (willBeActive && placementVal) {
            const clash = await prisma.amigoPopupManagement.findFirst({
              where: {
                popupType: "CONTEST",
                contestId,
                placement: placementVal,
                status: "1",
                ...(id && { NOT: { id: Number(id) } }),
              },
            });
            if (clash) {
              return fail(
                400,
                `"${clash.title}" is already active for this contest and placement.`,
              );
            }
          }
        }
      } else if (popupType === "WELCOME") {
        // one active welcome popup at a time
        const willBeActive = String(status ?? "1") === "1";
        if (willBeActive) {
          const clash = await prisma.amigoPopupManagement.findFirst({
            where: {
              popupType: "WELCOME",
              status: "1",
              ...(id && { NOT: { id: Number(id) } }),
            },
          });
          if (clash) {
            return fail(
              400,
              `"${clash.title}" is already the active welcome popup. Deactivate it first.`,
            );
          }
        }
      }

      const common = {
        title: title ? String(title).trim() : null,
        description: cleanStr(description),
        navigation: cleanStr(navigation),
        background: background || null,
        textColor: text_color || null,
        buttonBg: button_bg || null,
        buttonText: button_text || null,
        buttonValue: cleanStr(button_value),
        popupType,
        placement: placementVal,
        contestId,
      };

      // ---------- CREATE ----------
      if (!id) {
        const popup = await prisma.amigoPopupManagement.create({
          data: {
            ...common,
            image: uploaded,
            status: status !== undefined ? String(status) : "1",
          },
        });

        return res.status(201).json({
          success: true,
          message: "Popup created successfully",
          data: { ...popup, image: getPopupImageUrl(popup.image) },
        });
      }

      // ---------- UPDATE ----------
      const popupId = Number(id);
      if (Number.isNaN(popupId)) return fail(400, "Invalid popup ID");

      const existing = await prisma.amigoPopupManagement.findUnique({
        where: { id: popupId },
      });
      if (!existing) return fail(404, "Popup not found");

      const removeImage =
        String(req.body.remove_image).toLowerCase() === "true";
      const image = uploaded ?? (removeImage ? null : existing.image);

      const popup = await prisma.amigoPopupManagement.update({
        where: { id: popupId },
        data: {
          ...common,
          image,
          status: status !== undefined ? String(status) : existing.status,
        },
      });

      // delete the old file only after the update succeeded
      if (existing.image && existing.image !== image)
        removePopupImage(existing.image);

      return res.status(200).json({
        success: true,
        message: "Popup updated successfully",
        data: { ...popup, image: getPopupImageUrl(popup.image) },
      });
    } catch (error) {
      removePopupImage(uploaded);
      console.error("Popup save error:", error);
      return res.status(500).json({
        success: false,
        message: "Failed to save popup",
        error: error.message,
      });
    }
  },
);

// =====================================================
// 3. POPUP LIST
// POST /popup/list   body: { page, limit, search, popupType?, placement? }
// =====================================================

router.post("/popup/list", requireAdminAuth, async (req, res) => {
  try {
    const {
      page = 1,
      limit = 10,
      search = "",
      popupType,
      placement,
    } = req.body;

    const pageNumber = Math.max(Number(page) || 1, 1);
    const limitNumber = Math.min(Math.max(Number(limit) || 10, 1), 100);
    const skip = (pageNumber - 1) * limitNumber;

    const searchText = String(search || "").trim();

    const where = {
      status: { not: "2" }, // never list deleted
      ...(popupType && { popupType: String(popupType).toUpperCase() }),
      ...(placement && { placement: String(placement).toUpperCase() }),
      ...(searchText && {
        OR: [
          { title: { contains: searchText } },
          { description: { contains: searchText } },
          { navigation: { contains: searchText } },
        ],
      }),
    };

    const [rows, total] = await Promise.all([
      prisma.amigoPopupManagement.findMany({
        where,
        orderBy: { createdAt: "desc" },
        skip,
        take: limitNumber,
      }),
      prisma.amigoPopupManagement.count({ where }),
    ]);

    // attach contest titles for the admin table
    const contestIds = [
      ...new Set(rows.map((r) => r.contestId).filter(Boolean)),
    ];
    const contests = contestIds.length
      ? await prisma.amigoContest.findMany({
          where: { id: { in: contestIds } },
          select: { id: true, title: true },
        })
      : [];
    const contestById = new Map(contests.map((c) => [c.id, c.title]));

    const data = rows.map((item) => ({
      ...item,
      image: getPopupImageUrl(item.image),
      contestTitle: item.contestId
        ? contestById.get(item.contestId) || null
        : null,
    }));

    return res.status(200).json({
      success: true,
      message: "Popup list fetched successfully",
      data,
      pagination: {
        page: pageNumber,
        limit: limitNumber,
        total,
        totalPages: Math.ceil(total / limitNumber),
      },
    });
  } catch (error) {
    console.error("Popup list error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to fetch popup list",
      error: error.message,
    });
  }
});

// =====================================================
// 4. DELETE POPUP (soft delete)
// POST /popup/delete
// =====================================================

router.post("/popup/delete", requireAdminAuth, async (req, res) => {
  try {
    const popupId = Number(req.body.id);
    if (!req.body.id) {
      return res
        .status(400)
        .json({ success: false, message: "Popup ID is required" });
    }
    if (Number.isNaN(popupId)) {
      return res
        .status(400)
        .json({ success: false, message: "Invalid popup ID" });
    }

    const existing = await prisma.amigoPopupManagement.findUnique({
      where: { id: popupId },
    });
    if (!existing)
      return res
        .status(404)
        .json({ success: false, message: "Popup not found" });
    if (existing.status === "2") {
      return res
        .status(400)
        .json({ success: false, message: "Popup is already deleted" });
    }

    await prisma.amigoPopupManagement.update({
      where: { id: popupId },
      data: { status: "2" },
    });

    return res
      .status(200)
      .json({ success: true, message: "Popup deleted successfully" });
  } catch (error) {
    console.error("Popup delete error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to delete popup",
      error: error.message,
    });
  }
});

// =====================================================
// 5. APP: CONTEST POPUP
// POST /app-popup
// body: { user_id, placement, amount? }
//
// SPIN_HOME         live contest + user has NO entry yet
// SAVINGS_ELIGIBLE  live contest + no entry + amount >= contest.minAmount
// PAYMENT_SUCCESS   user's entry was just created (entriesCount 1, last 10 min)
// Users already in the contest never see the first two.
// =====================================================
const parseSource = (raw) => {
  let v = raw;
  for (let i = 0; i < 3 && typeof v === "string"; i++) {
    try { v = JSON.parse(v); } catch { return null; }
  }
  return v && typeof v === "object" ? v : null;
};

const getPlatform = async (req, userId) => {
  try {
    if (!userId) return null;

    const rows = await prisma.amigoUserActivity.findMany({
      where: { userId: Number(userId) },
      orderBy: { id: "desc" },
      take: 100,
      select: { source: true },
    });

    for (const r of rows) {
      const s = parseSource(r.source);
      const p = String(s?.platform || "").trim().toLowerCase();
      if (p) return p;

      const os = String(s?.os_version || "").trim().toLowerCase();
      if (os.startsWith("android")) return "android";
      if (os.startsWith("ios")) return "ios";
    }
    return null;
  } catch (e) {
    console.error("getPlatform failed:", e.message);
    return null; // on any error: treat as not Android, hide Contest
  }
};

const isContestNav = (nav) => {
  const v = nav && typeof nav === "object" ? nav.id ?? nav.slug : nav;
  return String(v || "").toLowerCase().includes("contest");
};

router.post("/app-popup", async (req, res) => {
  try {
    const userId = Number(req.body.user_id);
    const placement = String(req.body.placement || "GENERAL").toUpperCase();
    const amount = Number(req.body.amount) || 0;

    if (
      !Number.isInteger(userId) ||
      userId <= 0 ||
      !APP_PLACEMENTS.includes(placement)
    ) {
      return res.status(400).json({ text: "Invalid request", data: null });
    }

    const now = new Date();

    if (placement === "WELCOME") {
      const welcome = await prisma.amigoPopupManagement.findFirst({
        where: { status: "1", popupType: "WELCOME" },
        orderBy: { id: "desc" },
      });
      if (!welcome)
        return res.status(200).json({ text: "No popup", data: null });
      const welcomeCardIds = (
        await prisma.amigoScratchCard.findMany({
          where: { scratchType: "WELCOME" },
          select: { id: true },
        })
      ).map((c) => c.id);

      console.log("welcomeCardIds",welcomeCardIds)

      if (welcomeCardIds.length) {
        const scratched = await prisma.amigoUserScratchCard.findFirst({
          where: {
            userId,
            scratchCardId: { in: welcomeCardIds },
            status: "SCRATCHED",
          },
          select: { id: true },
        });
        if (scratched) {
          return res.status(200).json({ text: "No popup", data: null });
        }
      }

      const waitingCard = await prisma.amigoUserScratchCard.findFirst({
        where: {
          userId,
          status: "ISSUED",
          expiresAt: { gt: now },
          // scratchCard: { scratchType: "WELCOME" },
          scratchCardId: { in: welcomeCardIds },
        },
        select: { id: true },
      });

      if (!waitingCard) {
        return res.status(200).json({ text: "No popup", data: null });
      }

      const user = await prisma.amigoUsers.findUnique({
        where: { id: userId },
        select: { fullName: true },
      });

      // {{name}} in the admin text is filled with the customer's name
      const fillName = (s) =>
        String(s || "").replace(/{{\s*name\s*}}/g, user?.fullName || "there");

      return res.status(200).json({
        text: "Popup loaded",
        data: {
          id: welcome.id,
          placement: "WELCOME",
          contest_id: null,
          title: fillName(welcome.title),
          description: fillName(welcome.description),
          image: getPopupImageUrl(welcome.image),
          button_value: fillName(welcome.buttonValue),
          navigation: welcome.navigation || null, // null = the button just closes the popup
          min_amount: null,
          colors: {
            background: welcome.background,
            text: welcome.textColor,
            button_bg: welcome.buttonBg,
            button_text: welcome.buttonText,
          },
        },
      });
    }

    // Contest popups are for Android users only (WELCOME is not affected)

     if (placement === "GENERAL") {
      const general = await prisma.amigoPopupManagement.findFirst({
        where: { status: "1", popupType: "GENERAL" },
        orderBy: { id: "desc" },
      });
      if (!general) return res.status(200).json({ text: "No popup", data: null });

      return res.status(200).json({
        text: "Popup loaded",
        data: {
          id: general.id,
          placement: "GENERAL",
          contest_id: null,
          title: general.title || "",
          description: general.description || "",
          image: getPopupImageUrl(general.image),
          button_value: general.buttonValue || "",
          navigation: general.navigation || null, // null = the button just closes the popup
          min_amount: null,
          colors: {
            background: general.background,
            text: general.textColor,
            button_bg: general.buttonBg,
            button_text: general.buttonText,
          },
        },
      });
    }
  

    const popups = await prisma.amigoPopupManagement.findMany({
      where: {
        status: "1",
        popupType: "CONTEST",
        placement,
        contestId: { not: null },
      },
      orderBy: { id: "desc" },
    });

    for (const popup of popups) {
      // the contest must be live
      const contest = await prisma.amigoContest.findFirst({
        where: {
          id: popup.contestId,
          status: "published",
          isStarted: true,
          winnerAnnounced: false,
          startDate: { lte: now },
          endDate: { gte: now },
        },
      });
      if (!contest) continue;

      const entry = await prisma.amigoContestEntry.findUnique({
        where: { contestId_userId: { contestId: contest.id, userId } },
      });

      // only NEW eligible users
      if (
        (placement === "SPIN_HOME" || placement === "SAVINGS_ELIGIBLE") &&
        entry
      )
        continue;
      if (placement === "SAVINGS_ELIGIBLE" && amount < contest.minAmount)
        continue;

      if (placement === "PAYMENT_SUCCESS") {
        const justJoined =
          entry &&
          entry.entriesCount === 1 &&
          now - new Date(entry.createdAt) < TEN_MIN;
        if (!justJoined) continue;
      }

      // {{minAmount}} and {{title}} in the admin text are filled with live contest values
      const fill = (s) =>
        String(s || "")
          .replace(/{{\s*minAmount\s*}}/g, `₹${contest.minAmount}`)
          .replace(/{{\s*title\s*}}/g, contest.title);

      return res.status(200).json({
        text: "Popup loaded",
        data: {
          id: popup.id,
          placement,
          contest_id: contest.id,
          title: fill(popup.title),
          description: fill(popup.description),
          image: getPopupImageUrl(popup.image),
          button_value: fill(popup.buttonValue),
          navigation: popup.navigation || null, // null = the button just closes the popup
          min_amount: contest.minAmount,
          colors: {
            background: popup.background,
            text: popup.textColor,
            button_bg: popup.buttonBg,
            button_text: popup.buttonText,
          },
        },
      });
    }

    return res.status(200).json({ text: "No popup", data: null });
  } catch (err) {
    console.error("app-popup error:", err);
    return res.status(500).json({ text: "Server error", data: null });
  }
});

module.exports = router;
