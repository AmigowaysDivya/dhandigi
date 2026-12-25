const METAL_TYPES = ["gold", "silver"];
const PERIOD_UNITS = ["day", "week", "month", "year"];
const STATUSES = ["published", "unpublished"];
const PLAN_MODES = ["amount", "weight", "all"]; // ← added "all"

function toNumberArray(value) {
  if (Array.isArray(value))
    return value.map(Number).filter((n) => !Number.isNaN(n));
  if (typeof value === "string") {
    return value
      .split(",")
      .map((s) => Number(s.trim()))
      .filter((n) => !Number.isNaN(n));
  }
  return [];
}

function validatePlanPayload(body, { partial = false } = {}) {
  const errors = [];
  const out = {};
  const isSubscription = body.plan_type === "subscription";
  const planMode = body.plan_mode ?? "amount";

  if (!partial || body.plan_mode !== undefined) {
    if (!PLAN_MODES.includes(planMode))
      errors.push("plan_mode must be amount, weight, or all");
    else out.plan_mode = planMode;
  }

  if (!partial || body.metal_type !== undefined) {
    if (!METAL_TYPES.includes(body.metal_type))
      errors.push("metal_type must be one of gold, silver");
    else out.metal_type = body.metal_type;
  }

  if (!partial || body.plan_name !== undefined) {
    if (!body.plan_name || !String(body.plan_name).trim())
      errors.push("plan_name is required");
    else out.plan_name = String(body.plan_name).trim();
  }

  if (isSubscription) {
    if (!partial || body.subscription_period_value !== undefined) {
      const v = Number(body.subscription_period_value);
      if (!v || v <= 0)
        errors.push("subscription_period_value must be a positive number");
      else out.subscription_period_value = v;
    }
    if (!partial || body.subscription_period_unit !== undefined) {
      if (!PERIOD_UNITS.includes(body.subscription_period_unit))
        errors.push(
          "subscription_period_unit must be one of day, week, month, year",
        );
      else out.subscription_period_unit = body.subscription_period_unit;
    }
  }

  // ── subscription is always amount-based; "all" mode validates BOTH amount and weight ──
  const usesAmount =
    isSubscription || planMode === "amount" || planMode === "all";
  const usesWeight =
    !isSubscription && (planMode === "weight" || planMode === "all");

  if (usesAmount && (!partial || body.amount_from !== undefined)) {
    const v = Number(body.amount_from);
    if (Number.isNaN(v) || v < 0)
      errors.push("amount_from must be a non-negative number");
    else out.amount_from = v;
  }

  if (usesAmount && (!partial || body.amount_to !== undefined)) {
    const v = Number(body.amount_to);
    if (Number.isNaN(v) || v < 0)
      errors.push("amount_to must be a non-negative number");
    else out.amount_to = v;
  }

  if (
    usesAmount &&
    out.amount_from !== undefined &&
    out.amount_to !== undefined &&
    out.amount_to < out.amount_from
  ) {
    errors.push("amount_to must be greater than or equal to amount_from");
  }

  if (usesAmount && (!partial || body.quick_amounts !== undefined)) {
    const arr = toNumberArray(body.quick_amounts);
    if (!arr.length)
      errors.push("quick_amounts must contain at least one number");
    else out.quick_amounts = arr;
  }

  if (usesWeight && (!partial || body.weight_from !== undefined)) {
    const value = Number(body.weight_from);
    if (Number.isNaN(value) || value < 0)
      errors.push("weight_from must be a non-negative number");
    else out.weight_from = value;
  }

  if (usesWeight && (!partial || body.weight_to !== undefined)) {
    const value = Number(body.weight_to);
    if (Number.isNaN(value) || value < 0)
      errors.push("weight_to must be a non-negative number");
    else out.weight_to = value;
  }

  if (
    usesWeight &&
    out.weight_from !== undefined &&
    out.weight_to !== undefined &&
    out.weight_to < out.weight_from
  ) {
    errors.push("weight_to must be greater than or equal to weight_from");
  }

  if (usesWeight && (!partial || body.quick_weights !== undefined)) {
    const arr = toNumberArray(body.quick_weights);
    if (!arr.length)
      errors.push("quick_weights must contain at least one number");
    else out.quick_weights = arr;
  }

  if (body.status !== undefined) {
    if (!STATUSES.includes(body.status))
      errors.push("status must be one of published, unpublished");
    else out.status = body.status;
  }

  return { errors, data: out };
}

module.exports = {
  METAL_TYPES,
  PERIOD_UNITS,
  STATUSES,
  PLAN_MODES,
  toNumberArray,
  validatePlanPayload,
};
