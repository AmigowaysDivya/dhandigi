const express = require("express");
const prisma = require("../prisma");

const { uploadFile, getImageUrl } = require("../middleware/upload");
const router = express.Router();

const signatureUpload = uploadFile("Signature", "image");

router.post("/signature/create-or-update", signatureUpload.single("image"), async (req, res) => {
    try {
      const { id, name, title } = req.body;

      const cleanName = String(name || "").trim();
      const cleanTitle = String(title || "").trim();

      // -----------------------------
      // VALIDATION
      // -----------------------------
      if (!cleanName) {
        return res.status(400).json({
          text: "Error",
          message: "name is required",
        });
      }

      if (!cleanTitle) {
        return res.status(400).json({
          text: "Error",
          message: "title is required",
        });
      }

      // -----------------------------
      // UPDATE
      // -----------------------------
      if (id) {
        const signatureId = Number(id);

        if (!Number.isInteger(signatureId) || signatureId <= 0) {
          return res.status(400).json({
            text: "Error",
            message: "Invalid id",
          });
        }

        const existingSignature = await prisma.amigoSignature.findUnique({
          where: {
            id: signatureId,
          },
        });

        if (!existingSignature) {
          return res.status(404).json({
            text: "Error",
            message: "Signature not found",
          });
        }

        const updateData = {
          name: cleanName,
          title: cleanTitle,
        };

        // Only update image when a new image is uploaded
        if (req.file) {
          updateData.image = req.file.filename;
        }

        const updatedSignature = await prisma.amigoSignature.update({
          where: {
            id: signatureId,
          },
          data: updateData,
        });

        return res.status(200).json({
          text: "Success",
          message: "Signature updated successfully",
          data: {
            ...updatedSignature,
            image: getImageUrl(updatedSignature.image),
          },
        });
      }

      // -----------------------------
      // CREATE
      // -----------------------------
      if (!req.file) {
        return res.status(400).json({
          text: "Error",
          message: "image is required",
        });
      }

      const newSignature = await prisma.amigoSignature.create({
        data: {
          name: cleanName,
          title: cleanTitle,
          image: req.file.filename,
        },
      });

      return res.status(201).json({
        text: "Success",
        message: "Signature created successfully",
        data: {
          ...newSignature,
          image: getImageUrl(newSignature.image),
        },
      });
    } catch (error) {
      console.error("Signature create/update error:", error);

      return res.status(500).json({
        text: "Error",
        message: "Failed to create/update signature",
        error: error.message,
      });
    }
  },
);

router.post("/signature/list", async (req, res) => {
  try {
    const { page = 1, limit = 10, search = "" } = req.body;

    const pageNumber = Math.max(Number(page) || 1, 1);
    const limitNumber = Math.max(Number(limit) || 10, 1);

    const skip = (pageNumber - 1) * limitNumber;

    const searchText = String(search || "").trim();

    const where = searchText
      ? {
          OR: [
            {
              name: {
                contains: searchText,
                mode: "insensitive",
              },
            },
            {
              title: {
                contains: searchText,
                mode: "insensitive",
              },
            },
          ],
        }
      : {};

    const [signatures, total] = await Promise.all([
      prisma.amigoSignature.findMany({
        where,
        orderBy: {
          id: "desc",
        },
        skip,
        take: limitNumber,
      }),

      prisma.amigoSignature.count({
        where,
      }),
    ]);

    const formattedSignatures = signatures.map((signature) => ({
      ...signature,
      image: getImageUrl(signature.image, "signature"),
    }));

    return res.status(200).json({
      text: "Success",
      message: "Signature list fetched successfully",
      data: formattedSignatures,
      pagination: {
        page: pageNumber,
        limit: limitNumber,
        total,
        totalPages: Math.ceil(total / limitNumber),
      },
    });
  } catch (error) {
    console.error("Signature list error:", error);

    return res.status(500).json({
      text: "Error",
      message: "Failed to fetch signature list",
      error: error.message,
    });
  }
});

router.post("/signature/get", async (req, res) => {
  try {
    const { id } = req.body;

    const signatureId = Number(id);

    if (!Number.isInteger(signatureId) || signatureId <= 0) {
      return res.status(400).json({
        text: "Error",
        message: "Valid id is required",
      });
    }

    const signature = await prisma.amigoSignature.findUnique({
      where: {
        id: signatureId,
      },
    });

    if (!signature) {
      return res.status(404).json({
        text: "Error",
        message: "Signature not found",
      });
    }

    return res.status(200).json({
      text: "Success",
      message: "Signature fetched successfully",
      data: {
        ...signature,
        image: getImageUrl(signature.image),
      },
    });
  } catch (error) {
    console.error("Signature get error:", error);

    return res.status(500).json({
      text: "Error",
      message: "Failed to fetch signature",
      error: error.message,
    });
  }
});

router.post("/signature/delete", async (req, res) => {
  try {
    const { id } = req.body;

    const signatureId = Number(id);

    if (!Number.isInteger(signatureId) || signatureId <= 0) {
      return res.status(400).json({
        text: "Error",
        message: "Valid id is required",
      });
    }

    const existingSignature = await prisma.amigoSignature.findUnique({
      where: {
        id: signatureId,
      },
    });

    if (!existingSignature) {
      return res.status(404).json({
        text: "Error",
        message: "Signature not found",
      });
    }

    await prisma.amigoSignature.delete({
      where: {
        id: signatureId,
      },
    });

    return res.status(200).json({
      text: "Success",
      message: "Signature deleted successfully",
    });
  } catch (error) {
    console.error("Signature delete error:", error);

    return res.status(500).json({
      text: "Error",
      message: "Failed to delete signature",
      error: error.message,
    });
  }
});

module.exports = router;
