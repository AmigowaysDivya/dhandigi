"use client";

import React from "react";
import BulkUploader from "./BulkUploader";

/* ============================================================
   HELPERS (payload conversion only)
   All generic validation (required, number, integer, date, time,
   enum, min/max, duplicates) is done by BulkUploader from the
   column definitions below.
============================================================ */
const cleanValue = (value) => {
  if (value === undefined || value === null) return "";
  return String(value).trim();
};

const isEmpty = (value) => cleanValue(value) === "";

const toIntegerOrNull = (value) => {
  if (isEmpty(value)) return null;

  const normalized = cleanValue(value);
  const number = Number(normalized);

  if (!Number.isInteger(number)) {
    throw new Error(`Invalid integer: ${normalized}`);
  }

  return number;
};

// Decimals are sent as strings to avoid floating point issues
const toDecimalOrNull = (value) => {
  if (isEmpty(value)) return null;

  const normalized = cleanValue(value);
  const number = Number(normalized);

  if (!Number.isFinite(number)) {
    throw new Error(`Invalid decimal: ${normalized}`);
  }

  return normalized;
};

const parsePaymentMode = (value) => {
  if (isEmpty(value)) return null;

  if (typeof value === "object" && !Array.isArray(value)) return value;

  let parsed;
  try {
    parsed = JSON.parse(String(value));
  } catch {
    throw new Error(
      'Payment Mode must contain valid JSON. Example: {"MONTHLY":1000}'
    );
  }

  if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new Error(
      'Payment Mode must be a JSON object. Example: {"MONTHLY":1000}'
    );
  }

  const entries = Object.entries(parsed);
  if (entries.length === 0) {
    throw new Error("Payment Mode JSON cannot be empty");
  }

  for (const [key, amount] of entries) {
    if (!cleanValue(key)) {
      throw new Error("Payment Mode JSON keys cannot be empty");
    }

    const number = Number(amount);
    if (!Number.isFinite(number) || number < 0) {
      throw new Error(
        `Payment Mode amount for "${key}" must be a valid non-negative number`
      );
    }
  }

  return parsed;
};

/* ============================================================
   CHIT UPLOAD CONFIG
============================================================ */
export const chitUploadConfig = {
  key: "chit",
  label: "Chit Orders",
  description:
    "Upload chit orders in batches of 200 with customer, scheme, passbook, metal and payment details.",

  enabled: true,
  bulkEndpoint: "/chit-order/bulk-upload",
  bulkChunkSize: 200,
  concurrency: 4,

  // Same passbook number twice in one file is rejected
  uniqueKeys: ["passbook_number"],

  // Columns shown in the Preview table
  previewColumns: [
    "passbook_number",
    "user_id",
    "scheme_id",
    "date",
    "metal_type",
    "today_rate",
    "payment_method",
    "instalment_amount",
  ],

  // What the Validation Errors / Failed / Success tables show
  reportMeta: {
    primaryKey: "passbook_number",
    secondaryKey: "user_id",
    primaryLabel: "Passbook No",
    secondaryLabel: "Customer User ID",
  },

  /* ==========================================================
     EXCEL COLUMNS
     required: true  => the column must exist in the Excel header
                        AND every row must have a value in it.
  ========================================================== */
  columns: [
    {
      key: "passbook_number",
      label: "Passbook Number",
      type: "text",
      required: true,
      maxLength: 50,
      sample: "CH001",
    },
    {
      key: "passbook_series",
      label: "Passbook Series",
      type: "integer",
      positive: true,
      sample: "1",
    },
    {
      key: "user_id",
      label: "Customer User ID",
      type: "integer",
      required: true,
      positive: true,
      aliases: ["User ID", "Customer ID"],
      sample: "101",
    },
    {
      key: "sales_person",
      label: "Sales Person",
      type: "text",
      sample: "Ravi",
    },
    {
      key: "date",
      label: "Chit Date",
      type: "date",
      required: true,
      sample: "2026-11-16",
    },
    {
      key: "time",
      label: "Chit Time",
      type: "time",
      required: true,
      sample: "10:30:00",
    },
    {
      key: "scheme_id",
      label: "Scheme ID",
      type: "integer",
      required: true,
      positive: true,
      aliases: ["Plan ID"],
      sample: "1",
    },
    {
      key: "metal_type",
      label: "Metal Type",
      type: "enum",
      options: ["gold", "silver"],
      default: "gold",
      sample: "gold",
    },
    {
      key: "weight",
      label: "Weight",
      type: "number",
      min: 0,
      sample: "1.500",
    },
    {
      key: "today_rate",
      label: "Today Rate",
      type: "number",
      required: true,
      positive: true,
      sample: "14374.00",
    },
    {
      key: "payment_mode",
      label: "Payment Mode",
      type: "text", // validated in validateRow below
      required: true,
      sample: '{"MONTHLY":1000}',
    },
    {
      key: "payment_method",
      label: "Payment Method",
      type: "text",
      required: true,
      sample: "cash",
    },
    {
      key: "instalment_amount",
      label: "Instalment Amount",
      type: "number",
      min: 0,
      sample: "1000.00",
    },
    {
      key: "total_payable",
      label: "Total Payable",
      type: "number",
      min: 0,
      sample: "12000.00",
    },
    {
      key: "status",
      label: "Status",
      type: "enum",
      options: ["1", "0"],
      default: "1",
      sample: "1",
    },
  ],

  /* ==========================================================
     CHIT-SPECIFIC VALIDATION
     (only rules the generic column types cannot express)
  ========================================================== */
  validateRow: (row) => {
    const errors = [];

    if (!isEmpty(row.payment_mode)) {
      try {
        parsePaymentMode(row.payment_mode);
      } catch (error) {
        errors.push(error.message);
      }
    }

    return errors;
  },

  /* ==========================================================
     EXCEL ROW -> API PAYLOAD
  ========================================================== */
  toPayload: (row) => ({
    passbook_number: cleanValue(row.passbook_number) || null,
    passbook_series: toIntegerOrNull(row.passbook_series),
    user_id: toIntegerOrNull(row.user_id),
    sales_person: cleanValue(row.sales_person) || null,
    date: cleanValue(row.date) || null,
    time: cleanValue(row.time) || null, // already normalised to HH:mm:ss
    scheme_id: toIntegerOrNull(row.scheme_id),
    metal_type: cleanValue(row.metal_type).toLowerCase() || "gold",
    weight: toDecimalOrNull(row.weight),
    today_rate: toDecimalOrNull(row.today_rate),
    payment_mode: parsePaymentMode(row.payment_mode),
    payment_method: cleanValue(row.payment_method) || null,
    instalment_amount: toDecimalOrNull(row.instalment_amount),
    total_payable: toDecimalOrNull(row.total_payable),
    status: cleanValue(row.status) || "1",
  }),
};

/* ============================================================
   CHIT BULK UPLOAD PAGE
   To show a switcher between several uploads pass more configs:
   <BulkUploader configs={[chitUploadConfig, CUSTOMER_BULK_CONFIG]} />
============================================================ */
export default function ChitBulkUploadPage() {
  return <BulkUploader configs={[chitUploadConfig]} />;
}