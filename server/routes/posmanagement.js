const multer = require("multer");
const path = require("path");
const fs = require("fs");
const express = require("express");
const router = express.Router();
const { upload, getImageUrl } = require("../middleware/upload");
const prisma = require("../prisma");
const PrismaPkg = require("@prisma/client");
const { requireAdminAuth } = require("../middleware/adminAuth");

// ── Storage (same pattern as chit plan) ──
const fileFilter = (req, file, cb) => {
  const allowedTypes = ["image/jpeg", "image/jpg", "image/png", "image/webp", "image/gif"];
  if (allowedTypes.includes(file.mimetype)) {
    cb(null, true);
  } else {
    cb(new Error("Only image files are allowed (jpeg, jpg, png, webp, gif)"), false);
  }
};


const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, "uploads/");
  },
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname);
    cb(null, `pos_${Date.now()}_${Math.random().toString(36).slice(2)}${ext}`);
  },
});

router.post(
  "/pos-management/create",
  requireAdminAuth,
  upload.fields([
    { name: "images",      maxCount: 10 },
    { name: "upiQrImage",  maxCount: 10  },
  ]),
  async (req, res) => {
    try {
      const {
        bankAccount,
        bankName,
        accountNumber,
        ifscCode,
        accountType = "current",
        hasMachine,
        posMachineName,
        machineId,
        existingImages,
        existingUpiQr,
      } = req.body;

      // ── Validation ──
      if (!bankAccount?.trim())
        return res.status(400).json({ success: false, message: "Account label is required." });
      if (!bankName?.trim())
        return res.status(400).json({ success: false, message: "Bank name is required." });
      if (!accountNumber?.trim())
        return res.status(400).json({ success: false, message: "Account number is required." });
      if (!ifscCode?.trim())
        return res.status(400).json({ success: false, message: "IFSC code is required." });

      const hasMachineBool = hasMachine === "true" || hasMachine === true;

      if (hasMachineBool) {
        if (!posMachineName?.trim())
          return res.status(400).json({ success: false, message: "Machine name is required." });
        if (!machineId?.trim())
          return res.status(400).json({ success: false, message: "Machine ID is required." });
      }

      // ── Machine images ──
      const machineImageFiles = req.files?.images || [];
      const uploadedUrls = machineImageFiles.map((f) => getImageUrl(f.filename));
      const existingUrls = (() => {
        try { return JSON.parse(existingImages || "[]"); } catch { return []; }
      })();
      const allImages = [...existingUrls, ...uploadedUrls];

      // ── UPI QR image ──
      const upiQrFiles = req.files?.upiQrImage || [];
      const upiQrImageUrl = upiQrFiles[0]
        ? getImageUrl(upiQrFiles[0].filename)
        : (existingUpiQr || null);

      const created = await prisma.amigoPosManagement.create({
        data: {
           bankAccount:          bankAccount.trim(),  
          bankName:            bankName.trim(),
          accountNumber:       accountNumber.trim(),
          ifscCode:            ifscCode.trim().toUpperCase(),
          accountType:         accountType.trim(),
          hasMachine:          hasMachineBool,
          connectedBankAccount: bankName.trim(),
          posMachineName:      hasMachineBool ? posMachineName.trim() : null,
          machineId:           hasMachineBool ? machineId.trim() : null,
          images:              JSON.stringify(allImages),
          upiQrImage:          upiQrImageUrl,
        },
      });

      return res.status(201).json({
        success: true,
        message: "Bank account created successfully.",
        data: { ...created, images: allImages },
      });
    } catch (error) {
      console.error("Create POS error:", error);
      return res.status(500).json({ success: false, message: "Failed to create." });
    }
  }
);

// ── UPDATE ──
router.post(
  "/pos-management/update/:id",
  requireAdminAuth,
  upload.fields([
    { name: "images",      maxCount: 10 },
    { name: "upiQrImage",  maxCount: 1  },
  ]),
  async (req, res) => {
    try {
      const id = Number(req.params.id);
      if (!Number.isInteger(id))
        return res.status(400).json({ success: false, message: "Invalid ID." });

      const existingRecord = await prisma.amigoPosManagement.findUnique({ where: { id } });
      if (!existingRecord)
        return res.status(404).json({ success: false, message: "Record not found." });

      const {
        bankAccount,
        bankName,
        accountNumber,
        ifscCode,
        accountType = "current",
        hasMachine,
        posMachineName,
        machineId,
        existingImages,
        existingUpiQr,
      } = req.body;

      // ── Validation ──
      if (!bankAccount?.trim())
        return res.status(400).json({ success: false, message: "Account label is required." });
      if (!bankName?.trim())
        return res.status(400).json({ success: false, message: "Bank name is required." });
      if (!accountNumber?.trim())
        return res.status(400).json({ success: false, message: "Account number is required." });
      if (!ifscCode?.trim())
        return res.status(400).json({ success: false, message: "IFSC code is required." });

      const hasMachineBool = hasMachine === "true" || hasMachine === true;

      if (hasMachineBool) {
        if (!posMachineName?.trim())
          return res.status(400).json({ success: false, message: "Machine name is required." });
        if (!machineId?.trim())
          return res.status(400).json({ success: false, message: "Machine ID is required." });
      }

      // ── Machine images ──
      const machineImageFiles = req.files?.images || [];
      const uploadedUrls = machineImageFiles.map((f) => getImageUrl(f.filename));
      const existingUrls = (() => {
        try { return JSON.parse(existingImages || "[]"); } catch { return []; }
      })();
      const allImages = [...existingUrls, ...uploadedUrls];

      // ── UPI QR image ──
      const upiQrFiles = req.files?.upiQrImage || [];
      const upiQrImageUrl = upiQrFiles[0]
        ? getImageUrl(upiQrFiles[0].filename)
        : (existingUpiQr || null);

      const updated = await prisma.amigoPosManagement.update({
        where: { id },
        data: {
         bankAccount:          bankAccount.trim(), 
          bankName:             bankName.trim(),
          accountNumber:        accountNumber.trim(),
          ifscCode:             ifscCode.trim().toUpperCase(),
          accountType:          accountType.trim(),
          hasMachine:           hasMachineBool,
          connectedBankAccount: bankName.trim(),
          posMachineName:       hasMachineBool ? posMachineName.trim() : null,
          machineId:            hasMachineBool ? machineId.trim() : null,
          images:               JSON.stringify(allImages),
          upiQrImage:           upiQrImageUrl,
        },
      });

      return res.status(200).json({
        success: true,
        message: "Bank account updated successfully.",
        data: { ...updated, images: allImages },
      });
    } catch (error) {
      console.error("Update POS error:", error);
      return res.status(500).json({ success: false, message: error.message });
    }
  }
);

// ── LIST ──
router.post("/pos-management/list", requireAdminAuth, async (req, res) => {
  try {
    const {
      page = 1,
      limit = 10,
      search = "",
      fromDate,
      toDate,
      sortField = "createdAt",
      sortOrder = "desc",
    } = req.body;

    const pageNumber = Math.max(Number(page) || 1, 1);
    const limitNumber = Math.max(Number(limit) || 10, 1);
    const skip = (pageNumber - 1) * limitNumber;

    const where = {};

    if (search?.trim()) {
      where.OR = [
        { bankAccount:          { contains: search.trim(), mode: "insensitive" } },
        { bankName:             { contains: search.trim(), mode: "insensitive" } },
        { accountNumber:        { contains: search.trim(), mode: "insensitive" } },
        { ifscCode:             { contains: search.trim(), mode: "insensitive" } },
        { posMachineName:       { contains: search.trim(), mode: "insensitive" } },
        { machineId:            { contains: search.trim(), mode: "insensitive" } },
        { connectedBankAccount: { contains: search.trim(), mode: "insensitive" } },
      ];
    }

    if (fromDate || toDate) {
      where.createdAt = {};
      if (fromDate) {
        const d = new Date(fromDate);
        d.setHours(0, 0, 0, 0);
        where.createdAt.gte = d;
      }
      if (toDate) {
        const d = new Date(toDate);
        d.setHours(23, 59, 59, 999);
        where.createdAt.lte = d;
      }
    }

    const allowedSortFields = [
      "bankAccount", "bankName", "accountNumber", "ifscCode",
      "hasMachine", "posMachineName", "machineId", "createdAt", "updatedAt",
    ];
    const validSortField = allowedSortFields.includes(sortField) ? sortField : "createdAt";
    const validSortOrder = sortOrder === "asc" ? "asc" : "desc";

    const [rows, totalCount] = await Promise.all([
      prisma.amigoPosManagement.findMany({
        where,
        orderBy: { [validSortField]: validSortOrder },
        skip,
        take: limitNumber,
      }),
      prisma.amigoPosManagement.count({ where }),
    ]);

    // Parse images JSON string → array for each row
    const data = rows.map((r) => ({
      ...r,
      images: (() => {
        try { return JSON.parse(r.images || "[]"); } catch { return []; }
      })(),
    }));

    return res.status(200).json({
      success: true,
      data,
      pagination: {
        page: pageNumber,
        limit: limitNumber,
        totalPages: Math.ceil(totalCount / limitNumber),
        totalCount,
      },
    });
  } catch (error) {
    console.error("List POS error:", error);
    return res.status(500).json({ success: false, message: error.message });
  }
});

// ── DELETE ──
router.post(
  "/pos-management/delete/:id",
  requireAdminAuth,
  async (req, res) => {
    try {
      const id = Number(req.params.id);

      if (!Number.isInteger(id)) {
        return res.status(400).json({
          success: false,
          message: "Invalid POS Management ID.",
        });
      }

      const existingPos = await prisma.amigoPosManagement.findUnique({
        where: { id },
      });

      if (!existingPos) {
        return res.status(404).json({
          success: false,
          message: "POS Management not found.",
        });
      }

      await prisma.amigoPosManagement.delete({
        where: { id },
      });

      return res.status(200).json({
        success: true,
        message: "POS Management deleted successfully.",
      });
    } catch (error) {
      console.error("Delete POS Management error:", error);
      return res.status(500).json({
        success: false,
        message: "Failed to delete POS Management.",
      });
    }
  }
);

// ── SHARE UPI QR ON WHATSAPP ──
router.post("/pos-management/share-qr", requireAdminAuth, async (req, res) => {
  try {
    // ── POS id ──
    const id = Number(req.body.posId);
    if (!Number.isInteger(id))
      return res.status(400).json({ success: false, message: "Invalid POS ID." });

    // ── Phone number with country code ──
    const countryCode = String(req.body.countryCode || "91").replace(/\D/g, "");
    let national = String(req.body.mobileNumber || "")
      .replace(/\D/g, "")
      .replace(/^0+/, ""); // drop leading zeros

    // If the admin typed the full number with the code already (e.g. 919876543210)
    if (
      national.startsWith(countryCode) &&
      national.length > (countryCode === "91" ? 10 : 11)
    ) {
      national = national.slice(countryCode.length);
    }

    // India numbers must be exactly 10 digits
    if (countryCode === "91" && national.length !== 10)
      return res
        .status(400)
        .json({ success: false, message: "Enter a valid 10-digit Indian number." });

    const mobile = `${countryCode}${national}`;
    if (mobile.length < 8 || mobile.length > 15)
      return res.status(400).json({ success: false, message: "Enter a valid WhatsApp number." });

    // ── Data ──
    const pos = await prisma.amigoPosManagement.findUnique({ where: { id } });
    if (!pos?.upiQrImage)
      return res.status(404).json({ success: false, message: "No QR image for this account." });

    const wa = await prisma.amigoWhatsappSettings.findFirst();
    if (!wa?.fbAccessToken || !wa?.whatsappPhonenumberId)
      return res.status(500).json({ success: false, message: "WhatsApp settings incomplete." });

    // Must be a public https URL
    const imageUrl = /^https?:\/\//i.test(pos.upiQrImage)
      ? pos.upiQrImage
      : `${process.env.PUBLIC_BASE_URL}/${String(pos.upiQrImage).replace(/^\/+/, "")}`;

    // Template params: no newlines/tabs, never empty
    const clean = (v) =>
      String(v || "-").replace(/[\r\n\t]+/g, " ").trim() || "-";

    const customerName = clean(req.body.customerName || "Customer");
    const name = clean(pos.posMachineName || pos.bankAccount);
    const bank = clean(pos.connectedBankAccount || pos.bankName);
    const adminId = req.admin?.id ?? req.user?.id ?? null; // adjust to your auth middleware

    const TEMPLATE_NAME = "upi_qr_share";
    const TEMPLATE_LANG = process.env.WA_TEMPLATE_LANG || "en"; // "en_US" if Meta shows English (US)

    // ── Send one message and log the full request/response ──
    const sendAndLog = async (messageType, payload, templateName = null) => {
      const body = { messaging_product: "whatsapp", to: mobile, ...payload };
      let httpStatus = null;
      let data = null;
      let ok = false;

      try {
        const r = await fetch(
          `https://graph.facebook.com/v20.0/${wa.whatsappPhonenumberId}/messages`,
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${wa.fbAccessToken}`,
            },
            body: JSON.stringify(body),
          },
        );
        httpStatus = r.status;
        data = await r.json();
        ok = r.ok && !data?.error;
      } catch (netErr) {
        data = { error: { message: netErr.message, code: -1 } };
      }
      console.log("WA response:", JSON.stringify(data));

      // Logging must never break the API response
      try {
        await prisma.amigoPosQrShareLog.create({
          data: {
            posId: id,
            adminId,
            mobileNumber: mobile,
            messageType,
            templateName,
            imageUrl,
            status: ok ? "accepted" : "failed",
            waMessageId: data?.messages?.[0]?.id ?? null,
            errorCode: data?.error?.code ?? null,
            errorMessage: data?.error?.message ?? null,
            httpStatus,
            requestPayload: body,
            response: data,
          },
        });
      } catch (dbErr) {
        console.error("Share QR log save failed:", dbErr.message);
      }

      return { ok, data };
    };

    // ── Send approved template ──
    const result = await sendAndLog(
      "template",
      {
        type: "template",
        template: {
          name: TEMPLATE_NAME,
          language: { code: TEMPLATE_LANG },
          components: [
            {
              type: "header",
              parameters: [{ type: "image", image: { link: imageUrl } }],
            },
            {
              type: "body",
              parameters: [
                { type: "text", parameter_name: "name", text: customerName },
                { type: "text", parameter_name: "account_name", text: name },
                { type: "text", parameter_name: "bank_account", text: bank },
              ],
            },
          ],
        },
      },
      TEMPLATE_NAME,
    );

    if (!result.ok) {
      const err = result.data?.error;
      console.error("Share QR failed:", err);
      return res.status(502).json({
        success: false,
        message: err?.message || "WhatsApp send failed.",
        code: err?.code,
      });
    }
    return res.json({ success: true, message: "QR sent on WhatsApp." });
  } catch (e) {
    console.error("Share QR error:", e);
    return res.status(500).json({ success: false, message: "Failed to share QR." });
  }
});



module.exports = router;

