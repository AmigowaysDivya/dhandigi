import { useEffect, useState } from "react";
import { postReportApi } from "./SaveReportShared";

export const CHIT_REPORT_PATH = "/chit-report";
export const CHIT_CUSTOMER_REPORT_PATH = (id) => `/chit-order-report/customer/${id}`;

export const CHIT_EMPTY_SUMMARY = {
  totalCustomers: 0,
  enrolledChits: 0,
  paidInstallments: 0,
  paidAmount: 0,
  averageInstallment: 0,
  goldGrams: 0,
  silverGrams: 0,
  goldAmount: 0,
  silverAmount: 0,
  firstPaymentAt: "",
  lastPaymentAt: "",
};

export const PAY_METHOD_OPTIONS = [
  { label: "Manual", value: "ZERO" },
  { label: "Automatic", value: "ONE" },
  { label: "Cash", value: "cash" },
  { label: "Online", value: "online" },
];

export const METAL_OPTIONS = [
  { label: "Gold", value: "gold" },
  { label: "Silver", value: "silver" },
];

// paymentMode is JSON (shape varies) -> short readable text
export const paymentModeText = (mode) => {
  if (mode === null || mode === undefined || mode === "") return "—";
  if (typeof mode === "string") return mode;
  if (Array.isArray(mode)) {
    return (
      mode
        .map((m) => (typeof m === "object" ? JSON.stringify(m) : String(m)))
        .join(", ") || "—"
    );
  }
  return JSON.stringify(mode);
};

export const passbookLabel = (number, series) =>
  [number, series !== null && series !== undefined && series !== "" ? `#${series}` : ""]
    .filter(Boolean)
    .join(" ") || "—";

// Loads the scheme dropdown options once
export function useSchemeOptions(navigate) {
  const [options, setOptions] = useState([]);

  useEffect(() => {
    let alive = true;

    postReportApi("chit-report/scheme-options", {}, navigate)
      .then((res) => {
        if (alive && res?.success) setOptions(res.data || []);
      })
      .catch(() => {});

    return () => {
      alive = false;
    };
  }, [navigate]);

  return options;
}