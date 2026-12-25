const express = require("express")
const router = express.Router();
const prisma = require('../prisma')
const bcrypt = require("bcryptjs")
const { requireAdminAuth } = require("../middleware/adminAuth");
const { upload } = require("../middleware/upload")

router.post("/change-password", requireAdminAuth, async (req, res) => {
  try {
    const { current_password, new_password, confirm_password } = req.body;

    if (!current_password || !new_password || !confirm_password) {
      return res.status(400).json({
        message: "All fields are required",
      });
    }

    if (new_password !== confirm_password) {
      return res.status(400).json({
        message: "New password and confirm password do not match",
      });
    }

    if (current_password === new_password) {
      return res.status(400).json({
        message: "New password cannot be the same as current password",
      });
    }

    const user = await prisma.user.findUnique({
      where: {
        id: req.user.id,
      },
    });

    if (!user) {
      return res.status(404).json({
        message: "User not found",
      });
    }

    const isMatch = await bcrypt.compare(
      current_password,
      user.passwordHash
    );

    if (!isMatch) {
      return res.status(400).json({
        message: "Current password is incorrect",
      });
    }

    const passwordHash = await bcrypt.hash(new_password, 10);

    await prisma.user.update({
      where: {
        id: user.id,
      },
      data: {
        passwordHash,
      },
    });

    return res.json({
      message: "Password changed successfully",
    });

  } catch (error) {
    console.error(error);

    return res.status(500).json({
      message: "Server error",
    });
  }
})

router.post("/admin-settings", requireAdminAuth,
  upload.fields([
    { name: "siteLogo", maxCount: 1 },
    { name: "siteMobileLogo", maxCount: 1 },
    { name: "feviconImage", maxCount: 1 },
    { name: "mobileAppSplashLogo", maxCount: 1 },
    { name: "mobileAppLogo", maxCount: 1 },
  ]),
  async (req, res) => {
    try {
      const {
        siteUrl,
        siteMailAddress,
        siteContactMail,
        siteContactNumber,
        siteContactWhatsapp,
        siteContactLandline,
        siteGst,
        siteRegNo,
        emailTitle,
        siteRegisteredAddress,
        siteMapLocation,
      } = req.body;

      if (
        !siteUrl ||
        !siteMailAddress ||
        !siteContactMail ||
        !siteContactNumber ||
        !siteContactWhatsapp ||
        !siteRegisteredAddress ||
        !siteMapLocation
      ) {
        return res.status(400).json({
          message: "Please fill all required fields.",
        });
      }

      const siteLogo = req.files?.siteLogo?.[0]?.filename;
      const siteMobileLogo = req.files?.siteMobileLogo?.[0]?.filename;
      const feviconImage = req.files?.feviconImage?.[0]?.filename;
      const mobileAppSplashLogo =
        req.files?.mobileAppSplashLogo?.[0]?.filename;
      const mobileAppLogo = req.files?.mobileAppLogo?.[0]?.filename;

      const settings = await prisma.amigoAdminSettings.findFirst();

      if (settings) {
        await prisma.amigoAdminSettings.update({
          where: {
            id: settings.id,
          },
          data: {
            siteUrl,
            siteMailAddress,
            siteContactMail,
            siteContactNumber,
            siteContactWhatsapp,
            siteContactLandline,
            siteGst,
            siteRegNo,
            emailTitle,
            siteRegisteredAddress,
            siteMapLocation,

            ...(siteLogo && { siteLogo }),
            ...(siteMobileLogo && { siteMobileLogo }),
            ...(feviconImage && { feviconImage }),
            ...(mobileAppSplashLogo && { mobileAppSplashLogo }),
            ...(mobileAppLogo && { mobileAppLogo }),
          },
        });
      } else {
        await prisma.amigoAdminSettings.create({
          data: {
            siteUrl,
            siteMailAddress,
            siteContactMail,
            siteContactNumber,
            siteContactWhatsapp,
            siteContactLandline,
            siteGst,
            siteRegNo,
            emailTitle,
            siteRegisteredAddress,
            siteMapLocation,
            siteLogo,
            siteMobileLogo,
            feviconImage,
            mobileAppSplashLogo,
            mobileAppLogo,
          },
        });
      }

      return res.json({
        message: "Admin settings saved successfully.",
      });
    } catch (error) {
      console.error(error);

      return res.status(500).json({
        message: "Server error",
      });
    }
  }
);

module.exports = router