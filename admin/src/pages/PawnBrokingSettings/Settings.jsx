import { useEffect, useState, useCallback, useMemo } from "react";
import { toast } from "sonner";
import { GetbaseUrl_Url } from "../../api/Urls";

const TABS = [
  { value: "digital_gold", label: "Digital Gold", metal: "gold" },
  { value: "digital_silver", label: "Digital Silver", metal: "silver" },
  { value: "physical_gold", label: "Physical Gold", metal: "gold" },
  { value: "physical_silver", label: "Physical Silver", metal: "silver" },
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

export default function PawnBrokingSettings() {
  const [activeTab, setActiveTab] = useState(TABS[0].value);
  const [form, setForm] = useState(EMPTY_FORM);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  // ==========================================================
  // PURITY LIST
  // ==========================================================
  const [purities, setPurities] = useState([]);
  const [puritiesLoading, setPuritiesLoading] = useState(false);
  const [activePurityId, setActivePurityId] = useState(null);

  const activeMetal = useMemo(
    () => TABS.find((t) => t.value === activeTab)?.metal ?? "gold",
    [activeTab],
  );

  const puritiesForActiveMetal = useMemo(
    () =>
      [...purities].sort(
        (a, b) => (a.sortOrder ?? 999) - (b.sortOrder ?? 999),
      ),
    [purities],
  );

  const fetchPurities = useCallback(async (metal) => {
    if (!metal) {
      setPurities([]);
      return;
    }

    setPuritiesLoading(true);

    try {
      const token = localStorage.getItem("token");

      const response = await fetch(GetbaseUrl_Url("purity-list"), {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          metalType: String(metal).toLowerCase(),
          status: "active",
        }),
      });

      const result = await response.json();

      if (!response.ok || !result.success) {
        setPurities([]);
        return;
      }

      const data = Array.isArray(result.data)
        ? result.data
        : Array.isArray(result.data?.data)
          ? result.data.data
          : [];

      setPurities(data);
    } catch (error) {
      console.error("Fetch purity list error:", error);
      setPurities([]);
    } finally {
      setPuritiesLoading(false);
    }
  }, []);

  // Refetch purities whenever the active metal changes (the
  // server filters by metalType, so this stays in sync per tab).
  useEffect(() => {
    fetchPurities(activeMetal);
  }, [activeMetal, fetchPurities]);

  // When the metal tab changes, reset purity selection to the
  // first available purity for that metal.
  useEffect(() => {
    if (puritiesForActiveMetal.length === 0) {
      setActivePurityId(null);
      return;
    }

    const stillValid = puritiesForActiveMetal.some(
      (p) => p.id === activePurityId,
    );

    if (!stillValid) {
      setActivePurityId(puritiesForActiveMetal[0].id);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [puritiesForActiveMetal]);

  // ==========================================================
  // SETTINGS FETCH (type + purity)
  // ==========================================================

  const fetchSettings = useCallback(async (type, purityId) => {
    if (!type || !purityId) return;

    setLoading(true);

    try {
      const res = await fetch(GetbaseUrl_Url("pawn-broking-settings"), {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ type, purityId }),
      });

      const data = await res.json();

      if (data.success) {
        const settings = Array.isArray(data.data)
          ? data.data[0]
          : data.data;

        setForm(
          settings
            ? {
                ratePerGm: settings.ratePerGm ?? "",
                minimumLoanAmount: settings.minimumLoanAmount ?? "",
                securityLockWeight: settings.securityLockWeight ?? "",
                minEligibilityMonthForForceClosure:
                  settings.minEligibilityMonthForForceClosure ?? "",
                forceCloseCharges: settings.forceCloseCharges ?? "",
              interestRate: (() => {
  const ir = Array.isArray(settings.interestRate)
    ? settings.interestRate[0]
    : settings.interestRate;
  return {
    interval: ir?.interval ?? "monthly",
    monthsMaximum: ir?.monthsMaximum ?? "",
    interestRatePercent: ir?.interestRatePercent ?? "",
  };
})(),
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
        setForm(EMPTY_FORM);
      }
    } catch (error) {
      console.error("Fetch settings error:", error);
      setForm(EMPTY_FORM);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (activePurityId) {
      fetchSettings(activeTab, activePurityId);
    }
  }, [activeTab, activePurityId, fetchSettings]);

  const handleFieldChange = (field, value) =>
    setForm((prev) => ({ ...prev, [field]: value }));

  const handleNestedChange = (group, field, value) => {
    setForm((prev) => ({
      ...prev,
      [group]: { ...prev[group], [field]: value },
    }));
  };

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

  const handleSubmit = async (e) => {
    e.preventDefault();

    if (!activePurityId) {
      toast.error("Select a purity before saving.");
      return;
    }

    setSaving(true);

    try {
      const activePurity = puritiesForActiveMetal.find(
        (p) => p.id === activePurityId,
      );

      const payload = {
        type: activeTab,
        purityId: activePurityId,
        purityValue: activePurity?.purityValue ?? "",
        ratePerGm: Number(form.ratePerGm) || 0,
        minimumLoanAmount: Number(form.minimumLoanAmount) || 0,
        minEligibilityMonthForForceClosure:
          Number(form.minEligibilityMonthForForceClosure) || 0,
        forceCloseCharges: Number(form.forceCloseCharges) || 0,

        interestRate: {
          interval: form.interestRate.interval || "monthly",
          monthsMaximum: Number(form.interestRate.monthsMaximum) || 0,
          interestRatePercent:
            Number(form.interestRate.interestRatePercent) || 0,
        },

        otherCharges: form.otherCharges
          .filter(
            (charge) => charge.name?.trim() || charge.amount !== "",
          )
          .map((charge) => ({
            name: charge.name?.trim() || "",
            amount: Number(charge.amount) || 0,
          })),
      };

      if (activeTab.startsWith("digital_")) {
        payload.securityLockWeight =
          Number(form.securityLockWeight) || 0;
      }

      const res = await fetch(
        GetbaseUrl_Url("pawn-broking-settings"),
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify(payload),
        },
      );

      const data = await res.json();

      if (data.success) {
        toast.success(
          data.message || "Settings saved successfully.",
        );

        // Reload the just-saved settings for this type + purity
        fetchSettings(activeTab, activePurityId);
      } else {
        toast.error(
          data.message || "Failed to save settings.",
        );
      }
    } catch (error) {
      console.error(error);
      toast.error("Something went wrong.");
    } finally {
      setSaving(false);
    }
  };

  const activeLabel =
    TABS.find((t) => t.value === activeTab)?.label ?? "";

  const metalUnit = activeTab.includes("gold") ? "Gold" : "Silver";

  return (
    <div className="min-h-screen bg-slate-50 p-4 text-slate-800 dark:bg-[#0f1117] dark:text-slate-100 sm:p-6 lg:p-8">
      <div className="mb-6">
        <h2 className="text-2xl font-bold tracking-tight text-green-800 dark:text-emerald-400">
          Pawn Broking Settings
        </h2>
      </div>

      <div className="mb-4 rounded-xl border border-slate-200 bg-white p-2 shadow-sm dark:border-slate-700 dark:bg-[#151722]">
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

      {/* PURITY TABS */}
      <div className="mb-6 rounded-xl border border-slate-200 bg-white p-2 shadow-sm dark:border-slate-700 dark:bg-[#151722]">
        {puritiesLoading ? (
          <div className="px-3 py-2 text-xs font-medium text-slate-500 dark:text-slate-400">
            Loading purities...
          </div>
        ) : puritiesForActiveMetal.length === 0 ? (
          <div className="px-3 py-2 text-xs font-medium text-slate-500 dark:text-slate-400">
            No purity options found for {metalUnit.toLowerCase()}.
          </div>
        ) : (
          <div className="flex flex-wrap gap-2">
            {puritiesForActiveMetal.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => setActivePurityId(p.id)}
                className={`rounded-lg border px-4 py-2 text-xs font-bold transition-all ${
                  activePurityId === p.id
                    ? "border-green-800 bg-green-800 text-white shadow-sm dark:border-emerald-600 dark:bg-emerald-600"
                    : "border-slate-200 text-slate-600 hover:border-green-300 hover:text-green-800 dark:border-slate-700 dark:text-slate-400 dark:hover:border-emerald-700 dark:hover:text-emerald-400"
                }`}
              >
                {p.karatLabel || p.purityName}
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-700 dark:bg-[#151722]">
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
                {puritiesForActiveMetal.length > 0 && activePurityId && (
                  <span className="ml-2 text-sm font-semibold text-slate-500 dark:text-slate-400">
                    (
                    {
                      puritiesForActiveMetal.find(
                        (p) => p.id === activePurityId,
                      )?.karatLabel ||
                        puritiesForActiveMetal.find(
                          (p) => p.id === activePurityId,
                        )?.purityName
                    }
                    )
                  </span>
                )}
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
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-700 dark:bg-[#1c1f2b]">
                    <label className="mb-2 block text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                      Rate Per Gram
                    </label>

                    <div className="flex items-center gap-2">
                      <input
                        type="number"
                        value={form.ratePerGm}
                        onChange={(e) =>
                          handleFieldChange(
                            "ratePerGm",
                            e.target.value,
                          )
                        }
                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm font-medium text-slate-800 outline-none transition focus:border-green-700 focus:ring-2 focus:ring-green-100 dark:border-slate-600 dark:bg-[#151722] dark:text-slate-100 dark:focus:border-emerald-500 dark:focus:ring-emerald-950"
                        placeholder="Enter rate"
                      />

                      <span className="rounded-lg bg-green-100 px-3 py-2.5 text-xs font-bold text-green-800 dark:bg-emerald-950 dark:text-emerald-400">
                        INR
                      </span>
                    </div>
                  </div>

                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-700 dark:bg-[#1c1f2b]">
                    <label className="mb-2 block text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                      Minimum Loan Amount
                    </label>

                    <div className="flex items-center gap-2">
                      <input
                        type="number"
                        value={form.minimumLoanAmount}
                        onChange={(e) =>
                          handleFieldChange(
                            "minimumLoanAmount",
                            e.target.value,
                          )
                        }
                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm font-medium text-slate-800 outline-none transition focus:border-green-700 focus:ring-2 focus:ring-green-100 dark:border-slate-600 dark:bg-[#151722] dark:text-slate-100 dark:focus:border-emerald-500"
                        placeholder="Enter minimum amount"
                      />

                      <span className="rounded-lg bg-green-100 px-3 py-2.5 text-xs font-bold text-green-800 dark:bg-emerald-950 dark:text-emerald-400">
                        INR
                      </span>
                    </div>
                  </div>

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

                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-700 dark:bg-[#1c1f2b]">
                    <label className="mb-2 block text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                      Minimum Eligibility Period
                    </label>

                    <div className="flex items-center gap-2">
                      <input
                        type="number"
                        value={
                          form.minEligibilityMonthForForceClosure
                        }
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

                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-700 dark:bg-[#1c1f2b] md:col-span-2">
                    <label className="mb-2 block text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                      Force Close Charges
                    </label>

                    <div className="flex max-w-md items-center gap-2">
                      <input
                        type="number"
                        value={form.forceCloseCharges}
                        onChange={(e) =>
                          handleFieldChange(
                            "forceCloseCharges",
                            e.target.value,
                          )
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
                          value={
                            form.interestRate.interestRatePercent
                          }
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

          {!loading && (
            <div className="mt-8 flex justify-end border-t border-slate-200 pt-6 dark:border-slate-700">
              <button
                type="submit"
                disabled={saving || loading || !activePurityId}
                className="rounded-lg bg-green-800 px-7 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-green-900 disabled:cursor-not-allowed disabled:opacity-60 dark:bg-emerald-600 dark:hover:bg-emerald-500"
              >
                {saving
                  ? "Saving..."
                  : `Save ${metalUnit} Settings`}
              </button>
            </div>
          )}
        </form>
      </div>
    </div>
  );
}
