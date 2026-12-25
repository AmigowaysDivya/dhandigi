
function startOfDay(date) {
  const d = new Date(date);
  d.setHours(0, 0, 0, 0);
  return d;
}

function addDays(date, days) {
  const d = new Date(date);
  d.setDate(d.getDate() + days);
  return startOfDay(d);
}

function addMonths(date, months) {
  const d = new Date(date);
  d.setMonth(d.getMonth() + months);
  return startOfDay(d);
}

function formatDateISO(date) {
  if (!date) return null;
  const d = new Date(date);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function normalizePlanType(value) {
  return String(value || "")
    .trim()
    .toLowerCase()
    .replace(/[_-]/g, "")
    .replace(/\s+/g, "");
}

function parseJson(value) {
  if (!value) return null;
  if (typeof value === "object") return value;
  try {
    return JSON.parse(value);
  } catch {
    return null;
  }
}

function getPlanFrequency(plan) {
  const rawFreq = parseJson(plan?.planFrequency) || plan?.planFrequency;
  const frequencies = Array.isArray(rawFreq)
    ? rawFreq
    : typeof rawFreq === "string"
      ? [rawFreq]
      : [];

  const normalized = frequencies.map((item) =>
    String(item || "").trim().toLowerCase().replace(/\s+/g, "")
  );

  if (normalized.includes("daily")) return "daily";
  if (normalized.includes("weekly")) return "weekly";
  if (normalized.includes("monthly")) return "monthly";
  if (normalized.includes("flexible")) return "flexible";
  if (normalized.includes("onetime") || normalized.includes("one_time")) return "oneTime";

  return "monthly"; // default fallback
}

function getFrequencyConfig(plan, frequency) {
  const amounts = parseJson(plan?.frequencyAmounts) || plan?.frequencyAmounts;
  if (!amounts || typeof amounts !== "object" || Array.isArray(amounts)) {
    return null;
  }
  return amounts[frequency] || amounts[frequency.toLowerCase()] || null;
}

function getDueAmount(plan, frequency, totalPayable = 0) {
  const normPlan = normalizePlanType(plan?.planType);
  if (normPlan === "onetime" || frequency === "oneTime") {
    return Number(totalPayable) || 0;
  }

  const config = getFrequencyConfig(plan, frequency);
  if (!config) return 0;

  if (Array.isArray(config.amounts) && config.amounts.length > 0) {
    const val = Number(config.amounts[0]);
    return Number.isFinite(val) && val > 0 ? val : 0;
  }

  if (config.amounts && !Array.isArray(config.amounts)) {
    const val = Number(config.amounts);
    return Number.isFinite(val) && val > 0 ? val : 0;
  }

  return 0;
}

function getDueCount(plan, frequency) {
  const config = getFrequencyConfig(plan, frequency);
  const duration = Number(config?.duration || config?.dueCount || config?.due_count || 0);
  return duration > 0 ? duration : 1;
}

/**
 * Generates the full schedule of dues and reconciles transactions
 */
function parseAmountValue(value) {
  if (value === null || value === undefined || value === "") return 0;
  const numeric = Number(String(value).replace(/[^0-9.-]/g, ""));
  return Number.isFinite(numeric) ? numeric : 0;
}

function isSuccessfulDueItem(item) {
  if (!item) return false;
  const paymentStatus = String(item.paymentStatus ?? item.status ?? "").trim().toLowerCase();
  const numericStatus = Number(item.status ?? item.paymentStatus ?? 0);
  return (
    paymentStatus === "success" ||
    paymentStatus === "paid" ||
    paymentStatus === "1" ||
    numericStatus === 1
  );
}

function buildChitDueSchedule({ order, scheme, transactions = [], dueItems = [], payments = [], today = new Date() }) {
  const planType = normalizePlanType(scheme?.planType);
  const frequency = getPlanFrequency(scheme);
  const currentToday = startOfDay(today);
  const orderStartDate = startOfDay(order.date);
  const totalPayable = Number(order.totalPayable || 0);

  const rawDueAmount = getDueAmount(scheme, frequency, totalPayable);
  const rawDueCount = getDueCount(scheme, frequency);

  const isOneTime = planType === "onetime" || frequency === "oneTime";
  const isFlexible = frequency === "flexible";

  const totalDuesCount = isOneTime ? 1 : rawDueCount > 0 ? rawDueCount : 1;
  const configuredDueAmount = isOneTime ? totalPayable : rawDueAmount;

  // Group transactions by dueDate (normalized YYYY-MM-DD)
  const txByDueDate = new Map();
  const dueItemsByDate = new Map();
  const paymentsByDate = new Map();
  const allTxList = [];

  for (const tx of transactions) {
    const dStr = formatDateISO(tx.dueDate || tx.paidDate);
    if (!txByDueDate.has(dStr)) {
      txByDueDate.set(dStr, []);
    }
    const txObj = {
      id: tx.id,
      paid_date: formatDateISO(tx.paidDate),
      due_date: dStr,
      time: tx.time,
      amount: Number(tx.amount || 0),
      payment_method: tx.paymentMethod === "ZERO" ? "0" : "1",
      payment_method_label: tx.paymentMethod === "ZERO" ? "Manual" : "Automatic",
      payment_mode: tx.paymentMode,
      collected_by: tx.collectedBy || "-",
      sales_person: tx.salesPerson || "-",
      created_at: tx.createdAt,
    };
    txByDueDate.get(dStr).push(txObj);
    allTxList.push(txObj);
  }

  for (const item of dueItems) {
    const dateKey = item?.paidDueDate || item?.dueDate || item?.paid_date || item?.due_date || formatDateISO(item?.created);
    if (!dateKey) continue;

    if (!dueItemsByDate.has(dateKey)) {
      dueItemsByDate.set(dateKey, []);
    }

    dueItemsByDate.get(dateKey).push(item);
  }

  for (const payment of payments) {
    const meta = parseJson(payment?.otherData) || {};
    const premiumDate = meta?.due_date || meta?.dueDate || payment?.paidDueDate || payment?.paid_date;
    const dateKey = premiumDate || payment?.created || formatDateISO(payment?.created);
    if (!dateKey) continue;

    if (!paymentsByDate.has(dateKey)) {
      paymentsByDate.set(dateKey, []);
    }

    paymentsByDate.get(dateKey).push(payment);
  }

  const dues = [];
  let nextDueDate = null;
  let nextDueAmount = 0;
  let paidDuesCount = 0;
  let pendingDuesCount = 0;
  let overdueDuesCount = 0;
  let totalPaidOverall = 0;

  for (let i = 0; i < totalDuesCount; i++) {
    let dueDateObj;
    if (isOneTime) {
      dueDateObj = orderStartDate;
    } else if (frequency === "daily") {
      dueDateObj = addDays(orderStartDate, i);
    } else if (frequency === "weekly") {
      dueDateObj = addDays(orderStartDate, i * 7);
    } else if (frequency === "monthly" || isFlexible) {
      dueDateObj = addMonths(orderStartDate, i);
    } else {
      dueDateObj = addMonths(orderStartDate, i);
    }

    const dueDateISO = formatDateISO(dueDateObj);
    const matchedTxList = txByDueDate.get(dueDateISO) || [];
    const matchedDueItems = dueItemsByDate.get(dueDateISO) || [];
    const matchedPayments = paymentsByDate.get(dueDateISO) || [];
    const successfulDueItems = matchedDueItems.filter(isSuccessfulDueItem);
    const successfulPayments = matchedPayments.filter((payment) => Number(payment?.paymentStatus ?? payment?.status ?? 0) === 1 || String(payment?.paymentStatus ?? payment?.status ?? "").toLowerCase() === "success");

    const paidFromDueItems = successfulDueItems.reduce((sum, item) => {
      const paidAmount = parseAmountValue(item.paidAmount || item.payingAmount || item.amount);
      return sum + paidAmount;
    }, 0);

    const paidFromPayments = successfulPayments.reduce((sum, payment) => {
      return sum + parseAmountValue(payment.amount);
    }, 0);

    const paidForThisDue =
      successfulDueItems.length > 0 || successfulPayments.length > 0
        ? Math.max(paidFromDueItems, paidFromPayments)
        : matchedTxList.reduce((sum, tx) => sum + tx.amount, 0);

    totalPaidOverall += paidForThisDue;

    const balanceForThisDue = Math.max(configuredDueAmount - paidForThisDue, 0);

    let status = "PENDING";

    if (paidForThisDue >= configuredDueAmount && configuredDueAmount > 0) {
      status = "PAID";
      paidDuesCount++;
    } else if (paidForThisDue > 0 && paidForThisDue < configuredDueAmount) {
      status = "PARTIAL";
      if (dueDateObj < currentToday) {
        overdueDuesCount++;
      } else {
        pendingDuesCount++;
      }
    } else {
      // 0 paid
      if (dueDateObj < currentToday) {
        status = "OVERDUE";
        overdueDuesCount++;
      } else if (dueDateObj.getTime() === currentToday.getTime()) {
        status = "PENDING";
        pendingDuesCount++;
      } else {
        status = "PENDING";
        pendingDuesCount++;
      }
    }

    // Set first unpaid due as nextDueDate
    if (balanceForThisDue > 0 && !nextDueDate) {
      nextDueDate = dueDateISO;
      nextDueAmount = balanceForThisDue;
    }

    dues.push({
      due_number: i + 1,
      due_date: dueDateISO,
      due_amount: configuredDueAmount,
      paid_amount: paidForThisDue,
      balance_amount: balanceForThisDue,
      status,
      transactions: matchedTxList,
    });
  }

  // Allow collection only for the current due, configured past dues,
  // and configured upcoming dues.
  const pastDueCountLimit = Math.max(
    Number(scheme?.pastDueCountLimit) || 0,
    0
  );
  const advanceDueCountLimit = Math.max(
    Number(scheme?.advanceDueCountLimit) || 0,
    0
  );

  const todayISO = formatDateISO(currentToday);
  let currentDueIndex = dues.findIndex((due) => {
    const hasOutstandingBalance = Number(due.balance_amount || 0) > 0;
    const isPaid = String(due.status || "").toUpperCase() === "PAID";
    return due.due_date <= todayISO && hasOutstandingBalance && !isPaid;
  });

  if (currentDueIndex < 0) {
    currentDueIndex = dues.findIndex((due) => {
      const hasOutstandingBalance = Number(due.balance_amount || 0) > 0;
      return hasOutstandingBalance;
    });
  }

  if (currentDueIndex < 0) {
    currentDueIndex = dues.length > 0 ? dues.length - 1 : 0;
  }

  const allowedDueIndexes = new Set();

  if (currentDueIndex >= 0) {
    const paidBeforeCurrentCount = dues
      .slice(0, currentDueIndex)
      .filter((due) => Number(due.balance_amount || 0) === 0 || String(due.status || "").toUpperCase() === "PAID").length;

    const effectiveAdvanceLimit = Math.max(
      0,
      advanceDueCountLimit - paidBeforeCurrentCount
    );

    allowedDueIndexes.add(currentDueIndex);

    for (
      let index = currentDueIndex - 1;
      index >= 0 && currentDueIndex - index <= pastDueCountLimit;
      index--
    ) {
      allowedDueIndexes.add(index);
    }

    for (
      let index = currentDueIndex + 1;
      index < dues.length && index - currentDueIndex <= effectiveAdvanceLimit;
      index++
    ) {
      allowedDueIndexes.add(index);
    }
  }

  dues.forEach((due, index) => {
    const hasOutstandingBalance = Number(due.balance_amount || 0) > 0;
    const isPaid = String(due.status || "").toUpperCase() === "PAID";

    due.can_collect = allowedDueIndexes.has(index) && hasOutstandingBalance && !isPaid;
    due.is_current_due = index === currentDueIndex;
  });

  const outstanding = Math.max(totalPayable - totalPaidOverall, 0);

  return {
    summary: {
      total_payable: totalPayable,
      total_paid: totalPaidOverall,
      outstanding: outstanding,
      total_due_count: totalDuesCount,
      paid_due_count: paidDuesCount,
      pending_due_count: pendingDuesCount,
      overdue_due_count: overdueDuesCount,
      next_due_date: nextDueDate,
      next_due_amount: nextDueAmount || (outstanding > 0 ? Math.min(configuredDueAmount, outstanding) : 0),
      current_due_number: currentDueIndex >= 0 ? currentDueIndex + 1 : null,
      past_due_count_limit: pastDueCountLimit,
      advance_due_count_limit: advanceDueCountLimit,
    },
    dues,
    all_transactions: allTxList,
  };
}

module.exports = {
  startOfDay,
  addDays,
  addMonths,
  formatDateISO,
  normalizePlanType,
  getPlanFrequency,
  getDueAmount,
  getDueCount,
  buildChitDueSchedule,
};