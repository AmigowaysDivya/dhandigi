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
  "/pawn-broking-create-loan",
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

      const ratePerGm = Number(settings[f.rate] || 0);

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

        ratePerGm: ratePerGm,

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

          ratePerGm: String(ratePerGm),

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

router.get("/pawn-broking-loan-list", async (req, res) => {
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
    const searchText = String(search).trim().toLowerCase();

    const loans = await prisma.amigoPawnBrokingLoans.findMany({
      where: {
        // app loans store gold/silver in `metal` (type = "digital")
        ...(selectedMetalType
          ? { OR: [{ metal: selectedMetalType }, { type: selectedMetalType }] }
          : {}),
        ...(selectedStatus ? { status: selectedStatus } : {}),
      },
      orderBy: { id: "desc" },
    });

    // ── Customers + bank, fetched once ──
    const userIds = [...new Set(loans.map((l) => l.userId).filter(Boolean))];
    const users = userIds.length
      ? await prisma.amigoUsers.findMany({
          where: { id: { in: userIds } },
          select: {
            id: true,
            customerId: true,
            fullName: true,
            userName: true,
            email: true,
            phoneCode: true,
            phoneNumber: true,
            bank: {
              select: {
                bankAcountHolderName: true,
                bankName: true,
                bankIfscCode: true,
                bankBranch: true,
                bankAccountNumber: true,
                bankUpiId: true,
                bankVerificationStatus: true,
              },
            },
          },
        })
      : [];
    const userMap = new Map(users.map((u) => [u.id, u]));

    const rows = [];

    for (const loan of loans) {
      const summary = parseJson(loan.summary, {});
      const sCustomer = summary?.customer || {};
      const items = Array.isArray(summary?.items) ? summary.items : [];
      const u = userMap.get(loan.userId);

      const customerName =
        u?.fullName ||
        u?.userName ||
        sCustomer.name ||
        sCustomer.fullName ||
        sCustomer.userName ||
        "-";
      const customerCode = u?.customerId || sCustomer.customerId || null;
      const phone = u?.phoneNumber
        ? `${u.phoneCode || ""} ${u.phoneNumber}`.trim()
        : sCustomer.phone || "";
      const email = u?.email || sCustomer.email || "";

      const bank = u?.bank
        ? {
            holderName: u.bank.bankAcountHolderName,
            bankName: u.bank.bankName,
            ifsc: u.bank.bankIfscCode,
            branch: u.bank.bankBranch,
            accountNumber: u.bank.bankAccountNumber,
            upiId: u.bank.bankUpiId,
            verificationStatus: u.bank.bankVerificationStatus,
          }
        : null;

        const orders = userIds.length
  ? await prisma.digigoldOrder.findMany({
      where: { userId: { in: userIds }, orderType: { in: ["save", "sip"] } },
      orderBy: { id: "asc" },
      select: { userId: true, metalType: true, caratType: true },
    })
  : [];
const caratMap = new Map();
for (const o of orders) {
  const k = `${o.userId}:${String(o.metalType).toLowerCase()}`;
  if (!caratMap.has(k)) caratMap.set(k, o.caratType);
}

      // ── Date filter ──
      const createdDate = new Date(loan.created || loan.loanDate);
      if (fromDate && !isNaN(createdDate.getTime())) {
        const from = new Date(fromDate);
        from.setHours(0, 0, 0, 0);
        if (createdDate < from) continue;
      }
      if (toDate && !isNaN(createdDate.getTime())) {
        const to = new Date(toDate);
        to.setHours(23, 59, 59, 999);
        if (createdDate > to) continue;
      }

      // ── Search ──
      if (searchText) {
        const searchable = [
          loan.pawnOrderNo,
          loan.type,
          loan.metal,
          loan.status,
          customerName,
          customerCode,
          phone,
          u?.phoneNumber,
          email,
          bank?.bankName,
          ...items.flatMap((i) => [
            i.metalName,
            i.category,
            i.purity,
            i.purityValue,
          ]),
        ]
          .filter((v) => v !== null && v !== undefined)
          .join(" ")
          .toLowerCase();
        if (!searchable.includes(searchText)) continue;
      }

      // ── Payment method filter ──
      const loanPaymentMethod =
        summary.paymentMethod !== undefined &&
        summary.paymentMethod !== null &&
        summary.paymentMethod !== ""
          ? String(summary.paymentMethod)
          : "0";
      if (selectedPaymentMethod && loanPaymentMethod !== selectedPaymentMethod) {
        continue;
      }

      const common = {
        id: loan.id,
        userId: loan.userId,
        pawnOrderNo: loan.pawnOrderNo,
        customerName,
        customerId: customerCode,
        customer: {
          id: loan.userId,
          customerId: customerCode,
          name: customerName,
          email,
          phone,
        },
        bank,
        metalType: loan.metal || loan.type || summary.metalType || "-",
        paymentMethod: loanPaymentMethod,
        totalPayable: Number(loan.maturityAmount || summary.maturityAmount || 0),
        loanAmount: Number(loan.loanAmount || 0),
        ratePerGm: Number(loan.ratePerGm ?? summary.ratePerGm ?? 0),
        interestRate: Number(loan.interestRate || 0),
        interestAmount: Number(loan.interestAmount || 0),
        loanDate: loan.loanDate || null,
        maturityDate: loan.maturityDate || null,
        status: loan.status || "",
        notes: loan.notes || "",
        createdAt: loan.created || null,
      };

      if (items.length > 0) {
        items.forEach((item, index) => {
          rows.push({
            ...common,
            metalName: item.metalName || "-",
            quantity: Number(item.quantity || 0),
            weight: Number(item.weight || 0),
            purity: item.purity || item.purityValue || "-",
            photo: item.photo || item.images?.[0]?.url || null,
            photos: Array.isArray(item.images) ? item.images : [],
            wastagePercent: Number(item.wastagePercent ?? item.wastage ?? 0),
            deductionPercent: Number(item.deductionPercent ?? item.deduction ?? 0),
            stoneWeight: Number(item.stoneWeight || 0),
            metalWeight: Number(item.metalWeight || 0),
            netWeight: Number(item.netWeight ?? item.totalWeight ?? 0),
            amount: Number(item.amount || 0),
            itemIndex: index,
          });
        });
      } else {
        // App-submitted digital loan (no physical items)
        const w = Number(loan.weight || 0);
        rows.push({
          ...common,
          metalName:
            `${loan.metal ? loan.metal[0].toUpperCase() + loan.metal.slice(1) : ""} (Digital)`.trim() ||
            "-",
          quantity: 1,
          weight: w,
  purity:
  loan.purity ||
  summary.purity ||
  caratMap.get(`${loan.userId}:${loan.metal}`) ||
  (loan.metal === "silver" ? "PureSilver" : "24K"),
          photo: null,
          photos: [],
          wastagePercent: 0,
          deductionPercent: 0,
          stoneWeight: 0,
          metalWeight: w,
          netWeight: w,
          amount: Number(loan.loanAmount || 0),
          itemIndex: 0,
        });
      }
    }

    if (sortField) {
      const direction = String(sortOrder).toLowerCase() === "asc" ? 1 : -1;
      rows.sort((a, b) => {
        const av = a[sortField];
        const bv = b[sortField];
        if (av === null || av === undefined) return 1;
        if (bv === null || bv === undefined) return -1;
        if (typeof av === "number" && typeof bv === "number") {
          return (av - bv) * direction;
        }
        return (
          String(av).toLowerCase().localeCompare(String(bv).toLowerCase()) *
          direction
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
      message: data.length ? "Pawn loan list fetched successfully" : "No pawn loans found",
      data,
      pagination: { page: pageNumber, limit: limitNumber, totalCount, totalPages },
      maintenance: false,
    });
  } catch (err) {
    console.error("Pawn loan list error:", err);
    return res.status(500).json({
      status: false,
      success: false,
      message: "Failed to fetch pawn loans",
      maintenance: false,
    });
  }
});

router.post("/pawn-broking-update-loan/:id", async (req, res) => {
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

    const existingLoan = await prisma.amigoPawnBrokingLoans.findUnique({
      where: { id },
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
      customerName,
      metalType,
      metalName,
      quantity,
      weight,
      purity,
      wastagePercent,
      deductionPercent,
      stoneWeight,
      netWeight,
      ratePerGm,
      loanAmount,
      totalAmount,
      paidAmount,
      interestRate,
      interestAmount,
      totalPayable,
      maturity,
      maturityDate,
      paymentMethod,
      status,
      notes,
      summary,
    } = req.body || {};

    const oldSummary = parseJson(existingLoan.summary, {});

    let incomingSummary =
      typeof summary === "string" ? parseJson(summary, {}) : summary || {};

    const finalCustomerId =
      customerId ??
      incomingSummary.customerId ??
      incomingSummary.customer?.customerId ??
      oldSummary.customerId ??
      oldSummary.customer?.customerId ??
      existingLoan.userId ??
      null;

    const finalCustomerName =
      customerName ||
      incomingSummary.customerName ||
      incomingSummary.customer?.name ||
      oldSummary.customerName ||
      oldSummary.customer?.name ||
      "";

    const finalMetalType =
      metalType ||
      incomingSummary.metalType ||
      oldSummary.metalType ||
      existingLoan.metal ||
      existingLoan.type ||
      "";

    const finalMetalName =
      metalName || incomingSummary.metalName || oldSummary.metalName || "";

    const finalQuantity = Number(
      quantity ?? incomingSummary.quantity ?? oldSummary.quantity ?? 1,
    );

    const finalWeight = Number(
      weight ??
        incomingSummary.weight ??
        oldSummary.weight ??
        existingLoan.weight ??
        0,
    );

    const finalPurity =
      purity || incomingSummary.purity || oldSummary.purity || "";

    const finalWastagePercent = Number(
      wastagePercent ??
        incomingSummary.wastagePercent ??
        oldSummary.wastagePercent ??
        0,
    );

    const finalDeductionPercent = Number(
      deductionPercent ??
        incomingSummary.deductionPercent ??
        oldSummary.deductionPercent ??
        0,
    );

    const finalStoneWeight = Number(
      stoneWeight ?? incomingSummary.stoneWeight ?? oldSummary.stoneWeight ?? 0,
    );

    const finalRatePerGm = Number(
      ratePerGm ?? incomingSummary.ratePerGm ?? oldSummary.ratePerGm ?? 0,
    );

    const finalPaymentMethod = String(
      paymentMethod ??
        incomingSummary.paymentMethod ??
        oldSummary.paymentMethod ??
        "0",
    );

    const finalPaidAmount = Number(
      paidAmount ?? incomingSummary.paidAmount ?? oldSummary.paidAmount ?? 0,
    );

    const finalMaturityDate =
      maturityDate ||
      maturity ||
      incomingSummary.maturityDate ||
      oldSummary.maturityDate ||
      existingLoan.maturityDate;

    let items = Array.isArray(incomingSummary.items)
      ? incomingSummary.items
      : Array.isArray(oldSummary.items)
        ? oldSummary.items
        : [];

    items = items.map((item) => {
      const itemWeight = Number(item.weight || 0);
      const itemStoneWeight = Number(item.stoneWeight || 0);

      const itemWastagePercent = Number(
        item.wastagePercent ?? item.wastage ?? finalWastagePercent ?? 0,
      );

      const itemDeductionPercent = Number(
        item.deductionPercent ?? item.deduction ?? finalDeductionPercent ?? 0,
      );

      const itemQuantity = Number(item.quantity || finalQuantity || 1);

      const metalWeight = Math.max(itemWeight - itemStoneWeight, 0);

      const wastageWeight = (metalWeight * itemWastagePercent) / 100;

      const deductionWeight = (metalWeight * itemDeductionPercent) / 100;

      const itemNetWeight = Math.max(
        metalWeight - wastageWeight - deductionWeight,
        0,
      );

      const itemAmount = itemNetWeight * finalRatePerGm * itemQuantity;

      return {
        ...item,
        weight: itemWeight,
        stoneWeight: itemStoneWeight,
        metalWeight: Number(metalWeight.toFixed(3)),
        wastagePercent: itemWastagePercent,
        wastageWeight: Number(wastageWeight.toFixed(3)),
        deductionPercent: itemDeductionPercent,
        deductionWeight: Number(deductionWeight.toFixed(3)),
        netWeight: Number(itemNetWeight.toFixed(3)),
        totalWeight: Number(itemNetWeight.toFixed(3)),
        quantity: itemQuantity,
        amount: Number(itemAmount.toFixed(2)),
      };
    });

    const calculatedItemsAmount = items.reduce(
      (sum, item) => sum + Number(item.amount || 0),
      0,
    );

    const finalLoanAmount =
      loanAmount !== undefined
        ? Number(loanAmount || 0)
        : totalAmount !== undefined
          ? Number(totalAmount || 0)
          : calculatedItemsAmount;

    const finalInterestRate = Number(
      interestRate ??
        incomingSummary.interestRate ??
        oldSummary.interestRate ??
        existingLoan.interestRate ??
        0,
    );

    let finalInterestAmount;

    if (interestAmount !== undefined) {
      finalInterestAmount = Number(interestAmount || 0);
    } else {
      finalInterestAmount = Number(
        incomingSummary.interestAmount ??
          oldSummary.interestAmount ??
          existingLoan.interestAmount ??
          0,
      );

      if (existingLoan.loanDate && finalMaturityDate) {
        const start = new Date(existingLoan.loanDate);

        const end = new Date(finalMaturityDate);

        if (!isNaN(start.getTime()) && !isNaN(end.getTime()) && end > start) {
          const diffDays =
            (end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24);

          const months = diffDays / 30;

          finalInterestAmount =
            (finalLoanAmount * finalInterestRate * months) / 100;
        }
      }
    }

    finalInterestAmount = Number(finalInterestAmount.toFixed(2));

    const finalTotalPayable = Number(
      (finalLoanAmount + finalInterestAmount).toFixed(2),
    );

    const finalNetWeight = items.length
      ? items.reduce((sum, item) => sum + Number(item.netWeight || 0), 0)
      : Number(
          netWeight ?? incomingSummary.netWeight ?? oldSummary.netWeight ?? 0,
        );

    const finalMetalWeight = items.length
      ? items.reduce((sum, item) => sum + Number(item.metalWeight || 0), 0)
      : Math.max(finalWeight - finalStoneWeight, 0);

    const finalSummary = {
      ...oldSummary,
      ...incomingSummary,

      customer: {
        ...(oldSummary.customer || {}),
        ...(incomingSummary.customer || {}),
        id: incomingSummary.customer?.id || oldSummary.customer?.id || null,
        customerId: finalCustomerId,
        name: finalCustomerName,
        email:
          incomingSummary.customer?.email || oldSummary.customer?.email || null,
        phone:
          incomingSummary.customer?.phone || oldSummary.customer?.phone || null,
      },

      customerId: finalCustomerId,
      customerName: finalCustomerName,

      metalType: finalMetalType,
      metalName: finalMetalName,

      quantity: finalQuantity,
      weight: finalWeight,
      purity: finalPurity,

      wastagePercent: finalWastagePercent,
      deductionPercent: finalDeductionPercent,
      stoneWeight: finalStoneWeight,

      metalWeight: Number(finalMetalWeight.toFixed(3)),

      netWeight: Number(finalNetWeight.toFixed(3)),

      ratePerGm: finalRatePerGm,

      items,

      totalAmount: Number(finalLoanAmount.toFixed(2)),

      loanAmount: Number(finalLoanAmount.toFixed(2)),

      paidAmount: finalPaidAmount,

      interestRate: Number(finalInterestRate.toFixed(2)),

      interestAmount: finalInterestAmount,

      totalPayable: finalTotalPayable,

      maturityAmount: finalTotalPayable,

      paymentMethod: finalPaymentMethod,

      loanDate:
        incomingSummary.loanDate ||
        oldSummary.loanDate ||
        existingLoan.loanDate,

      maturityDate: finalMaturityDate,

      status:
        status ??
        incomingSummary.status ??
        oldSummary.status ??
        existingLoan.status ??
        "active",

      notes: notes ?? incomingSummary.notes ?? oldSummary.notes ?? "",

      photos: incomingSummary.photos ?? oldSummary.photos ?? [],

      subItems: incomingSummary.subItems ?? oldSummary.subItems ?? [],
    };
    console.log("LOAN SUMMARY:", summary);
    const updatedLoan = await prisma.amigoPawnBrokingLoans.update({
      where: { id },

      data: {
        ...(finalCustomerId
          ? {
              userId: Number(finalCustomerId),
            }
          : {}),

        type: String(finalMetalType).toLowerCase().trim(),

        metal: String(finalMetalType).toLowerCase().trim(),

        loanAmount: String(finalLoanAmount.toFixed(2)),

        interestRate: String(finalInterestRate.toFixed(2)),

        interestAmount: String(finalInterestAmount.toFixed(2)),

        maturityAmount: String(finalTotalPayable.toFixed(2)),

        ...(finalMaturityDate
          ? {
              maturityDate: finalMaturityDate,
            }
          : {}),

        status: String(finalSummary.status || "active"),

        notes: String(finalSummary.notes || ""),

        weight: String(finalNetWeight.toFixed(3)),

        summary: JSON.stringify(finalSummary),
      },
    });

    return res.status(200).json({
      status: true,
      success: true,
      message: "Pawn loan updated successfully",

      data: {
        id: updatedLoan.id,
        pawnOrderNo: updatedLoan.pawnOrderNo,

        userId: updatedLoan.userId,

        customerId: finalCustomerId,

        customerName: finalCustomerName,

        type: updatedLoan.type,

        metal: updatedLoan.metal,

        weight: updatedLoan.weight,

        loanAmount: updatedLoan.loanAmount,

        interestRate: updatedLoan.interestRate,

        interestAmount: updatedLoan.interestAmount,

        maturityAmount: updatedLoan.maturityAmount,

        totalPayable: finalTotalPayable,

        loanDate: updatedLoan.loanDate,

        maturityDate: updatedLoan.maturityDate,

        status: updatedLoan.status,

        summary: finalSummary,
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
router.post("/pawn-broking-delete", async (req, res) => {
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

router.post("/pawn-broking-digital-holdings", async (req, res) => {
  try {
    const userId = Number(
      req.body?.userId || req.body?.customerId
    );

    const metalType = String(
      req.body?.metalType || "gold"
    ).toLowerCase();

    if (!userId) {
      return res.status(200).json({
        status: false,
        success: false,
        message: "Customer ID is required",
        maintenance: false,
      });
    }

    if (!["gold", "silver"].includes(metalType)) {
      return res.status(200).json({
        status: false,
        success: false,
        message: "Invalid metal type",
        maintenance: false,
      });
    }

    const [user, settings] = await Promise.all([
      prisma.amigoUsers.findUnique({
        where: {
          id: userId,
        },
        select: {
          id: true,
          customerId: true,
          fullName: true,
          walletBalances: true,
          goldSavings: true,
          silverSavings: true,
        },
      }),

      prisma.amigoPawnBrokingSettings.findFirst({
        orderBy: {
          id: "desc",
        },
        select: {
          id: true,
          securityLockDigitalGoldWeight: true,
          securityLockDigitalSilverWeight: true,
        },
      }),
    ]);

    if (!user) {
      return res.status(200).json({
        status: false,
        success: false,
        message: "Customer not found",
        maintenance: false,
      });
    }

    let walletBalance = 0;

    if (user.walletBalances !== null && user.walletBalances !== undefined) {
      try {
        const wallet =
          typeof user.walletBalances === "string"
            ? JSON.parse(user.walletBalances)
            : user.walletBalances;

        if (typeof wallet === "number") {
          walletBalance = Number(wallet);
        } else {
          walletBalance = Number(
            wallet?.balance ??
              wallet?.wallet_balance ??
              wallet?.walletBalance ??
              wallet?.amount ??
              0
          );
        }
      } catch {
        walletBalance = Number(user.walletBalances || 0);
      }
    }

    const goldSavings = Number(user.goldSavings || 0);
    const silverSavings = Number(user.silverSavings || 0);

    let goldRate = 0;
    let silverRate = 0;

    try {
      const rateResponse = await fetch(
        "https://dhanbill.dhandigigold.com/api/?url=digigold-rates",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            apiKey: process.env.ICSPRO_API_KEY,
          }),
        }
      );

      const rateResult = await rateResponse.json();

      if (rateResult?.success) {
        goldRate = Number(
          rateResult?.rates?.manual?.boardRateGold || 0
        );

        silverRate = Number(
          rateResult?.rates?.manual?.boardRateSilver || 0
        );
      }
    } catch (error) {
      console.warn(
        "Rate fetch failed:",
        error.message
      );
    }

    const goldSavingsAmount =
      goldSavings * goldRate;

    const silverSavingsAmount =
      silverSavings * silverRate;

    const securityLockGoldWeight = Number(
      settings?.securityLockDigitalGoldWeight || 0
    );

    const securityLockSilverWeight = Number(
      settings?.securityLockDigitalSilverWeight || 0
    );

    const availableGoldLockWeight = Math.max(
      goldSavings - securityLockGoldWeight,
      0
    );

    const availableSilverLockWeight = Math.max(
      silverSavings - securityLockSilverWeight,
      0
    );

    const securityLockWeight =
      metalType === "gold"
        ? securityLockGoldWeight
        : securityLockSilverWeight;

    const availableLockWeight =
      metalType === "gold"
        ? availableGoldLockWeight
        : availableSilverLockWeight;

    return res.status(200).json({
      status: true,
      success: true,
      text: "Success",
      message: "Customer digital holdings fetched successfully",
      maintenance: false,

      data: {
        userId: user.id,
        customerId: user.customerId || "",
        customerName: user.fullName || "",

        walletBalance: Number(
          walletBalance.toFixed(2)
        ),

        goldSavings: Number(
          goldSavings.toFixed(4)
        ),

        silverSavings: Number(
          silverSavings.toFixed(4)
        ),

        goldRate: Number(
          goldRate.toFixed(2)
        ),

        silverRate: Number(
          silverRate.toFixed(2)
        ),

        goldSavingsAmount: Number(
          goldSavingsAmount.toFixed(2)
        ),

        silverSavingsAmount: Number(
          silverSavingsAmount.toFixed(2)
        ),

        securityLockWeight: Number(
          securityLockWeight.toFixed(4)
        ),

        availableLockWeight: Number(
          availableLockWeight.toFixed(4)
        ),

        goldSecurityLockWeight: Number(
          securityLockGoldWeight.toFixed(4)
        ),

        silverSecurityLockWeight: Number(
          securityLockSilverWeight.toFixed(4)
        ),

        availableGoldLockWeight: Number(
          availableGoldLockWeight.toFixed(4)
        ),

        availableSilverLockWeight: Number(
          availableSilverLockWeight.toFixed(4)
        ),
      },
    });
  } catch (error) {
    console.error(
      "PAWN DIGITAL HOLDINGS:",
      error
    );

    return res.status(500).json({
      status: false,
      success: false,
      message:
        error.message ||
        "Failed to fetch customer digital holdings",
      maintenance: false,
    });
  }
});

module.exports = router;
