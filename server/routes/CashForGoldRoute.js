const express = require("express");
const prisma = require("../prisma.js");
const multer = require("multer");
const path = require("path");
const fs = require("fs");

const router = express.Router();

const FIELD_MAP = {
  gold: {
    rate: "physicalGoldRate",
    interest: "physicalGoldMonthlyInterestRates",
  },

  silver: {
    rate: "physicalSilverRate",
    interest: "physicalSilverMonthlyInterestRates",
  },
};

const TYPES = Object.keys(FIELD_MAP);

const PURITY_FIELD_MAP = {
  gold: "gold",
  silver: "silver",
};
const PURITY_TYPES = Object.keys(PURITY_FIELD_MAP);
const fetchPuritiesForMetal = async (pawnType, status = "active") => {
  const purityMetalType = PURITY_FIELD_MAP[pawnType];

  if (!purityMetalType) {
    return [];
  }

  return prisma.purityType.findMany({
    where: {
      status,
      metalType: purityMetalType,
    },

    orderBy: {
      sortOrder: "asc",
    },

    select: {
      id: true,
      metalType: true,
      purityName: true,
      purityValue: true,
      sortOrder: true,
    },
  });
};
const parseJson = (value, fallback = {}) => {
  if (!value) {
    return fallback;
  }

  if (typeof value === "object") {
    return value;
  }

  try {
    return JSON.parse(value);
  } catch {
    return fallback;
  }
};
const generatePawnOrderNo = async () => {
  const lastLoan = await prisma.amigoPawnBrokingLoans.findFirst({
    orderBy: {
      id: "desc",
    },
    select: {
      id: true,
    },
  });

  const nextId = Number(lastLoan?.id || 0) + 1;

  return `PWN-${String(nextId).padStart(5, "0")}`;
};
const findPurityRecord = (item, purities) => {
  // 1. Match by purityId (preferred, unambiguous)
  if (
    item.purityId !== undefined &&
    item.purityId !== null &&
    item.purityId !== ""
  ) {
    const numericPurityId = Number(item.purityId);

    const byId = purities.find((p) => Number(p.id) === numericPurityId);

    if (byId) {
      return byId;
    }
  }

  // 2. Fallback: match by purity name or purity value (string compare)
  const requestedPurity = String(item.purity || "")
    .trim()
    .toLowerCase();

  if (!requestedPurity) {
    return undefined;
  }

  return purities.find((p) => {
    const purityName = String(p.purityName || "")
      .trim()
      .toLowerCase();

    const purityValue = String(p.purityValue || "")
      .trim()
      .toLowerCase();

    return requestedPurity === purityName || requestedPurity === purityValue;
  });
};
const uploadDir = path.join(__dirname, "../uploads/pawn");
if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir, { recursive: true });
}
const storage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    cb(null, uploadDir);
  },

  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname);

    cb(
      null,
      `pawn-${Date.now()}-${Math.random().toString(36).substring(2, 8)}${ext}`,
    );
  },
});
const upload = multer({
  storage,
  limits: {
    files: 100,
    fileSize: 10 * 1024 * 1024,
  },
  fileFilter: (_req, file, cb) => {
    if (file.mimetype.startsWith("image/")) {
      cb(null, true);
    } else {
      cb(new Error("Only image files are allowed"));
    }
  },
});
router.post("/purity-list", async (req, res) => {
  try {
    const {
      search = "",
      metalType = "",
      metal_type = "",
      status = "",
      fromDate = null,
      toDate = null,
    } = req.body || {};

    const rawMetalType = String(metalType || metal_type || "")
      .toLowerCase()
      .trim();

    const where = {};

    // ------------------------------------------
    // METAL TYPE
    // ------------------------------------------
    // Resolve through PURITY_FIELD_MAP rather than passing the
    // raw value straight into the query, so this stays consistent
    // with fetchPuritiesForMetal() / the create-loan route above.
    // If a metalType is given but isn't gold/silver, reject early
    // instead of silently returning an unfiltered/empty list.
    if (rawMetalType) {
      if (!PURITY_TYPES.includes(rawMetalType)) {
        return res.status(200).json({
          status: true,
          success: false,
          message: "Only gold or silver is allowed",
          maintenance: false,
        });
      }

      where.metalType = PURITY_FIELD_MAP[rawMetalType];
    }

    // ------------------------------------------
    // STATUS
    // ------------------------------------------
    if (status) {
      where.status = String(status).toLowerCase().trim();
    }

    // ------------------------------------------
    // SEARCH
    // ------------------------------------------
    if (search.trim()) {
      where.OR = [
        {
          purityName: {
            contains: search.trim(),
            mode: "insensitive",
          },
        },
        {
          karatLabel: {
            contains: search.trim(),
            mode: "insensitive",
          },
        },
      ];
    }

    // ------------------------------------------
    // DATE FILTER
    // ------------------------------------------
    if (fromDate || toDate) {
      const createdAt = {};

      if (fromDate) {
        const from = new Date(fromDate);

        if (isNaN(from.getTime())) {
          return res.status(200).json({
            status: true,
            success: false,
            message: "Invalid fromDate",
            maintenance: false,
          });
        }

        from.setHours(0, 0, 0, 0);
        createdAt.gte = from;
      }

      if (toDate) {
        const to = new Date(toDate);

        if (isNaN(to.getTime())) {
          return res.status(200).json({
            status: true,
            success: false,
            message: "Invalid toDate",
            maintenance: false,
          });
        }

        to.setHours(23, 59, 59, 999);
        createdAt.lte = to;
      }

      where.createdAt = createdAt;
    }

    // ------------------------------------------
    // FETCH
    // ------------------------------------------
    const purities = await prisma.purityType.findMany({
      where,
      orderBy: {
        sortOrder: "asc",
      },
    });

    return res.status(200).json({
      status: true,
      success: true,
      message: purities.length
        ? "Purity list fetched successfully"
        : "No purity/karat values found",
      data: purities,
      maintenance: false,
    });
  } catch (err) {
    console.error("Purity list error:", err);

    return res.status(500).json({
      status: false,
      success: false,
      message: err.message,
      maintenance: false,
    });
  }
});

router.post(
  "/cash-for-gold",
  upload.array("itemImages", 100),
  async (req, res) => {
    try {
      const {
        customerId,
        metalType,
        startDate,
        maturityDate,
        deductionPercent,
        notes,
        // items,
        paymentMethod,
        //payments,
      } = req.body;
      let items = [];
      let payments = [];
      let imageIndexes = [];

      try {
        items = JSON.parse(req.body.items || "[]");
      } catch {
        items = [];
      }

      try {
        payments = JSON.parse(req.body.payments || "[]");
      } catch {
        payments = [];
      }

      try {
        imageIndexes = JSON.parse(req.body.itemImageIndexes || "[]");
      } catch {
        imageIndexes = [];
      }
      const uploadedFiles = req.files || [];

      const imagesByItem = {};

      uploadedFiles.forEach((file, fileIndex) => {
        const itemIndex = Number(imageIndexes[fileIndex]);

        if (!Number.isInteger(itemIndex)) {
          return;
        }

        if (!imagesByItem[itemIndex]) {
          imagesByItem[itemIndex] = [];
        }

        imagesByItem[itemIndex].push({
          originalName: file.originalname,
          fileName: file.filename,
          url: `/uploads/pawn/${file.filename}`,
        });
      });
      if (!customerId) {
        return res.status(200).json({
          status: true,
          success: false,
          message: "customerId is required",
          maintenance: false,
        });
      }

      const numericCustomerId = Number(customerId);

      if (!Number.isInteger(numericCustomerId) || numericCustomerId <= 0) {
        return res.status(200).json({
          status: true,
          success: false,
          message: "Invalid customerId",
          maintenance: false,
        });
      }

      const customer = await prisma.amigoUsers.findUnique({
        where: {
          id: numericCustomerId,
        },
      });

      if (!customer) {
        return res.status(200).json({
          status: true,
          success: false,
          message: "Customer not found",
          maintenance: false,
        });
      }

      const pawnType = String(metalType || "")
        .toLowerCase()
        .trim();

      if (!pawnType) {
        return res.status(200).json({
          status: true,
          success: false,
          message: "metalType is required",
          maintenance: false,
        });
      }

      if (!TYPES.includes(pawnType)) {
        return res.status(200).json({
          status: true,
          success: false,
          message: "Only gold or silver is allowed",
          maintenance: false,
        });
      }

      const f = FIELD_MAP[pawnType];

      const purities = await fetchPuritiesForMetal(pawnType, "active");

      if (!purities.length) {
        return res.status(200).json({
          status: true,
          success: false,
          message: `No active purity/karat values found for ${pawnType}`,
          maintenance: false,
        });
      }

      if (!Array.isArray(items) || items.length === 0) {
        return res.status(200).json({
          status: true,
          success: false,
          message: "At least one item is required",
          maintenance: false,
        });
      }

      if (!startDate || !maturityDate) {
        return res.status(200).json({
          status: true,
          success: false,
          message: "startDate and maturityDate are required",
          maintenance: false,
        });
      }

      const start = new Date(startDate);
      const maturity = new Date(maturityDate);

      if (isNaN(start.getTime())) {
        return res.status(200).json({
          status: true,
          success: false,
          message: "Invalid startDate",
          maintenance: false,
        });
      }

      if (isNaN(maturity.getTime())) {
        return res.status(200).json({
          status: true,
          success: false,
          message: "Invalid maturityDate",
          maintenance: false,
        });
      }

      if (maturity <= start) {
        return res.status(200).json({
          status: true,
          success: false,
          message: "maturityDate must be greater than startDate",
          maintenance: false,
        });
      }

      const processedItems = items.map((item) => {
        const purityRecord = findPurityRecord(item, purities);

        return {
          original: item,
          purityRecord,
        };
      });

      const invalidPurity = processedItems.find((item) => !item.purityRecord);

      if (invalidPurity) {
        return res.status(200).json({
          status: true,
          success: false,
          message: `Invalid purity/karat "${
            invalidPurity.original.purity ||
            invalidPurity.original.purityId ||
            ""
          }" for ${pawnType}`,
          maintenance: false,
        });
      }

      const settings = await prisma.amigoPawnBrokingSettings.findFirst({
        orderBy: {
          id: "desc",
        },
      });

      if (!settings) {
        return res.status(200).json({
          status: true,
          success: false,
          message: "Pawn broking settings not found",
          maintenance: false,
        });
      }

      const finalRatePerGm = Number(settings[f.rate] || 0);

      const interestData = parseJson(settings[f.interest], []);

      let finalInterestRate = 0;

      if (Array.isArray(interestData)) {
        const firstInterest = interestData[0];

        finalInterestRate = Number(firstInterest?.interestRatePercent || 0);
      } else {
        finalInterestRate = Number(interestData?.interestRatePercent || 0);
      }

      const finalItems = processedItems.map(
        ({ original, purityRecord }, itemIndex) => {
          const purityValue = Number(purityRecord.purityValue || 0);

          return {
            metalName: original.metalName || "",

            category: original.category || pawnType,

            quantity: Number(original.quantity || 1),

            weight: Number(original.weight || 0),

            // Matched purity record id (source of truth)
            purityId: purityRecord.id,

            // Original requested purity name (kept for display/history)
            purity: purityRecord.purityName || original.purity || "",

            // Purity value fetched from purityType table
            purityValue,

            stoneWeight: Number(original.stoneWeight || 0),

            metalWeight: Number(original.metalWeight || 0),

            netWeight: Number(original.netWeight ?? original.totalWeight ?? 0),

            totalWeight: Number(
              original.totalWeight ?? original.netWeight ?? 0,
            ),

            wastagePercent: Number(
              original.wastagePercent ?? original.wastage ?? 0,
            ),

            wastageWeight: Number(original.wastageWeight || 0),

            deductionPercent: Number(
              original.deductionPercent ?? original.deduction ?? 0,
            ),

            deductionWeight: Number(original.deductionWeight || 0),

            amount: Number(original.amount || 0),

            notes: original.notes || "",
            images: imagesByItem[itemIndex] || [],
            subItems: Array.isArray(original.subItems) ? original.subItems : [],
          };
        },
      );

      const totalWeight = finalItems.reduce((sum, item) => {
        return sum + Number(item.totalWeight || 0);
      }, 0);

      const totalAmount = finalItems.reduce((sum, item) => {
        return sum + Number(item.amount || 0);
      }, 0);

      const paidAmount = Array.isArray(payments)
        ? payments.reduce((sum, payment) => {
            return sum + Number(payment.amount || 0);
          }, 0)
        : 0;

      if (String(paymentMethod) === "0" && paidAmount < totalAmount) {
        return res.status(200).json({
          status: true,
          success: false,
          message: `₹${(totalAmount - paidAmount).toFixed(
            2,
          )} is still pending across the payment transactions`,
          maintenance: false,
        });
      }

      const finalDeductionPercent = Number(deductionPercent || 0);

      const diffMs = maturity.getTime() - start.getTime();

      const diffDays = diffMs / (1000 * 60 * 60 * 24);

      const months = diffDays / 30;

      const interestAmount = (totalAmount * finalInterestRate * months) / 100;

      const maturityAmount = totalAmount + interestAmount;

      const pawnOrderNo = await generatePawnOrderNo();

      const summary = {
        customer: {
          id: customer.id,

          customerId: customer.customerId || null,

          name:
            customer.name ||
            customer.firstName ||
            customer.fullName ||
            customer.userName ||
            "",

          email: customer.email || null,

          phone: customer.phoneNumber || customer.phone || null,
        },
        metalType: pawnType,

        availablePurities: purities.map((purity) => ({
          id: purity.id,

          metalType: purity.metalType,

          purityName: purity.purityName,

          purityValue: Number(purity.purityValue || 0),
        })),

        items: finalItems,

        paymentMethod:
          paymentMethod !== undefined ? String(paymentMethod) : "0",

        payments: Array.isArray(payments)
          ? payments.map((payment) => ({
              payment_mode: payment.payment_mode || "",

              amount: Number(payment.amount || 0),

              bank_account: payment.bank_account || null,

              bank_name: payment.bank_name || null,

              transaction_id: payment.transaction_id || null,

              notes: payment.notes || null,
            }))
          : [],

        paidAmount,

        deductionPercent: finalDeductionPercent,

        ratePerGm: finalRatePerGm,

        interestRate: finalInterestRate,

        interestAmount: Number(interestAmount.toFixed(2)),

        maturityAmount: Number(maturityAmount.toFixed(2)),
      };

      const loan = await prisma.amigoPawnBrokingLoans.create({
        data: {
          pawnOrderNo,

          userId: Number(customer.id),

          loanAmount: String(totalAmount),

          interestAmount: String(interestAmount.toFixed(2)),

          interestRate: String(finalInterestRate),

          maturityAmount: String(maturityAmount.toFixed(2)),

          loanDate: String(startDate),

          maturityDate: String(maturityDate),

          closedDate: null,

          status: "active",

          summary: JSON.stringify(summary),

          notes: notes || "",

          created: new Date().toISOString(),

          type: pawnType,

          metal: pawnType,

          weight: String(totalWeight),
        },
      });

      return res.status(200).json({
        status: true,

        success: true,

        message: "Pawn loan created successfully",

        data: {
          id: loan.id,

          pawnOrderNo: loan.pawnOrderNo,

          userId: loan.userId,

          customerId: customer.customerId || null,

          type: loan.type,

          metal: loan.metal,

          weight: loan.weight,

          loanAmount: loan.loanAmount,

          interestRate: loan.interestRate,

          interestAmount: loan.interestAmount,

          maturityAmount: loan.maturityAmount,

          loanDate: loan.loanDate,

          maturityDate: loan.maturityDate,

          status: loan.status,

          ratePerGm: String(finalRatePerGm),

          purities: purities.map((purity) => ({
            id: purity.id,

            metalType: purity.metalType,

            purityName: purity.purityName,

            purityValue: Number(purity.purityValue || 0),
          })),
        },
        items: finalItems.map((item) => ({
          ...item,

          images: Array.isArray(item.images) ? item.images : [],
        })),
        maintenance: false,
      });
    } catch (err) {
      console.error("Create pawn loan error:", err);

      return res.status(500).json({
        status: false,
        success: false,
        message: err.message,
        maintenance: false,
      });
    }
  },
);

router.get("/cash-for-gold-list", async (req, res) => {
  try {
    const {
      page = 1,
      limit = 10,
      search = "",
      metalType = "",
      paymentMethod = "",
      status = "",
      fromDate = "",
      toDate = "",
      sortField = "",
      sortOrder = "desc",
    } = req.query;
    const pageNumber = Math.max(1, Number(page) || 1);
    const limitNumber = Math.max(1, Number(limit) || 10);
    const selectedMetalType = String(metalType).toLowerCase().trim();
    const selectedStatus = String(status).toLowerCase().trim();
    const selectedPaymentMethod = String(paymentMethod).trim();
    const loans = await prisma.amigoPawnBrokingLoans.findMany({
      where: {
        ...(selectedMetalType
          ? {
              type: selectedMetalType,
            }
          : {}),

        ...(selectedStatus
          ? {
              status: selectedStatus,
            }
          : {}),
      },

      orderBy: {
        id: "desc",
      },
    });

    let rows = [];
    for (const loan of loans) {
      const summary = parseJson(loan.summary, {});

      const customer = summary?.customer || {};

      const items = Array.isArray(summary?.items) ? summary.items : [];
      console.log("LOAN SUMMARY:", summary);
      console.log("LOAN ITEMS:", items);

      const customerName =
        customer.name ||
        customer.fullName ||
        customer.firstName ||
        customer.userName ||
        "-";
      // ======================================================
      // DATE FILTER
      // ======================================================

      const createdDate = new Date(loan.created || loan.loanDate);

      if (fromDate && !isNaN(createdDate.getTime())) {
        const from = new Date(fromDate);
        from.setHours(0, 0, 0, 0);

        if (createdDate < from) {
          continue;
        }
      }

      if (toDate && !isNaN(createdDate.getTime())) {
        const to = new Date(toDate);
        to.setHours(23, 59, 59, 999);

        if (createdDate > to) {
          continue;
        }
      }

      // ======================================================
      // SEARCH
      // ======================================================

      const searchText = String(search).trim().toLowerCase();

      if (searchText) {
        const searchableText = [
          loan.pawnOrderNo,
          loan.type,
          loan.metal,
          loan.status,
          customerName,
          customer.customerId,
          customer.phone,
          customer.email,

          ...items.flatMap((item) => [
            item.metalName,
            item.category,
            item.purity,
            item.purityValue,
          ]),
        ]
          .filter((value) => value !== null && value !== undefined)
          .join(" ")
          .toLowerCase();

        if (!searchableText.includes(searchText)) {
          continue;
        }
      }

      // ======================================================
      // PAYMENT METHOD FILTER
      // ======================================================

      const loanPaymentMethod =
        summary.paymentMethod !== undefined &&
        summary.paymentMethod !== null &&
        summary.paymentMethod !== ""
          ? String(summary.paymentMethod)
          : "0";

      // Apply filter only when selected
      if (
        selectedPaymentMethod &&
        loanPaymentMethod !== selectedPaymentMethod
      ) {
        continue;
      }
      // ======================================================
      // TOTAL PAYABLE
      // ======================================================

      const totalPayable = Number(
        loan.maturityAmount || summary.maturityAmount || 0,
      );

      // ======================================================
      // ONE ROW PER ITEM
      // ======================================================

      if (items.length > 0) {
        console.log(items)
        items.forEach((item, index) => {
          rows.push({
            id: loan.id,

            pawnOrderNo: loan.pawnOrderNo,

            customerName,

            customerId: customer.customerId || null,

            metalType: loan.type || summary.metalType || "-",

            metalName: item.metalName || "-",

            quantity: Number(item.quantity || 0),

            weight: Number(item.weight || 0),

            purity: item.purity || item.purityValue || "-",

            photo: item.photo || item.images?.[0]?.url || null,

            photos: Array.isArray(item.images) ? item.images : [],

            wastagePercent: Number(item.wastagePercent ?? item.wastage ?? 0),

            deductionPercent: Number(
              item.deductionPercent ?? item.deduction ?? 0,
            ),

            stoneWeight: Number(item.stoneWeight || 0),

            metalWeight: Number(item.metalWeight || 0),

            netWeight: Number(item.netWeight ?? item.totalWeight ?? 0),

            amount: Number(item.amount || 0),

            paymentMethod: loanPaymentMethod,

            totalPayable,

            loanAmount: Number(loan.loanAmount || 0),

            interestRate: Number(loan.interestRate || 0),

            interestAmount: Number(loan.interestAmount || 0),

            loanDate: loan.loanDate || null,

            maturityDate: loan.maturityDate || null,

            status: loan.status || "",

            createdAt: loan.created || null,

            itemIndex: index,
          });
        });
      } else {
        // ====================================================
        // LOAN WITHOUT ITEMS
        // ====================================================

        rows.push({
          id: loan.id,

          pawnOrderNo: loan.pawnOrderNo,

          customerName,

          customerId: customer.customerId || null,

          metalType: loan.type || summary.metalType || "-",

          metalName: "-",

          quantity: 0,

          weight: 0,

          purity: "-",

          photo: null,

          wastagePercent: 0,

          deductionPercent: 0,

          stoneWeight: 0,

          metalWeight: 0,

          netWeight: 0,

          amount: Number(loan.loanAmount || 0),

          paymentMethod: loanPaymentMethod,

          totalPayable,

          loanAmount: Number(loan.loanAmount || 0),

          interestRate: Number(loan.interestRate || 0),

          interestAmount: Number(loan.interestAmount || 0),

          loanDate: loan.loanDate || null,

          maturityDate: loan.maturityDate || null,

          status: loan.status || "",

          createdAt: loan.created || null,

          itemIndex: 0,
        });
      }
    }
    if (sortField) {
      const direction = String(sortOrder).toLowerCase() === "asc" ? 1 : -1;

      rows.sort((a, b) => {
        const aValue = a[sortField];
        const bValue = b[sortField];

        if (aValue === null || aValue === undefined) {
          return 1;
        }

        if (bValue === null || bValue === undefined) {
          return -1;
        }

        if (typeof aValue === "number" && typeof bValue === "number") {
          return (aValue - bValue) * direction;
        }

        return (
          String(aValue)
            .toLowerCase()
            .localeCompare(String(bValue).toLowerCase()) * direction
        );
      });
    }
    const totalCount = rows.length;

    const totalPages = Math.ceil(totalCount / limitNumber);

    const startIndex = (pageNumber - 1) * limitNumber;

    const data = rows.slice(startIndex, startIndex + limitNumber);

    return res.status(200).json({
      status: true,

      success: true,

      message: data.length
        ? "Pawn loan list fetched successfully"
        : "No pawn loans found",

      data,

      pagination: {
        page: pageNumber,
        limit: limitNumber,
        totalCount,
        totalPages,
      },

      maintenance: false,
    });
  } catch (err) {
    console.error("Pawn loan list error:", err);

    return res.status(500).json({
      status: false,
      success: false,
      message: err.message,
      maintenance: false,
    });
  }
});

router.post("/cash-for-gold-update/:id", async (req, res) => {
  try {
    const id = Number(req.params.id);

    if (!Number.isInteger(id) || id <= 0) {
      return res.status(200).json({
        status: true,
        success: false,
        message: "Valid loan ID is required",
        maintenance: false,
      });
    }

    // ============================================================
    // FIND EXISTING LOAN
    // ============================================================

    const existingLoan = await prisma.amigoPawnBrokingLoans.findUnique({
      where: {
        id,
      },
    });

    if (!existingLoan) {
      return res.status(200).json({
        status: true,
        success: false,
        message: "Pawn loan not found",
        maintenance: false,
      });
    }

    const {
      customerId,
      metalType,
      loanAmount,
      interestRate,
      interestAmount,
      maturity,
      maturityDate,
      status,
      notes,
      summary,
    } = req.body;

    // ============================================================
    // EXISTING SUMMARY
    // ============================================================

    let oldSummary = parseJson(existingLoan.summary, {});

    // ============================================================
    // NEW SUMMARY
    // ============================================================

    let newSummary = oldSummary;

    if (summary !== undefined) {
      newSummary =
        typeof summary === "string" ? parseJson(summary, oldSummary) : summary;
    }

    // ============================================================
    // UPDATE SUMMARY VALUES
    // ============================================================

    if (customerId !== undefined) {
      newSummary.customer = {
        ...(newSummary.customer || {}),
        id: Number(customerId),
      };
    }

    if (metalType) {
      newSummary.metalType = String(metalType).toLowerCase().trim();
    }

    // ============================================================
    // RECALCULATE ITEM VALUES
    // ============================================================

    if (Array.isArray(newSummary.items)) {
      newSummary.items = newSummary.items.map((item) => {
        const weight = Number(item.weight || 0);
        const stoneWeight = Number(item.stoneWeight || 0);
        const wastagePercent = Number(item.wastagePercent ?? item.wastage ?? 0);
        const deductionPercent = Number(
          item.deductionPercent ?? item.deduction ?? 0,
        );
        const quantity = Number(item.quantity || 1);
        const ratePerGm = Number(newSummary.ratePerGm || 0);

        const metalWeight = Math.max(weight - stoneWeight, 0);

        const wastageWeight = (metalWeight * wastagePercent) / 100;

        const deductionWeight = (metalWeight * deductionPercent) / 100;

        const netWeight = Math.max(
          metalWeight - wastageWeight - deductionWeight,
          0,
        );

        const amount = netWeight * ratePerGm * quantity;

        return {
          ...item,

          weight,

          stoneWeight,

          metalWeight: Number(metalWeight.toFixed(3)),

          wastagePercent,

          wastageWeight: Number(wastageWeight.toFixed(3)),

          deductionPercent,

          deductionWeight: Number(deductionWeight.toFixed(3)),

          netWeight: Number(netWeight.toFixed(3)),

          totalWeight: Number(netWeight.toFixed(3)),

          quantity,

          amount: Number(amount.toFixed(2)),
        };
      });
    }

    // ============================================================
    // RECALCULATE TOTAL LOAN AMOUNT
    // ============================================================

    const calculatedLoanAmount = Array.isArray(newSummary.items)
      ? newSummary.items.reduce(
          (sum, item) => sum + Number(item.amount || 0),
          0,
        )
      : Number(loanAmount ?? existingLoan.loanAmount ?? 0);

    // ============================================================
    // INTEREST
    // ============================================================

    const finalInterestRate = Number(
      interestRate ?? newSummary.interestRate ?? existingLoan.interestRate ?? 0,
    );

    let finalInterestAmount = Number(
      interestAmount ??
        newSummary.interestAmount ??
        existingLoan.interestAmount ??
        0,
    );

    // If interest amount was not supplied, calculate it
    if (
      interestAmount === undefined &&
      existingLoan.loanDate &&
      (maturityDate || maturity)
    ) {
      const start = new Date(existingLoan.loanDate);

      const maturityValue = maturityDate || maturity;

      const end = new Date(maturityValue);

      if (!isNaN(start.getTime()) && !isNaN(end.getTime()) && end > start) {
        const diffMs = end.getTime() - start.getTime();

        const diffDays = diffMs / (1000 * 60 * 60 * 24);

        const months = diffDays / 30;

        finalInterestAmount =
          (calculatedLoanAmount * finalInterestRate * months) / 100;
      }
    }

    finalInterestAmount = Number(finalInterestAmount.toFixed(2));

    const finalMaturityAmount = calculatedLoanAmount + finalInterestAmount;

    // ============================================================
    // TOTAL WEIGHT
    // ============================================================

    const totalWeight = Array.isArray(newSummary.items)
      ? newSummary.items.reduce(
          (sum, item) => sum + Number(item.netWeight || 0),
          0,
        )
      : Number(existingLoan.weight || 0);

    // ============================================================
    // UPDATE SUMMARY
    // ============================================================

    newSummary = {
      ...newSummary,

      items: newSummary.items || [],

      ratePerGm: Number(newSummary.ratePerGm || 0),

      interestRate: finalInterestRate,

      interestAmount: finalInterestAmount,

      maturityAmount: Number(finalMaturityAmount.toFixed(2)),

      totalAmount: Number(calculatedLoanAmount.toFixed(2)),
    };

    if (status !== undefined) {
      newSummary.status = status;
    }

    if (notes !== undefined) {
      newSummary.notes = notes;
    }

    // ============================================================
    // UPDATE DATABASE
    // ============================================================

    const updatedLoan = await prisma.amigoPawnBrokingLoans.update({
      where: {
        id,
      },

      data: {
        ...(customerId !== undefined
          ? {
              userId: Number(customerId),
            }
          : {}),

        ...(metalType
          ? {
              type: String(metalType).toLowerCase().trim(),

              metal: String(metalType).toLowerCase().trim(),
            }
          : {}),

        loanAmount: String(calculatedLoanAmount.toFixed(2)),

        interestRate: String(finalInterestRate),

        interestAmount: String(finalInterestAmount.toFixed(2)),

        maturityAmount: String(finalMaturityAmount.toFixed(2)),

        ...(maturityDate || maturity
          ? {
              maturityDate: String(maturityDate || maturity),
            }
          : {}),

        ...(status
          ? {
              status: String(status),
            }
          : {}),

        ...(notes !== undefined
          ? {
              notes: String(notes),
            }
          : {}),

        weight: String(totalWeight),

        summary: JSON.stringify(newSummary),
      },
    });

    // ============================================================
    // RESPONSE
    // ============================================================

    return res.status(200).json({
      status: true,
      success: true,
      message: "Pawn loan updated successfully",
      data: {
        id: updatedLoan.id,
        pawnOrderNo: updatedLoan.pawnOrderNo,
        userId: updatedLoan.userId,
        type: updatedLoan.type,
        metal: updatedLoan.metal,
        weight: updatedLoan.weight,
        loanAmount: updatedLoan.loanAmount,
        interestRate: updatedLoan.interestRate,
        interestAmount: updatedLoan.interestAmount,
        maturityAmount: updatedLoan.maturityAmount,
        loanDate: updatedLoan.loanDate,
        maturityDate: updatedLoan.maturityDate,
        status: updatedLoan.status,
        summary: newSummary,
      },
      maintenance: false,
    });
  } catch (err) {
    console.error("Update pawn loan error:", err);

    return res.status(500).json({
      status: false,
      success: false,
      message: err.message || "Failed to update pawn loan",
      maintenance: false,
    });
  }
});

router.post("/cash-for-gold-delete", async (req, res) => {
  try {
    const id = Number(req.body?.id);

    if (!Number.isInteger(id) || id <= 0) {
      return res.status(200).json({
        status: true,
        success: false,
        message: "Valid loan ID is required",
        maintenance: false,
      });
    }

    // ============================================================
    // CHECK LOAN
    // ============================================================

    const existingLoan = await prisma.amigoPawnBrokingLoans.findUnique({
      where: {
        id,
      },
    });

    if (!existingLoan) {
      return res.status(200).json({
        status: true,
        success: false,
        message: "Pawn loan not found",
        maintenance: false,
      });
    }

    // ============================================================
    // DELETE
    // ============================================================

    await prisma.amigoPawnBrokingLoans.delete({
      where: {
        id,
      },
    });

    return res.status(200).json({
      status: true,
      success: true,
      message: "Pawn loan deleted successfully",
      data: {
        id,
      },
      maintenance: false,
    });
  } catch (err) {
    console.error("Delete pawn loan error:", err);

    return res.status(500).json({
      status: false,
      success: false,
      message: err.message || "Failed to delete pawn loan",
      maintenance: false,
    });
  }
});

module.exports = router;
