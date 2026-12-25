const express = require("express");
const router = express.Router();

const prisma = require("../prisma");
const { requireAdminAuth } = require("../middleware/adminAuth");

const multer = require("multer");
const path = require("path");
const fs = require("fs");




// ============================================================
// UPLOAD DIRECTORY
// ============================================================

const uploadDir = path.join(
  __dirname,
  "..",
  "uploads",
  "home-sliders"
);

if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir, {
    recursive: true,
  });
}

// ============================================================
// MULTER STORAGE
// ============================================================

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, uploadDir);
  },

  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname);

    const filename = `${Date.now()}-${Math.round(
      Math.random() * 1e9
    )}${ext}`;

    cb(null, filename);
  },
});

// ============================================================
// MULTER
// ============================================================

const upload = multer({
  storage,

  fileFilter: (req, file, cb) => {
    const allowedTypes = [
      "image/jpeg",
      "image/jpg",
      "image/png",
      "image/webp",
    ];

    if (!allowedTypes.includes(file.mimetype)) {
      return cb(
        new Error(
          "Only JPG, JPEG, PNG and WEBP images are allowed"
        )
      );
    }

    cb(null, true);
  },

  limits: {
    fileSize: 10 * 1024 * 1024,
  },
});

// ============================================================
// HOME SLIDER UPLOAD FIELDS
// ============================================================

const homeSliderUpload = upload.fields([
  {
    name: "image",
    maxCount: 1,
  },
  {
    name: "image_mob",
    maxCount: 1,
  },
  {
    name: "image_mob_app",
    maxCount: 1,
  },
]);

// ============================================================
// HELPERS
// ============================================================

function getFilePath(file) {
  if (!file) return "";
  const baseUrl = process.env.BASE_URL || "https://www.dhandigigold.com";
  return `${baseUrl}/api/uploads/home-sliders/${file.filename}`;
}

function deleteUploadedFile(filePath) {
  if (!filePath) {
    return;
  }

  // Only delete files belonging to this slider folder
  if (!filePath.includes("/uploads/home-sliders/")) {
    return;
  }

  const filename = path.basename(filePath);

  const fullPath = path.join(
    uploadDir,
    filename
  );

  try {
    if (fs.existsSync(fullPath)) {
      fs.unlinkSync(fullPath);
    }
  } catch (error) {
    console.error(
      "Failed to delete uploaded file:",
      error
    );
  }
}

function toDisplayRow(row) {
  return {
    id: row.id.toString(),

    name: row.name || "",

    sliderText:
      row.sliderText || "",

    image:
      row.image || "",

    imageMob:
      row.imageMob || "",

    imageMobApp:
      row.imageMobApp || "",

    link:
      row.link || "",

    status:
      row.status || "1",

   buttonValue: row.buttonValue || "",

    created:
      row.created,

    sliderContent:
      row.sliderContent || "",

    textColor:
      row.textColor || "",
  };
}


// ============================================================
// LIST ALL
// POST /list-home-sliders
// ============================================================

router.post(
  "/list-home-sliders",
  requireAdminAuth,
  async (req, res) => {
    try {
      const rows =
        await prisma.amigoHomeSlider.findMany({
          orderBy: {
            id: "desc",
          },
        });

      return res.status(200).json({
        success: true,
        data: rows.map(toDisplayRow),
      });
    } catch (error) {
      console.error(
        "List home sliders error:",
        error
      );

      return res.status(500).json({
        success: false,
        message: "Failed to fetch home sliders",
      });
    }
  }
);

// ============================================================
// GET SINGLE
// POST /get-home-slider
// ============================================================

router.post(
  "/get-home-slider",
  requireAdminAuth,
  express.json(),
  async (req, res) => {
    try {
      const { id } = req.body || {};

      if (!id) {
        return res.status(400).json({
          success: false,
          message: "Slider id is required",
        });
      }

      const slider =
        await prisma.amigoHomeSlider.findUnique({
          where: {
            id: BigInt(id),
          },
        });

      if (!slider) {
        return res.status(404).json({
          success: false,
          message: "Home slider not found",
        });
      }

      return res.status(200).json({
        success: true,
        data: toDisplayRow(slider),
      });
    } catch (error) {
      console.error(
        "Get home slider error:",
        error
      );

      return res.status(500).json({
        success: false,
        message: "Failed to fetch home slider",
      });
    }
  }
);

// ============================================================
// CREATE
// POST /create-home-slider
// ============================================================


router.post(
  "/create-home-slider",
  requireAdminAuth,
  homeSliderUpload,
  async (req, res) => {
    try {
      // IMPORTANT:
      // Because this is multipart/form-data,
      // multer has already populated req.body.

      const body = req.body || {};
      
      console.log("Body: ", body);

      const name = body.name;
      const sliderText =
        body.slider_text ??
        body.sliderText ??
        "";

      const sliderContent =
        body.slider_content ??
        body.sliderContent ??
        "";

      const link = body.link ?? "";

      const textColor =
        body.text_color ??
        body.textColor ??
        "";

      const status =
        body.status ??
        "1";

      const buttonValue = body.button_value ?? "" 

      console.log("button value: ", buttonValue);

      if (
        !name ||
        !String(name).trim()
      ) {
        return res.status(400).json({
          success: false,
          message: "Name is required",
        });
      }

      // ========================================================
      // FILES
      // ========================================================

      const desktopFile =
        req.files?.image?.[0];

      const mobileFile =
        req.files?.image_mob?.[0];

      const mobileAppFile =
        req.files?.image_mob_app?.[0];

      // ========================================================
      // REQUIRED IMAGES
      // ========================================================

      if (!desktopFile) {
        return res.status(400).json({
          success: false,
          message: "Desktop image is required",
        });
      }

      if (!mobileFile) {
        return res.status(400).json({
          success: false,
          message: "Mobile image is required",
        });
      }

      if (!mobileAppFile) {
        return res.status(400).json({
          success: false,
          message:
            "Mobile app image is required",
        });
      }

      const image =
        getFilePath(desktopFile);

      const imageMob =
        getFilePath(mobileFile);

      const imageMobApp =
        getFilePath(mobileAppFile);

      // ========================================================
      // CREATE
      // ========================================================

      const slider =
        await prisma.amigoHomeSlider.create({
          data: {
            name: String(name).trim(),

            sliderText:
              String(sliderText),

            image,

            imageMob,

            imageMobApp,

            link:
              String(link),

            status:
              String(status),

            created:
              new Date(),

            sliderContent:
              String(sliderContent),

            textColor:
              textColor
                ? String(textColor)
                : null,

           buttonValue: buttonValue ? String(buttonValue) : null,
          },
        });

      return res.status(201).json({
        success: true,
        message:
          "Home slider created successfully",
        data: toDisplayRow(slider),
      });
    } catch (error) {
      console.error(
        "Create home slider error:",
        error
      );

      return res.status(500).json({
        success: false,
        message:
          error.message ||
          "Failed to create home slider",
      });
    }
  }
);

// ============================================================
// UPDATE
// POST /update-home-slider
// ============================================================

router.post(
  "/update-home-slider",
  requireAdminAuth,
  homeSliderUpload,
  async (req, res) => {
    try {
      const body = req.body || {};

      const {
        id,
      } = body;

      if (!id) {
        return res.status(400).json({
          success: false,
          message: "Slider id is required",
        });
      }

      const existing =
        await prisma.amigoHomeSlider.findUnique({
          where: {
            id: BigInt(id),
          },
        });

      if (!existing) {
        return res.status(404).json({
          success: false,
          message: "Home slider not found",
        });
      }

      // ========================================================
      // BODY VALUES
      // ========================================================

      const name =
        body.name;

      const sliderText =
        body.slider_text ??
        body.sliderText;

      const sliderContent =
        body.slider_content ??
        body.sliderContent;

      const link =
        body.link;

      const status =
        body.status;

      const textColor =
        body.text_color ??
        body.textColor;
       
      const buttonValue = body.button_value ?? "";  

      // ========================================================
      // UPDATE DATA
      // ========================================================

      const data = {};

      if (
        name !== undefined
      ) {
        data.name =
          String(name).trim();
      }

      if (
        sliderText !== undefined
      ) {
        data.sliderText =
          String(sliderText);
      }

      if (
        sliderContent !== undefined
      ) {
        data.sliderContent =
          String(sliderContent);
      }

      if (
        link !== undefined
      ) {
        data.link =
          String(link);
      }

      if (
        status !== undefined
      ) {
        data.status =
          String(status);
      }

      if (
        textColor !== undefined
      ) {
        data.textColor =
          textColor === ""
            ? null
            : String(textColor);
      }

      if( buttonValue !== undefined) {
        data.buttonValue = buttonValue == "" ? null : String(buttonValue);
      }

      // ========================================================
      // NEW DESKTOP IMAGE
      // ========================================================

      const desktopFile =
        req.files?.image?.[0];

      if (desktopFile) {
        const newImage =
          getFilePath(desktopFile);

        data.image = newImage;

        deleteUploadedFile(
          existing.image
        );
      }

      // ========================================================
      // NEW MOBILE IMAGE
      // ========================================================

      const mobileFile =
        req.files?.image_mob?.[0];

      if (mobileFile) {
        const newImageMob =
          getFilePath(mobileFile);

        data.imageMob =
          newImageMob;

        deleteUploadedFile(
          existing.imageMob
        );
      }

      // ========================================================
      // NEW MOBILE APP IMAGE
      // ========================================================

      const mobileAppFile =
        req.files?.image_mob_app?.[0];

      if (mobileAppFile) {
        const newImageMobApp =
          getFilePath(
            mobileAppFile
          );

        data.imageMobApp =
          newImageMobApp;

        deleteUploadedFile(
          existing.imageMobApp
        );
      }

      // ========================================================
      // UPDATE DATABASE
      // ========================================================

      const slider =
        await prisma.amigoHomeSlider.update({
          where: {
            id: BigInt(id),
          },

          data,
        });

      return res.status(200).json({
        success: true,
        message:
          "Home slider updated successfully",
        data: toDisplayRow(slider),
      });
    } catch (error) {
      console.error(
        "Update home slider error:",
        error
      );

      return res.status(500).json({
        success: false,
        message:
          error.message ||
          "Failed to update home slider",
      });
    }
  }
);

// ============================================================
// TOGGLE STATUS
// POST /toggle-home-slider
// ============================================================

router.post(
  "/toggle-home-slider",
  requireAdminAuth,
  express.json(),
  async (req, res) => {
    try {
      const { id } =
        req.body || {};

      if (!id) {
        return res.status(400).json({
          success: false,
          message: "Slider id is required",
        });
      }

      const existing =
        await prisma.amigoHomeSlider.findUnique({
          where: {
            id: BigInt(id),
          },
        });

      if (!existing) {
        return res.status(404).json({
          success: false,
          message:
            "Home slider not found",
        });
      }

      const newStatus =
        existing.status === "1"
          ? "0"
          : "1";

      const slider =
        await prisma.amigoHomeSlider.update({
          where: {
            id: BigInt(id),
          },

          data: {
            status: newStatus,
          },
        });

      return res.status(200).json({
        success: true,

        message:
          newStatus === "1"
            ? "Home slider enabled"
            : "Home slider disabled",

        data:
          toDisplayRow(slider),
      });
    } catch (error) {
      console.error(
        "Toggle home slider error:",
        error
      );

      return res.status(500).json({
        success: false,
        message:
          "Failed to update slider status",
      });
    }
  }
);

// ============================================================
// DELETE
// POST /delete-home-slider
// ============================================================

router.post(
  "/delete-home-slider",
  requireAdminAuth,
  express.json(),
  async (req, res) => {
    try {
      const { id } =
        req.body || {};

      if (!id) {
        return res.status(400).json({
          success: false,
          message:
            "Slider id is required",
        });
      }

      const existing =
        await prisma.amigoHomeSlider.findUnique({
          where: {
            id: BigInt(id),
          },
        });

      if (!existing) {
        return res.status(404).json({
          success: false,
          message:
            "Home slider not found",
        });
      }

      await prisma.amigoHomeSlider.delete({
        where: {
          id: BigInt(id),
        },
      });

      // Delete associated images
      deleteUploadedFile(
        existing.image
      );

      deleteUploadedFile(
        existing.imageMob
      );

      deleteUploadedFile(
        existing.imageMobApp
      );

      return res.status(200).json({
        success: true,
        message:
          "Home slider deleted successfully",
      });
    } catch (error) {
      console.error(
        "Delete home slider error:",
        error
      );

      return res.status(500).json({
        success: false,
        message:
          "Failed to delete home slider",
      });
    }
  }
);

// ============================================================
// MULTER / UPLOAD ERROR HANDLER
// ============================================================

router.use(
  (error, req, res, next) => {
    if (
      error instanceof multer.MulterError
    ) {
      console.error(
        "Multer error:",
        error
      );

      return res.status(400).json({
        success: false,
        message:
          error.message ||
          "File upload error",
      });
    }

    if (error) {
      console.error(
        "Upload error:",
        error
      );

      return res.status(400).json({
        success: false,
        message:
          error.message ||
          "File upload failed",
      });
    }

    next();
  }
);

module.exports = router;