import { Gift, RotateCw, Trophy, Users } from "lucide-react";

export const REWARD_REPORT_DETAIL_PATH = (userId) => `/reports/reward-report/${userId}`;

export const REWARD_SOURCE_OPTIONS = [
  { value: "spin", label: "Spin Wheel" },
  { value: "scratch", label: "Scratch Card" },
  { value: "contest", label: "Contest" },
  { value: "referral", label: "Referral" },
];

export const REWARD_STATUS_OPTIONS = [
  { value: "won", label: "Won" },
  { value: "claimed", label: "Claimed" },
  { value: "winner", label: "Winner" },
  { value: "credited", label: "Credited" },
];

export const REWARD_EMPTY_SUMMARY = {
  totalRewards: 0,
  totalCustomers: 0,
  totalValue: 0,
  bySource: {
    spin: { count: 0, value: 0 },
    scratch: { count: 0, value: 0 },
    contest: { count: 0, value: 0 },
    referral: { count: 0, value: 0 },
  },
};

export const getSourceBadge = (source) => {
  switch (String(source).toLowerCase()) {
    case "spin":
      return "border-purple-200 bg-purple-50 text-purple-700 dark:border-purple-800 dark:bg-purple-950/40 dark:text-purple-300";
    case "scratch":
      return "border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-300";
    case "contest":
      return "border-blue-200 bg-blue-50 text-blue-700 dark:border-blue-800 dark:bg-blue-950/40 dark:text-blue-300";
    case "referral":
      return "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300";
    default:
      return "border-gray-200 bg-gray-50 text-gray-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300";
  }
};

export const getSourceIcon = (source) => {
  switch (String(source).toLowerCase()) {
    case "spin":
      return RotateCw;
    case "scratch":
      return Gift;
    case "contest":
      return Trophy;
    case "referral":
      return Users;
    default:
      return Gift;
  }
};