
import { Link } from "react-router-dom";

// ─────────────────────────────────────────────────────────────
// ROUTES
// ─────────────────────────────────────────────────────────────

export const CHIT_CLOSING_DETAIL_PATH = (id) =>
  `/reports/chit-closing/${id}`;

// ─────────────────────────────────────────────────────────────
// STATUS OPTIONS
// Backend: 0 = Pending, 1 = Approved, 2 = Rejected
// ─────────────────────────────────────────────────────────────

export const CLOSING_STATUS_OPTIONS = [
  {
    label: "Pending",
    value: 0,
  },
  {
    label: "Approved",
    value: 1,
  },
  {
    label: "Rejected",
    value: 2,
  },
];

// ─────────────────────────────────────────────────────────────
// BENEFIT OPTIONS
// Backend accepts Yes / No values
// ─────────────────────────────────────────────────────────────

export const APPLY_BENEFIT_OPTIONS = [
  {
    label: "Yes",
    value: "Yes",
  },
  {
    label: "No",
    value: "No",
  },
];

// ─────────────────────────────────────────────────────────────
// EMPTY SUMMARY
// ─────────────────────────────────────────────────────────────

export const CLOSING_EMPTY_SUMMARY = {
  totalRequests: 0,
  totalCustomers: 0,

  pendingRequests: 0,
  approvedRequests: 0,
  rejectedRequests: 0,
  otherRequests: 0,

  paidAmount: 0,
  closingAmount: 0,
  difference: 0,

  benefitApplied: 0,
  benefitWeight: 0,
};

// ─────────────────────────────────────────────────────────────
// STATUS BADGE
// ─────────────────────────────────────────────────────────────

export const getStatusBadge = (status) => {
  const config = {
    0: {
      label: "Pending",
      className:
        "border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-300",
    },

    1: {
      label: "Approved",
      className:
        "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-300",
    },

    2: {
      label: "Rejected",
      className:
        "border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-300",
    },
  };

  const item = config[status] || {
    label: `Status ${status ?? "Unknown"}`,
    className:
      "border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300",
  };

  return (
    <span
      className={`inline-flex items-center whitespace-nowrap rounded-full border px-2.5 py-1 text-xs font-semibold ${item.className}`}
    >
      {item.label}
    </span>
  );
};
