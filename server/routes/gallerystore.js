const express = require("express")
const router = express.Router();
const prisma = require('../prisma')
const fs = require("fs");
const path = require("path");
const bcrypt = require("bcryptjs")
const { requireAdminAuth } = require("../middleware/adminAuth");
const { upload, getImageUrl } = require("../middleware/upload");
const { getBaseUrl } = require("../middleware/Url");



function cleanString(value) {
  if (value === undefined || value === null) {
    return "";
  }

  return String(value).trim();
}

function parseBusinessHours(value) {
  if (!value) {
    return {
      data: [],
      error: null,
    };
  }

  try {
    let parsed = value;

    // FormData sends JSON values as strings
    if (typeof value === "string") {
      parsed = JSON.parse(value);
    }

    if (!Array.isArray(parsed)) {
      return {
        data: null,
        error: "business_hours must be an array",
      };
    }

    return {
      data: parsed,
      error: null,
    };
  } catch (error) {
    return {
      data: null,
      error: "Invalid business_hours JSON",
    };
  }
}

function getGalleryFilePath(fileUrl) {
  if (!fileUrl) {
    return null;
  }

  const fileName = path.basename(String(fileUrl).split("?")[0]);
  return path.join(process.cwd(), "uploads", fileName);
}

function validateStoreFields({
  name,
  address,
  city,
  locality,
  postal_code,
  email,
}) {
  if (!name) {
    return "Store name is required";
  }

  if (!address) {
    return "Address is required";
  }

  if (!city) {
    return "City is required";
  }

  if (!locality) {
    return "Locality is required";
  }

  if (!postal_code) {
    return "Postal code is required";
  }

  if (!/^[0-9]{6}$/.test(postal_code)) {
    return "Postal code must be exactly 6 digits";
  }

  if (
    email &&
    !/^[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}$/i.test(email)
  ) {
    return "Invalid email address";
  }

  return null;
}

router.post("/store-create",
  upload.single("img"),
  async (req, res) => {
    let uploadedFile = req.file;

    try {
      const name = cleanString(req.body.name);
      const address = cleanString(req.body.address);
      const city = cleanString(req.body.city);
      const locality = cleanString(req.body.locality);
      const postal_code = cleanString(req.body.postal_code);

      const contact_person = cleanString(
        req.body.contact_person
      );

      const contact_number = cleanString(
        req.body.contact_number
      );

      const whatsapp_number = cleanString(
        req.body.whatsapp_number
      );

      const email = cleanString(req.body.email);

      const embed_url = cleanString(
        req.body.embed_url
      );

      const business_hours =
        req.body.business_hours;

      // -----------------------------------------
      // VALIDATION
      // -----------------------------------------

      const fieldError = validateStoreFields({
        name,
        address,
        city,
        locality,
        postal_code,
        email,
      });

      if (fieldError) {
        return res.status(400).json({
          success: false,
          message: fieldError,
        });
      }

      // -----------------------------------------
      // BUSINESS HOURS
      // -----------------------------------------

      const businessHoursResult =
        parseBusinessHours(business_hours);

      if (businessHoursResult.error) {
        return res.status(400).json({
          success: false,
          message: businessHoursResult.error,
        });
      }

      const parsedBusinessHours =
        businessHoursResult.data;

      // -----------------------------------------
      // IMAGE
      // -----------------------------------------

      let imagePath = null;

      if (uploadedFile) {
        const baseUrl =
          process.env.BASE_URL ||
          "https://www.dhandigigold.com/api";

        const cleanBaseUrl =
          baseUrl.replace(/\/$/, "");

        imagePath =
          `${cleanBaseUrl}/uploads/${uploadedFile.filename}`;
      }

      // -----------------------------------------
      // CREATE STORE USING PRISMA
      // -----------------------------------------

      const store =
        await prisma.amigostore.create({
          data: {
            name,
            address,
            city,
            locality,
            postal_code,

            contact_person:
              contact_person || null,

            contact_number:
              contact_number || null,

            whatsapp_number:
              whatsapp_number || null,

            email:
              email || null,

            img:
              imagePath,

            embed_url:
              embed_url || null,

            business_hours:
              parsedBusinessHours,
          },
        });

      // -----------------------------------------
      // RESPONSE
      // -----------------------------------------

      return res.status(201).json({
        success: true,
        message: "Store created successfully",

        data: store,
      });

    } catch (error) {
      console.error(
        "Create store error:",
        error
      );

      return res.status(500).json({
        success: false,
        message: "Failed to create store",
        error: error.message,
      });
    }
  }
);

router.post("/store-list", async (req, res) => {
  try {
    let page = Number(req.body.page || 1);
    let limit = Number(req.body.limit || 10);
    const search = (req.body.search || "").trim();

    if (!Number.isInteger(page) || page < 1) page = 1;
    if (!Number.isInteger(limit) || limit < 1) limit = 10;
    if (limit > 100) limit = 100;

    const skip = (page - 1) * limit;

    const where = search
      ? {
        OR: [
          { name: { contains: search, mode: "insensitive" } },
          { address: { contains: search, mode: "insensitive" } },
          { city: { contains: search, mode: "insensitive" } },
          { locality: { contains: search, mode: "insensitive" } },
          { postal_code: { contains: search, mode: "insensitive" } },
          { contact_person: { contains: search, mode: "insensitive" } },
          { contact_number: { contains: search, mode: "insensitive" } },
          { whatsapp_number: { contains: search, mode: "insensitive" } },
          { email: { contains: search, mode: "insensitive" } }
        ]
      }
      : {};

    const [total, stores] = await Promise.all([
      prisma.amigostore.count({ where }),

      prisma.amigostore.findMany({
        where,
        orderBy: {
          id: "desc"
        },
        skip,
        take: limit
      })
    ]);

    return res.status(200).json({
      success: true,
      data: stores,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit)
      }
    });

  } catch (error) {
    console.error("Get stores error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch stores",
      error: error.message
    });
  }
});

router.post("/store-by-id", async (req, res) => {
  try {
    const { id } = req.body;

    if (!id || !/^\d+$/.test(String(id))) {
      return res.status(400).json({
        success: false,
        message: "Invalid store ID",
      });
    }

    const store = await prisma.amigostore.findUnique({
      where: {
        id: BigInt(id),
      },
    });

    if (!store) {
      return res.status(404).json({
        success: false,
        message: "Store not found",
      });
    }

    return res.status(200).json({
      success: true,
      data: store,
    });

  } catch (error) {
    console.error("Get store error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch store",
      error: error.message,
    });
  }
});
router.post("/store-update", upload.single("img"), async (req, res) => {
  let uploadedFile = req.file;

  try {
    const { id } = req.body;


    if (!id || !/^\d+$/.test(String(id))) {
      return res.status(400).json({
        success: false,
        message: "Invalid store ID",
      });
    }

    const existingStore = await prisma.amigostore.findUnique({
      where: {
        id: BigInt(id),
      },
    });

    if (!existingStore) {
      return res.status(404).json({
        success: false,
        message: "Store not found",
      });
    }



    const name = (req.body.name || "").trim();
    const address = (req.body.address || "").trim();
    const city = (req.body.city || "").trim();
    const locality = (req.body.locality || "").trim();
    const postal_code = (req.body.postal_code || "").trim();

    const contact_person =
      (req.body.contact_person || "").trim();

    const contact_number =
      (req.body.contact_number || "").trim();

    const whatsapp_number =
      (req.body.whatsapp_number || "").trim();

    const email =
      (req.body.email || "").trim();

    const embed_url =
      (req.body.embed_url || "").trim();

    // -----------------------------------------
    // VALIDATION
    // -----------------------------------------

    if (!name) {
      return res.status(400).json({
        success: false,
        message: "Store name is required",
      });
    }

    if (!address) {
      return res.status(400).json({
        success: false,
        message: "Address is required",
      });
    }

    if (!city) {
      return res.status(400).json({
        success: false,
        message: "City is required",
      });
    }

    if (!locality) {
      return res.status(400).json({
        success: false,
        message: "Locality is required",
      });
    }

    if (!/^[0-9]{6}$/.test(postal_code)) {
      return res.status(400).json({
        success: false,
        message: "Postal code must be exactly 6 digits",
      });
    }

    if (
      email &&
      !/^[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}$/i.test(email)
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid email address",
      });
    }

    // -----------------------------------------
    // BUSINESS HOURS
    // -----------------------------------------

    let parsedBusinessHours =
      existingStore.business_hours || [];

    if (req.body.business_hours !== undefined) {
      try {
        let businessHours = req.body.business_hours;

        if (typeof businessHours === "string") {
          businessHours = JSON.parse(businessHours);
        }

        if (!Array.isArray(businessHours)) {
          return res.status(400).json({
            success: false,
            message: "business_hours must be an array",
          });
        }

        parsedBusinessHours = businessHours;
      } catch (error) {
        return res.status(400).json({
          success: false,
          message: "Invalid business_hours JSON",
        });
      }
    }

    // -----------------------------------------
    // IMAGE
    // -----------------------------------------

    let imagePath = existingStore.img;

    if (uploadedFile) {
      imagePath = `/uploads/${uploadedFile.filename}`;
    }

    // -----------------------------------------
    // UPDATE STORE
    // -----------------------------------------

    const updatedStore = await prisma.amigostore.update({
      where: {
        id: BigInt(id),
      },

      data: {
        name,
        address,
        city,
        locality,
        postal_code,

        contact_person:
          contact_person || null,

        contact_number:
          contact_number || null,

        whatsapp_number:
          whatsapp_number || null,

        email:
          email || null,

        img: imagePath,

        embed_url:
          embed_url || null,

        business_hours:
          parsedBusinessHours,
      },
    });

    // -----------------------------------------
    // DELETE OLD IMAGE
    // -----------------------------------------

    if (
      uploadedFile &&
      existingStore.img
    ) {
      try {
        const oldImagePath =
          existingStore.img.startsWith("/")
            ? path.join(
              process.cwd(),
              existingStore.img
            )
            : path.join(
              process.cwd(),
              "uploads",
              existingStore.img
            );

        deleteFile(oldImagePath);
      } catch (imageError) {
        console.error(
          "Old image delete error:",
          imageError
        );
      }
    }

    // -----------------------------------------
    // RESPONSE
    // -----------------------------------------

    return res.status(200).json({
      success: true,
      message: "Store updated successfully",

      data: {
        ...updatedStore,
        id: updatedStore.id.toString(),
      },
    });

  } catch (error) {
    console.error(
      "Update store error:",
      error
    );

    return res.status(500).json({
      success: false,
      message: "Failed to update store",
      error: error.message,
    });
  }
});
router.post("/store-delete", async (req, res) => {
  try {
    const { id } = req.body;



    if (!id || !/^\d+$/.test(String(id))) {
      return res.status(400).json({
        success: false,
        message: "Invalid store ID",
      });
    }



    const existingStore = await prisma.amigostore.findUnique({
      where: {
        id: BigInt(id),
      },
      select: {
        id: true,
        img: true,
      },
    });

    if (!existingStore) {
      return res.status(404).json({
        success: false,
        message: "Store not found",
      });
    }

    // -----------------------------------------
    // DELETE STORE
    // -----------------------------------------

    await prisma.amigostore.delete({
      where: {
        id: BigInt(id),
      },
    });

    // -----------------------------------------
    // DELETE IMAGE
    // -----------------------------------------

    if (existingStore.img) {
      try {
        const imagePath = existingStore.img.startsWith("/")
          ? path.join(
            process.cwd(),
            existingStore.img
          )
          : path.join(
            process.cwd(),
            "uploads",
            existingStore.img
          );

        deleteFile(imagePath);
      } catch (imageError) {
        console.error(
          "Image delete error:",
          imageError
        );
      }
    }

    // -----------------------------------------
    // RESPONSE
    // -----------------------------------------

    return res.status(200).json({
      success: true,
      message: "Store deleted successfully",
    });

  } catch (error) {
    console.error(
      "Delete store error:",
      error
    );

    return res.status(500).json({
      success: false,
      message: "Failed to delete store",
      error: error.message,
    });
  }
});
router.post(
  "/create-gallery",
  upload.array("files", 20),
  async (req, res) => {
    const uploadedFiles = req.files || [];

    try {
      const { type, youtube_url } = req.body;

      // ======================================================
      // VALIDATE TYPE
      // ======================================================

      if (!["image", "video", "url"].includes(type)) {
        return res.status(400).json({
          success: false,
          message: "Type must be image, video, or url",
        });
      }

      // ======================================================
      // YOUTUBE URL
      // ======================================================

      if (type === "url") {
        if (!youtube_url || !youtube_url.trim()) {
          return res.status(400).json({
            success: false,
            message: "YouTube URL is required",
          });
        }

        const cleanYoutubeUrl = youtube_url.trim();

        const youtubeRegex =
          /^(https?:\/\/)?(www\.)?(youtube\.com|youtu\.be)\//i;

        if (!youtubeRegex.test(cleanYoutubeUrl)) {
          return res.status(400).json({
            success: false,
            message: "Please provide a valid YouTube URL",
          });
        }

        // Get next sort order
        const lastGallery =
          await prisma.amigoGallery.findFirst({
            orderBy: {
              sort_order: "desc",
            },
            select: {
              sort_order: true,
            },
          });

        const nextSortOrder =
          (lastGallery?.sort_order || 0) + 1;

        // Create YouTube record
        const gallery =
          await prisma.amigoGallery.create({
            data: {
              type: "url",
              file_name: null,
              file_url: null,
              youtube_url: cleanYoutubeUrl,
              mime_type: null,
              file_size: null,
              sort_order: nextSortOrder,
            },
          });

        return res.status(201).json({
          success: true,
          message: "YouTube URL added successfully",

          data: {
            ...gallery,
            id: gallery.id.toString(),
          },
        });
      }

      // ======================================================
      // IMAGE / VIDEO
      // ======================================================

      if (!uploadedFiles.length) {
        return res.status(400).json({
          success: false,
          message: `Please upload at least one ${type === "image" ? "image" : "video"
            }`,
        });
      }

      // ======================================================
      // VALIDATE FILE TYPES
      // ======================================================

      for (const file of uploadedFiles) {
        const isImage =
          file.mimetype &&
          file.mimetype.startsWith("image/");

        const isVideo =
          file.mimetype &&
          file.mimetype.startsWith("video/");

        if (type === "image" && !isImage) {
          throw new Error(
            `Only image files are allowed: ${file.originalname}`
          );
        }

        if (type === "video" && !isVideo) {
          throw new Error(
            `Only video files are allowed: ${file.originalname}`
          );
        }
      }

      // ======================================================
      // GET NEXT SORT ORDER
      // ======================================================

      const lastGallery =
        await prisma.amigoGallery.findFirst({
          orderBy: {
            sort_order: "desc",
          },
          select: {
            sort_order: true,
          },
        });

      let nextSortOrder =
        (lastGallery?.sort_order || 0) + 1;

      // ======================================================
      // CREATE MULTIPLE GALLERY RECORDS
      // ======================================================

      const galleries =
        await prisma.$transaction(
          async (tx) => {
            const result = [];

            for (const file of uploadedFiles) {

              // ==================================================
              // BASE URL
              // ==================================================

              const baseUrl =
                process.env.BASE_URL ||
                "https://www.dhandigigold.com/api";

              // Remove trailing slash if present
              const cleanBaseUrl =
                baseUrl.replace(/\/$/, "");

              // IMPORTANT:
              // Your multer uploads directly into:
              // uploads/
              //
              // So URL must be:
              // BASE_URL/uploads/filename
              //
              // NOT:
              // BASE_URL/uploads/gallery/filename

              const fileUrl =
                `${cleanBaseUrl}/uploads/${file.filename}`;

              // ==================================================
              // CREATE DB RECORD
              // ==================================================

              const gallery =
                await tx.amigoGallery.create({
                  data: {
                    type,

                    file_name:
                      file.filename,

                    file_url:
                      fileUrl,

                    youtube_url: null,

                    mime_type:
                      file.mimetype,

                    file_size:
                      BigInt(file.size),

                    sort_order:
                      nextSortOrder,
                  },
                });

              result.push(gallery);

              nextSortOrder++;
            }

            return result;
          }
        );

      // ======================================================
      // RESPONSE
      // ======================================================

      return res.status(201).json({
        success: true,

        message:
          `${galleries.length} ${type}(s) uploaded successfully`,

        data: galleries.map((item) => ({
          ...item,

          id: item.id.toString(),

          file_size: item.file_size
            ? item.file_size.toString()
            : null,
        })),
      });

    } catch (error) {
      console.error(
        "Create gallery error:",
        error
      );

      // ======================================================
      // DELETE UPLOADED FILES IF DB FAILED
      // ======================================================

      for (const file of uploadedFiles) {
        try {
          if (
            file.path &&
            fs.existsSync(file.path)
          ) {
            fs.unlinkSync(file.path);
          }
        } catch (deleteError) {
          console.error(
            "File delete error:",
            deleteError
          );
        }
      }

      return res.status(400).json({
        success: false,
        message: error.message,
      });
    }
  }
);
router.post("/gallery-list", async (req, res) => {
  try {
    let page = Number(req.body.page || 1);
    let limit = Number(req.body.limit || 10);

    if (!Number.isInteger(page) || page < 1) {
      page = 1;
    }

    if (!Number.isInteger(limit) || limit < 1) {
      limit = 10;
    }

    if (limit > 100) {
      limit = 100;
    }

    const skip = (page - 1) * limit;

    const [total, galleries] =
      await Promise.all([
        prisma.amigoGallery.count(),

        prisma.amigoGallery.findMany({
          orderBy: [
            {
              sort_order: "asc",
            },
            {
              created_at: "asc",
            },
          ],

          skip,
          take: limit,
        }),
      ]);

    return res.status(200).json({
      success: true,

      data: galleries.map((item) => ({
        ...item,
        id: item.id.toString(),
        file_url: item.file_url,
        file_name: getImageUrl(item.file_name),
        file_size: item.file_size
          ? item.file_size.toString()
          : null,
      })),

      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
        hasNextPage: page < Math.ceil(total / limit),
        hasPreviousPage: page > 1,
      },

      maintenance: false,
    });

  } catch (error) {
    console.error(
      "Get galleries error:",
      error
    );

    return res.status(500).json({
      success: false,
      message: "Failed to fetch galleries",
      error: error.message,
    });
  }
});

router.post("/gallery-by-id", async (req, res) => {
  try {
    const { id } = req.body;

    if (!id || !/^\d+$/.test(String(id))) {
      return res.status(400).json({
        success: false,
        message: "Invalid gallery ID",
      });
    }

    const gallery =
      await prisma.amigoGallery.findUnique({
        where: {
          id: BigInt(id),
        },
      });

    if (!gallery) {
      return res.status(404).json({
        success: false,
        message: "Gallery not found",
      });
    }

    return res.status(200).json({
      success: true,

      data: {
        ...gallery,
        id: gallery.id.toString(),
        file_size: gallery.file_size
          ? gallery.file_size.toString()
          : null,
      },
    });

  } catch (error) {
    console.error(
      "Get gallery error:",
      error
    );

    return res.status(500).json({
      success: false,
      message: "Failed to fetch gallery",
      error: error.message,
    });
  }
});

router.post(
  "/update-gallery",
  upload.single("file"),
  async (req, res) => {
    let newUploadedFile = req.file;

    try {
      const {
        id,
        type,
        youtube_url,
        sort_order,
      } = req.body;

      // -----------------------------------------
      // VALIDATE ID
      // -----------------------------------------

      if (!id || !/^\d+$/.test(String(id))) {
        return res.status(400).json({
          success: false,
          message: "Invalid gallery ID",
        });
      }

      // -----------------------------------------
      // FIND EXISTING
      // -----------------------------------------

      const existingGallery =
        await prisma.amigoGallery.findUnique({
          where: {
            id: BigInt(id),
          },
        });

      if (!existingGallery) {
        return res.status(404).json({
          success: false,
          message: "Gallery not found",
        });
      }

      // -----------------------------------------
      // TYPE
      // -----------------------------------------

      const updatedType =
        type || existingGallery.type;

      if (
        !["image", "video", "url"].includes(
          updatedType
        )
      ) {
        return res.status(400).json({
          success: false,
          message:
            "Type must be image, video, or url",
        });
      }

      // -----------------------------------------
      // SORT ORDER
      // -----------------------------------------

      let order =
        existingGallery.sort_order;

      if (sort_order !== undefined) {
        order = Number(sort_order);

        if (
          !Number.isInteger(order) ||
          order < 1
        ) {
          return res.status(400).json({
            success: false,
            message:
              "Sort order must be a positive number",
          });
        }
      }

      // -----------------------------------------
      // URL TYPE
      // -----------------------------------------

      if (updatedType === "url") {
        if (
          !youtube_url ||
          !youtube_url.trim()
        ) {
          return res.status(400).json({
            success: false,
            message:
              "YouTube URL is required",
          });
        }

        const cleanYoutubeUrl =
          youtube_url.trim();

        const youtubeRegex =
          /^(https?:\/\/)?(www\.)?(youtube\.com|youtu\.be)\//i;

        if (!youtubeRegex.test(cleanYoutubeUrl)) {
          return res.status(400).json({
            success: false,
            message:
              "Please provide a valid YouTube URL",
          });
        }

        const updatedGallery =
          await prisma.amigoGallery.update({
            where: {
              id: BigInt(id),
            },

            data: {
              type: "url",
              file_name: null,
              file_url: null,
              youtube_url:
                cleanYoutubeUrl,
              mime_type: null,
              file_size: null,
              sort_order: order,
            },
          });

        // Delete old physical file
        if (existingGallery.file_url) {
          const oldFilePath = getGalleryFilePath(
            existingGallery.file_url
          );

          if (
            oldFilePath &&
            fs.existsSync(oldFilePath)
          ) {
            fs.unlinkSync(oldFilePath);
          }
        }

        return res.status(200).json({
          success: true,
          message:
            "YouTube URL updated successfully",

          data: {
            ...updatedGallery,
            id:
              updatedGallery.id.toString(),
          },
        });
      }

      // -----------------------------------------
      // IMAGE / VIDEO
      // -----------------------------------------

      if (!newUploadedFile) {
        if (updatedType === existingGallery.type) {
          const updatedGallery =
            await prisma.amigoGallery.update({
              where: {
                id: BigInt(id),
              },

              data: {
                type: updatedType,
                sort_order: order,
              },
            });

          return res.status(200).json({
            success: true,
            message: "Gallery updated successfully",
            data: {
              ...updatedGallery,
              id: updatedGallery.id.toString(),
              file_size: updatedGallery.file_size
                ? updatedGallery.file_size.toString()
                : null,
            },
          });
        }

        return res.status(400).json({
          success: false,
          message:
            `Please upload a ${updatedType} file`,
        });
      }

      const isImage =
        newUploadedFile.mimetype &&
        newUploadedFile.mimetype.startsWith(
          "image/"
        );

      const isVideo =
        newUploadedFile.mimetype &&
        newUploadedFile.mimetype.startsWith(
          "video/"
        );

      if (
        updatedType === "image" &&
        !isImage
      ) {
        if (
          newUploadedFile.path &&
          fs.existsSync(
            newUploadedFile.path
          )
        ) {
          fs.unlinkSync(
            newUploadedFile.path
          );
        }

        return res.status(400).json({
          success: false,
          message:
            "Only image files are allowed",
        });
      }

      if (
        updatedType === "video" &&
        !isVideo
      ) {
        if (
          newUploadedFile.path &&
          fs.existsSync(
            newUploadedFile.path
          )
        ) {
          fs.unlinkSync(
            newUploadedFile.path
          );
        }

        return res.status(400).json({
          success: false,
          message:
            "Only video files are allowed",
        });
      }

      // -----------------------------------------
      // UPDATE
      // -----------------------------------------

      const updatedGallery =
        await prisma.amigoGallery.update({
          where: {
            id: BigInt(id),
          },

          data: {
            type: updatedType,

            file_name:
              newUploadedFile.filename,

            file_url:
              `${(process.env.BASE_URL || "https://www.dhandigigold.com/api").replace(/\/$/, "")}/uploads/${newUploadedFile.filename}`,

            youtube_url: null,

            mime_type:
              newUploadedFile.mimetype,

            file_size:
              BigInt(newUploadedFile.size),

            sort_order: order,
          },
        });

      // -----------------------------------------
      // DELETE OLD FILE
      // -----------------------------------------

      if (existingGallery.file_url) {
        const oldFilePath = getGalleryFilePath(
          existingGallery.file_url
        );

        if (
          oldFilePath &&
          fs.existsSync(oldFilePath) &&
          oldFilePath !==
          newUploadedFile.path
        ) {
          fs.unlinkSync(oldFilePath);
        }
      }

      return res.status(200).json({
        success: true,
        message:
          "Gallery updated successfully",

        data: {
          ...updatedGallery,
          id:
            updatedGallery.id.toString(),

          file_size:
            updatedGallery.file_size
              ? updatedGallery.file_size.toString()
              : null,
        },
      });

    } catch (error) {
      console.error(
        "Update gallery error:",
        error
      );

      if (
        newUploadedFile &&
        newUploadedFile.path &&
        fs.existsSync(
          newUploadedFile.path
        )
      ) {
        try {
          fs.unlinkSync(
            newUploadedFile.path
          );
        } catch (deleteError) {
          console.error(
            "Failed to delete new file:",
            deleteError
          );
        }
      }

      return res.status(500).json({
        success: false,
        message:
          "Failed to update gallery",
        error: error.message,
      });
    }
  }
);

router.post("/delete-gallery", async (req, res) => {
  try {
    const { id } = req.body;

    // -----------------------------------------
    // VALIDATE ID
    // -----------------------------------------

    if (!id || !/^\d+$/.test(String(id))) {
      return res.status(400).json({
        success: false,
        message: "Invalid gallery ID",
      });
    }

    const galleryId = BigInt(id);

    // -----------------------------------------
    // FIND GALLERY
    // -----------------------------------------

    const gallery = await prisma.amigoGallery.findUnique({
      where: {
        id: galleryId,
      },
    });

    if (!gallery) {
      return res.status(404).json({
        success: false,
        message: "Gallery not found",
      });
    }

    // -----------------------------------------
    // DELETE PHYSICAL FILE
    // -----------------------------------------

    if (gallery.file_url) {
      try {
        let filePath = gallery.file_url;

        // If file_url is a full URL:
        // http://localhost:5000/uploads/gallery/image.jpg
        if (filePath.startsWith("http://") || filePath.startsWith("https://")) {
          filePath = new URL(filePath).pathname;
        }

        // Remove leading slash
        filePath = filePath.replace(/^\/+/, "");

        // Convert URL path to actual filesystem path
        const absolutePath = path.join(
          process.cwd(),
          filePath
        );

        console.log("Gallery file URL:", gallery.file_url);
        console.log("Gallery physical path:", absolutePath);

        if (fs.existsSync(absolutePath)) {
          fs.unlinkSync(absolutePath);
          console.log("Gallery file deleted:", absolutePath);
        } else {
          console.log(
            "Gallery physical file not found:",
            absolutePath
          );
        }
      } catch (fileError) {
        console.error(
          "Physical file delete error:",
          fileError
        );
      }
    }

    // -----------------------------------------
    // DELETE DATABASE RECORD
    // -----------------------------------------

    await prisma.amigoGallery.delete({
      where: {
        id: galleryId,
      },
    });

    // -----------------------------------------
    // SUCCESS
    // -----------------------------------------

    return res.status(200).json({
      success: true,
      message: "Gallery deleted successfully",
    });

  } catch (error) {
    console.error(
      "Delete gallery error:",
      error
    );

    return res.status(500).json({
      success: false,
      message: "Delete failed",
      error: error.message,
    });
  }
});
module.exports = router