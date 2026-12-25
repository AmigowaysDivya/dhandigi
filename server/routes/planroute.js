const express = require("express");
const prisma = require("../prisma.js");
const { validatePlanPayload } = require("../utils/plans.js");
const router = express.Router();
const { createUserActivity } = require("../utils/userActivity");
const { sendNotification, normalizeMobile } = require("../utils/otpService2");

// ── helpers ──────────────────────────────────────────────────────────────────
const PLAN_TYPES = ["standard", "subscription"];
const PLAN_SELECT = {
  id: true,
  metalType: true, // ✅ must be true
  planType: true,
  planMode: true,
  planName: true,
  subscriptionPeriodValue: true,
  subscriptionPeriodUnit: true,
  amountFrom: true,
  amountTo: true,
  quickAmounts: true,
  sipFrequency: true, 
  weightFrom: true,
  weightTo: true,
  popularAmounts: true,   // ← NEW
  quickWeights: true,
  purities: true,
  status: true,
  createdBy: true,
  updatedBy: true,
  createdAt: true,
  updatedAt: true,
};

router.post("/plan-list", async (req, res) => {
  try {
    const { metal_type, plan_type, status, search } = req.body || {};

    const where = {};
    if (metal_type) where.metalType = metal_type;
    if (plan_type) where.planType = plan_type;
    if (status) where.status = status;
    if (search) {
      where.OR = [
        { planName: { contains: search, mode: "insensitive" } },
        { metalType: { contains: search, mode: "insensitive" } },
      ];
    }

    const plans = await prisma.plan.findMany({
      where,
      orderBy: { id: "asc" },
      select: PLAN_SELECT,
    });

    const data = plans.map((p) => ({
      id: String(p.id),
      metalType: p.metalType,
      metal_type: p.metalType, // camelCase ✅
      planType: p.planType,
      planMode: p.planMode,
      planName: p.planName,
      subscriptionPeriodValue: p.subscriptionPeriodValue,
      subscriptionPeriodUnit: p.subscriptionPeriodUnit,
      sipFrequency: p.sipFrequency ?? "day",   
      amountFrom: Number(p.amountFrom),
      amountTo: Number(p.amountTo),
      quickAmounts: p.quickAmounts.map(Number),
   popularAmounts: req.body.popular_amounts ?? [],
      weightFrom: Number(p.weightFrom),
      weightTo: Number(p.weightTo),
      quickWeights: p.quickWeights.map(Number),
      purities: p.purities,
      status: p.status,
      createdAt: p.createdAt,
      updatedAt: p.updatedAt,
    }));

    res.json({ data });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: err.message });
  }
});

// ── POST /plan-get ────────────────────────────────────────────────────────────
router.post("/plan-get", async (req, res) => {
  try {
    const { id } = req.body || {};
    if (!id) return res.status(400).json({ error: "id is required" });

    const plan = await prisma.plan.findUnique({
      where: { id: Number(id) },
      select: PLAN_SELECT,
    });

    if (!plan) return res.status(404).json({ error: "Plan not found" });

    res.json({ data: plan });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Server error" });
  }
});

// ── POST /plan-create ─────────────────────────────────────────────────────────
router.post("/plan-create", async (req, res) => {
  try {
    const { device_diagnostics_info = {} } = req.body || {};
    const { errors, data } = validatePlanPayload(req.body, { partial: false });
    if (errors.length) return res.status(422).json({ errors });

    // validate plan_type
    const planType = PLAN_TYPES.includes(req.body.plan_type)
      ? req.body.plan_type
      : "standard";

    // period fields only matter for subscription plans
    const isSubscription = planType === "subscription";
    const planMode =
      planType === "standard" ? data.plan_mode || "amount" : "amount";

    const status = ["published", "unpublished"].includes(req.body.status)
      ? req.body.status
      : "unpublished";
    const createdBy = req.user?.name || req.body.created_by || "admin";

    const plan = await prisma.plan.create({
      data: {
        metalType: data.metal_type,
        planType,
        planMode,
        planName: data.plan_name,
        subscriptionPeriodValue: isSubscription
          ? data.subscription_period_value
          : null,
        subscriptionPeriodUnit: isSubscription
          ? data.subscription_period_unit
          : null,
           sipFrequency:            isSubscription ? (req.body.sip_frequency ?? "day") : null,  // ← NEW
        amountFrom: data.amount_from,
        amountTo: data.amount_to,
        quickAmounts: data.quick_amounts,
        popular: req.body.popular_amounts ?? [],   // ← NEW
        weightFrom: data.weight_from ?? 0,
        weightTo: data.weight_to ?? 0,
        quickWeights: data.quick_weights ?? [],
        purities: req.body.purities ?? [],
        status,
        createdBy,
        updatedBy: createdBy,
      },
      select: PLAN_SELECT,
    });

    try {
      await createUserActivity({
        activityType: "add_digigold_plan",
        userId: req.user?.id || null,
        orderId: null,
        source: device_diagnostics_info,
      });
    } catch (activityErr) {
      console.error(
        "DigiGold plan creation activity failed:",
        activityErr.message,
      );
    }

    try {
      const notificationValues = {
        PLAN_NAME: plan.planName || "",
        METAL: plan.metalType || "",
        PLAN_TYPE: plan.planType || "",
        PLAN_MODE: plan.planMode || "",
        STATUS: plan.status || "",
      };

      // Email / SMS / WhatsApp
      if (req.user?.email || req.user?.phoneNumber) {
        await sendNotification({
          message_type: "template",
          purpose: "DIGIGOLD_PLAN_CREATED",
          email: req.user?.email,
          mobileNumber: req.user?.phoneNumber
            ? normalizeMobile(req.user.phoneNumber)
            : undefined,
          values: notificationValues,
          applicationType: "digigold_admin_panel",
          source: device_diagnostics_info,
        });
      }
    } catch (notifyErr) {
      console.error("DigiGold plan notification failed:", notifyErr.message);
    }

    res.status(201).json({ data: plan });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Server error" });
  }
});

router.post("/plan-update", async (req, res) => {
  try {
    const { id, device_diagnostics_info = {}, ...body } = req.body || {};
    if (!id) return res.status(400).json({ error: "id is required" });

    const current = await prisma.plan.findUnique({ where: { id: Number(id) } });
    if (!current) return res.status(404).json({ error: "Plan not found" });

    const { errors, data } = validatePlanPayload(body, { partial: true });
    if (errors.length) return res.status(422).json({ errors });

    // resolve plan type — use incoming value or fall back to what's stored
    const planType = PLAN_TYPES.includes(body.plan_type)
      ? body.plan_type
      : (current.planType ?? "standard");

    const isSubscription = planType === "subscription";
    const planMode =
      planType === "standard"
        ? (data.plan_mode ?? current.planMode ?? "amount")
        : "amount";

    const updatedBy = req.user?.name || body.updated_by || "admin";
    const usesWeight = planMode === "weight" || planMode === "all";
    const usesAmount =
      planMode === "amount" || planMode === "all" || isSubscription;

    const plan = await prisma.plan.update({
      where: { id: Number(id) },
      data: {
        metalType: data.metal_type ?? current.metalType,
        planType,
        planMode,
        planName: data.plan_name ?? current.planName,

        // if switching away from subscription, clear period fields
        subscriptionPeriodValue: isSubscription
          ? (data.subscription_period_value ?? current.subscriptionPeriodValue)
          : null,
        subscriptionPeriodUnit: isSubscription
          ? (data.subscription_period_unit ?? current.subscriptionPeriodUnit)
          : null,
        sipFrequency:            isSubscription ? (req.body.sip_frequency ?? current.sipFrequency ?? "day") : null,  // ← NEW

        // amount side only applies when usesAmount — cleared otherwise
        amountFrom: usesAmount ? (data.amount_from ?? current.amountFrom) : 0,
        amountTo: usesAmount ? (data.amount_to ?? current.amountTo) : 0,
        quickAmounts: usesAmount
          ? (data.quick_amounts ?? current.quickAmounts)
          : [],
       popularAmounts: usesAmount ? (req.body.popular_amounts ?? current.popularAmounts ?? []) : [],

        // weight side only applies when usesWeight — cleared otherwise
        weightFrom: usesWeight ? (data.weight_from ?? current.weightFrom) : 0,
        weightTo: usesWeight ? (data.weight_to ?? current.weightTo) : 0,
        quickWeights: usesWeight
          ? (data.quick_weights ?? current.quickWeights)
          : [],

        purities: req.body.purities ?? current.purities ?? [],
        status: data.status ?? current.status,
        updatedBy,
      },
      select: PLAN_SELECT,
    });

    const notificationValues = {
      plan_name: plan.planName,
      metal_type: plan.metalType,
      plan_type: plan.planType,
      plan_mode: plan.planMode,
    };

    try {
      await sendNotification({
        message_type: "template",
        purpose: "DIGIGOLD_PLAN_UPDATED",
        email: req.user?.email,
        mobileNumber: req.user?.phoneNumber
          ? normalizeMobile(req.user.phoneNumber)
          : undefined,
        values: notificationValues,
        userId: req.user?.id || null,
        applicationType: "digigold_admin_panel",
        source: device_diagnostics_info,
      });
    } catch (notifyErr) {
      console.error("DigiGold plan notification failed:", notifyErr.message);
    }

    try {
      await createUserActivity({
        activityType: "update_digigold_plan",
        userId: req.user?.id || null,
        orderId: null,
        source: device_diagnostics_info,
      });
    } catch (activityErr) {
      console.error(
        "DigiGold plan update activity failed:",
        activityErr.message,
      );
    }

    res.json({ data: plan });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Server error" });
  }
});

router.post("/plan-delete", async (req, res) => {
  try {
    const { id } = req.body || {};
    if (!id) return res.status(400).json({ error: "id is required" });

    const existing = await prisma.plan.findUnique({
      where: { id: Number(id) },
    });
    if (!existing) return res.status(404).json({ error: "Plan not found" });

    await prisma.plan.delete({ where: { id: Number(id) } });

    res.json({ message: "Plan deleted successfully" });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Server error" });
  }
});

router.post("/plan-publish", async (req, res) => {
  try {
    const { ids, status, updated_by } = req.body || {};

    if (!Array.isArray(ids) || !ids.length) {
      return res
        .status(422)
        .json({ errors: ["ids must be a non-empty array"] });
    }
    if (!["published", "unpublished"].includes(status)) {
      return res
        .status(422)
        .json({ errors: ["status must be published or unpublished"] });
    }

    const updatedBy = req.user?.name || updated_by || "admin";

    await prisma.plan.updateMany({
      where: { id: { in: ids.map(Number) } },
      data: { status, updatedBy },
    });

    const plans = await prisma.plan.findMany({
      where: { id: { in: ids.map(Number) } },
      orderBy: { id: "asc" },
      select: PLAN_SELECT,
    });

    res.json({ data: plans });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Server error" });
  }
});

module.exports = router;
