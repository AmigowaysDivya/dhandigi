const express = require("express");
const router = express.Router();
const prisma = require("../prisma");
const { requireAdminAuth } = require("../middleware/adminAuth");
const { upload, getImageUrl } = require("../middleware/upload");

const convert12HourToDate = (timeString) => {
  if (!timeString) {
    return null;
  }
  const match = timeString.trim().match(/^(\d{1,2}):(\d{2})\s?(AM|PM)$/i);
  if (!match) {
    return null;
  }
  let hours = Number(match[1]);
  const minutes = Number(match[2]);
  const period = match[3].toUpperCase();

  //Validate hour
  if (hours < 1 || hours > 12) {
    return null;
  }

  // Validate minute
  if (minutes < 0 || minutes > 59) {
    return null;
  }

  // Convert 12-hour -> 24-hour
  if (period === "AM") {
    if (hours === 12) {
      hours = 0;
    }
  } else {
    if (hours !== 12) {
      hours += 12;
    }
  }
  const date = new Date(Date.UTC(1970, 0, 1, hours, minutes, 0));
  return date;
};

const isValidUrl = (value) => {
  try {
    const url = new URL(value);

    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
};

const isValidEmail = (value) => {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
};

const isValidGST = (value) => {
  return /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][0-9]Z[0-9A-Z]$/.test(value);
};

const isValidMapLink = (value) => {
  try {
    const url = new URL(value);

    if (url.protocol !== "http:" && url.protocol !== "https:") {
      return false;
    }

    const host = url.hostname.toLowerCase();

    return (
      host === "google.com" ||
      host === "www.google.com" ||
      host === "maps.google.com" ||
      host === "www.google.co.in" ||
      host === "maps.app.goo.gl" ||
      host.endsWith(".google.com")
    );
  } catch {
    return false;
  }
};

const isValidPhoneNumber = (value) => {
  return /^[6-9][0-9]{9}$/.test(value);
};

// ─── VIEW route ────────────────────────────────────────────────
router.post(
  "/site-settings/admin-settings/view",
  requireAdminAuth,
  async (req, res) => {
    try {
      const settings = await prisma.amigoAdminSetting.findFirst({
        orderBy: { id: "asc" },
      });

      if (settings) {
        settings.websiteLogo = getImageUrl(settings.websiteLogo);
        settings.websiteMobileLogo = getImageUrl(settings.websiteMobileLogo);
        settings.favicon = getImageUrl(settings.favicon);
        settings.mobileSplashLogo = getImageUrl(settings.mobileSplashLogo);
        settings.mobileAppLogo = getImageUrl(settings.mobileAppLogo);
        settings.mobileAppSplashVideo = getImageUrl(
          settings.mobileAppSplashVideo,
        );
        settings.appLoader = getImageUrl(settings.appLoader); // ✅ ADD
        settings.adminLogo = getImageUrl(settings.adminLogo);
        settings.mobileSplashType = settings.mobileSplashType || "image";
      }

      return res.json({ success: true, data: settings });
    } catch (error) {
      console.error(error);
      return res
        .status(500)
        .json({ success: false, message: "Failed to fetch admin settings." });
    }
  },
);

router.post("/site-settings/admin-logo", async (req, res) => {
  try {
    const settings = await prisma.amigoAdminSetting.findFirst({
      select: {
        adminLogo: true,
      },
    });

    return res.status(200).json({
      success: true,
      data: {
        adminLogo: settings?.adminLogo
          ? getImageUrl(settings.adminLogo)
          : null,
      },
    });
  } catch (error) {
    console.error("Admin logo fetch error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch admin logo.",
    });
  }
});

router.post("/site-settings/social-settings", async (req, res) => {
  try {
    const settings = await prisma.amigoSocialMediaSettings.findFirst({
      orderBy: {
        id: "asc",
      },

      select: {
        id: true,
        facebookLink: true,
        twitterLink: true,
        instagramLink: true,
        youtubeLink: true,
        pinterestLink: true,
        linkedinLink: true,
      },
    });

    return res.json({
      success: true,

      data: settings,
    });
  } catch (error) {
    console.error(error);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch admin social media settings.",
    });
  }
});

const handleUpload = (req, res, next) => {
  upload.fields([
    { name: "websiteLogo", maxCount: 1 },
    { name: "websiteMobileLogo", maxCount: 1 },
    { name: "favicon", maxCount: 1 },
    { name: "mobileSplashLogo", maxCount: 1 },
    { name: "mobileAppLogo", maxCount: 1 },
    { name: "mobileAppSplashVideo", maxCount: 1 },
    { name: "appLoader", maxCount: 1 },
    { name: "adminLogo", maxCount: 1 },
  ])(req, res, (err) => {
    if (err) return res.status(400).json({ success: false, message: err.message });
    next();
  });
};

// ─── SAVE route ────────────────────────────────────────────────
router.post(
  "/site-settings/admin-settings",
  requireAdminAuth,
  handleUpload,
  async (req, res) => {
    try {
      const files = req.files || {};

      const {
        adminName,
        companyName,
        companyUrl,
        emailAddress,
        companyContactEmail,
        companyContactPhoneCode,
        companyContactMobileNumber,
        companyWhatsappPhoneCode,
        companyWhatsappNumber,
        companyLandlinePhoneCode,
        companyLandlineNumber,
        companyGSTNumber,
        companyRegisterNumber,
        companyMailUsAddress,
        companyRegisteredOfficeAddress,
        mapLocation,
        mobileSplashType,
        splashVideoDuration, // ← ADD
      } = req.body;

      const phoneCodes = {
        companyContactPhoneCode: companyContactPhoneCode ?? "91",
        companyWhatsappPhoneCode: companyWhatsappPhoneCode ?? "91",
        companyLandlinePhoneCode: companyLandlinePhoneCode ?? "91",
      };

      if (
        Object.values(phoneCodes).some(
          (phoneCode) => !/^\d{1,3}$/.test(String(phoneCode)),
        )
      ) {
        return res.status(400).json({
          success: false,
          message: "Phone codes must contain 1 to 3 digits.",
        });
      }

      // ─── file extraction ───────────────────────────────────
      const websiteLogo = files.websiteLogo?.[0]?.filename || null;
      const websiteMobileLogo = files.websiteMobileLogo?.[0]?.filename || null;
      const favicon = files.favicon?.[0]?.filename || null;
      const mobileSplashLogo = files.mobileSplashLogo?.[0]?.filename || null;
      const mobileAppLogo = files.mobileAppLogo?.[0]?.filename || null;
      const mobileAppSplashVideo =
        files.mobileAppSplashVideo?.[0]?.filename || null;
      const appLoader = files.appLoader?.[0]?.filename || null; // ✅ ADD
      const adminLogo = files.adminLogo?.[0]?.filename || null;

      // ... your existing validations ...

      const settings = await prisma.amigoAdminSetting.findFirst();

      // ─── path resolution ───────────────────────────────────
      const websiteLogoPath =
        req.body.remove_websiteLogo === "true"
          ? null
          : websiteLogo || settings?.websiteLogo || null;
      const websiteMobileLogoPath =
        req.body.remove_websiteMobileLogo === "true"
          ? null
          : websiteMobileLogo || settings?.websiteMobileLogo || null;
      const faviconPath =
        req.body.remove_favicon === "true"
          ? null
          : favicon || settings?.favicon || null;
      const mobileSplashLogoPath =
        req.body.remove_mobileSplashLogo === "true"
          ? null
          : mobileSplashLogo || settings?.mobileSplashLogo || null;
      const mobileAppLogoPath =
        req.body.remove_mobileAppLogo === "true"
          ? null
          : mobileAppLogo || settings?.mobileAppLogo || null;
      const mobileAppSplashVideoPath =
        req.body.remove_mobileAppSplashVideo === "true"
          ? null
          : mobileAppSplashVideo || settings?.mobileAppSplashVideo || null;
      const appLoaderPath =
        req.body.remove_appLoader === "true"
          ? null
          : appLoader || settings?.appLoader || null; // ✅ ADD
      const adminLogoPath =
        req.body.remove_adminLogo === "true"
          ? null
          : adminLogo || settings?.adminLogo || null;

      const payload = {
        adminName,
        companyName,
        companyUrl,
        emailAddress,
        companyContactEmail,
        companyContactPhoneCode: String(phoneCodes.companyContactPhoneCode),
        companyContactMobileNumber,
        companyWhatsappPhoneCode: String(phoneCodes.companyWhatsappPhoneCode),
        companyWhatsappNumber,
        companyLandlinePhoneCode: String(phoneCodes.companyLandlinePhoneCode),
        companyLandlineNumber,
        companyGSTNumber,
        companyRegisterNumber,
        companyMailUsAddress,
        companyRegisteredOfficeAddress,
        mapLocation,
        websiteLogo: websiteLogoPath,
        websiteMobileLogo: websiteMobileLogoPath,
        favicon: faviconPath,
        mobileSplashLogo: mobileSplashLogoPath,
        mobileAppLogo: mobileAppLogoPath,
        mobileAppSplashVideo: mobileAppSplashVideoPath,
        appLoader: appLoaderPath,
        adminLogo: adminLogoPath,
        mobileSplashType: mobileSplashType || "image",
        splashVideoDuration: splashVideoDuration
          ? Number(splashVideoDuration)
          : null, // ← ADD
      };

      const result = settings
        ? await prisma.amigoAdminSetting.update({
          where: { id: settings.id },
          data: payload,
        })
        : await prisma.amigoAdminSetting.create({ data: payload });

      return res.json({
        success: true,
        message: "Admin settings updated successfully.",
        data: {
          ...result,
          websiteLogo: getImageUrl(result.websiteLogo),
          websiteMobileLogo: getImageUrl(result.websiteMobileLogo),
          favicon: getImageUrl(result.favicon),
          mobileSplashLogo: getImageUrl(result.mobileSplashLogo),
          mobileAppLogo: getImageUrl(result.mobileAppLogo),
          mobileAppSplashVideo: getImageUrl(result.mobileAppSplashVideo),
          appLoader: getImageUrl(result.appLoader), // ✅ ADD
          adminLogo: getImageUrl(result.adminLogo),
          mobileSplashType: result.mobileSplashType || "image",
          splashVideoDuration: result.splashVideoDuration || null, // ← ADD
        },
      });
    } catch (error) {
      console.error(error);
      return res.status(500).json({ success: false, message: error.message });
    }
  },
);

router.post("/site-settings/site-mode", requireAdminAuth, async (req, res) => {
  try {
    const { webMode, webMessage, appMode, appMessage } = req.body;

    if (![0, 1].includes(Number(webMode))) {
      return res.status(400).json({
        success: false,
        message: "Invalid Web Mode.",
      });
    }

    if (![0, 1].includes(Number(appMode))) {
      return res.status(400).json({
        success: false,
        message: "Invalid App Mode.",
      });
    }

    const settings = await prisma.amigoAdminSetting.findFirst();

    let result;

    if (settings) {
      result = await prisma.amigoAdminSetting.update({
        where: {
          id: settings.id,
        },
        data: {
          webMode: Number(webMode),
          webMessage,
          appMode: Number(appMode),
          appMessage,
        },
      });
    } else {
      result = await prisma.amigoAdminSetting.create({
        data: {
          webMode: Number(webMode),
          webMessage,
          appMode: Number(appMode),
          appMessage,
        },
      });
    }

    return res.json({
      success: true,
      message: "Site mode updated successfully.",
      data: result,
    });
  } catch (error) {
    console.error(error);

    return res.status(500).json({
      success: false,
      message: "Failed to update site mode.",
    });
  }
});

router.post(
  "/site-settings/app-working-mode",
  requireAdminAuth,
  async (req, res) => {
    try {
      const { mode, maintenanceFromTime, maintenanceToTime, alertContent } =
        req.body;

      // ----------------------------------------
      // Validate Mode
      // ----------------------------------------
      if (!["LIVE", "CUSTOM"].includes(mode)) {
        return res.status(400).json({
          success: false,
          message: "Invalid mode.",
        });
      }

      let fromTime = null;
      let toTime = null;

      // ----------------------------------------
      // CUSTOM MODE
      // ----------------------------------------
      if (mode === "CUSTOM") {
        // Validate times
        if (!maintenanceFromTime || !maintenanceToTime) {
          return res.status(400).json({
            success: false,
            message: "From Time and To Time are required.",
          });
        }

        // Convert 12-hour time -> DateTime
        fromTime = convert12HourToDate(maintenanceFromTime);

        toTime = convert12HourToDate(maintenanceToTime);

        // Validate From Time
        if (!fromTime) {
          return res.status(400).json({
            success: false,
            message: "Invalid From Time. Use format like 10:30 AM.",
          });
        }

        // Validate To Time
        if (!toTime) {
          return res.status(400).json({
            success: false,
            message: "Invalid To Time. Use format like 02:00 PM.",
          });
        }
      }

      // ----------------------------------------
      // Find existing settings     
      // ----------------------------------------
      const settings = await prisma.amigoAdminSetting.findFirst();

      let result;

      // ----------------------------------------
      // UPDATE
      // ----------------------------------------
      if (settings) {
        result = await prisma.amigoAdminSetting.update({
          where: {
            id: settings.id,
          },

          data: {
            mode,

            ...(mode === "CUSTOM" && {
              maintenanceFromTime: fromTime,
              maintenanceToTime: toTime,
              alertContent,
            }),
          },
        });
      }

      // ----------------------------------------
      // CREATE
      // ----------------------------------------
      else {
        result = await prisma.amigoAdminSetting.create({
          data: {
            mode,

            ...(mode === "CUSTOM" && {
              maintenanceFromTime: fromTime,
              maintenanceToTime: toTime,
              alertContent,
            }),
          },
        });
      }

      // ----------------------------------------
      // Success Response
      // ----------------------------------------
      return res.status(200).json({
        success: true,
        message: "App working time updated successfully.",
        data: result,
      });
    } catch (error) {
      console.error("App Working Mode Error:", error);

      return res.status(500).json({
        success: false,
        message: "Failed to update app working time.",
      });
    }
  },
);


// ─── App Theme CRUD ────────────────────────────────────────────
const THEME_COLOR_KEYS = ["primary_color", "secondary_color", "button_color", "on_primary", "on_secondary"];
const THEME_GRADIENT_KEYS = ["primary_gradient", "button_gradient", "button_bg_gradient"];
const THEME_COLOR_RE = /^0x[0-9A-Fa-f]{8}$/;
const fixColor = (c) => "0x" + String(c).slice(2).toUpperCase();

const validateTheme = (b) => {
  if (!String(b?.name || "").trim()) return "Theme name is required.";
  if (String(b.name).trim().length > 100) return "Theme name is too long.";
  for (const k of THEME_COLOR_KEYS)
    if (!THEME_COLOR_RE.test(b[k])) return `${k} must look like 0xFF02464E.`;
  for (const k of THEME_GRADIENT_KEYS) {
    const g = b[k];
    if (!Array.isArray(g) || g.length < 2) return `${k} needs at least 2 colors.`;
    if (g.length > 12) return `${k} can have at most 12 colors.`;
    if (!g.every((c) => THEME_COLOR_RE.test(c))) return `${k} has an invalid color.`;
  }
  return null;
};

const themeToDb = (b) => ({
  name: String(b.name).trim(),
  primaryColor: fixColor(b.primary_color),
  secondaryColor: fixColor(b.secondary_color),
  buttonColor: fixColor(b.button_color),
  onPrimary: fixColor(b.on_primary),
  onSecondary: fixColor(b.on_secondary),
  primaryGradient: b.primary_gradient.map(fixColor),
  buttonGradient: b.button_gradient.map(fixColor),
  buttonBgGradient: b.button_bg_gradient.map(fixColor),
});

const themeToApi = (t) => ({
  id: t.id,
  name: t.name,
  is_active: t.isActive,
  primary_color: t.primaryColor,
  secondary_color: t.secondaryColor,
  button_color: t.buttonColor,
  on_primary: t.onPrimary,
  on_secondary: t.onSecondary,
  primary_gradient: t.primaryGradient,
  button_gradient: t.buttonGradient,
  button_bg_gradient: t.buttonBgGradient,
  updated_at: t.updatedAt,
});

// LIST
router.post("/site-settings/app-themes/list", requireAdminAuth, async (req, res) => {
  try {
    const rows = await prisma.amigoAppTheme.findMany({
      orderBy: [{ isActive: "desc" }, { id: "desc" }],
    });
    return res.json({ success: true, data: rows.map(themeToApi) });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ success: false, message: "Failed to fetch themes." });
  }
});

// CREATE (the first theme becomes active automatically)
router.post("/site-settings/app-themes/create", requireAdminAuth, async (req, res) => {
  try {
    const err = validateTheme(req.body);
    if (err) return res.status(400).json({ success: false, message: err });

    const activeCount = await prisma.amigoAppTheme.count({ where: { isActive: true } });
    const row = await prisma.amigoAppTheme.create({
      data: { ...themeToDb(req.body), isActive: activeCount === 0 },
    });
    return res.json({ success: true, message: "Theme created successfully.", data: themeToApi(row) });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ success: false, message: "Failed to create theme." });
  }
});

// UPDATE
router.post("/site-settings/app-themes/update", requireAdminAuth, async (req, res) => {
  try {
    const id = Number(req.body.id);
    if (!Number.isInteger(id) || id <= 0)
      return res.status(400).json({ success: false, message: "Valid theme id is required." });

    const err = validateTheme(req.body);
    if (err) return res.status(400).json({ success: false, message: err });

    const exists = await prisma.amigoAppTheme.findUnique({ where: { id } });
    if (!exists) return res.status(404).json({ success: false, message: "Theme not found." });

    const row = await prisma.amigoAppTheme.update({ where: { id }, data: themeToDb(req.body) });
    return res.json({ success: true, message: "Theme updated successfully.", data: themeToApi(row) });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ success: false, message: "Failed to update theme." });
  }
});

// SET ACTIVE
router.post("/site-settings/app-themes/activate", requireAdminAuth, async (req, res) => {
  try {
    const id = Number(req.body.id);
    if (!Number.isInteger(id) || id <= 0)
      return res.status(400).json({ success: false, message: "Valid theme id is required." });

    const exists = await prisma.amigoAppTheme.findUnique({ where: { id } });
    if (!exists) return res.status(404).json({ success: false, message: "Theme not found." });

    await prisma.$transaction([
      prisma.amigoAppTheme.updateMany({ where: { isActive: true }, data: { isActive: false } }),
      prisma.amigoAppTheme.update({ where: { id }, data: { isActive: true } }),
    ]);
    return res.json({ success: true, message: "Theme activated." });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ success: false, message: "Failed to activate theme." });
  }
});

// DELETE (the active theme can't be deleted)
router.post("/site-settings/app-themes/delete", requireAdminAuth, async (req, res) => {
  try {
    const id = Number(req.body.id);
    if (!Number.isInteger(id) || id <= 0)
      return res.status(400).json({ success: false, message: "Valid theme id is required." });

    const row = await prisma.amigoAppTheme.findUnique({ where: { id } });
    if (!row) return res.status(404).json({ success: false, message: "Theme not found." });
    if (row.isActive)
      return res.status(400).json({
        success: false,
        message: "This theme is active. Activate another theme first, then delete it.",
      });

    await prisma.amigoAppTheme.delete({ where: { id } });
    return res.json({ success: true, message: "Theme deleted successfully." });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ success: false, message: "Failed to delete theme." });
  }
});

// router.post("/site-settings/social-media-settings", async (req, res) => {
//   try {
//     const settings =
//       await prisma.amigoSocialMediaSettings.findFirst({
//         orderBy: {
//           id: "asc",
//         },

//         select: {
//           id: true,
//           facebookLink: true,
//           twitterLink: true,
//           instagramLink: true,
//           youtubeLink: true,
//           pinterestLink: true,
//           linkedinLink: true,
//         },
//       });

//     return res.json({
//       success: true,
//       data: settings,
//     });
//   } catch (error) {
//     console.error(error);

//     return res.status(500).json({
//       success: false,
//       message:
//         "Failed to fetch admin social media settings.",
//     });
//   }
// }
// );

router.post(
  "/site-settings/social-media-settings",
  requireAdminAuth,
  async (req, res) => {
    try {
      const {
        facebookLink,
        twitterLink,
        instagramLink,
        youtubeLink,
        pinterestLink,
        linkedinLink,
        shipRocketEmail,
        shipRocketPassword,
        smsSenderId,
        smsSenderUserName,
        smsSenderPassword,
      } = req.body;

      let result;

      const settings = await prisma.amigoSocialMediaSettings.findFirst();

      if (settings) {
        result = await prisma.amigoSocialMediaSettings.update({
          where: {
            id: settings.id,
          },
          data: {
            facebookLink,
            twitterLink,
            instagramLink,
            youtubeLink,
            pinterestLink,
            linkedinLink,
            shipRocketEmail,
            shipRocketPassword,
            smsSenderId,
            smsSenderUserName,
            smsSenderPassword,
          },
        });
      } else {
        result = await prisma.amigoSocialMediaSettings.create({
          data: {
            facebookLink,
            twitterLink,
            instagramLink,
            youtubeLink,
            pinterestLink,
            linkedinLink,
            shipRocketEmail,
            shipRocketPassword,
            smsSenderId,
            smsSenderUserName,
            smsSenderPassword,
          },
        });
      }

      return res.json({
        success: true,
        message: "Admin social media updated successfully.",
        data: result,
      });
    } catch (error) {
      console.error(error);

      return res.status(500).json({
        success: false,
        message: "Failed to update admin social media settings.",
      });
    }
  },
);

router.post("/site-settings/social-media-settings/view", async (req, res) => {
  try {
    const settings = await prisma.amigoSocialMediaSettings.findFirst({
      orderBy: {
        id: "asc",
      },

      select: {
        id: true,
        facebookLink: true,
        twitterLink: true,
        instagramLink: true,
        youtubeLink: true,
        pinterestLink: true,
        linkedinLink: true,
      },
    });

    return res.json({
      success: true,
      data: settings,
    });
  } catch (error) {
    console.error(error);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch admin social media settings.",
    });
  }
});

router.post(
  "/site-settings/sequel-settings",
  requireAdminAuth,
  async (req, res) => {
    try {
      const {
        sequelApiKey,
        sequelEmail,
        sequelPassword,
        sequelPhoneNumber,
        sandbox,
      } = req.body;

      if (sandbox !== undefined && typeof sandbox !== "boolean") {
        return res.status(400).json({
          success: false,
          message: "Sandbox must be a boolean value.",
        });
      }

      let result;

      const settings = await prisma.amigoShippingGatewaySettings.findFirst();
      const sequelSettings = {
        sequelApiKey: sequelApiKey ?? settings?.sequelApiKey ?? null,
        sequelEmail: sequelEmail ?? settings?.sequelEmail ?? null,
        sequelPassword: sequelPassword ?? settings?.sequelPassword ?? null,
        sequelPhoneNumber:
          sequelPhoneNumber ?? settings?.sequelPhoneNumber ?? null,
        sandbox: sandbox ?? settings?.sandbox ?? false,
      };

      if (settings) {
        result = await prisma.amigoShippingGatewaySettings.update({
          where: {
            id: settings.id,
          },
          data: sequelSettings,
        });
      } else {
        result = await prisma.amigoShippingGatewaySettings.create({
          data: sequelSettings,
        });
      }

      return res.json({
        success: true,
        message: "Admin sequel settings updated successfully.",
        data: result,
      });
    } catch (error) {
      console.error(error);

      return res.status(500).json({
        success: false,
        message: "Failed to update admin sequel settings settings.",
      });
    }
  },
);

router.post(
  "/site-settings/sequel-settings/view",
  requireAdminAuth,
  async (req, res) => {
    try {
      const settings = await prisma.amigoShippingGatewaySettings.findFirst({
        orderBy: {
          id: "asc",
        },
      });

      return res.json({
        success: true,
        data: settings,
      });
    } catch (error) {
      console.error(error);
      console.error("========== SEQUEL SETTINGS ERROR ==========");
      console.error("Error Name:", error.name);
      console.error("Error Message:", error.message);
      console.error("Prisma Error Code:", error.code);
      console.error("Meta:", error.meta);
      console.error("Stack:", error.stack);
      console.error("============================================");

      return res.status(500).json({
        success: false,
        message: "Failed to fetch admin sequel settings.",
        debug: {
          errorName: error.name,
          errorMessage: error.message,
          errorCode: error.code || null,
          meta: error.meta || null,
        },
      });
    }
  },
);

router.post(
  "/site-settings/sms-settings",
  requireAdminAuth,
  async (req, res) => {
    try {
      const {
        smsSenderId,
        smsSenderUserName,
        smsSenderPassword,
        dltEntityId,
        dltTemplateId,
        apiUrl,
        apiKey,
      } = req.body;

      let result;

      const settings = await prisma.amigoSmsGatewaySettings.findFirst();

      if (settings) {
        result = await prisma.amigoSmsGatewaySettings.update({
          where: {
            id: settings.id,
          },
          data: {
            smsSenderId,
            smsSenderUserName,
            smsSenderPassword,
            dltEntityId,
            dltTemplateId,
            apiUrl,
            apiKey,
          },
        });
      } else {
        result = await prisma.amigoSmsGatewaySettings.create({
          data: {
            smsSenderId,
            smsSenderUserName,
            smsSenderPassword,
            dltEntityId,
            dltTemplateId,
            apiUrl,
            apiKey,
          },
        });
      }

      return res.json({
        success: true,
        message: "Admin SMS gateway updated successfully.",
        data: result,
      });
    } catch (error) {
      console.error(error);

      return res.status(500).json({
        success: false,
        message: "Failed to update admin SMS gateway settings.",
      });
    }
  },
);
const clean = (v) => (typeof v === "string" ? v.trim() : "");
router.get(
  "/site-settings/instagram-settings",
  requireAdminAuth,
  async (req, res) => {
    try {
      const settings = await prisma.instagramSettings.findFirst();

      return res.status(200).json({
        success: true,
        data: settings || { accessToken: "", businessId: "" },
      });
    } catch (error) {
      console.error("get instagram-settings error:", error);
      return res.status(500).json({
        success: false,
        message: "Failed to load Instagram settings.",
      });
    }
  }
);

// POST - create or update
router.post(
  "/site-settings/instagram-settings",
  requireAdminAuth,
  async (req, res) => {
    try {
      const accessToken = clean(req.body.accessToken);
      const businessId = clean(req.body.businessId);

      if (!accessToken || !businessId) {
        return res.status(400).json({
          success: false,
          message: "Access token and business ID are required.",
        });
      }

      if (!/^\d+$/.test(businessId)) {
        return res.status(400).json({
          success: false,
          message: "Instagram Business ID must contain only numbers.",
        });
      }

      const existing = await prisma.instagramSettings.findFirst();

      const settings = existing
        ? await prisma.instagramSettings.update({
          where: { id: existing.id },
          data: { accessToken, businessId },
        })
        : await prisma.instagramSettings.create({
          data: { accessToken, businessId },
        });

      return res.status(200).json({
        success: true,
        message: existing
          ? "Instagram settings updated successfully."
          : "Instagram settings created successfully.",
        data: settings,
      });
    } catch (error) {
      console.error("save instagram-settings error:", error);
      return res.status(500).json({
        success: false,
        message: error.message
      });
    }
  }
);

router.post(
  "/site-settings/sms-settings/view",
  requireAdminAuth,
  async (req, res) => {
    try {
      const settings = await prisma.amigoSmsGatewaySettings.findFirst({
        orderBy: {
          id: "asc",
        },
      });

      return res.json({
        success: true,
        data: settings,
      });
    } catch (error) {
      console.error(error);

      return res.status(500).json({
        success: false,
        message: "Failed to fetch admin SMS gateway.",
      });
    }
  },
);

router.post(
  "/site-settings/footer-widget",
  requireAdminAuth,
  async (req, res) => {
    try {
      const {
        footerWidget1,
        footerWidget2,
        footerWidget3,
        footerWidget4,
        copyRightContent,
      } = req.body;

      let result;

      const settings = await prisma.amigoFooterWidget.findFirst();

      if (settings) {
        result = await prisma.amigoFooterWidget.update({
          where: {
            id: settings.id,
          },
          data: {
            footerWidget1,
            footerWidget2,
            footerWidget3,
            footerWidget4,
            copyRightContent,
          },
        });
      } else {
        result = await prisma.amigoFooterWidget.create({
          data: {
            footerWidget1,
            footerWidget2,
            footerWidget3,
            footerWidget4,
            copyRightContent,
          },
        });
      }

      return res.json({
        success: true,
        message: "Admin footer widget updated successfully.",
        data: result,
      });
    } catch (error) {
      console.error(error);

      return res.status(500).json({
        success: false,
        message: "Failed to update footer widget.",
      });
    }
  },
);

router.post(
  "/site-settings/footer-widget/view",
  requireAdminAuth,
  async (req, res) => {
    try {
      const settings = await prisma.amigoFooterWidget.findFirst({
        orderBy: {
          id: "asc",
        },
      });

      return res.json({
        success: true,
        data: settings,
      });
    } catch (error) {
      console.error(error);

      return res.status(500).json({
        success: false,
        message: "Failed to fetch admin footer widget.",
      });
    }
  },
);

router.post("/site-settings/footer", async (req, res) => {
  try {
    const settings = await prisma.amigoFooterWidget.findFirst({
      orderBy: {
        id: "asc",
      },
    });

    return res.json({
      success: true,
      data: settings,
    });
  } catch (error) {
    console.error(error);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch admin footer widget.",
    });
  }
});

router.post(
  "/site-settings/admin-whatsapp-notification",
  requireAdminAuth,
  async (req, res) => {
    try {
      const { whatsappNotifyNumber } = req.body;

      let result;

      const settings = await prisma.amigoAdminWhatsappNotification.findFirst();

      if (settings) {
        result = await prisma.amigoAdminWhatsappNotification.update({
          where: {
            id: settings.id,
          },
          data: {
            whatsappNotifyNumber,
          },
        });
      } else {
        result = await prisma.amigoAdminWhatsappNotification.create({
          data: {
            whatsappNotifyNumber,
          },
        });
      }

      return res.json({
        success: true,
        message: "Admin whatsapp notification number updated successfully.",
        data: result,
      });
    } catch (error) {
      console.error(error);

      return res.status(500).json({
        success: false,
        message: "Failed to update admin whatsapp notification number.",
      });
    }
  },
);

router.post(
  "/site-settings/admin-whatsapp-notification/view",
  requireAdminAuth,
  async (req, res) => {
    try {
      const settings = await prisma.amigoAdminWhatsappNotification.findFirst({
        orderBy: {
          id: "asc",
        },
      });

      return res.json({
        success: true,
        data: settings,
      });
    } catch (error) {
      console.error(error);

      return res.status(500).json({
        success: false,
        message: "Failed to fetch admin whatsapp notification.",
      });
    }
  },
);

router.post(
  "/site-settings/application-link",
  requireAdminAuth,
  async (req, res) => {
    try {
      const { androidAppUrl, iosAppUrl } = req.body;

      let result;

      const settings = await prisma.amigoApplicationLinks.findFirst();

      if (settings) {
        result = await prisma.amigoApplicationLinks.update({
          where: {
            id: settings.id,
          },
          data: {
            androidAppUrl,
            iosAppUrl,
          },
        });
      } else {
        result = await prisma.amigoApplicationLinks.create({
          data: {
            androidAppUrl,
            iosAppUrl,
          },
        });
      }

      return res.json({
        success: true,
        message: "Admin application link updated successfully.",
        data: result,
      });
    } catch (error) {
      console.error(error);

      return res.status(500).json({
        success: false,
        message: "Failed to update admin application link.",
      });
    }
  },
);

router.post(
  "/site-settings/application-link/view",
  requireAdminAuth,
  async (req, res) => {
    try {
      const settings = await prisma.amigoApplicationLinks.findFirst({
        orderBy: {
          id: "asc",
        },
      });

      return res.json({
        success: true,
        data: settings,
      });
    } catch (error) {
      console.error(error);

      return res.status(500).json({
        success: false,
        message: "Failed to fetch admin application link.",
      });
    }
  },
);
router.post("/site-settings/application-link/list", async (req, res) => {
  try {
    const settings = await prisma.amigoApplicationLinks.findFirst({
      orderBy: {
        id: "asc",
      },
    });

    return res.json({
      success: true,
      data: settings,
    });
  } catch (error) {
    console.error(error);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch admin application link.",
    });
  }
});

router.post("/site-settings/seo", requireAdminAuth, async (req, res) => {
  try {
    const {
      metaTitle,
      metaKeyword,
      metaDescription,
      googleAnalyticsCode,
      googleMetaVerificationCode,
      tawk,
      facebookPixel,
      facebookDomain,
      pinterest,
      yandex,
      bing,
      norton,
    } = req.body;

    let result;

    const settings = await prisma.amigoGoogleSEO.findFirst();

    if (settings) {
      result = await prisma.amigoGoogleSEO.update({
        where: {
          id: settings.id,
        },
        data: {
          metaTitle,
          metaKeyword,
          metaDescription,
          googleAnalyticsCode,
          googleMetaVerificationCode,
          tawk,
          facebookPixel,
          facebookDomain,
          pinterest,
          yandex,
          bing,
          norton,
        },
      });
    } else {
      result = await prisma.amigoGoogleSEO.create({
        data: {
          metaTitle,
          metaKeyword,
          metaDescription,
          googleAnalyticsCode,
          googleMetaVerificationCode,
          tawk,
          facebookPixel,
          facebookDomain,
          pinterest,
          yandex,
          bing,
          norton,
        },
      });
    }

    return res.json({
      success: true,
      message: "Admin SEO link updated successfully.",
      data: result,
    });
  } catch (error) {
    console.error(error);

    return res.status(500).json({
      success: false,
      message: "Failed to update admin SEO.",
    });
  }
});

router.post("/site-settings/seo/view", requireAdminAuth, async (req, res) => {
  try {
    const settings = await prisma.amigoGoogleSEO.findFirst({
      orderBy: {
        id: "asc",
      },
    });

    return res.json({
      success: true,
      data: settings,
    });
  } catch (error) {
    console.error(error);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch admin SEO.",
    });
  }
});

router.post("/site-settings/view", async (req, res) => {
  try {
    const settings =
      await prisma.amigoGoogleSEO.findFirst({
        orderBy: {
          id: "asc",
        },
      });

    return res.json({
      success: true,
      data: settings,
    });
  } catch (error) {
    console.error(error);

    return res.status(500).json({
      success: false,
      message:
        "Failed to fetch admin SEO.",
    });
  }
}
);

router.post("/whatsapp-settings", requireAdminAuth, async (req, res) => {
  try {
    const {
      fbAccessToken,
      whatsappPhonenumberId,
      whatsappBusinessAccountId,
      whatsappAppId,
      appSecret,
      businessPortfolioId,
      whatsappLink,
    } = req.body;

    if (!fbAccessToken?.trim()) {
      return res.status(400).json({
        success: false,
        message: "Facebook Access Token is required.",
      });
    }

    if (!whatsappPhonenumberId?.trim()) {
      return res.status(400).json({
        success: false,
        message: "WhatsApp Phone Number ID is required.",
      });
    }

    if (!whatsappBusinessAccountId?.trim()) {
      return res.status(400).json({
        success: false,
        message: "WhatsApp Business Account ID is required.",
      });
    }

    if (!whatsappAppId?.trim()) {
      return res.status(400).json({
        success: false,
        message: "WhatsApp App ID is required.",
      });
    }

    if (!appSecret?.trim()) {
      return res.status(400).json({
        success: false,
        message: "App Secret is required.",
      });
    }

    if (!businessPortfolioId?.trim()) {
      return res.status(400).json({
        success: false,
        message: "Business Portfolio Id is required.",
      });
    }

    // ----------------------------------------
    // Check existing settings
    // ----------------------------------------

    const existingSettings = await prisma.amigoWhatsappSettings.findFirst();

    let result;

    // ========================================
    // UPDATE
    // ========================================

    if (existingSettings) {
      result = await prisma.amigoWhatsappSettings.update({
        where: {
          id: existingSettings.id,
        },

        data: {
          fbAccessToken: fbAccessToken.trim(),

          whatsappPhonenumberId: whatsappPhonenumberId.trim(),

          whatsappBusinessAccountId: whatsappBusinessAccountId.trim(),

          whatsappAppId: whatsappAppId.trim(),

          appSecret: appSecret.trim(),

          businessPortfolioId: businessPortfolioId.trim(),
          whatsappLink: whatsappLink?.trim() || null,
        },
      });

      return res.status(200).json({
        success: true,
        message: "WhatsApp settings updated successfully.",
        data: {
          id: result.id,
          whatsappPhonenumberId: result.whatsappPhonenumberId,
          whatsappBusinessAccountId: result.whatsappBusinessAccountId,
          whatsappAppId: result.whatsappAppId,
          appSecret: result.appSecret,
          businessPortfolioId: result.businessPortfolioId,
          updatedAt: result.updatedAt,
          whatsappLink: result.whatsappLink,
        },
      });
    }

    result = await prisma.amigoWhatsappSettings.create({
      data: {
        fbAccessToken: fbAccessToken.trim(),

        whatsappPhonenumberId: whatsappPhonenumberId.trim(),

        whatsappBusinessAccountId: whatsappBusinessAccountId.trim(),

        whatsappAppId: whatsappAppId.trim(),

        appSecret: appSecret.trim(),

        businessPortfolioId: businessPortfolioId.trim(),
      },
    });

    return res.status(201).json({
      success: true,
      message: "WhatsApp settings saved successfully.",
      data: {
        id: result.id,
        whatsappPhonenumberId: result.whatsappPhonenumberId,
        whatsappBusinessAccountId: result.whatsappBusinessAccountId,
        whatsappAppId: result.whatsappAppId,
        appSecret: result.appSecret,
        businessPortfolioId: result.businessPortfolioId,
        whatsappLink: whatsappLink?.trim() || null,
        createdAt: result.createdAt,
      },
    });
  } catch (error) {
    console.error("Failed to save WhatsApp settings:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to save WhatsApp settings.",
    });
  }
});

router.post("/whatsapp-settings/list", requireAdminAuth, async (req, res) => {
  try {
    const settings = await prisma.amigoWhatsappSettings.findFirst({
      orderBy: {
        id: "asc",
      },
    });

    if (!settings) {
      return res.status(200).json({
        success: true,
        message: "WhatsApp settings not configured.",
        data: null,
      });
    }

    return res.status(200).json({
      success: true,
      data: {
        id: settings.id,

        fbAccessToken: settings.fbAccessToken,

        whatsappPhonenumberId: settings.whatsappPhonenumberId,

        whatsappBusinessAccountId: settings.whatsappBusinessAccountId,

        whatsappAppId: settings.whatsappAppId,

        appSecret: settings.appSecret,

        businessPortfolioId: settings.businessPortfolioId,
        whatsappLink: settings.whatsappLink || "",

        createdAt: settings.createdAt,

        updatedAt: settings.updatedAt,
      },
    });
  } catch (error) {
    console.error("Failed to fetch WhatsApp settings:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch WhatsApp settings.",
    });
  }
});

router.post("/email-settings", requireAdminAuth, async (req, res) => {
  try {
    const {
      emailMode,
      mailerType,
      smtpHost,
      smtpPort,
      smtpEncryption,
      smtpUname,
      smtpPassword,
      fromName,
      fromEmail,
      domainSmtpPort,
      domainIncomingServer,
      domainOutgoingServer,
      domainSmtpUname,
      domainSmtpPassword,
    } = req.body;

    // ----------------------------------------
    // Validation
    // ----------------------------------------

    // if (!emailMode?.trim()) {
    //   return res.status(400).json({
    //     success: false,
    //     message: "Email Mode is required.",
    //   });
    // }

    // if (!mailerType?.trim()) {
    //   return res.status(400).json({
    //     success: false,
    //     message: "Mailer Type is required.",
    //   });
    // }

    // if (!smtpHost?.trim()) {
    //   return res.status(400).json({
    //     success: false,
    //     message: "SMTP Host is required.",
    //   });
    // }

    // if (!smtpPort) {
    //   return res.status(400).json({
    //     success: false,
    //     message: "SMTP Port is required.",
    //   });
    // }

    // if (!smtpUname?.trim()) {
    //   return res.status(400).json({
    //     success: false,
    //     message: "SMTP Username is required.",
    //   });
    // }

    // if (!smtpPassword?.trim()) {
    //   return res.status(400).json({
    //     success: false,
    //     message: "SMTP Password is required.",
    //   });
    // }

    // if (!fromEmail?.trim()) {
    //   return res.status(400).json({
    //     success: false,
    //     message: "From Email is required.",
    //   });
    // }

    // ----------------------------------------
    // Check existing settings
    // ----------------------------------------

    const existingSettings = await prisma.amigoEmailSettings.findFirst({
      orderBy: {
        id: "asc",
      },
    });

    let result;

    // ========================================
    // UPDATE
    // ========================================

    if (existingSettings) {
      result = await prisma.amigoEmailSettings.update({
        where: {
          id: existingSettings.id,
        },

        data: {
          emailMode: emailMode.trim(),
          mailerType: mailerType.trim(),
          smtpHost: smtpHost.trim(),
          smtpPort: Number(smtpPort),
          smtpEncryption: smtpEncryption?.trim() || null,
          smtpUname: smtpUname.trim(),
          smtpPassword: smtpPassword.trim(),
          fromName: fromName?.trim() || null,
          fromEmail: fromEmail.trim(),
          domainSmtpPort: domainSmtpPort ? Number(domainSmtpPort) : null,
          domainIncomingServer: domainIncomingServer?.trim() || "",
          domainOutgoingServer: domainOutgoingServer?.trim() || "",
          domainSmtpUname: domainSmtpUname?.trim() || "",
          domainSmtpPassword: domainSmtpPassword?.trim() || "",
        },
      });

      return res.status(200).json({
        success: true,
        message: "Email settings updated successfully.",

        data: {
          id: result.id,
          emailMode: result.emailMode,
          mailerType: result.mailerType,
          smtpHost: result.smtpHost,
          smtpPort: result.smtpPort,
          smtpEncryption: result.smtpEncryption,
          smtpUname: result.smtpUname,
          fromName: result.fromName,
          fromEmail: result.fromEmail,
          domainSmtpPort: result.domainSmtpPort,
          domainIncomingServer: result.domainIncomingServer,
          domainOutgoingServer: result.domainOutgoingServer,
          domainSmtpUname: result.domainSmtpUname,
          dateAdded: result.dateAdded,
        },
      });
    }

    // ========================================
    // CREATE
    // ========================================

    result = await prisma.amigoEmailSettings.create({
      data: {
        emailMode: emailMode.trim(),
        mailerType: mailerType.trim(),
        smtpHost: smtpHost.trim(),
        smtpPort: Number(smtpPort),
        smtpEncryption: smtpEncryption?.trim() || null,
        smtpUname: smtpUname.trim(),
        smtpPassword: smtpPassword.trim(),
        fromName: fromName?.trim() || null,
        fromEmail: fromEmail.trim(),
        domainSmtpPort: domainSmtpPort ? Number(domainSmtpPort) : null,
        domainIncomingServer: domainIncomingServer?.trim() || "",
        domainOutgoingServer: domainOutgoingServer?.trim() || "",
        domainSmtpUname: domainSmtpUname?.trim() || "",
        domainSmtpPassword: domainSmtpPassword?.trim() || "",
        dateAdded: new Date(),
      },
    });

    return res.status(201).json({
      success: true,
      message: "Email settings saved successfully.",
      data: {
        id: result.id,
        emailMode: result.emailMode,
        mailerType: result.mailerType,
        smtpHost: result.smtpHost,
        smtpPort: result.smtpPort,
        smtpEncryption: result.smtpEncryption,
        smtpUname: result.smtpUname,
        fromName: result.fromName,
        fromEmail: result.fromEmail,
        domainSmtpPort: result.domainSmtpPort,
        domainIncomingServer: result.domainIncomingServer,
        domainOutgoingServer: result.domainOutgoingServer,
        domainSmtpUname: result.domainSmtpUname,
        dateAdded: result.dateAdded,
      },
    });
  } catch (error) {
    console.error("Failed to save Email settings:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to save Email settings.",
    });
  }
});

router.post("/email-settings/list", requireAdminAuth, async (req, res) => {
  try {
    const settings = await prisma.amigoEmailSettings.findFirst({
      orderBy: {
        id: "asc",
      },
    });

    if (!settings) {
      return res.status(200).json({
        success: true,
        message: "Email settings not configured.",
        data: null,
      });
    }

    return res.status(200).json({
      success: true,

      data: {
        id: settings.id,
        emailMode: settings.emailMode,
        mailerType: settings.mailerType,
        smtpHost: settings.smtpHost,
        smtpPort: settings.smtpPort,
        smtpEncryption: settings.smtpEncryption,
        smtpUname: settings.smtpUname,
        // Don't send password to frontend
        smtpPassword: settings.smtpPassword,
        fromName: settings.fromName,
        fromEmail: settings.fromEmail,
        domainSmtpPort: settings.domainSmtpPort,
        domainIncomingServer: settings.domainIncomingServer,
        domainOutgoingServer: settings.domainOutgoingServer,
        domainSmtpUname: settings.domainSmtpUname,
        // Don't send password to frontend
        domainSmtpPassword: settings.domainSmtpPassword,
        dateAdded: settings.dateAdded,
      },
    });
  } catch (error) {
    console.error("Failed to fetch Email settings:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch Email settings.",
    });
  }
});

const PROVIDERS = {
  postman: ["apiKey"],
  metalRate: ["baseUrl", "email", "password", "apiKey", "expiryDate"],
  currency: ["apiKey"],
  screening: ["baseUrl", "email", "password", "apiKey", "expiryDate"],
};

router.post("/apiKey-settings", requireAdminAuth, async (req, res) => {
  try {
    const { provider, config = {} } = req.body;
    const fields = PROVIDERS[provider];

    if (!fields) {
      return res.status(400).json({
        success: false,
        message: "Invalid provider.",
      });
    }

    const next = {};
    for (const f of fields) {
      next[f] = String(config[f] ?? "").trim();
    }

    console.log("screening: ", next);

    await prisma.amigoApiKey.upsert({
      where: { provider },
      update: { config: next },
      create: { provider, config: next },
    });

    return res.status(200).json({
      success: true,
      message: "API settings saved successfully.",
    });
  } catch (error) {
    console.error("Failed to save API Key settings:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to save API Key settings.",
    });
  }
});

router.post("/apiKey-settings/list", requireAdminAuth, async (req, res) => {
  try {
    const rows = await prisma.amigoApiKey.findMany();
    const data = {};

    for (const row of rows) {
      if (PROVIDERS[row.provider]) data[row.provider] = row.config || {};
    }

    return res.status(200).json({ success: true, data });
  } catch (error) {
    console.error("Failed to fetch API Key settings:", error);

    return res.status(500).json({
      success: false,
      message: error.message, // ✅ fixed: 'err' → 'error'
    });
  }
});

const path = require("path");
const fs = require("fs");

const SUPPORTED_LANGS = ["en", "ta", "hi", "ma", "ka", "te", "ar"];
const langTranslations = {};

for (const lang of SUPPORTED_LANGS) {
  const filePath = path.join(__dirname, "../lang/translation", `${lang}.json`);
  try {
    langTranslations[lang] = JSON.parse(fs.readFileSync(filePath, "utf-8"));
  } catch (e) {
    console.warn(`[i18n] Missing or invalid: ${lang}.json (${filePath})`);
    langTranslations[lang] = {};
  }
}

/* "ta-IN", "TA", "ta,en;q=0.9" -> "ta". Unknown -> "en" */
function normalizeLang(raw) {
  const l = String(raw || "en")
    .toLowerCase()
    .split(/[-_,;]/)[0]
    .trim();
  return SUPPORTED_LANGS.includes(l) ? l : "en";
}

/* Translate a key. Falls back to English, then to the key itself. */
function t(key, lang = "en") {
  const val = langTranslations[lang]?.[key];
  if (val === undefined && lang !== "en") {
    console.warn(`[i18n] missing "${key}" for "${lang}"`);
  }
  return val ?? langTranslations.en?.[key] ?? key;
}

/* Translate a key, but return `fallback` (e.g. DB text) if key does not exist. */
function tOr(key, lang, fallback = "") {
  const val = langTranslations[lang]?.[key] ?? langTranslations.en?.[key];
  return val !== undefined ? val : fallback;
}

/*
 * Resolve a DB value that may be a plain string OR an object of
 * translations, e.g. { "en": "Rates", "ta": "விலை" }
 */
function L(value, lang) {
  if (value && typeof value === "object" && !Array.isArray(value)) {
    return value[lang] ?? value.en ?? Object.values(value)[0] ?? "";
  }
  return value ?? "";
}

/*
 * Import the shared i18n helpers (utils/i18n.js exporting
 * normalizeLang, t, tOr, L). Without this, t() is undefined and the route fails.
 */
// const { normalizeLang, t, tOr, L } = require("../utils/i18n");

// TODO: put your real FAB image URL here (your paste had "...")
const FAB_IMAGE_URL = "https://dhandigi.dhandigigold.com/api/uploads/fab-image.png";

const APP_IMAGE_BASE = "https://dhandigi.dhandigigold.com/api/uploads";

const APP_IMAGE_FILES = {
  "buy-gold-silver": "buy-gold-silver",
  "change-language": "change-language",
  "create-mpin": "create-mpin",
  "gold-coin": "gold-bars",
  "gold-jar": "gold-jar",
  "join-chit": "join-chit",
  "pig-wallet": "wallet",
  "redeem-gold-silver": "redeem-gold-silver",
  "savings-calculator": "savings-calculator",
  "silver-coin": "silver-bars",
  "silver-jar": "",
  support: "support",
  transactions: "transactions",
  "verify-otp": "verify-otp",
  welcome: "welcome",
  coupon: "coupon",
  "redeem-weight": "redeem-weight",
  "join-plan": "join-plan",
  "chit-coin": "chit-coin",
  "referral-savings": "referral-savings",
  "referral-tree": "referral-tree",
  "rupee-coin": "rupee-coin",
  "special-offer-popup-bg": "",
  welcome_trust_image: "welcome_trust_image",
  "sona-Dhan-store": "sona-Dhan-store",
  "my-savings-jar": "my-savings-jar", // ← add this line
  "home_bg_image": "bg-wavey", // NEW
};

const STATIC_APP_IMAGES = Object.fromEntries(
  Object.entries(APP_IMAGE_FILES).map(([key, file]) => [
    key,
    `${APP_IMAGE_BASE}/${file}.png`,
  ]),
);
const { getMcxRates } = require("../utils/mcxRates");

router.post("/app-site-settings", async (req, res) => {
  try {
    // Reads lang (what the app sends), or language, query, or header
    const language = normalizeLang(
      req.body?.lang ||
      req.body?.language ||
      req.query?.lang ||
      req.headers["accept-language"],
    );

    const [adminSettings, mobileContent, kycSettings, popupData, liveRates, activeTheme] =
      await Promise.all([
        prisma.amigoAdminSetting.findFirst(),

        prisma.amigoMobileContentNew.findFirst({
          orderBy: { id: "desc" },
        }),

        prisma.amigoKycSettings.findFirst({
          orderBy: { id: "asc" },
        }),

        prisma.amigoPopupManagement.findFirst({
          where: { status: "1", popupType: "GENERAL" },
          orderBy: { id: "desc" },
        }),
        getMcxRates({ maxAgeMs: 5 * 60 * 1000, timeoutMs: 5000 }), // ← ADD THIS

        prisma.amigoAppTheme.findFirst({ where: { isActive: true } }),
      ]);



    // Returns dynamicValue if set, else staticValue
    const value = (dynamicValue, staticValue = "") => {
      return dynamicValue !== null &&
        dynamicValue !== undefined &&
        dynamicValue !== ""
        ? dynamicValue
        : staticValue;
    };

    // Same as value(), but the DB value may be a per-language object
    // e.g. { "en": "...", "kn": "..." }
    const lv = (dynamicValue, staticValue = "") =>
      value(L(dynamicValue, language), staticValue);

    // ----------------------------------------------------
    // KYC values
    // ----------------------------------------------------

    const aadhaarMandatory = kycSettings?.aadhaarMandatory ? 1 : 0;
    const panMandatory = kycSettings?.panMandatory ? 1 : 0;
    const bankMandatory = kycSettings?.bankMandatory ? 1 : 0;

    // ----------------------------------------------------
    // Response
    // ----------------------------------------------------

    return res.status(200).json({
      text: "Success",

      message: "Site settings fetched successfully",

      data: {
        language,

        // ==================================================
        // SITE DETAILS - DYNAMIC
        // ==================================================

        site_url: value(
          adminSettings?.companyUrl,
          "https://www.dhandigigold.com/",
        ),

        site_name: value(adminSettings?.companyName, "Sona Dhan"),

        site_contact_mail: value(
          adminSettings?.companyContactEmail,
          "support@dhandigigold.com",
        ),

        site_contact_number: value(
          adminSettings?.companyContactMobileNumber,
          "+919791404069",
        ),

        site_contact_whatsapp: value(
          adminSettings?.companyWhatsappNumber,
          "+919791404069",
        ),

        site_gst_number: value(
          adminSettings?.companyGSTNumber,
          "",
        ),

        site_register_number: value(
          adminSettings?.companyRegisterNumber,
          "",
        ),

        site_registered_address: lv(
          adminSettings?.companyRegisteredOfficeAddress,
          "Door No: 1/190, C3/1, Ring Rd Cir, Viraganur, Madurai, Tamil Nadu 625009",
        ),

        mobile_app_splash_logo: value(
          getImageUrl(adminSettings?.mobileSplashLogo),
          "",
        ),

        mobile_app_logo: value(getImageUrl(adminSettings?.mobileAppLogo), ""),

        mobile_app_splash_video: value(
          getImageUrl(adminSettings?.mobileAppSplashVideo),
          "",
        ),

        mobile_splash_type: value(adminSettings?.mobileSplashType, "image"),

        mobile_splash_video_duration: value(
          adminSettings?.splashVideoDuration,
          8,
        ),

        app_loader: value(getImageUrl(adminSettings?.appLoader), ""),

        // ==================================================
        // GOLD / SILVER RATES - STATIC (as in your current API)
        // ==================================================

        save_gold_rate: "3",
        save_gold_gst: "14290",
        before_gold_gst: "3",
        after_gold_gst: "3",
        save_gold_rate_updated_time: "18-08-2026 / 11:45 am",
        twentytwok_gold_rate: "14290",
        twentyfourk_gold_rate: "15969",
        silver_rate: "255",
        sterling_silver_rate: "256.00",

        silver_gst: "3",
        sell_gold_rate: "9616",
        sell_silver_rate: "247",

        // ==================================================
        // CONTENT - DYNAMIC (can be a plain string or per-language object)
        // ==================================================

        delete_account_content: lv(
          mobileContent?.deleteAccountContent,
          tOr(
            "site_delete_account_content",
            language,
            "<h1><strong>What happens when you delete your Account?</strong></h1><p><strong>We’re sorry to see you go! Deleting your Sona Dhan account will permanently remove all your data, including DigiGold/DigiSilver savings and transaction history. This action cannot be undone.</strong></p>",
          ),
        ),

        delete_account_alert_content: lv(
          mobileContent?.deleteAccountAlertContent,
          tOr(
            "site_delete_account_alert_content",
            language,
            "Are you sure you want to delete?",
          ),
        ),

        savings_calculator_content: lv(
          mobileContent?.savingsCalculatorContent,
          tOr(
            "site_savings_calculator_content",
            language,
            "Note: Estimated values are provided by the calculator, but rates may change depending on the fluctuating gold price in the market.",
          ),
        ),

        purchase_gold_content: lv(
          mobileContent?.purchaseGoldContent ||
          adminSettings?.purchaseGoldContent,
          "",
        ),

        sell_gold_content: lv(
          mobileContent?.sellGoldContent || adminSettings?.sellGoldContent,
          "",
        ),

        // ==================================================
        // SITE / APP MODE - DYNAMIC
        // ==================================================

        site_mode: adminSettings?.webMode === 1 ? "MAINTENANCE" : "LIVE",

        site_mode_message: lv(adminSettings?.webMessage, ""),

        mob_app_mode: adminSettings?.appMode === 1 ? "MAINTENANCE" : "LIVE",

        mob_mode_message: lv(adminSettings?.appMessage, ""),

        // ==================================================
        // PAYMENT - STATIC
        // ==================================================

        pay_mode: "",

        test_payment_key_id: "rzp_test_5eEWoohI8DfzRD",

        live_payment_key_id:
          "NDg3NTRmYgyrtgmQtMjAwZS00ZWY5LThiMTEtOTIzZmI4ODQ3NDc4",

        payment_charge_content: tOr(
          "site_payment_charge_content",
          language,
          "Credit/Debit card & Net Banking transactions may incur transaction fees, which are charged by the payment gateway provider. We do not receive any portion of these fees.",
        ),

        // ==================================================
        // LOGOS / IMAGES
        // ==================================================

        logo_image: value(getImageUrl(adminSettings?.websiteLogo), ""),

        site_v_logo: value(getImageUrl(adminSettings?.favicon), ""),

        mobile_app_inner_logo: value(
          getImageUrl(adminSettings?.mobileAppLogo),
          "",
        ),

        // ==================================================
        // WEIGHT CONTENT
        // ==================================================

        gold_weight_content: tOr(
          "site_gold_weight_content",
          language,
          "24KT Per Gram",
        ),

        silver_weight_content: tOr(
          "site_silver_weight_content",
          language,
          "999 Per Gram",
        ),

        sterling_silver_weight_content: tOr(
          "site_sterling_silver_weight_content",
          language,
          "925 Per Gram",
        ),

        // ==================================================
        // PHONEPE - STATIC
        // ==================================================

        phonepe_merchant_id: "M23VVU7PerygtertKG84Y",

        phonepe_mode: "PRODUCTION",

        // ==================================================
        // STATIC APP IMAGES (same keys and URLs as before)
        // ==================================================

        ...STATIC_APP_IMAGES,

        // ==================================================
        // POPUP - DYNAMIC
        // ==================================================

        popup_image: popupData?.image
          ? getImageUrl(`popup/${popupData.image}`)
          : "",
        popup_title: lv(popupData?.title, ""),
        popup_description: lv(popupData?.description, ""),
        popup_button_text: lv(popupData?.buttonValue, ""),
        popup_navigation: value(popupData?.navigation, "buy-gold"),

        popup_everytime: "0",
        gold_rate_down: String(liveRates.goldRateDown),
        silver_rate_down: String(liveRates.silverRateDown),  // ← add

        // ==================================================
        // SELL GOLD STORE
        // ==================================================

        sell_gold_store_title: tOr(
          "site_sell_gold_store_title",
          language,
          "Redeem By Shop",
        ),

        sell_gold_store_content: tOr(
          "site_sell_gold_store_content",
          language,
          "Thanks for contacting us!",
        ),

        // ==================================================
        // ADDRESS LOCATIONS - STATIC
        // ==================================================

        address_locations: [
          {
            id: "1",
            address: lv(
              adminSettings?.companyRegisteredOfficeAddress,
              "Door No: 1/190, C3/1, Ring Rd Cir, Viraganur, Madurai, Tamil Nadu 625009",
            ),
            landmark: "ARS Complex",
            name: "Sona S",
            email: value(
              adminSettings?.companyContactEmail,
              "sales@dhandigigold.com",
            ),
            image: adminSettings?.storeImage
              ? getImageUrl(adminSettings.storeImage)
              : STATIC_APP_IMAGES["sona-Dhan-store"] || "",

            contact_person: "Anand Kumar",
            contact_number: value(
              adminSettings?.companyContactMobileNumber,
              "9791404069",
            ),
            whatsapp_number: value(
              adminSettings?.companyWhatsappNumber,
              "9791404069",
            ),
            opening_time: "10 am",
            closing_time: "8 pm",
            map: value(
              adminSettings?.mapLocation,
              "https://maps.app.goo.gl/cTQYqWKVfstEgPt8A",
            ),
            showroom_name: "",
            store_type: "1",
            latitude: "",
            longitude: "",
            status: tOr("site_status_active", language, "Active"),
            branch_type: tOr(
              "site_branch_registered_address",
              language,
              "Registered Address",
            ),
          },
        ],

        // ==================================================
        // PHYSICAL LOAN
        // ==================================================

        physical_loan_title: tOr(
          "site_physical_loan_title",
          language,
          "Physical Loan",
        ),

        physical_loan_content: tOr(
          "site_physical_loan_content",
          language,
          "Visit our store to easily secure a loan against your gold or jewelry—quick, safe, and hassle-free!",
        ),

        // ==================================================
        // METAL TOGGLE - STATIC
        // ==================================================

        metal_toggle: "3",
        metal_toggle_sell: "3",

        // ==================================================
        // COLORS - STATIC
        // ==================================================

        // COLORS - from the active theme (Admin > Site Settings > App Theme)
        primary_color: activeTheme?.primaryColor ?? "",
        secondary_color: activeTheme?.secondaryColor ?? "",
        button_color: activeTheme?.buttonColor ?? "",
        on_primary: activeTheme?.onPrimary ?? "",
        on_secondary: activeTheme?.onSecondary ?? "",
        primary_gradient: activeTheme?.primaryGradient ?? [],
        button_gradient: activeTheme?.buttonGradient ?? [],
        button_bg_gradient: activeTheme?.buttonBgGradient ?? [],

        // ==================================================
        // DIGI CONTENT
        // ==================================================

        show_digi_content: "1",

        // ==================================================
        // BOTTOM NAVIGATION - TRANSLATED
        // ==================================================

        bottom_nav_items: [
          {
            icon: "home",
            label: t("nav_home", language),
            route_key: "home",
          },
          {
            icon: "card_giftcard",
            label: t("nav_my_order", language),
            route_key: "orders",
          },
          {
            icon: "",
            label: "",
            route_key: "save-gold",
            is_fab: true,
            fab_image_url: FAB_IMAGE_URL,
          },
          {
            icon: "payment",
            label: t("nav_transactions", language),
            route_key: "transactions",
          },
          {
            icon: "account_circle",
            label: t("nav_my_account", language),
            route_key: "account",
          },
        ],

        // ==================================================
        // USER IP - STATIC
        // ==================================================

        user_ip: "202.141.104.148",

        // ==================================================
        // KYC SETTINGS - DYNAMIC
        // ==================================================

        kyc_mandatory: {
          aadhar_front: aadhaarMandatory,
          aadhar_back: 1,
          pan_front: panMandatory,
          pan_back: 0,
        },

        mandatory_docs: {
          bank: bankMandatory.toString(),
          aadhar: aadhaarMandatory.toString(),
          pan: panMandatory.toString(),
        },
      },
    });
  } catch (error) {
    console.error("Site settings API error:", error);

    return res.status(500).json({
      text: "Error",
      message: error.message,
      data: {},
    });
  }
});


// // LIST
// router.post(
//   "/site-settings/web-themes/list",
//   requireAdminAuth,
//   async (req, res) => {
//     try {
//       const rows = await prisma.amigoWebTheme.findMany({
//         orderBy: [{ isActive: "desc" }, { id: "desc" }],
//       });
//       return res.json({ success: true, data: rows.map(themeToApi) });
//     } catch (error) {
//       console.error(error);
//       return res
//         .status(500)
//         .json({ success: false, message: "Failed to fetch themes." });
//     }
//   },
// );

// // LIST
// router.post(
//   "/site-settings/web-themes/lst",
//   async (req, res) => {
//     try {
//       const rows = await prisma.amigoWebTheme.findMany({
//         orderBy: [{ isActive: "desc" }, { id: "desc" }],
//       });
//       return res.json({ success: true, data: rows.map(themeToApi) });
//     } catch (error) {
//       console.error(error);
//       return res
//         .status(500)
//         .json({ success: false, message: "Failed to fetch themes." });
//     }
//   },
// );

// // CREATE (the first theme becomes active automatically)
// router.post(
//   "/site-settings/web-themes/create",
//   requireAdminAuth,
//   async (req, res) => {
//     try {
//       const err = validateTheme(req.body);
//       if (err) return res.status(400).json({ success: false, message: err });

//       const activeCount = await prisma.amigoWebTheme.count({
//         where: { isActive: true },
//       });
//       const row = await prisma.amigoWebTheme.create({
//         data: { ...themeToDb(req.body), isActive: activeCount === 0 },
//       });
//       return res.json({
//         success: true,
//         message: "Theme created successfully.",
//         data: themeToApi(row),
//       });
//     } catch (error) {
//       console.error(error);
//       return res
//         .status(500)
//         .json({ success: false, message: "Failed to create theme." });
//     }
//   },
// );

// // UPDATE
// router.post(
//   "/site-settings/web-themes/update",
//   requireAdminAuth,
//   async (req, res) => {
//     try {
//       const id = Number(req.body.id);
//       if (!Number.isInteger(id) || id <= 0)
//         return res
//           .status(400)
//           .json({ success: false, message: "Valid theme id is required." });

//       const err = validateTheme(req.body);
//       if (err) return res.status(400).json({ success: false, message: err });

//       const exists = await prisma.amigoWebTheme.findUnique({ where: { id } });
//       if (!exists)
//         return res
//           .status(404)
//           .json({ success: false, message: "Theme not found." });

//       const row = await prisma.amigoWebTheme.update({
//         where: { id },
//         data: themeToDb(req.body),
//       });
//       return res.json({
//         success: true,
//         message: "Theme updated successfully.",
//         data: themeToApi(row),
//       });
//     } catch (error) {
//       console.error(error);
//       return res
//         .status(500)
//         .json({ success: false, message: "Failed to update theme." });
//     }
//   },
// );

// // SET ACTIVE
// router.post(
//   "/site-settings/web-themes/activate",
//   requireAdminAuth,
//   async (req, res) => {
//     try {
//       const id = Number(req.body.id);
//       if (!Number.isInteger(id) || id <= 0)
//         return res
//           .status(400)
//           .json({ success: false, message: "Valid theme id is required." });

//       const exists = await prisma.amigoWebTheme.findUnique({ where: { id } });
//       if (!exists)
//         return res
//           .status(404)
//           .json({ success: false, message: "Theme not found." });

//       await prisma.$transaction([
//         prisma.amigoWebTheme.updateMany({
//           where: { isActive: true },
//           data: { isActive: false },
//         }),
//         prisma.amigoWebTheme.update({
//           where: { id },
//           data: { isActive: true },
//         }),
//       ]);
//       return res.json({ success: true, message: "Theme activated." });
//     } catch (error) {
//       console.error(error);
//       return res
//         .status(500)
//         .json({ success: false, message: "Failed to activate theme." });
//     }
//   },
// );

// // DELETE (the active theme can't be deleted)
// router.post(
//   "/site-settings/web-themes/delete",
//   requireAdminAuth,
//   async (req, res) => {
//     try {
//       const id = Number(req.body.id);
//       if (!Number.isInteger(id) || id <= 0)
//         return res
//           .status(400)
//           .json({ success: false, message: "Valid theme id is required." });

//       const row = await prisma.amigoWebTheme.findUnique({ where: { id } });
//       if (!row)
//         return res
//           .status(404)
//           .json({ success: false, message: "Theme not found." });
//       if (row.isActive)
//         return res.status(400).json({
//           success: false,
//           message:
//             "This theme is active. Activate another theme first, then delete it.",
//         });

//       await prisma.amigoWebTheme.delete({ where: { id } });
//       return res.json({
//         success: true,
//         message: "Theme deleted successfully.",
//       });
//     } catch (error) {
//       console.error(error);
//       return res
//         .status(500)
//         .json({ success: false, message: "Failed to delete theme." });
//     }
//   },
// );

// const WEB_THEME_COLOR_KEYS = [
//   // Brand
//   "primary",
//   "primaryDark",
//   "primaryLight",
//   "accent",
//   "accentDark",
//   // Surfaces & borders
//   "background",
//   "viewBackground",
//   "cardBackground",
//   "modalBg",
//   "border",
//   // Text & tabs
//   "foreground",
//   "text",
//   "textDark",
//   "textPrimary",
//   "textMuted",
//   "tabActive",
//   "tabInActive",
//   // Buttons, inputs & validation
//   "buttonBg",
//   "buttonText",
//   "inputBackground",
//   "dropDownBg",
//   "validation",
//   // Base palette
//   "black",
//   "white",
//   "ashGrey",
//   "red",
//   "green",
// ];

// const WEB_HEX_OR_RGBA_REGEX =
//   /^(#([0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})|rgba?\(\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*\d{1,3}(\s*,\s*([01]|0?\.\d+|1\.0+))?\s*\))$/i;

// const isValidWebCssColor = (val) =>
//   typeof val === "string" && WEB_HEX_OR_RGBA_REGEX.test(val.trim());

// const cleanWebColorMap = (obj) => {
//   if (!obj || typeof obj !== "object" || Array.isArray(obj)) return {};
//   return Object.fromEntries(
//     Object.entries(obj)
//       .filter(([k, v]) => k && String(k).trim() && v !== null && v !== undefined)
//       .map(([k, v]) => [String(k).trim(), String(v).trim()])
//   );
// };

// const validateWebTheme = (body) => {
//   if (!body?.name || !String(body.name).trim()) {
//     return "Theme name is required.";
//   }

//   if (!body.colors || typeof body.colors !== "object" || Array.isArray(body.colors)) {
//     return "Theme colors object is required.";
//   }

//   for (const key of WEB_THEME_COLOR_KEYS) {
//     const val = body.colors[key];
//     if (!val || !String(val).trim()) {
//       return `Color "${key}" is required.`;
//     }
//     if (!isValidWebCssColor(val)) {
//       return `Invalid color format for "${key}": ${val}`;
//     }
//   }

//   for (const [key, val] of Object.entries(body.colors)) {
//     if (!/^[a-zA-Z][a-zA-Z0-9_-]*$/.test(key)) {
//       return `Invalid color key "${key}".`;
//     }
//     if (!isValidWebCssColor(val)) {
//       return `Invalid color format for "${key}": ${val}`;
//     }
//   }

//   if (body.customColors !== undefined && body.customColors !== null) {
//     if (typeof body.customColors !== "object" || Array.isArray(body.customColors)) {
//       return "customColors must be a key-value object.";
//     }
//     for (const [key, val] of Object.entries(body.customColors)) {
//       const trimmedKey = String(key).trim();
//       if (!/^[a-zA-Z][a-zA-Z0-9_-]*$/.test(trimmedKey)) {
//         return `Invalid extra field name "${key}". Use letters, numbers, - or _.`;
//       }
//       if (WEB_THEME_COLOR_KEYS.includes(trimmedKey)) {
//         return `Extra field "${trimmedKey}" already exists in defined fields.`;
//       }
//       if (!isValidWebCssColor(val)) {
//         return `Invalid color value for extra field "${trimmedKey}": ${val}`;
//       }
//     }
//   }

//   return null;
// };

// const webThemeToApi = (row) => {
//   const colors = row.colors || {};
//   const customColors = row.customColors || {};
//   return {
//     id: row.id,
//     name: row.name,
//     is_active: row.isActive,
//     colors,
//     customColors,
//     allColors: { ...colors, ...customColors },
//     updated_at: row.updatedAt,
//   };
// };

// const webThemeToDb = (body) => ({
//   name: String(body.name).trim(),
//   colors: cleanWebColorMap(body.colors),
//   customColors: cleanWebColorMap(body.customColors),
// });

// // PUBLIC: Active web theme strictly from DB (or null if none)
// router.get("/site-settings/web-themes/active", async (req, res) => {
//   try {
//     const active = await prisma.amigoWebTheme.findFirst({
//       where: { isActive: true },
//     });
//     return res.json({
//       success: true,
//       data: active ? webThemeToApi(active) : null,
//     });
//   } catch (error) {
//     console.error(error);
//     return res
//       .status(500)
//       .json({ success: false, message: "Failed to load active theme." });
//   }
// });

// // ADMIN: List web themes
// router.post("/site-settings/web-themes/list", requireAdminAuth, async (req, res) => {
//   try {
//     const rows = await prisma.amigoWebTheme.findMany({
//       orderBy: { id: "asc" },
//     });
//     return res.json({
//       success: true,
//       data: rows.map(webThemeToApi),
//     });
//   } catch (error) {
//     console.error(error);
//     return res
//       .status(500)
//       .json({ success: false, message: "Failed to list themes." });
//   }
// });

// // ADMIN: Create web theme
// router.post("/site-settings/web-themes/create", requireAdminAuth, async (req, res) => {
//   try {
//     const err = validateWebTheme(req.body);
//     if (err) return res.status(400).json({ success: false, message: err });

//     const activeCount = await prisma.amigoWebTheme.count({
//       where: { isActive: true },
//     });
//     const row = await prisma.amigoWebTheme.create({
//       data: { ...webThemeToDb(req.body), isActive: activeCount === 0 },
//     });
//     return res.json({
//       success: true,
//       message: "Theme created successfully.",
//       data: webThemeToApi(row),
//     });
//   } catch (error) {
//     console.error(error);
//     return res
//       .status(500)
//       .json({ success: false, message: "Failed to create theme." });
//   }
// });

// // ADMIN: Update web theme
// router.post("/site-settings/web-themes/update", requireAdminAuth, async (req, res) => {
//   try {
//     const id = Number(req.body?.id);
//     if (!id) {
//       return res.status(400).json({ success: false, message: "Theme id is required." });
//     }

//     const existing = await prisma.amigoWebTheme.findUnique({ where: { id } });
//     if (!existing) {
//       return res.status(404).json({ success: false, message: "Theme not found." });
//     }

//     const err = validateWebTheme(req.body);
//     if (err) return res.status(400).json({ success: false, message: err });

//     const row = await prisma.amigoWebTheme.update({
//       where: { id },
//       data: webThemeToDb(req.body),
//     });
//     return res.json({
//       success: true,
//       message: "Theme updated successfully.",
//       data: webThemeToApi(row),
//     });
//   } catch (error) {
//     console.error(error);
//     return res
//       .status(500)
//       .json({ success: false, message: "Failed to update theme." });
//   }
// });

// // ADMIN: Activate web theme
// router.post("/site-settings/web-themes/activate", requireAdminAuth, async (req, res) => {
//   try {
//     const id = Number(req.body?.id);
//     if (!id) {
//       return res.status(400).json({ success: false, message: "Theme id is required." });
//     }

//     const existing = await prisma.amigoWebTheme.findUnique({ where: { id } });
//     if (!existing) {
//       return res.status(404).json({ success: false, message: "Theme not found." });
//     }

//     await prisma.$transaction([
//       prisma.amigoWebTheme.updateMany({ data: { isActive: false } }),
//       prisma.amigoWebTheme.update({ where: { id }, data: { isActive: true } }),
//     ]);
//     return res.json({
//       success: true,
//       message: "Theme activated successfully.",
//     });
//   } catch (error) {
//     console.error(error);
//     return res
//       .status(500)
//       .json({ success: false, message: "Failed to activate theme." });
//   }
// });

// // ADMIN: Delete web theme
// router.post("/site-settings/web-themes/delete", requireAdminAuth, async (req, res) => {
//   try {
//     const id = Number(req.body?.id);
//     if (!id) {
//       return res.status(400).json({ success: false, message: "Theme id is required." });
//     }

//     const target = await prisma.amigoWebTheme.findUnique({ where: { id } });
//     if (!target) {
//       return res.status(404).json({ success: false, message: "Theme not found." });
//     }
//     if (target.isActive) {
//       return res
//         .status(400)
//         .json({ success: false, message: "Cannot delete active theme." });
//     }

//     await prisma.amigoWebTheme.delete({ where: { id } });
//     return res.json({
//       success: true,
//       message: "Theme deleted successfully.",
//     });
//   } catch (error) {
//     console.error(error);
//     return res
//       .status(500)
//       .json({ success: false, message: "Failed to delete theme." });
//   }
// });


const cleanWebColorMap = (obj) => {
  if (!obj || typeof obj !== "object" || Array.isArray(obj)) return {};
  return Object.fromEntries(
    Object.entries(obj)
      .map(([k, v]) => [
        String(k ?? "").trim(),
        v === null || v === undefined ? "" : String(v).trim(),
      ])
      .filter(([k, v]) => k !== "" && v !== "")
  );
};

const validateWebTheme = (body) => {
  if (
    body?.colors !== undefined &&
    body?.colors !== null &&
    (typeof body.colors !== "object" || Array.isArray(body.colors))
  ) {
    return "colors must be a key-value object.";
  }

  if (
    body?.customColors !== undefined &&
    body?.customColors !== null &&
    (typeof body.customColors !== "object" || Array.isArray(body.customColors))
  ) {
    return "customColors must be a key-value object.";
  }

  return null;
};

const webThemeToApi = (row) => {
  const colors = cleanWebColorMap(row.colors);
  const customColors = cleanWebColorMap(row.customColors);
  return {
    id: row.id,
    name: row.name,
    is_active: row.isActive,
    colors,
    customColors,
    allColors: { ...colors, ...customColors },
    updated_at: row.updatedAt,
  };
};

const webThemeToDb = (body) => ({
  name: String(body?.name ?? "").trim() || "Untitled Theme",
  colors: cleanWebColorMap(body?.colors),
  customColors: cleanWebColorMap(body?.customColors),
});

// PUBLIC: Active web theme strictly from DB (or null if none)
router.get("/site-settings/web-themes/active", async (req, res) => {
  try {
    const active = await prisma.amigoWebTheme.findFirst({
      where: { isActive: true },
    });
    return res.json({
      success: true,
      data: active ? webThemeToApi(active) : null,
    });
  } catch (error) {
    console.error(error);
    return res
      .status(500)
      .json({ success: false, message: "Failed to load active theme." });
  }
});

// ADMIN: List web themes
router.post("/site-settings/web-themes/list", requireAdminAuth, async (req, res) => {
  try {
    const rows = await prisma.amigoWebTheme.findMany({
      orderBy: { id: "asc" },
    });
    return res.json({
      success: true,
      data: rows.map(webThemeToApi),
    });
  } catch (error) {
    console.error(error);
    return res
      .status(500)
      .json({ success: false, message: "Failed to list themes." });
  }
});

// ADMIN: Create web theme
router.post("/site-settings/web-themes/create", requireAdminAuth, async (req, res) => {
  try {
    const err = validateWebTheme(req.body);
    if (err) return res.status(400).json({ success: false, message: err });

    const activeCount = await prisma.amigoWebTheme.count({
      where: { isActive: true },
    });
    const row = await prisma.amigoWebTheme.create({
      data: { ...webThemeToDb(req.body), isActive: activeCount === 0 },
    });
    return res.json({
      success: true,
      message: "Theme created successfully.",
      data: webThemeToApi(row),
    });
  } catch (error) {
    console.error(error);
    return res
      .status(500)
      .json({ success: false, message: "Failed to create theme." });
  }
});

// ADMIN: Update web theme
router.post("/site-settings/web-themes/update", requireAdminAuth, async (req, res) => {
  try {
    const id = Number(req.body?.id);
    if (!id) {
      return res.status(400).json({ success: false, message: "Theme id is required." });
    }

    const existing = await prisma.amigoWebTheme.findUnique({ where: { id } });
    if (!existing) {
      return res.status(404).json({ success: false, message: "Theme not found." });
    }

    const err = validateWebTheme(req.body);
    if (err) return res.status(400).json({ success: false, message: err });

    const row = await prisma.amigoWebTheme.update({
      where: { id },
      data: webThemeToDb(req.body),
    });
    return res.json({
      success: true,
      message: "Theme updated successfully.",
      data: webThemeToApi(row),
    });
  } catch (error) {
    console.error(error);
    return res
      .status(500)
      .json({ success: false, message: "Failed to update theme." });
  }
});

// ADMIN: Activate web theme
router.post("/site-settings/web-themes/activate", requireAdminAuth, async (req, res) => {
  try {
    const id = Number(req.body?.id);
    if (!id) {
      return res.status(400).json({ success: false, message: "Theme id is required." });
    }

    const existing = await prisma.amigoWebTheme.findUnique({ where: { id } });
    if (!existing) {
      return res.status(404).json({ success: false, message: "Theme not found." });
    }

    await prisma.$transaction([
      prisma.amigoWebTheme.updateMany({ data: { isActive: false } }),
      prisma.amigoWebTheme.update({ where: { id }, data: { isActive: true } }),
    ]);
    return res.json({
      success: true,
      message: "Theme activated successfully.",
    });
  } catch (error) {
    console.error(error);
    return res
      .status(500)
      .json({ success: false, message: "Failed to activate theme." });
  }
});

// ADMIN: Delete web theme
router.post("/site-settings/web-themes/delete", requireAdminAuth, async (req, res) => {
  try {
    const id = Number(req.body?.id);
    if (!id) {
      return res.status(400).json({ success: false, message: "Theme id is required." });
    }

    const target = await prisma.amigoWebTheme.findUnique({ where: { id } });
    if (!target) {
      return res.status(404).json({ success: false, message: "Theme not found." });
    }
    if (target.isActive) {
      return res
        .status(400)
        .json({ success: false, message: "Cannot delete active theme." });
    }

    await prisma.amigoWebTheme.delete({ where: { id } });
    return res.json({
      success: true,
      message: "Theme deleted successfully.",
    });
  } catch (error) {
    console.error(error);
    return res
      .status(500)
      .json({ success: false, message: "Failed to delete theme." });
  }
});


module.exports = router;
