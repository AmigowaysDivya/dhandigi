const express = require("express");
const multer = require("multer");
const path = require("path");
const fs = require("fs/promises");
const crypto = require("crypto");
const { Prisma } = require("@prisma/client");
const prisma = require("../prisma");
const { requireAppUserAuth: auth } = require("../middleware/mobappAuth");
const lookups = require("../utils/cashforglooks");

const router = express.Router();
const D = Prisma.Decimal;
const { getBannerImageUrl, getImageUrl } = require("../middleware/upload");
const UPLOAD_ROOT = path.join(__dirname, "..", "uploads");
const UPLOAD_DIR = path.join(UPLOAD_ROOT, "CashForGold");
// Folders where profile / KYC photos are already saved. CHANGE to your paths.
const KYC_DIR = path.join(__dirname, "..", "uploads", "kyc");
const PROFILE_DIR = path.join(__dirname, "..", "uploads", "profile");

// multipart field -> document type, side, whether required
const DOCS = {
  customerPhoto: ["CUSTOMER_PHOTO", "SINGLE", true],
  idProofFront: ["ID_PROOF", "FRONT", true],
  idProofBack: ["ID_PROOF", "BACK", true],
  addressProofFront: ["ADDRESS_PROOF", "FRONT", true],
  addressProofBack: ["ADDRESS_PROOF", "BACK", true],
  invoice: ["INVOICE", "SINGLE", false],
  goldImage: ["GOLD_IMAGE", "SINGLE", true],
  hallmark: ["HALLMARK", "SINGLE", false],
};

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024, files: 8, fields: 20 },
}).fields(Object.keys(DOCS).map((name) => ({ name, maxCount: 1 })));

// ============================================================
// HELPERS
// ============================================================

class UserError extends Error {}

const ok = (res, message, data) =>
  res.status(200).json({ status: true, success: true, message, data, maintenance: false });

const fail = (res, message, code = 200) =>
  res.status(code).json({ status: code === 200, success: false, message, maintenance: false });

// userId comes ONLY from your auth middleware, never from the body.
// If your middleware uses another property, change only this line.
const getUserId = (req) => Number(req.amigoUsers?.id);

const handle = (label, fn) => async (req, res) => {
  try {
    const userId = getUserId(req);
    if (!Number.isInteger(userId) || userId <= 0) return fail(res, "Unauthorized", 401);
    return await fn(req, res, userId);
  } catch (err) {
    if (err instanceof UserError) return fail(res, err.message);
    console.error(`${label} error:`, err);
    return fail(res, `Failed to ${label}`, 500);
  }
};

const text = (v) => String(v ?? "").trim();
const w = (v) => v.toDecimalPlaces(3, D.ROUND_HALF_UP);
const money = (v) => v.toDecimalPlaces(2, D.ROUND_HALF_UP);

function toWeight(value, label) {
  const s = text(value);
  if (!/^\d{1,6}(\.\d{1,3})?$/.test(s)) throw new UserError(`Enter a valid ${label} (max 3 decimals)`);
  return new D(s);
}

function toMetal(value) {
  const metal = text(value || "GOLD").toUpperCase();
  if (!["GOLD", "SILVER"].includes(metal)) throw new UserError("Invalid metal type");
  return metal;
}

async function getSettings(metalType) {
  const s = await prisma.amigoCashForGoldSettings.findUnique({ where: { metalType } });
  if (!s || !s.enabled) throw new UserError("Cash for gold is not available for this metal");
  return s;
}

// GRAMS = fixed grams per item, PERCENT = percent of metal weight
const cut = (type, value, metalWeight) =>
  w(type === "PERCENT" ? metalWeight.mul(value).div(100) : new D(value));

// Every weight, rate and amount is calculated here (server side only)
async function calculate(body) {
  const metalType = toMetal(body?.metalType);
  let items = body?.items;
  if (typeof items === "string") {
    try { items = JSON.parse(items); } catch { throw new UserError("Items must be valid JSON"); }
  }
  if (!Array.isArray(items) || !items.length) throw new UserError("Add at least one item");
  if (items.length > 50) throw new UserError("Maximum 50 items allowed");

  const settings = await getSettings(metalType);
  const purities = await lookups.getPurities(prisma, metalType);
  const categories = await lookups.getCategories(prisma, metalType);

  const rows = items.map((item, i) => {
    const no = `item ${i + 1}`;
    const purity = purities.find((p) => p.id === Number(item?.purityId));
    if (!purity || !(Number(purity.ratePerGram) > 0)) throw new UserError(`Invalid purity or rate for ${no}`);

    let category = null;
    if (item.categoryId) {
      category = categories.find((c) => c.id === Number(item.categoryId));
      if (!category) throw new UserError(`Invalid category for ${no}`);
    }

    const weight = toWeight(item.weight, `weight for ${no}`);
    const stoneWeight = toWeight(item.stoneWeight || 0, `stone weight for ${no}`);
    const metalWeight = weight.minus(stoneWeight);
    if (metalWeight.lte(0)) throw new UserError(`Stone weight must be less than weight for ${no}`);

    const wastageWeight = cut(settings.wastageType, settings.wastageValue, metalWeight);
    const deductionWeight = cut(settings.deductionType, settings.deductionValue, metalWeight);
    const netWeight = metalWeight.minus(wastageWeight).minus(deductionWeight);
    if (netWeight.lte(0)) throw new UserError(`Weight is too low for ${no}`);

    const rate = money(new D(purity.ratePerGram));
    return {
      metalType,
      purityId: purity.id,
      purityName: purity.name,
      purityValue: new D(purity.value),
      categoryId: category?.id ?? null,
      categoryName: category?.name ?? null,
      weight, stoneWeight, metalWeight, wastageWeight, deductionWeight, netWeight,
      rate,
      amount: money(netWeight.mul(rate)),
    };
  });

  const sum = (key) => rows.reduce((total, r) => total.plus(r[key]), new D(0));
  const totals = {
    metalType,
    itemCount: rows.length,
    originalWeight: sum("weight"),
    stoneWeight: sum("stoneWeight"),
    metalWeight: sum("metalWeight"),
    wastageWeight: sum("wastageWeight"),
    deductionWeight: sum("deductionWeight"),
    netWeight: sum("netWeight"),
    totalAmount: sum("amount"),
    interestRate: new D(settings.interestRate), // shown only, not added to total
  };
  totals.rate = money(totals.totalAmount.div(totals.netWeight)); // weighted average

  if (totals.metalWeight.lt(settings.minWeight)) {
    throw new UserError(`Minimum metal weight is ${settings.minWeight} g`);
  }
  return { items: rows, totals };
}

// Step 1 validation
function readDetails(body) {
  const d = {
    name: text(body?.name),
    mobile: text(body?.mobile),
    address: text(body?.address),
    aadhaarNumber: text(body?.aadhaarNumber).replace(/\s/g, ""),
    bankAccountNumber: text(body?.bankAccountNumber),
    panNumber: text(body?.panNumber).toUpperCase() || null,
    occupation: text(body?.occupation) || null,
  };
  if (!d.name || d.name.length > 100) throw new UserError("Enter a valid name");
  if (!/^[6-9]\d{9}$/.test(d.mobile)) throw new UserError("Enter a valid 10 digit mobile number");
  if (!d.address || d.address.length > 1000) throw new UserError("Enter a valid address");
  if (!/^\d{12}$/.test(d.aadhaarNumber)) throw new UserError("Enter a valid 12 digit Aadhaar number");
  if (!/^\d{6,35}$/.test(d.bankAccountNumber)) throw new UserError("Enter a valid bank account number");
  if (d.panNumber && !/^[A-Z]{5}\d{4}[A-Z]$/.test(d.panNumber)) throw new UserError("Enter a valid PAN number");
  if (d.occupation && d.occupation.length > 100) throw new UserError("Occupation is too long");
  return d;
}

// Check real file content, not the client-sent mimetype. SVG is not accepted.
function fileExt(buf, docType) {
  if (buf.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]))) return ".jpg";
  if (buf.subarray(0, 8).equals(Buffer.from("89504e470d0a1a0a", "hex"))) return ".png";
  const pdfAllowed = ["ID_PROOF", "ADDRESS_PROOF", "INVOICE"].includes(docType);
  if (pdfAllowed && buf.subarray(0, 5).toString() === "%PDF-") return ".pdf";
  return null;
}

// Photos the user already uploaded in profile / KYC
function savedDocuments(user) {
  const kyc = user.kyc || {};
  // DB value may be a file name, an "uploads/..." path or a full URL
  const make = (defaultDir, value) => {
    let v = text(value).replace(/\\/g, "/");
    if (!v) return null;
    if (/^https?:\/\//i.test(v)) {
      try { v = decodeURIComponent(new URL(v).pathname); } catch { return null; }
    }
    const i = v.indexOf("uploads/");
    let full;
    if (i >= 0) full = path.resolve(UPLOAD_ROOT, v.slice(i + "uploads/".length));
    else if (v.includes("/")) full = path.resolve(UPLOAD_ROOT, v.replace(/^\/+/, ""));
    else full = path.resolve(defaultDir, v);
    // never read anything outside the uploads folder
    if (!full.startsWith(UPLOAD_ROOT + path.sep)) return null;
    return { dir: path.dirname(full), file: path.basename(full) };
  };
  return {
    customerPhoto: make(PROFILE_DIR, user.profilePicture),
    idProofFront: make(KYC_DIR, kyc.aadharNumberFrontPhoto),
    idProofBack: make(KYC_DIR, kyc.aadharNumberBackPhoto),
    addressProofFront: make(KYC_DIR, kyc.aadharNumberFrontPhoto),
    addressProofBack: make(KYC_DIR, kyc.aadharNumberBackPhoto),
  };
}

const VIEW_TYPES = { ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".png": "image/png", ".webp": "image/webp", ".pdf": "application/pdf" };

// Returns the file only if it really exists on this server
async function existingFile(doc) {
  if (!doc) return null;
  const fullPath = path.join(doc.dir, doc.file);
  const mimeType = VIEW_TYPES[path.extname(doc.file).toLowerCase()];
  const stat = await fs.stat(fullPath).catch(() => null);
  return mimeType && stat?.isFile() ? { fullPath, fileName: doc.file, mimeType, size: stat.size } : null;
}

const findUser = (id) =>
  prisma.amigoUsers.findUnique({
    where: { id },
    include: { profile: true, address: true, kyc: true, bank: true },
  });

function toId(value) {
  const id = Number(value);
  if (!Number.isInteger(id) || id <= 0) throw new UserError("Valid request ID is required");
  return id;
}

// ============================================================
// 1. PREFILL (already saved user data for Step 1 and Step 2)
// ============================================================

router.post("/cash-for-gold-prefill", auth, handle("load user details", async (req, res, userId) => {
  const user = await findUser(userId);
  if (!user) return fail(res, "Profile not found.");

  const address = user.address || {};
  const kyc = user.kyc || {};
  const bank = user.bank || {};
  const profile = user.profile || {};

  const photoUrl = (raw) => {
    if (!raw) return "";
    return /^https?:\/\//i.test(raw) ? raw : getImageUrl(raw) || "";
  };

  // last 10 digits, because create accepts a 10 digit mobile number
  const mobile = text(user.phoneNumber).replace(/\D/g, "").slice(-10);

  const userData = {
    id: String(user.id),
    customer_id: user.customerId || "",
    full_name: text(user.fullName) || text(kyc.aadhaarName),
    phone_code: user.phoneCode || "",
    phone_number: mobile,

    address: text(address.address),
    locality: text(address.locality),
    area: text(address.area),
    landmark: text(address.landmark),
    city: text(address.city),
    district: text(address.district),
    state: text(address.state),
    country: text(address.country),
    postal_code: text(address.postalCode),
    full_address: [address.address, address.locality, address.area, address.landmark, address.city, address.district, address.state, address.country, address.postalCode]
      .map(text).filter(Boolean).join(", "),

    occupation: text(profile.occupation),
    aadhar_number: text(kyc.aadharNumber),
    pan_number: text(kyc.panNumber),

    bank_acount_holder_name: text(bank.bankAcountHolderName),
    bank_name: text(bank.bankName),
    bank_ifsc_code: text(bank.bankIfscCode) || text(kyc.bankIfscCode),
    bank_branch: text(bank.bankBranch),
    bank_account_number: text(bank.bankAccountNumber) || text(kyc.bankAccountNumber),

    thumbnail: user.profilePicture || "",
    aadhar_number_front_photo: photoUrl(kyc.aadharNumberFrontPhoto),
    aadhar_number_back_photo: photoUrl(kyc.aadharNumberBackPhoto),
    pan_number_front_photo: photoUrl(kyc.panNumberFrontPhoto),
    pan_number_back_photo: photoUrl(kyc.panNumberBackPhoto),
  };

  // Step 2 upload boxes
  const rawPhotos = {
    customerPhoto: user.profilePicture,
    idProofFront: kyc.aadharNumberFrontPhoto,
    idProofBack: kyc.aadharNumberBackPhoto,
    addressProofFront: kyc.aadharNumberFrontPhoto,
    addressProofBack: kyc.aadharNumberBackPhoto,
  };
  const saved = savedDocuments(user);
  const documents = {};
  for (const key of Object.keys(DOCS)) {
    const url = photoUrl(rawPhotos[key]);
    const reusable = Boolean(await existingFile(saved[key])); // can go in useExisting
    documents[key] = { available: reusable || Boolean(url), reusable, url };
  }

  return res.status(200).json({
    status: true,
    success: true,
    text: "Success",
    message: "User details fetched successfully",
    maintenance: false,
    data: { user_id: String(user.id), user_data: userData, documents },
  });
}));

// ============================================================
// SAVED DOCUMENT (returns the logged-in user's own file)
// ============================================================

router.post("/cash-for-gold-saved-document", auth, handle("load document", async (req, res, userId) => {
  const key = text(req.body?.document);
  if (!Object.hasOwn(DOCS, key)) return fail(res, "Invalid document");

  const user = await findUser(userId);
  if (!user) return fail(res, "User not found");

  const file = await existingFile(savedDocuments(user)[key]);
  if (!file) return fail(res, "Document not found");

  res.set({ "Content-Type": file.mimeType, "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" });
  return res.sendFile(file.fullPath);
}));

// ============================================================
// 2. CONFIG (Cash Estimation screen dropdowns)
// ============================================================

router.post("/cash-for-gold-config", auth, handle("load configuration", async (req, res, userId) => {
  const metalType = toMetal(req.body?.metalType);
  const settings = await getSettings(metalType);
  const [purities, categories] = await Promise.all([
    lookups.getPurities(prisma, metalType),
    lookups.getCategories(prisma, metalType),
  ]);
  return ok(res, "Configuration fetched successfully", { metalType, settings, purities, categories });
}));

// ============================================================
// 3. ESTIMATE (Cash Estimation screen amount)
// ============================================================

router.post("/cash-for-gold-estimate", auth, handle("calculate estimate", async (req, res) => {
  return ok(res, "Estimate calculated successfully", await calculate(req.body));
}));

// ============================================================
// 4. SUMMARY (Step 3 Order Summary)
// ============================================================

router.post("/cash-for-gold-summary", auth, handle("load order summary", async (req, res) => {
  const customer = text(req.body?.name);
  if (!customer) return fail(res, "Name is required");
  const { items, totals } = await calculate(req.body);
  return ok(res, "Order summary fetched successfully", {
    customer, ...totals, remainingToAdd: totals.totalAmount, items,
  });
}));

// ============================================================
// 5. CREATE (final submit, multipart/form-data)
// ============================================================

const readUpload = (req, res, next) =>
  upload(req, res, (err) => {
    if (!err) return next();
    return fail(res, err.code === "LIMIT_FILE_SIZE" ? "Each file must be 5 MB or less" : "Invalid file upload");
  });

// Auth check runs before multer so unknown users cannot upload
const requireUser = (req, res, next) => (getUserId(req) > 0 ? next() : fail(res, "Unauthorized", 401));

router.post("/cash-for-gold-create", auth, requireUser, readUpload, handle("create request", async (req, res, userId) => {
  const details = readDetails(req.body);
  const { items, totals } = await calculate(req.body);
  const user = await findUser(userId);
  if (!user) return fail(res, "User not found");

  // useExisting = '["customerPhoto","idProofFront"]'
  let useExisting = [];
  try { useExisting = JSON.parse(req.body.useExisting || "[]"); } catch { return fail(res, "Invalid useExisting value"); }
  if (!Array.isArray(useExisting)) return fail(res, "Invalid useExisting value");

  const saved = savedDocuments(user);
  const pending = [];

  for (const [field, [docType, side, required]] of Object.entries(DOCS)) {
    let buffer = req.files?.[field]?.[0]?.buffer;
    if (!buffer && useExisting.includes(field) && saved[field]) {
      buffer = await fs.readFile(path.join(saved[field].dir, saved[field].file)).catch(() => {
        throw new UserError(`Saved ${field} was not found. Please upload it again`);
      });
    }
    if (!buffer) {
      if (required) return fail(res, `Please upload ${field}`);
      continue;
    }
    const ext = fileExt(buffer, docType);
    if (!ext) return fail(res, `Invalid file type for ${field}`);
    pending.push({ buffer, docType, side, fileName: `${crypto.randomUUID()}${ext}` });
  }

  const day = new Date().toISOString().slice(0, 10).replace(/-/g, "");
  const requestNo = `CFG${day}${crypto.randomBytes(4).toString("hex").toUpperCase()}`;

  let created;
  try {
    await fs.mkdir(UPLOAD_DIR, { recursive: true });
    await Promise.all(pending.map((f) => fs.writeFile(path.join(UPLOAD_DIR, f.fileName), f.buffer)));

    created = await prisma.amigoCashForGoldRequest.create({
      data: {
        ...details,
        ...totals,
        requestNo,
        userId,
        items: { create: items },
        documents: { create: pending.map(({ docType, side, fileName }) => ({ docType, side, fileName })) },
      },
      select: { id: true, requestNo: true, status: true, totalAmount: true, createdAt: true },
    });
  } catch (err) {
    await Promise.allSettled(pending.map((f) => fs.unlink(path.join(UPLOAD_DIR, f.fileName))));
    throw err;
  }

  return ok(res, "Cash for gold request created successfully", created);
}));

// ============================================================
// 6. LIST
// ============================================================

router.post("/cash-for-gold-list", auth, handle("load requests", async (req, res, userId) => {
  const page = Math.max(parseInt(req.body?.page, 10) || 1, 1);
  const limit = Math.min(Math.max(parseInt(req.body?.limit, 10) || 10, 1), 50);
  const where = { userId };

  const [total, list] = await Promise.all([
    prisma.amigoCashForGoldRequest.count({ where }),
    prisma.amigoCashForGoldRequest.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * limit,
      take: limit,
      select: { id: true, requestNo: true, status: true, metalType: true, itemCount: true, netWeight: true, totalAmount: true, createdAt: true },
    }),
  ]);
  return ok(res, "Requests fetched successfully", { list, page, limit, total });
}));

// ============================================================
// 7. DETAIL
// ============================================================

router.post("/cash-for-gold-detail", auth, handle("load request", async (req, res, userId) => {
  const data = await prisma.amigoCashForGoldRequest.findFirst({
    where: { id: toId(req.body?.id), userId },
    include: { items: true, documents: true },
  });
  return data ? ok(res, "Request fetched successfully", data) : fail(res, "Request not found");
}));

// ============================================================
// 8. CANCEL (status change, record is kept)
// ============================================================

router.post("/cash-for-gold-cancel", auth, handle("cancel request", async (req, res, userId) => {
  const id = toId(req.body?.id);
  const { count } = await prisma.amigoCashForGoldRequest.updateMany({
    where: { id, userId, status: "PENDING" },
    data: { status: "CANCELLED" },
  });
  return count
    ? ok(res, "Request cancelled successfully", { id })
    : fail(res, "Only your pending requests can be cancelled");
}));

module.exports = router;