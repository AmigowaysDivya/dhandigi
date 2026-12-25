"use client";

import React from "react";
import BulkUploader from "./BulkUploader";

/* ============================================================
   HELPERS
============================================================ */
const cleanValue = (value) => {
  if (value === undefined || value === null) return "";
  return String(value).trim();
};

const isEmpty = (value) => cleanValue(value) === "";

/* Today's date as YYYY-MM-DD in LOCAL time (string compare is safe for ISO dates) */
const getTodayString = () => {
  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${now.getFullYear()}-${month}-${day}`;
};

const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

/* Max decimal places check: hasMaxDecimals("12.345", 2) -> false */
const hasMaxDecimals = (value, max) => {
  const text = cleanValue(value);
  const dot = text.indexOf(".");
  if (dot === -1) return true;
  return text.length - dot - 1 <= max;
};

const toIntegerOrNull = (value) => {
  if (isEmpty(value)) return null;

  const normalized = cleanValue(value);
  const number = Number(normalized);

  if (!Number.isInteger(number)) {
    throw new Error(`Invalid integer: ${normalized}`);
  }

  return number;
};

const toDecimalOrNull = (value) => {
  if (isEmpty(value)) return null;

  const normalized = cleanValue(value);
  const number = Number(normalized);

  if (!Number.isFinite(number)) {
    throw new Error(`Invalid decimal: ${normalized}`);
  }

  return normalized;
};

const parsePaymentModeJson = (value) => {
  if (isEmpty(value)) return null;

  if (typeof value === "object" && !Array.isArray(value)) return value;

  let parsed;
  try {
    parsed = JSON.parse(String(value));
  } catch {
    throw new Error(
      'Payment Mode must be valid JSON. Example: {"mode":"cash","receipt_no":"R-1026"}'
    );
  }

  if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new Error(
      'Payment Mode must be a JSON object. Example: {"mode":"cash","receipt_no":"R-1026"}'
    );
  }

  return parsed;
};

/* ============================================================
   CHIT TRANSACTION / DUE PAYMENT UPLOAD CONFIG
============================================================ */
export const chitTransactionUploadConfig = {
  key: "chit-transaction",
  label: "Chit Due Payments",
  description:
    "Upload chit instalment/due payments in batches of 200 (updates Chit Transactions and Order Payments together).",

  enabled: true,
  bulkEndpoint: "/chit-transaction/bulk-upload",
  bulkChunkSize: 200,
  concurrency: 4,

  // Prevent duplicate receipt numbers in the same Excel file (when provided)
  uniqueKeys: ["receipt_number"],

  previewColumns: [
    "chit_order_id",
    "passbook_number",
    "paid_date",
    "due_date",
    "amount",
    "today_rate",
    "weight",
    "payment_method",
    "receipt_number",
    "collected_by",
  ],

  // Shows passbook number, or the order id when passbook is blank
  reportMeta: {
    primaryLabel: "Passbook / Order",
    secondaryLabel: "Receipt No",
    getPrimary: (item = {}, src = {}) =>
      cleanValue(src.passbook_number) ||
      cleanValue(item.passbook_number) ||
      cleanValue(src.chit_order_id) ||
      cleanValue(item.chit_order_id) ||
      "",
    getSecondary: (item = {}, src = {}) =>
      cleanValue(src.receipt_number) || cleanValue(item.receipt_number) || "",
  },

  columns: [
    // Provide EITHER chit_order_id OR passbook_number (validated in validateRow)
    {
      key: "chit_order_id",
      label: "Chit Order ID",
      type: "integer",
      required:true,
      positive: true,
      aliases: ["Order ID", "order_id"],
      sample: "3",
    },
    {
      key: "passbook_number",
      label: "Passbook Number",
      type: "text",
      required:true,
      maxLength: 25,
      aliases: ["Order Number", "order_number", "Passbook No"],
      sample: "PB-1026",
    },
    {
      key: "paid_date",
      label: "Paid Date",
      type: "date",
      required: true,
      aliases: ["paidDate"],
      sample: "2026-11-10",
    },
    {
      key: "due_date",
      label: "Due Date",
      type: "date",
      aliases: ["dueDate"],
      sample: "2026-11-10",
    },
    {
      key: "time",
      label: "Payment Time",
      type: "time",
      default: "10:00:00",
      sample: "10:00:00",
    },
    {
      key: "amount",
      label: "Paid Amount",
      type: "number",
      required: true,
      positive: true,
      max: 99999999.99,
      sample: "5000.00",
    },
    {
      key: "today_rate",
      label: "Today Rate",
      type: "number",
      positive: true,
      aliases: ["Gold Rate", "gold_rate"],
      sample: "7850.00",
      required:true,
    },
    {
      key: "weight",
      label: "Weight",
      type: "number",
      min: 0,
      required:true,
      aliases: ["Gold Weight", "gold_weight"],
      sample: "0.625",
    },
    {
      key: "payment_method",
      label: "Payment Method",
      type: "enum",
      // Match the exact values of your Prisma `enum chitPaymentMethod`
      options: ["cash", "upi", "card", "bank_transfer", "online"],
      required: true,
      sample: "cash",
    },
    {
      key: "payment_mode",
      label: "Payment Mode JSON",
      type: "json",
      jsonType: "object",
      aliases: ["Payment Mode"],
      sample: '{"mode":"cash","receipt_no":"R-1026"}',
    },
    {
      key: "instno",
      label: "Instalment No",
      type: "integer",
      positive: true,
      aliases: ["Inst No", "Instalment Number"],
      sample: "1",
    },
    {
      key: "receipt_series",
      label: "Receipt Series",
      type: "integer",
      positive: true,
      sample: "1024",
    },
    {
      key: "receipt_number",
      label: "Receipt Number",
      type: "text",
      maxLength: 25,
      aliases: ["Receipt No"],
      sample: "R-1026",
    },
    {
      key: "receipt_ref_no",
      label: "Receipt Ref No",
      type: "text",
      maxLength: 25,
      sample: "REF001",
    },
    {
      key: "transaction_id",
      label: "Transaction ID",
      type: "text",
      maxLength: 100,
      sample: "TXN123456",
    },
    {
      key: "collected_by",
      label: "Collected By",
      type: "text",
      required: true,
      maxLength: 50,
      aliases: ["collectedBy"],
      sample: "Admin",
    },
    {
      key: "sales_person",
      label: "Sales Person",
      type: "text",
      maxLength: 50,
      aliases: ["salesPerson", "salesperson"],
      sample: "Ramesh",
    },
    {
      key: "employee_id",
      label: "Employee ID",
      type: "integer",
      positive: true,
      sample: "18",
    },
    {
      key: "payment_status",
      label: "Payment Status",
      type: "enum",
      options: ["1", "0", "2"],
      default: "1",
      sample: "1",
    },
    {
      key: "remarks",
      label: "Remarks",
      type: "text",
      maxLength: 255,
      sample: "Nov due payment",
    },
  ],

  /* ==========================================================
     CUSTOM VALIDATION (cross-field rules)
     Basic type / required / enum / JSON checks are already done
     by the common BulkUploader from the column definitions.
  ========================================================== */
  validateRow: (row) => {
    const errors = [];

    // 1) Order reference: at least one is required
    if (isEmpty(row.chit_order_id) && isEmpty(row.passbook_number)) {
      errors.push(
        "Either Chit Order ID (chit_order_id) or Passbook Number (passbook_number) is required"
      );
    }

    // 2) Paid date cannot be in the future
    const paidDate = cleanValue(row.paid_date);
    if (DATE_REGEX.test(paidDate) && paidDate > getTodayString()) {
      errors.push("Paid Date cannot be a future date");
    }

    // 3) Decimal places
    if (!isEmpty(row.amount) && !hasMaxDecimals(row.amount, 2)) {
      errors.push("Paid Amount can have at most 2 decimal places");
    }
    if (!isEmpty(row.today_rate) && !hasMaxDecimals(row.today_rate, 2)) {
      errors.push("Today Rate can have at most 2 decimal places");
    }
    if (!isEmpty(row.weight) && !hasMaxDecimals(row.weight, 3)) {
      errors.push("Weight can have at most 3 decimal places");
    }

    // 4) Receipt series and receipt number should go together
    if (!isEmpty(row.receipt_series) && isEmpty(row.receipt_number)) {
      errors.push("Receipt Number is required when Receipt Series is provided");
    }

    // 5) Payment mode JSON must be an object (safe re-check used by toPayload)
    if (!isEmpty(row.payment_mode)) {
      try {
        parsePaymentModeJson(row.payment_mode);
      } catch (err) {
        errors.push(err.message);
      }
    }

    return errors;
  },

  /* ==========================================================
     EXCEL ROW -> API PAYLOAD
  ========================================================== */
  toPayload: (row) => {
    const paymentMethod = cleanValue(row.payment_method).toLowerCase() || "cash";
    const receiptNo = cleanValue(row.receipt_number) || null;
    const explicitMode = parsePaymentModeJson(row.payment_mode);

    // Auto-build payment_mode JSON if omitted in Excel
    const paymentModeJson =
      explicitMode || {
        mode: paymentMethod,
        ...(receiptNo ? { receipt_no: receiptNo } : {}),
      };

    return {
      chit_order_id: toIntegerOrNull(row.chit_order_id),
      passbook_number: cleanValue(row.passbook_number) || null,
      paid_date: cleanValue(row.paid_date) || null,
      due_date: cleanValue(row.due_date) || cleanValue(row.paid_date) || null,
      time: cleanValue(row.time) || "10:00:00",
      amount: toDecimalOrNull(row.amount),
      today_rate: toDecimalOrNull(row.today_rate),
      weight: toDecimalOrNull(row.weight),
      payment_method: paymentMethod,
      payment_mode: paymentModeJson,
      instno: toIntegerOrNull(row.instno),
      receipt_series: toIntegerOrNull(row.receipt_series),
      receipt_number: receiptNo,
      receipt_ref_no: cleanValue(row.receipt_ref_no) || null,
      transaction_id: cleanValue(row.transaction_id) || null,
      collected_by: cleanValue(row.collected_by) || "Admin",
      sales_person: cleanValue(row.sales_person) || null,
      employee_id: toIntegerOrNull(row.employee_id),
      payment_status: toIntegerOrNull(row.payment_status) ?? 1,
      remarks: cleanValue(row.remarks) || null,
    };
  },
};

export default function ChitTransactionBulkUploadPage() {
  return <BulkUploader configs={[chitTransactionUploadConfig]} />;
}