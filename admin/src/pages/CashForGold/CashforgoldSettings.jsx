import { useEffect, useState, useCallback } from "react";
// import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { GetbaseUrl_Url } from "../../api/Urls";

// ============================================================
// CONSTANTS
// ============================================================

const TABS = [
  { value: "digital_gold", label: "Digital Gold" },
  { value: "digital_silver", label: "Digital Silver" },
  { value: "physical_gold", label: "Physical Gold" },
  { value: "physical_silver", label: "Physical Silver" },
];

const EMPTY_FORM = {
  ratePerGm: "",
  minimumLoanAmount: "",
  securityLockWeight: "",
  minEligibilityMonthForForceClosure: "",
  forceCloseCharges: "",

  interestRate: {
    interval: "monthly",
    monthsMaximum: "",
    interestRatePercent: "",
  },

  otherCharges: [
    {
      name: "",
      amount: "",
    },
  ],
};

// ============================================================
// COMPONENT
// ============================================================

export default function CashForGoldSettings() {
  // const navigate = useNavigate();

  const [activeTab, setActiveTab] = useState(TABS[0].value);
  const [form, setForm] = useState(EMPTY_FORM);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  // ── Fetch settings for the active type ─────────────────────
  const fetchSettings = useCallback(
    async (type) => {
      try {
        const res = await fetch(GetbaseUrl_Url("pawn-broking-settings"), {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ type }),
        });

        const data = await res.json();

        if (data.success) {
          const settings = data.data;

          setForm(
            settings
              ? {
                  ratePerGm: settings.ratePerGm ?? "",
                  minimumLoanAmount: settings.minimumLoanAmount ?? "",
                  securityLockWeight: settings.securityLockWeight ?? "",
                  minEligibilityMonthForForceClosure:
                    settings.minEligibilityMonthForForceClosure ?? "",
                  forceCloseCharges: settings.forceCloseCharges ?? "",
                  interestRate: {
                    interval: settings.interestRate?.interval ?? "yearly",
                    yearlymaximum: settings.interestRate?.yearlymaximum ?? "",
                    interestRatePercent:
                      settings.interestRate?.interestRatePercent ?? "",
                  },

                  otherCharges: Array.isArray(settings.otherCharges)
                    ? settings.otherCharges.map((charge) => ({
                        name: charge.name ?? "",
                        amount: charge.amount ?? "",
                      }))
                    : settings.otherCharges
                      ? [
                          {
                            name: settings.otherCharges.name ?? "",
                            amount: settings.otherCharges.amount ?? "",
                          },
                        ]
                      : [
                          {
                            name: "",
                            amount: "",
                          },
                        ],
                }
              : EMPTY_FORM,
          );
        } else {
          toast.error(data.message || "Failed to fetch settings.");
          setForm(EMPTY_FORM);
        }
      } catch (error) {
        console.error(error.message);
        // toast.error("Something went wrong.");
        setForm(EMPTY_FORM);
      } finally {
        setLoading(false);
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  useEffect(() => {
    fetchSettings();
  }, [fetchSettings]);

  // ── Form field handlers ─────────────────────────────────────
  const handleFieldChange = (field, value) =>
    setForm((prev) => ({ ...prev, [field]: value }));

  const handleNestedChange = (group, field, value) =>
    setForm((prev) => ({
      ...prev,
      [group]: { ...prev[group], [field]: value },
    }));

  const handleOtherChargeChange = (index, field, value) => {
    setForm((prev) => {
      const charges = [...prev.otherCharges];

      charges[index] = {
        ...charges[index],
        [field]: value,
      };

      return {
        ...prev,
        otherCharges: charges,
      };
    });
  };

  const addOtherCharge = () => {
    setForm((prev) => ({
      ...prev,
      otherCharges: [
        ...prev.otherCharges,
        {
          name: "",
          amount: "",
        },
      ],
    }));
  };

  const removeOtherCharge = (index) => {
    setForm((prev) => {
      if (prev.otherCharges.length === 1) {
        return prev;
      }

      return {
        ...prev,
        otherCharges: prev.otherCharges.filter((_, i) => i !== index),
      };
    });
  };

  // ── Save settings for the active type ──────────────────────
  const handleSubmit = async (e) => {
    e.preventDefault();

    try {
      const payload = {
        type: activeTab,
        ratePerGm: Number(form.ratePerGm) || 0,
        minimumLoanAmount: Number(form.minimumLoanAmount) || 0,
        minEligibilityMonthForForceClosure:
          Number(form.minEligibilityMonthForForceClosure) || 0,
        forceCloseCharges: Number(form.forceCloseCharges) || 0,

        interestRate: {
          interval: form.interestRate.interval || "yearly",
          yearlymaximum: Number(form.interestRate.yearlymaximum) || 0,
          interestRatePercent:
            Number(form.interestRate.interestRatePercent) || 0,
        },

        otherCharges: form.otherCharges
          .filter((charge) => charge.name?.trim() || charge.amount !== "")
          .map((charge) => ({
            name: charge.name?.trim() || "",
            amount: Number(charge.amount) || 0,
          })),
      };

      if (activeTab.startsWith("digital_")) {
        payload.securityLockWeight = Number(form.securityLockWeight) || 0;
      }

      const res = await fetch(GetbaseUrl_Url("pawn-broking-settings"), {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(payload),
      });

      const data = await res.json();

      if (data.success) {
        toast.success(data.message || "Settings saved successfully.");
        setForm({
          ratePerGm: "",
          minimumLoanAmount: "",
          securityLockWeight: "",
          minEligibilityMonthForForceClosure: "",
          forceCloseCharges: "",
          interestRate: {
            interval: "monthly",
            monthsMaximum: "",
            interestRatePercent: "",
          },
          otherCharges: [{ name: "", amount: "" }],
        });
      } else {
        toast.error(data.message || "Failed to save settings.");
      }
    } catch (error) {
      console.error(error);
      toast.error("Something went wrong.");
    } finally {
      setSaving(false);
    }
  };

  const activeLabel = TABS.find((t) => t.value === activeTab)?.label ?? "";
  const metalUnit = activeTab.includes("gold") ? "Gold" : "Silver";

  // ── Render ────────────────────────────────────────────────
  return (
    <div className="min-h-screen bg-slate-50 p-4 text-slate-800 dark:bg-[#0f1117] dark:text-slate-100 sm:p-6 lg:p-8">
      {/* Page Header */}
      <div className="mb-6">
        <h2 className="text-2xl font-bold tracking-tight text-green-800 dark:text-emerald-400 sm:text-3xl">
          Cash For Gold Settings
        </h2>
      </div>

      {/* Metal Tabs */}
      <div className="mb-6 rounded-xl border border-slate-200 bg-white p-2 shadow-sm dark:border-slate-700 dark:bg-[#151722]">
        <div className="flex flex-wrap gap-2">
          {TABS.map(({ value, label }) => (
            <button
              key={value}
              type="button"
              onClick={() => setActiveTab(value)}
              className={`rounded-lg px-5 py-2.5 text-sm font-semibold transition-all ${
                activeTab === value
                  ? "bg-green-800 text-white shadow-md dark:bg-emerald-600"
                  : "text-slate-600 hover:bg-green-50 hover:text-green-800 dark:text-slate-400 dark:hover:bg-emerald-950 dark:hover:text-emerald-400"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Main Card */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-700 dark:bg-[#151722]">
        {/* Card Header */}
        <div className="border-b border-slate-200 bg-gradient-to-r from-green-50 to-white px-5 py-5 dark:border-slate-700 dark:from-emerald-950/30 dark:to-[#151722] sm:px-7">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-green-800 text-white shadow-sm dark:bg-emerald-600">
              <span className="text-lg font-bold">
                {metalUnit === "Gold" ? "G" : "S"}
              </span>
            </div>

            <div>
              <h3 className="text-lg font-bold text-green-900 dark:text-emerald-400">
                {activeLabel}
              </h3>

              <p className="text-xs text-slate-500 dark:text-slate-400">
                Configure {metalUnit.toLowerCase()} pawn loan settings
              </p>
            </div>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="p-5 sm:p-7">
          {loading ? (
            <div className="flex min-h-[300px] items-center justify-center">
              <div className="text-center">
                <div className="mx-auto mb-3 h-8 w-8 animate-spin rounded-full border-4 border-slate-200 border-t-green-800 dark:border-slate-700 dark:border-t-emerald-500" />
                <p className="text-sm text-slate-500 dark:text-slate-400">
                  Loading settings...
                </p>
              </div>
            </div>
          ) : (
            <div className="space-y-8">
              {/* ================= BASIC SETTINGS ================= */}
              <section>
                <div className="mb-4 flex items-center gap-3">
                  <div className="h-5 w-1 rounded-full bg-green-800 dark:bg-emerald-500" />

                  <div>
                    <h4 className="text-sm font-bold uppercase tracking-wide text-slate-800 dark:text-slate-100">
                      Basic Loan Settings
                    </h4>

                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Set the main loan and security parameters
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  {/* Rate */}
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-700 dark:bg-[#1c1f2b]">
                    <label className="mb-2 block text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                      Rate Per Gram
                    </label>

                    <div className="flex items-center gap-2">
                      <input
                        type="number"
                        value={form.ratePerGm}
                        onChange={(e) =>
                          handleFieldChange("ratePerGm", e.target.value)
                        }
                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm font-medium text-slate-800 outline-none transition focus:border-green-700 focus:ring-2 focus:ring-green-100 dark:border-slate-600 dark:bg-[#151722] dark:text-slate-100 dark:focus:border-emerald-500 dark:focus:ring-emerald-950"
                        placeholder="Enter rate"
                      />

                      <span className="rounded-lg bg-green-100 px-3 py-2.5 text-xs font-bold text-green-800 dark:bg-emerald-950 dark:text-emerald-400">
                        INR
                      </span>
                    </div>
                  </div>

                  {/* Minimum Loan */}
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-700 dark:bg-[#1c1f2b]">
                    <label className="mb-2 block text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                      Minimum Loan Amount
                    </label>

                    <div className="flex items-center gap-2">
                      <input
                        type="number"
                        value={form.minimumLoanAmount}
                        onChange={(e) =>
                          handleFieldChange("minimumLoanAmount", e.target.value)
                        }
                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm font-medium text-slate-800 outline-none transition focus:border-green-700 focus:ring-2 focus:ring-green-100 dark:border-slate-600 dark:bg-[#151722] dark:text-slate-100 dark:focus:border-emerald-500"
                        placeholder="Enter minimum amount"
                      />

                      <span className="rounded-lg bg-green-100 px-3 py-2.5 text-xs font-bold text-green-800 dark:bg-emerald-950 dark:text-emerald-400">
                        INR
                      </span>
                    </div>
                  </div>

                  {/* Security Lock */}
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-700 dark:bg-[#1c1f2b]">
                    <label className="mb-2 block text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                      Security Lock Weight
                    </label>

                    <div className="flex items-center gap-2">
                      <input
                        type="number"
                        value={form.securityLockWeight}
                        onChange={(e) =>
                          handleFieldChange(
                            "securityLockWeight",
                            e.target.value,
                          )
                        }
                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm font-medium text-slate-800 outline-none transition focus:border-green-700 focus:ring-2 focus:ring-green-100 dark:border-slate-600 dark:bg-[#151722] dark:text-slate-100 dark:focus:border-emerald-500"
                        placeholder="Enter weight"
                      />

                      <span className="rounded-lg bg-green-100 px-3 py-2.5 text-xs font-bold text-green-800 dark:bg-emerald-950 dark:text-emerald-400">
                        GM
                      </span>
                    </div>
                  </div>

                  {/* Eligibility */}
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-700 dark:bg-[#1c1f2b]">
                    <label className="mb-2 block text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                      Minimum Eligibility Period
                    </label>

                    <div className="flex items-center gap-2">
                      <input
                        type="number"
                        value={form.minEligibilityMonthForForceClosure}
                        onChange={(e) =>
                          handleFieldChange(
                            "minEligibilityMonthForForceClosure",
                            e.target.value,
                          )
                        }
                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm font-medium text-slate-800 outline-none transition focus:border-green-700 focus:ring-2 focus:ring-green-100 dark:border-slate-600 dark:bg-[#151722] dark:text-slate-100 dark:focus:border-emerald-500"
                        placeholder="Enter months"
                      />

                      <span className="rounded-lg bg-slate-200 px-3 py-2.5 text-xs font-bold text-slate-700 dark:bg-slate-700 dark:text-slate-200">
                        MONTHS
                      </span>
                    </div>
                  </div>

                  {/* Force Close */}
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-700 dark:bg-[#1c1f2b] md:col-span-2">
                    <label className="mb-2 block text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                      Force Close Charges
                    </label>

                    <div className="flex max-w-md items-center gap-2">
                      <input
                        type="number"
                        value={form.forceCloseCharges}
                        onChange={(e) =>
                          handleFieldChange("forceCloseCharges", e.target.value)
                        }
                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm font-medium text-slate-800 outline-none transition focus:border-green-700 focus:ring-2 focus:ring-green-100 dark:border-slate-600 dark:bg-[#151722] dark:text-slate-100 dark:focus:border-emerald-500"
                        placeholder="Enter charges"
                      />

                      <span className="rounded-lg bg-green-100 px-3 py-2.5 text-xs font-bold text-green-800 dark:bg-emerald-950 dark:text-emerald-400">
                        INR
                      </span>
                    </div>
                  </div>
                </div>
              </section>

              {/* ================= INTEREST SETTINGS ================= */}
              <section>
                <div className="mb-4 flex items-center gap-3">
                  <div className="h-5 w-1 rounded-full bg-green-800 dark:bg-emerald-500" />

                  <div>
                    <h4 className="text-sm font-bold uppercase tracking-wide text-slate-800 dark:text-slate-100">
                      Interest Rate
                    </h4>

                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Configure the interest calculation period and percentage
                    </p>
                  </div>
                </div>

                <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-700 dark:bg-[#1c1f2b]">
                  <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                    {/* Interval */}
                    <div>
                      <label className="mb-2 block text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                        Interval
                      </label>

                      <select
                        required
                        value={form.interestRate.interval}
                        onChange={(e) =>
                          handleNestedChange(
                            "interestRate",
                            "interval",
                            e.target.value,
                          )
                        }
                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm font-medium outline-none focus:border-green-700 focus:ring-2 focus:ring-green-100 dark:border-slate-600 dark:bg-[#151722] dark:text-slate-100"
                      >
                        <option value="daily">Daily</option>
                        <option value="weekly">Weekly</option>
                        <option value="monthly">Monthly</option>
                      </select>
                    </div>

                    {/* Maximum Period */}
                    <div>
                      <label className="mb-2 block text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                        Maximum Period
                      </label>

                      <div className="flex items-center gap-2">
                        <input
                          type="number"
                          required
                          min="1"
                          value={form.interestRate.monthsMaximum}
                          onChange={(e) =>
                            handleNestedChange(
                              "interestRate",
                              "monthsMaximum",
                              e.target.value,
                            )
                          }
                          className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm font-medium outline-none focus:border-green-700 focus:ring-2 focus:ring-green-100 dark:border-slate-600 dark:bg-[#151722] dark:text-slate-100"
                          placeholder="Maximum"
                        />

                        <span className="rounded-lg bg-slate-200 px-3 py-2.5 text-xs font-bold text-slate-700 dark:bg-slate-700 dark:text-slate-200">
                          MONTHS
                        </span>
                      </div>
                    </div>

                    {/* Interest Percent */}
                    <div>
                      <label className="mb-2 block text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                        Interest Rate (%)
                      </label>

                      <div className="flex items-center gap-2">
                        <input
                          type="number"
                          required
                          min="0"
                          step="0.01"
                          value={form.interestRate.interestRatePercent}
                          onChange={(e) =>
                            handleNestedChange(
                              "interestRate",
                              "interestRatePercent",
                              e.target.value,
                            )
                          }
                          className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm font-medium outline-none focus:border-green-700 focus:ring-2 focus:ring-green-100 dark:border-slate-600 dark:bg-[#151722] dark:text-slate-100"
                          placeholder="Rate %"
                        />

                        <span className="rounded-lg bg-green-100 px-3 py-2.5 text-xs font-bold text-green-800 dark:bg-emerald-950 dark:text-emerald-400">
                          %
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              </section>

              {/* ================= OTHER CHARGES ================= */}
              <section>
                <div className="mb-4 flex items-center gap-3">
                  <div className="h-5 w-1 rounded-full bg-green-800 dark:bg-emerald-500" />

                  <div>
                    <h4 className="text-sm font-bold uppercase tracking-wide text-slate-800 dark:text-slate-100">
                      Other Charges
                    </h4>

                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Add processing fees and additional loan charges
                    </p>
                  </div>
                </div>

                <div className="space-y-3">
                  {form.otherCharges.map((charge, index) => (
                    <div
                      key={index}
                      className="rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-700 dark:bg-[#1c1f2b]"
                    >
                      <div className="grid grid-cols-1 gap-4 md:grid-cols-[1fr_220px_auto] md:items-end">
                        {/* Name */}
                        <div>
                          <label className="mb-2 block text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                            Charge Name
                          </label>

                          <input
                            type="text"
                            value={charge.name}
                            onChange={(e) =>
                              handleOtherChargeChange(
                                index,
                                "name",
                                e.target.value,
                              )
                            }
                            placeholder="e.g. Processing Fee"
                            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm outline-none focus:border-green-700 focus:ring-2 focus:ring-green-100 dark:border-slate-600 dark:bg-[#151722] dark:text-slate-100"
                          />
                        </div>

                        {/* Amount */}
                        <div>
                          <label className="mb-2 block text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                            Amount
                          </label>

                          <div className="flex items-center gap-2">
                            <input
                              type="number"
                              min="0"
                              step="0.01"
                              value={charge.amount}
                              onChange={(e) =>
                                handleOtherChargeChange(
                                  index,
                                  "amount",
                                  e.target.value,
                                )
                              }
                              placeholder="Amount"
                              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm outline-none focus:border-green-700 focus:ring-2 focus:ring-green-100 dark:border-slate-600 dark:bg-[#151722] dark:text-slate-100"
                            />

                            <span className="text-xs font-bold text-slate-500">
                              INR
                            </span>
                          </div>
                        </div>

                        {/* Remove */}
                        {form.otherCharges.length > 1 && (
                          <button
                            type="button"
                            onClick={() => removeOtherCharge(index)}
                            className="rounded-lg border border-red-200 px-4 py-2.5 text-xs font-bold text-red-600 transition hover:bg-red-50 dark:border-red-900 dark:text-red-400 dark:hover:bg-red-950"
                          >
                            Remove
                          </button>
                        )}
                      </div>
                    </div>
                  ))}

                  <button
                    type="button"
                    onClick={addOtherCharge}
                    className="inline-flex items-center gap-2 rounded-lg border border-green-700 bg-white px-4 py-2.5 text-sm font-semibold text-green-800 transition hover:bg-green-50 dark:border-emerald-500 dark:bg-transparent dark:text-emerald-400 dark:hover:bg-emerald-950"
                  >
                    <span className="text-lg leading-none">+</span>
                    Add More
                  </button>
                </div>
              </section>
            </div>
          )}

          {/* Save Button */}
          {!loading && (
            <div className="mt-8 flex justify-end border-t border-slate-200 pt-6 dark:border-slate-700">
              <button
                type="submit"
                disabled={saving || loading}
                className="rounded-lg bg-green-800 px-7 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-green-900 disabled:cursor-not-allowed disabled:opacity-60 dark:bg-emerald-600 dark:hover:bg-emerald-500"
              >
                {saving ? "Saving..." : `Save ${metalUnit} Settings`}
              </button>
            </div>
          )}
        </form>
      </div>
    </div>
  );
}
