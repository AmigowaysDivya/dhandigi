const express = require("express");
const prisma = require("../prisma.js");
const { getWalletTotals } = require("../utils/walletBalance.js"); // ← import
const { sendNotification } = require("../utils/otpService2");
const router = express.Router();

router.post("/app-pawn-broking-eligibility", async (req, res) => {
  try {
    const { user_id, userId, type, amount } = req.body || {};

    const customerId = user_id || userId;

    if (!customerId || !type) {
      return res.status(400).json({
        text: "Error",
        message: "user_id, type are required",
        data: {},
      });
    }

    const user = await prisma.amigoUsers.findUnique({
      where: { id: Number(customerId) },
    });

    if (!user) {
      return res.status(401).json({
        text: "Error",
        message: "Incorrect credentials",
        data: {},
      });
    }

  const metalType = String(type).toLowerCase();
const isSilver = metalType.includes("silver");

const rateField = {
  gold: "digitalGoldRate",
  silver: "digitalSilverRate",
  digital_gold: "digitalGoldRate",
  digital_silver: "digitalSilverRate",
  physical_gold: "physicalGoldRate",
  physical_silver: "physicalSilverRate",
}[metalType] || "digitalGoldRate";

const purityField = {
  gold: "digitalGoldPurityValue",
  silver: "digitalSilverPurityValue",
  digital_gold: "digitalGoldPurityValue",
  digital_silver: "digitalSilverPurityValue",
  physical_gold: "physicalGoldPurityValue",
  physical_silver: "physicalSilverPurityValue",
}[metalType] || "digitalGoldPurityValue";

// 1. Carat the user saved (first save/SIP order for this metal)
const userOrder = await prisma.digigoldOrder.findFirst({
  where: {
    userId: Number(customerId),
    metalType: { in: isSilver ? ["silver", "SILVER"] : ["gold", "GOLD"] },
    orderType: { in: ["save", "sip"] },
  },
  orderBy: { id: "asc" },
  select: { caratType: true },
});

const userCarat =
  userOrder?.caratType || (isSilver ? "PureSilver" : "24K");

// 2. Carat -> purity value saved in the settings (CHECK these numbers)
const CARAT_PURITY = {
  "24K": "99.99",
  "22K": "91.67",
  "18K": "75",
  "9K": "37.5",
  PureSilver: "99.90",
  Sterling: "92.50",
};
const targetPurity = parseFloat(CARAT_PURITY[userCarat]);

const candidates = await prisma.amigoPawnBrokingSettings.findMany({
  where: { [rateField]: { not: null } },
  orderBy: { id: "desc" },
});

const settings =
  candidates.find((r) => parseFloat(r[purityField]) === targetPurity) ||
  candidates[0] ||
  null;

if (!settings) {
  return res.status(400).json({
    text: "Error",
    message: "Pawn broking settings not configured",
    data: {},
  });
}

    // ── Fetch wallet balance from digiWalletTransaction ──────────────
    const wallet = await getWalletTotals(prisma, Number(customerId));

    const goldSavings   = wallet.gold.grams   > 0 ? wallet.gold.grams   : 0;
    const silverSavings = wallet.silver.grams > 0 ? wallet.silver.grams : 0;
    // ─────────────────────────────────────────────────────────────────

    // Get settings for the selected metal type
const settingsMap = {
  digital_gold:   { rate: settings.digitalGoldRate,   securityLock: settings.securityLockDigitalGoldWeight,   minLoan: settings.digitalGoldMinimumLoanAmount,   interestRates: settings.digitalGoldMonthlyInterestRates },
  digital_silver: { rate: settings.digitalSilverRate, securityLock: settings.securityLockDigitalSilverWeight, minLoan: settings.digitalSilverMinimumLoanAmount, interestRates: settings.digitalSilverMonthlyInterestRates },
  physical_gold:   { rate: settings.physicalGoldRate,   securityLock: 0, minLoan: settings.physicalGoldMinimumLoanAmount,   interestRates: settings.physicalGoldMonthlyInterestRates },
  physical_silver: { rate: settings.physicalSilverRate, securityLock: 0, minLoan: settings.physicalSilverMinimumLoanAmount, interestRates: settings.physicalSilverMonthlyInterestRates },
};

// App sends "gold" / "silver" -> use the Digital settings
settingsMap.gold = settingsMap.digital_gold;
settingsMap.silver = settingsMap.digital_silver;

const metalSettings = settingsMap[metalType] || settingsMap.digital_gold;

    const metalRate    = parseFloat(metalSettings.rate         || 0);
    const securityLock = parseFloat(metalSettings.securityLock || 0);
    const minimumLoan  = parseFloat(metalSettings.minLoan      || 0);

    // Parse interest rates (stored as JSON array)
    let interestRates = [];
    try {
      interestRates = JSON.parse(metalSettings.interestRates || "[]");
    } catch {
      interestRates = [];
    }

    // Pick interest rate for 12 months (or first available)
const interestEntry =
  interestRates.find((r) => Number(r.monthsMaximum) === 12) ||
  interestRates[0] || {};
const interestRate = parseFloat(interestEntry.interestRatePercent || 0);

    // Calculate eligible loan
    const userSavings     = metalType.includes("silver") ? silverSavings : goldSavings;
    const eligibleMetal   = Math.max(0, userSavings - securityLock);
    const eligibleLoanAmt = eligibleMetal * metalRate;
    const isEligible      = eligibleLoanAmt >= minimumLoan && eligibleMetal > 0;

   const isSilverType = metalType.includes("silver");

const eligible_data = {
    carat: userCarat,   // e.g. "24K", "22K", "PureSilver"
  gold_savings:         goldSavings.toFixed(4),
  silver_savings:       silverSavings.toFixed(4),
  lock_title:           "Lock Wallet for Loan",
  lock_content:         "Locked amount can't be used or redeemed until the loan is repaid.",
  minimum_loan_amount:  String(minimumLoan),

  // Gold keys (filled only when the request type is gold)
  security_lock_gold:   isSilverType ? "0" : String(securityLock),
  eligible_loan_gold:   isSilverType ? "0.0000" : eligibleMetal.toFixed(4),

  // Silver keys (filled only when the request type is silver)
  security_lock_silver: isSilverType ? String(securityLock) : "0",
  eligible_loan_silver: isSilverType ? eligibleMetal.toFixed(4) : "0.0000",

  eligible_loan_amount: isEligible ? eligibleLoanAmt.toFixed(2) : "0",
  eligible_metal:       isEligible ? eligibleMetal.toFixed(4)   : "0",
};

    // Summary
    const loanAmount     = Number(amount || 0);
    const months         = 12;
    const interestAmount = loanAmount > 0 ? (loanAmount * (interestRate / 100) * months) / 12 : 0;
    const maturityAmount = loanAmount + interestAmount;

    const startDate    = new Date();
    const maturityDate = new Date();
    maturityDate.setMonth(maturityDate.getMonth() + months);

    const formatDate = (date) => {
      const d = String(date.getDate()).padStart(2, "0");
      const m = String(date.getMonth() + 1).padStart(2, "0");
      const y = date.getFullYear();
      return `${d}-${m}-${y}`;
    };

    const summary = [
      { name: "start_date",      key: "Start Date",      value: formatDate(startDate) },
      { name: "maturity_date",   key: "Maturity Date",   value: formatDate(maturityDate) },
      { name: "months",          key: "Months",          value: String(months) },
      { name: "loan_amount",     key: "Loan Amount",     value: loanAmount > 0 ? String(loanAmount) : "" },
      { name: "interest_rate",   key: "Interest Rate",   value: `${interestRate}%` },
       { name: "carat",         key: "Carat",         value: userCarat },   // ← add
      { name: "interest_amount", key: "Interest Amount", value: loanAmount > 0 ? interestAmount.toFixed(2) : "0" },
      { name: "maturity_amount", key: "Maturity Amount", value: loanAmount > 0 ? maturityAmount.toFixed(2) : "0" },
    ];

    const notes = `<ul>
  <li>The pawnbroker holds the pledged item as security until the loan is repaid in full, including any interest and fees.</li>
  <li>The loan term is typically for a fixed period (e.g., 30 to 90 days), after which the item may be forfeited if not redeemed.</li>
  <li>Interest rates and fees must be clearly stated in the loan agreement and comply with local regulations.</li>
  <li>The customer has the right to redeem the pledged item at any time during the loan period by paying the total amount due.</li>
  <li>If the item is not redeemed within the agreed time and no extension is granted, the pawnbroker may sell the item to recover the loan amount.</li>
</ul>`;

    return res.status(200).json({
      text: "Success",
      message: "Fetched successfully",
      data: {
        eligible_data,
        summary,
        notes,
      },
    });

  } catch (error) {
    console.error("app-pawn-broking-eligibility error:", error);
    return res.status(500).json({
      text: "Error",
      message: error.message,
      data: {},
    });
  }
});

// ─────────────────────────────────────────────────────────────
// Shared helper: same logic as /app-pawn-broking-eligibility
// ─────────────────────────────────────────────────────────────
async function getPawnEligibility(userId, type) {
  const metalType = String(type).toLowerCase();
  const isSilver = metalType.includes("silver");

  // App sends "gold" / "silver" -> use Digital settings
  const cols = isSilver
    ? {
        rate: "digitalSilverRate",
        purity: "digitalSilverPurityValue",
        minLoan: "digitalSilverMinimumLoanAmount",
        interest: "digitalSilverMonthlyInterestRates",
        lock: "securityLockDigitalSilverWeight",
      }
    : {
        rate: "digitalGoldRate",
        purity: "digitalGoldPurityValue",
        minLoan: "digitalGoldMinimumLoanAmount",
        interest: "digitalGoldMonthlyInterestRates",
        lock: "securityLockDigitalGoldWeight",
      };

  // Carat the user saved (first save/SIP order)
  const userOrder = await prisma.digigoldOrder.findFirst({
    where: {
      userId,
      metalType: { in: isSilver ? ["silver", "SILVER"] : ["gold", "GOLD"] },
      orderType: { in: ["save", "sip"] },
    },
    orderBy: { id: "asc" },
    select: { caratType: true },
  });
  const carat = userOrder?.caratType || (isSilver ? "PureSilver" : "24K");

  // CHECK these against the purity_value saved by the admin panel
const CARAT_PURITY = {
  "24K": "99.99",
  "22K": "91.67",
  "18K": "75",
  "9K": "37.5",
  PureSilver: "99.90",
  Sterling: "92.50",
};
const targetPurity = parseFloat(CARAT_PURITY[carat]);

const candidates = await prisma.amigoPawnBrokingSettings.findMany({
  where: { [cols.rate]: { not: null } },
  orderBy: { id: "desc" },
});

const settings =
  candidates.find((r) => parseFloat(r[cols.purity]) === targetPurity) ||
  candidates[0] ||
  null;

if (!settings) throw new Error("PAWN_SETTINGS_NOT_CONFIGURED");

  const wallet = await getWalletTotals(prisma, userId);
  const savings = Math.max(
    0,
    isSilver ? wallet.silver.grams : wallet.gold.grams
  );

  const metalRate = parseFloat(settings[cols.rate] || 0);
  const securityLock = parseFloat(settings[cols.lock] || 0);
  const minimumLoan = parseFloat(settings[cols.minLoan] || 0);

  let list = [];
  try {
    list = JSON.parse(settings[cols.interest] || "[]");
  } catch {
    list = [];
  }
  const entry = list[0] || {};
  const interestRate = parseFloat(entry.interestRatePercent || 0);
  const months = Number(entry.monthsMaximum) || 12;

  const eligibleMetal = Math.max(0, savings - securityLock);
  const eligibleAmount = eligibleMetal * metalRate;
  const isEligible = eligibleAmount >= minimumLoan && eligibleMetal > 0;

  return {
    metal: isSilver ? "silver" : "gold",
    carat,
    metalRate,
    securityLock,
    minimumLoan,
    interestRate,
    months,
    eligibleAmount: isEligible ? eligibleAmount : 0,
  };
}

// ─────────────────────────────────────────────────────────────
// 1. OTP for pawn apply
// ─────────────────────────────────────────────────────────────
router.post("/app-apply-pawn-otp-authenticate", async (req, res) => {
  try {
    const userId = Number(req.body?.user_id || req.body?.userId);
    if (!userId) {
      return res
        .status(400)
        .json({ text: "Error", message: "user_id is required", data: {} });
    }

    const user = await prisma.amigoUsers.findUnique({ where: { id: userId } });
    if (!user) {
      return res
        .status(401)
        .json({ text: "Error", message: "Incorrect credentials", data: {} });
    }

    const result = await sendNotification({
      message_type: "otp",
      otp_type: "registration_otp",
      notification_type: "pawn_otp", // use "login_otp" if no pawn template exists
      userId: user.id,
      email: user.email,
      mobileNumber: user.phoneNumber,
      countryCode: user.phoneCode,
      applicationType: "customer_application",
      source: req.body?.device_diagnostics_info || {},
    });

    if (!result?.success) {
      return res.status(200).json({
        text: "Error",
        message: result?.message || "Failed to send OTP",
        data: {},
      });
    }

    return res.status(200).json({
      text: "Success",
      message: "Fetched successfully",
      data: { otp: result.otp },
    });
  } catch (err) {
    console.error("app-apply-pawn-otp-authenticate error:", err);
    return res
      .status(500)
      .json({ text: "Error", message: err.message, data: {} });
  }
});

// ── Approve ──────────────────────────────────────────────
router.post("/pawn-broking-approve", async (req, res) => {
  try {
    const id = Number(req.body?.id);
    if (!id) {
      return res.status(400).json({ success: false, message: "Loan id is required" });
    }

    const loan = await prisma.amigoPawnBrokingLoans.findUnique({ where: { id } });
    if (!loan) {
      return res.status(404).json({ success: false, message: "Loan not found" });
    }
    if (String(loan.status || "").toLowerCase() !== "pending") {
      return res.status(400).json({ success: false, message: "Only pending loans can be approved" });
    }

    await prisma.$transaction(async (tx) => {
      await tx.amigoPawnBrokingLoans.update({
        where: { id },
        data: { status: "active" },
      });

      const links = await tx.amigoPawnBrokingLoanItems.findMany({
        where: { loanId: id },
        select: { itemId: true },
      });
      const itemIds = links.map((l) => l.itemId).filter(Boolean);
      if (itemIds.length) {
        await tx.amigoPawnBrokingItems.updateMany({
          where: { id: { in: itemIds } },
          data: { status: "pawned" },
        });
      }
    });

    // Notify customer (needs a template, see notes)
    try {
      const user = await prisma.amigoUsers.findUnique({
        where: { id: loan.userId },
        select: { fullName: true },
      });
      await sendNotification({
        message_type: "template",
        purpose: "pawn_loan_approved",
        userId: loan.userId,
        applicationType: "customer_application",
        source: "pawn_loan_review",
        channels: ["mobilePush"],
        values: { NAME: user?.fullName || "Customer", ORDER_NO: loan.pawnOrderNo || "" },
        data: { type: "pawn_loan", navigation_key: "pawn_loan" },
      });
    } catch (e) {
      console.error("Pawn approve notification failed:", e.message);
    }

    return res.status(200).json({ success: true, message: "Loan approved successfully" });
  } catch (err) {
    console.error("pawn-broking-approve error:", err);
    return res.status(500).json({ success: false, message: err.message });
  }
});

// ── Reject ───────────────────────────────────────────────
router.post("/pawn-broking-reject", async (req, res) => {
  try {
    const id = Number(req.body?.id);
    const reason = String(req.body?.reason || "").trim();
    if (!id) {
      return res.status(400).json({ success: false, message: "Loan id is required" });
    }

    const loan = await prisma.amigoPawnBrokingLoans.findUnique({ where: { id } });
    if (!loan) {
      return res.status(404).json({ success: false, message: "Loan not found" });
    }
    if (String(loan.status || "").toLowerCase() !== "pending") {
      return res.status(400).json({ success: false, message: "Only pending loans can be rejected" });
    }

    await prisma.$transaction(async (tx) => {
      await tx.amigoPawnBrokingLoans.update({
        where: { id },
        data: {
          status: "rejected",
          notes: reason ? `Rejected: ${reason}` : loan.notes,
        },
      });

      const links = await tx.amigoPawnBrokingLoanItems.findMany({
        where: { loanId: id },
        select: { itemId: true },
      });
      const itemIds = links.map((l) => l.itemId).filter(Boolean);
      if (itemIds.length) {
        await tx.amigoPawnBrokingItems.updateMany({
          where: { id: { in: itemIds } },
          data: { status: "rejected" },
        });
      }
    });

    try {
      const user = await prisma.amigoUsers.findUnique({
        where: { id: loan.userId },
        select: { fullName: true },
      });
      await sendNotification({
        message_type: "template",
        purpose: "pawn_loan_rejected",
        userId: loan.userId,
        applicationType: "customer_application",
        source: "pawn_loan_review",
        channels: ["mobilePush"],
        values: { NAME: user?.fullName || "Customer", ORDER_NO: loan.pawnOrderNo || "" },
        data: { type: "pawn_loan", navigation_key: "pawn_loan" },
      });
    } catch (e) {
      console.error("Pawn reject notification failed:", e.message);
    }

    return res.status(200).json({ success: true, message: "Loan rejected" });
  } catch (err) {
    console.error("pawn-broking-reject error:", err);
    return res.status(500).json({ success: false, message: err.message });
  }
});
const pad2 = (n) => String(n).padStart(2, "0");

// DDMMYY, e.g. 14 Nov 2026 -> 141126 (matches your DGS121126-1645 style)
const datePart = (d = new Date()) =>
  `${pad2(d.getDate())}${pad2(d.getMonth() + 1)}${String(d.getFullYear()).slice(-2)}`;

/**
 * Generates the next order number for a prefix row.
 * Pass the transaction client (tx) so the counter and the order save together.
 */
async function generateOrderNo(tx, titleValue) {
  // increment is atomic: concurrent calls get different numbers
  const row = await tx.amigoChitOrderPrefix.update({
    where: { titleValue },
    data: { currentNumber: { increment: 1 } },
  });

  const sep =
    (row.orderSeparators && typeof row.orderSeparators === "object" && row.orderSeparators.separator) || "-";

  // Default layout: PREFIX + DDMMYY + sep + NUMBER + SUFFIX
  // If orderFormat is an array of tokens, e.g. ["prefix","date","number","suffix"], use that order
  const tokens = Array.isArray(row.orderFormat)
    ? row.orderFormat
    : ["prefix", "date", "number", "suffix"];

  const parts = {
    prefix: row.prefix || "",
    date: datePart(),
    number: String(row.currentNumber),
    suffix: row.suffix || "",
  };

  const built = tokens.map((t) => parts[t]).filter(Boolean);

  // join with the separator only between date and number (DGS141126-1001)
  // simple version: prefix+date, then sep, then number+suffix
  if (tokens.join() === "prefix,date,number,suffix") {
    return `${parts.prefix}${parts.date}${sep}${parts.number}${parts.suffix}`;
  }
  return built.join(sep);
}

// ─────────────────────────────────────────────────────────────
// 2. Apply pawn broking
// ─────────────────────────────────────────────────────────────
router.post("/app-apply-pawn-broking", async (req, res) => {
  try {
    const { user_id, userId: uid, type, amount } = req.body || {};
    const userId = Number(user_id || uid);
    const loanAmount = Number(amount);

    if (!userId || !type || !loanAmount || loanAmount <= 0) {
      return res.status(400).json({
        text: "Error",
        message: "user_id, amount, type are required",
        data: {},
      });
    }

    const user = await prisma.amigoUsers.findUnique({ where: { id: userId } });
    if (!user) {
      return res
        .status(401)
        .json({ text: "Error", message: "Incorrect credentials", data: {} });
    }

    const el = await getPawnEligibility(userId, type);

    if (loanAmount < el.minimumLoan || loanAmount > el.eligibleAmount) {
      return res.status(200).json({
        text: "Error",
        message: "Invalid Amount. Please check your eligible amount",
        data: {},
      });
    }

    // ── Summary ──
      // ── Summary ──
    const months = el.months;
    const interestAmount = (loanAmount * (el.interestRate / 100) * months) / 12;
    const maturityAmount = loanAmount + interestAmount;
    const weight = (loanAmount / el.metalRate).toFixed(4);

    const startDate = new Date();
    const maturityDate = new Date();
    maturityDate.setMonth(maturityDate.getMonth() + months);

    const ymd = (d) => d.toISOString().slice(0, 10);
    const nowStr = () => new Date().toISOString().slice(0, 19).replace("T", " ");

    const summary = {
      start_date: ymd(startDate),
      maturity_date: ymd(maturityDate),
      months,
      loan_amount: loanAmount,
      interest_rate: el.interestRate,
      interest_amount: Number(interestAmount.toFixed(2)),
      maturity_amount: Number(maturityAmount.toFixed(2)),
      purity: el.carat,
    };

    await prisma.$transaction(async (tx) => {
      const pawnOrderNo = await generateOrderNo(tx, "pawn_broking");

      // 1. Item
      const item = await tx.amigoPawnBrokingItems.create({
        data: {
          userId,
          name: `${weight} ${el.metal.charAt(0).toUpperCase() + el.metal.slice(1)}`,
          weight,
          appraisedValue: String(loanAmount),
          status: "pawned",
          created: nowStr(),
        },
      });

      // 2. Loan
      const loan = await tx.amigoPawnBrokingLoans.create({
        data: {
          pawnOrderNo,
          userId,
          type: "digital",
          metal: el.metal,
          purity: el.carat,
          weight,
          loanAmount: String(loanAmount),
          interestRate: String(el.interestRate),
          interestAmount: String(summary.interest_amount),
          maturityAmount: String(summary.maturity_amount),
          loanDate: summary.start_date,
          maturityDate: summary.maturity_date,
          summary: JSON.stringify(summary),
          notes: "",
          status: "pending",
          created: nowStr(),
        },
      });

      // 3. Principal payment row
      await tx.amigoPawnBrokingLoansPayments.create({
        data: {
          loanId: loan.id,
          amount: String(loanAmount),
          type: "principal",
          paymentMode: "",
          transactionId: "",
          paymentStatus: 1,
          transactionType: "debit",
          created: nowStr(),
        },
      });

      // 4. Monthly interest rows
      const monthlyInterest = Number((interestAmount / months).toFixed(4));
      const due = new Date(startDate);
      due.setMonth(due.getMonth() + 1);
      const rows = [];
      let allocated = 0;
      while (due <= maturityDate) {
        rows.push({
          loanId: loan.id,
          dueDate: ymd(due),
          amount: monthlyInterest,
          type: "interest",
          paymentMode: "",
          transactionId: "",
          paymentStatus: 0,
          transactionType: "credit",
          created: nowStr(),
        });
        allocated += monthlyInterest;
        due.setMonth(due.getMonth() + 1);
      }
      if (rows.length) {
        const diff = Number((interestAmount - allocated).toFixed(4));
        rows[rows.length - 1].amount = Number((monthlyInterest + diff).toFixed(4));
        await tx.amigoPawnBrokingLoansPayments.createMany({ data: rows });
      }

      // 5. Loan item link
      await tx.amigoPawnBrokingLoanItems.create({
        data: {
          userId,
          loanId: loan.id,
          itemId: item.id,
          interestRate: String(el.interestRate),
          goldRate: String(el.metalRate),
        },
      });
    });

    return res.status(200).json({
      text: "Success",
      message: "Submitted successfully",
    });
  } catch (err) {
    console.error("app-apply-pawn-broking error:", err);
    return res
      .status(500)
      .json({ text: "Error", message: err.message, data: {} });
  }
});

// router.post("/app-pawn-broking-list", async (req, res) => {
//   try {
//     const userId = Number(req.body?.user_id || req.body?.userId);
//     const type = String(req.body?.type || "").toLowerCase().trim(); // optional: gold | silver

//     if (!userId) {
//       return res.status(400).json({
//         text: "Error",
//         message: "user_id is required",
//         data: {},
//       });
//     }

//     const user = await prisma.amigoUsers.findUnique({ where: { id: userId } });
//     if (!user) {
//       return res
//         .status(401)
//         .json({ text: "Error", message: "Incorrect credentials", data: {} });
//     }

//     const loans = await prisma.amigoPawnBrokingLoans.findMany({
//       where: {
//         userId,
//         ...(type ? { metal: type } : {}),
//       },
//       orderBy: { id: "desc" },
//     });

//     // Paid amount = interest/repayment rows the customer has paid.
//     // (The principal row is the disbursement, so it is not counted.)
//     const loanIds = loans.map((l) => l.id);
//     const payments = loanIds.length
//       ? await prisma.amigoPawnBrokingLoansPayments.findMany({
//           where: {
//             loanId: { in: loanIds },
//             transactionType: "credit",
//             paymentStatus: 1,
//           },
//           select: { loanId: true, amount: true },
//         })
//       : [];

//     const paidMap = new Map();
//     for (const p of payments) {
//       paidMap.set(p.loanId, (paidMap.get(p.loanId) || 0) + Number(p.amount || 0));
//     }

//     const today = new Date();
//     today.setHours(0, 0, 0, 0);

//     const statusLabel = (loan) => {
//       const s = String(loan.status || "").toLowerCase();
//       if (s === "pending") return "In Review";
//       if (s === "rejected") return "Rejected";
//       if (s === "closed") return "Closed";
//       if (s === "active") {
//         const m = new Date(loan.maturityDate);
//         if (!isNaN(m.getTime()) && m < today) return "Overdue";
//         return "Active";
//       }
//       return loan.status || "";
//     };

//     const money = (v) => Number(v || 0).toFixed(2);

//     const list_data = loans.map((loan) => {
//       const maturity = Number(loan.maturityAmount || 0);
//       const paid = paidMap.get(loan.id) || 0;
//       const isClosed = String(loan.status || "").toLowerCase() === "closed";

//       return {
//         id: String(loan.id),
//         pawn_order_no: loan.pawnOrderNo || "",
//         loan_amount: money(loan.loanAmount),
//         interest_amount: money(loan.interestAmount),
//         maturity_amount: money(maturity),
//         interest_rate: String(loan.interestRate || "0"),
//         loan_date: loan.loanDate || "",
//         maturity_date: loan.maturityDate || "",
//         status: statusLabel(loan),
//         paid_amount: money(paid),
//         to_pay: isClosed ? "0.00" : money(Math.max(0, maturity - paid)),
//         weight: Number(loan.weight || 0).toFixed(3),
//         closed: isClosed ? 1 : 0,
//         type: loan.metal || "",
//         download: "", // see note below
//       };
//     });

//     return res.status(200).json({
//       text: "success",
//       message: "Pawn broking list fetched successfully",
//       data: { list_data },
//     });
//   } catch (err) {
//     console.error("app-pawn-broking-list error:", err);
//     return res
//       .status(500)
//       .json({ text: "Error", message: "Something went wrong", data: {} });
//   }
// });

// /app-pawn-broking-list — card-style response like /app-subscription-details
// body: { user_id, type?: "gold"|"silver", filter?: ""|"active"|"closed"|"pending", current_page?, per_page? }

router.post("/app-pawn-broking-list", async (req, res) => {
  try {
    const userId = Number(req.body?.user_id || req.body?.userId);
    const type = String(req.body?.type || "").toLowerCase().trim(); // optional: gold | silver
    const filter = String(req.body?.filter || "").toLowerCase().trim();
    const page = Math.max(Number(req.body?.current_page) || 1, 1);
    const limit = Math.max(Number(req.body?.per_page) || 15, 1);
    const skip = (page - 1) * limit;

    if (!userId) {
      return res.status(400).json({ text: "Error", message: "user_id is required", data: {} });
    }

    const user = await prisma.amigoUsers.findUnique({ where: { id: userId } });
    if (!user) {
      return res.status(401).json({ text: "Error", message: "Incorrect credentials", data: {} });
    }

    // ── Helpers ──
    const ICON_BASE = process.env.BASE_URL || "";
    const iconFor = (metal) =>
      `${ICON_BASE}/uploads/icons/${metal === "silver" ? "silver" : "gold"}-pawn.png`;

    const money = (v) => Number(v || 0).toFixed(2);
    const fmt2 = (n) =>
      Number(n || 0).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

    // "8 Oct 2026"
    const fmtDay = (d) => {
      if (!d) return "-";
      const x = new Date(d);
      return isNaN(x.getTime())
        ? String(d)
        : x.toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", year: "numeric" });
    };

    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const statusLabel = (loan) => {
      const s = String(loan.status || "").toLowerCase();
      if (s === "pending") return "In Review";
      if (s === "rejected") return "Rejected";
      if (s === "closed") return "Closed";
      if (s === "active") {
        const m = new Date(loan.maturityDate);
        return !isNaN(m.getTime()) && m < today ? "Overdue" : "Active";
      }
      return loan.status || "";
    };

    // ── Query (filtered + paginated) ──
    const where = { userId, ...(type ? { metal: type } : {}) };
    if (filter === "active") where.status = "active";
    if (filter === "closed") where.status = "closed";
    if (filter === "pending") where.status = "pending";

    const [loans, total] = await Promise.all([
      prisma.amigoPawnBrokingLoans.findMany({
        where,
        orderBy: { id: "desc" },
        skip,
        take: limit,
      }),
      prisma.amigoPawnBrokingLoans.count({ where }),
    ]);

    // Paid = paid credit rows (principal row is the disbursement, so not counted)
    const loanIds = loans.map((l) => l.id);
    const payments = loanIds.length
      ? await prisma.amigoPawnBrokingLoansPayments.findMany({
          where: { loanId: { in: loanIds }, transactionType: "credit", paymentStatus: 1 },
          select: { loanId: true, amount: true },
        })
      : [];
    const paidMap = new Map();
    for (const p of payments) {
      paidMap.set(p.loanId, (paidMap.get(p.loanId) || 0) + Number(p.amount || 0));
    }

    // ── Shapes ──
    const calc = (loan) => {
      const maturity = Number(loan.maturityAmount || 0);
      const paid = paidMap.get(loan.id) || 0;
      const isClosed = String(loan.status || "").toLowerCase() === "closed";
      return { maturity, paid, isClosed, toPay: isClosed ? 0 : Math.max(0, maturity - paid) };
    };

    // Existing flat format (backward compatible)
    const formatFlat = (loan) => {
      const c = calc(loan);
      return {
        id: String(loan.id),
        pawn_order_no: loan.pawnOrderNo || "",
        loan_amount: money(loan.loanAmount),
        interest_amount: money(loan.interestAmount),
        maturity_amount: money(c.maturity),
        interest_rate: String(loan.interestRate || "0"),
        loan_date: loan.loanDate || "",
        maturity_date: loan.maturityDate || "",
        status: statusLabel(loan),
        paid_amount: money(c.paid),
        to_pay: money(c.toPay),
        weight: Number(loan.weight || 0).toFixed(3),
        closed: c.isClosed ? 1 : 0,
        type: loan.metal || "",
        download: "",
      };
    };

    // New card format with expandable details
    const formatCard = (loan) => {
      const c = calc(loan);
      const metal = String(loan.metal || "").toLowerCase();
      const metalLabel = metal ? metal.charAt(0).toUpperCase() + metal.slice(1) : "";
      const grams = Number(loan.weight || 0).toFixed(4);

      return {
        id: String(loan.id),
        title: `Pawn Loan - ${metalLabel}`,
        pawn_order_no: loan.pawnOrderNo || "",
        date_time: fmtDay(loan.loanDate),
        amount: money(loan.loanAmount),
        weight: `${grams} g`,
        tag_name: statusLabel(loan),
        closed: c.isClosed ? 1 : 0,
        img_url: iconFor(metal),
        details: [
          { key: "Loan No", value: loan.pawnOrderNo || "-" },
          { key: "Loan Amount", value: `₹${fmt2(loan.loanAmount)}` },
          { key: `${metalLabel} Pledged`, value: `${grams}g` },
          { key: "Purity", value: loan.purity || "-" },
          { key: "Interest Rate", value: `${loan.interestRate || 0}%` },
          { key: "Interest Amount", value: `₹${fmt2(loan.interestAmount)}` },
          { key: "Maturity Amount", value: `₹${fmt2(c.maturity)}` },
          { key: "Paid Amount", value: `₹${fmt2(c.paid)}` },
          { key: "Amount to Pay", value: `₹${fmt2(c.toPay)}` },
          { key: "Loan Date", value: fmtDay(loan.loanDate) },
          { key: "Maturity Date", value: fmtDay(loan.maturityDate) },
        ],
      };
    };

    return res.status(200).json({
      text: "success",
      message: "Pawn broking list fetched successfully",
      data: {
        loans: loans.map(formatCard),     // new card format
        list_data: loans.map(formatFlat), // old format, so the current app build keeps working
        total_records: total,
        current_page: page,
        per_page: limit,
        total_pages: Math.ceil(total / limit),
        filter: [
          { key: "", label: "All" },
          { key: "active", label: "Active" },
          { key: "pending", label: "In Review" },
          { key: "closed", label: "Closed" },
        ],
      },
    });
  } catch (err) {
    console.error("app-pawn-broking-list error:", err);
    return res.status(500).json({ text: "Error", message: "Something went wrong", data: {} });
  }
});

router.post("/app-pawn-broking-detail", async (req, res) => {
  try {
    const userId = Number(req.body?.user_id || req.body?.userId);
    const loanId = Number(req.body?.id || req.body?.loan_id);

    if (!userId || !loanId) {
      return res.status(400).json({
        text: "Error",
        message: "user_id, id are required",
        data: {},
      });
    }

    const user = await prisma.amigoUsers.findUnique({ where: { id: userId } });
    if (!user) {
      return res
        .status(401)
        .json({ text: "Error", message: "Incorrect credentials", data: {} });
    }

    // userId in the filter stops one customer reading another's loan
    const loan = await prisma.amigoPawnBrokingLoans.findFirst({
      where: { id: loanId, userId },
    });
    if (!loan) {
      return res
        .status(200)
        .json({ text: "Error", message: "Loan not found", data: {} });
    }

    const money = (v) => Number(v || 0).toFixed(2);
    const fmtDate = (d) => {
      if (!d) return "";
      const x = new Date(d);
      return isNaN(x.getTime()) ? String(d) : x.toISOString().slice(0, 10);
    };

    // ── Payments (principal row is the disbursement, so it is hidden) ──
    const allPayments = await prisma.amigoPawnBrokingLoansPayments.findMany({
      where: { loanId, NOT: { type: "principal" } },
      orderBy: { id: "asc" },
    });

    const paid = allPayments
      .filter((p) => Number(p.paymentStatus) === 1)
      .reduce((s, p) => s + Number(p.amount || 0), 0);

    const maturity = Number(loan.maturityAmount || 0);
    const status = String(loan.status || "").toLowerCase();
    const isClosed = status === "closed";

    const today = new Date();
    today.setHours(0, 0, 0, 0);

    let statusText = loan.status || "";
    if (status === "pending") statusText = "In Review";
    else if (status === "rejected") statusText = "Rejected";
    else if (status === "closed") statusText = "Closed";
    else if (status === "active") {
      const m = new Date(loan.maturityDate);
      statusText = !isNaN(m.getTime()) && m < today ? "Overdue" : "Active";
    }

    const detail_data = {
      id: String(loan.id),
      pawn_order_no: loan.pawnOrderNo || "",
      loan_amount: money(loan.loanAmount),
      interest_amount: money(loan.interestAmount),
      maturity_amount: money(maturity),
      interest_rate: String(loan.interestRate || "0"),
      loan_date: fmtDate(loan.loanDate),
      maturity_date: fmtDate(loan.maturityDate),
      status: statusText,
      paid_amount: money(paid),
      to_pay: isClosed ? "0.00" : money(Math.max(0, maturity - paid)),
      weight: Number(loan.weight || 0).toFixed(3),
      closed: isClosed ? 1 : 0,
      type: loan.metal || "",
      download: "", // set when you have an invoice route
    };

    // ── Items ──
    const links = await prisma.amigoPawnBrokingLoanItems.findMany({
      where: { loanId },
      select: { itemId: true },
    });
    const itemIds = links.map((l) => l.itemId).filter(Boolean);
    const items = itemIds.length
      ? await prisma.amigoPawnBrokingItems.findMany({
          where: { id: { in: itemIds } },
          orderBy: { id: "asc" },
        })
      : [];

    const summary = (() => {
      try {
        return JSON.parse(loan.summary || "{}");
      } catch {
        return {};
      }
    })();
    const purity = loan.purity || summary.purity || "";
    const metalLabel = loan.metal
      ? loan.metal.charAt(0).toUpperCase() + loan.metal.slice(1)
      : "";

    const item_data = items.map((it, i) => ({
      s_no: i + 1,
      name: it.name || `${metalLabel} (Digital)`,
      weight: Number(it.weight || 0).toFixed(3),
      details: [purity, loan.type === "digital" ? `Digital ${metalLabel}` : ""]
        .filter(Boolean)
        .join(", "),
    }));

    // ── Transactions ──
    const typeLabel = (t) =>
      ({
        interest: "Interest",
        part_payment: "Part Payment",
        closing: "Closing",
      })[String(t || "").toLowerCase()] ||
      String(t || "")
        .replace(/_/g, " ")
        .replace(/\b\w/g, (c) => c.toUpperCase());

    const transaction_data = allPayments.map((p) => {
      const isPaid = Number(p.paymentStatus) === 1;
      return {
        id: String(p.id),
        due_date: fmtDate(p.dueDate),
        date: isPaid ? fmtDate(p.created) : "",
        type: typeLabel(p.type),
        amount: money(p.amount),
        payment_mode: p.paymentMode || "",
        paid: isPaid ? "1" : "0",
        download: "", // set when you have a receipt route
      };
    });

    return res.status(200).json({
      text: "success",
      message: "Pawn broking detail fetched successfully",
      data: { detail_data, item_data, transaction_data },
    });
  } catch (err) {
    console.error("app-pawn-broking-detail error:", err);
    return res
      .status(500)
      .json({ text: "Error", message: "Something went wrong", data: {} });
  }
});

router.post("/app-pawn-broking-force-close-summary", async (req, res) => {
  try {
    const userId = Number(req.body?.user_id || req.body?.userId);
    const loanId = Number(req.body?.id || req.body?.loan_id);

    if (!userId || !loanId) {
      return res.status(400).json({ text: "Error", message: "user_id, id are required", data: {} });
    }
    if (req.user?.id && Number(req.user.id) !== userId) {
      return res.status(200).json({ text: "Error", message: "Unauthorized", data: {} });
    }

    const user = await prisma.amigoUsers.findUnique({ where: { id: userId } });
    if (!user) {
      return res.status(401).json({ text: "Error", message: "Incorrect credentials", data: {} });
    }

    // userId in the filter = ownership check
    const loan = await prisma.amigoPawnBrokingLoans.findFirst({ where: { id: loanId, userId } });
    if (!loan) {
      return res.status(200).json({ text: "Error", message: "Loan not found", data: {} });
    }
    if (String(loan.status || "").toLowerCase() !== "active") {
      return res.status(200).json({ text: "Error", message: "Only active loans can be closed", data: {} });
    }

    // ── Force close calculation (mirrors PHP force_close_summary) ──
    const settings = await prisma.amigoPawnBrokingSettings.findFirst({ orderBy: { id: "asc" } });
    const forceCloseCharges = Number(settings?.forceCloseCharges || 0);

    // loan_paid_amount: paid credit rows
    const paidRows = await prisma.amigoPawnBrokingLoansPayments.findMany({
      where: { loanId, transactionType: "credit", paymentStatus: 1 },
      select: { amount: true },
    });
    const paidAmount = paidRows.reduce((s, p) => s + Number(p.amount || 0), 0);

    // closureMonth: whole months since loan date
    const startD = new Date(loan.loanDate);
    const nowD = new Date();
    let closureMonth =
      (nowD.getFullYear() - startD.getFullYear()) * 12 + (nowD.getMonth() - startD.getMonth());
    if (nowD.getDate() < startD.getDate()) closureMonth -= 1;
    closureMonth = Math.max(0, closureMonth);

    // calculateForceCloseWithPaidAmount (totalMonths = 12 like the PHP default)
    const loanAmount = Number(loan.loanAmount || 0);
    const maturityAmount = Number(loan.maturityAmount || 0);
    const totalMonths = 12;
    const totalInterest = maturityAmount - loanAmount;
    const monthlyPrincipal = loanAmount / totalMonths;
    const monthlyInterest = totalInterest / totalMonths;
    const monthlyEMI = monthlyPrincipal + monthlyInterest;
    const estimatedEMIsPaid = monthlyEMI > 0 ? paidAmount / monthlyEMI : 0;
    const remainingPrincipal = loanAmount - monthlyPrincipal * estimatedEMIsPaid;
    const interestTillClosure = monthlyInterest * closureMonth;
    const pendingAmount = Number((remainingPrincipal + interestTillClosure).toFixed(2));

    const f2 = (n) => Number(n || 0).toFixed(2);
    const grandTotal = Number((pendingAmount + forceCloseCharges).toFixed(2));

    const summary = [
      { key: "amount_to_pay", name: "Amount to Pay", value: f2(pendingAmount) },
      ...(forceCloseCharges > 0
        ? [{ key: "force_close_charges", name: "Force Close Charges", value: f2(forceCloseCharges) }]
        : []),
      { key: "total", name: "Total", value: f2(grandTotal) },
    ];

    return res.status(200).json({
      text: "Success",
      message: "Fetched successfully",
      data: { summary },
    });
  } catch (err) {
    console.error("app-pawn-broking-force-close-summary error:", err);
    return res.status(500).json({ text: "Error", message: "Something went wrong", data: {} });
  }
});



module.exports = router;